-- Suwon Lingo: initial schema.
--
-- Every row belongs to exactly one user. Row level security is enabled on every table and each
-- policy compares the row owner with the signed-in user, so no user can read or change another
-- user's passages, sentences or vocabulary. The `anon` role gets no access at all.

-- ---------------------------------------------------------------------------------------------
-- Passages: a text the learner pasted in.
-- ---------------------------------------------------------------------------------------------
create table public.passages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  content text not null check (char_length(content) between 1 and 20000),
  created_at timestamptz not null default now(),
  -- Target for the composite foreign key on sentences, which keeps a sentence and its passage
  -- under the same owner.
  unique (id, user_id)
);

create index passages_user_created_idx on public.passages (user_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- Sentences: a passage split into sentences, each with its own spaced repetition state.
-- ---------------------------------------------------------------------------------------------
create table public.sentences (
  id uuid primary key default gen_random_uuid(),
  passage_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Zero-based paragraph index inside the passage, used to rebuild the layout when reading.
  paragraph integer not null check (paragraph >= 0),
  -- Zero-based order inside the passage.
  position integer not null check (position >= 0),
  text text not null check (char_length(text) between 1 and 2000),
  -- Leitner box: 0 is new or forgotten, 5 is the longest interval.
  box smallint not null default 0 check (box between 0 and 5),
  due_at timestamptz not null default now(),
  reviews integer not null default 0 check (reviews >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  last_reviewed_at timestamptz,
  foreign key (passage_id, user_id) references public.passages (id, user_id) on delete cascade,
  unique (passage_id, position)
);

create index sentences_user_due_idx on public.sentences (user_id, due_at);

-- ---------------------------------------------------------------------------------------------
-- Vocabulary: every word the learner looked up, with a snapshot of its dictionary entry.
-- ---------------------------------------------------------------------------------------------
create table public.vocabulary (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Dictionary headword, lowercased (for example "run").
  word text not null check (char_length(word) between 1 and 80),
  -- Lowercased forms the learner actually clicked (for example "running"), used to mark saved
  -- words inside passages.
  forms text[] not null default '{}',
  -- Dictionary entry snapshot: pronunciation, senses, etymology, synonyms and antonyms.
  entry jsonb not null,
  -- The sentence the word was first looked up in.
  context text check (context is null or char_length(context) <= 2000),
  passage_id uuid references public.passages (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, word)
);

create index vocabulary_user_created_idx on public.vocabulary (user_id, created_at desc);
create index vocabulary_passage_idx on public.vocabulary (passage_id);

-- ---------------------------------------------------------------------------------------------
-- Row level security: owner-only access.
-- ---------------------------------------------------------------------------------------------
alter table public.passages enable row level security;
alter table public.sentences enable row level security;
alter table public.vocabulary enable row level security;

create policy "Owners manage their passages"
  on public.passages for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owners manage their sentences"
  on public.sentences for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owners manage their vocabulary"
  on public.vocabulary for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    -- The passage lookup runs under the caller's own row level security, so a word can only
    -- point at a passage the caller owns.
    and (
      passage_id is null
      or exists (select 1 from public.passages p where p.id = passage_id)
    )
  );

-- Explicit privileges, so access does not depend on the project's default grants.
revoke all on table public.passages, public.sentences, public.vocabulary from anon, public;
grant select, insert, update, delete
  on table public.passages, public.sentences, public.vocabulary
  to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Library overview: one row per passage with its study counters.
-- `security_invoker` makes the view obey the caller's row level security.
-- ---------------------------------------------------------------------------------------------
create view public.passage_overview
with (security_invoker = true) as
select
  p.id,
  p.user_id,
  p.title,
  left(p.content, 240) as excerpt,
  p.created_at,
  count(s.id)::integer as sentence_count,
  -- Never practiced yet.
  (count(s.id) filter (where s.reviews = 0))::integer as new_count,
  -- Practiced before and scheduled for review now.
  (count(s.id) filter (where s.reviews > 0 and s.due_at <= now()))::integer as due_count,
  -- Reached the two longest intervals.
  (count(s.id) filter (where s.box >= 4))::integer as learned_count
from public.passages p
left join public.sentences s on s.passage_id = p.id
group by p.id;

revoke all on table public.passage_overview from anon, public;
grant select on table public.passage_overview to authenticated;

-- ---------------------------------------------------------------------------------------------
-- create_passage: stores a passage and its sentences in one transaction.
-- `p_sentences` is a JSON array of {"paragraph": number, "text": string} in reading order.
-- ---------------------------------------------------------------------------------------------
create function public.create_passage(p_title text, p_content text, p_sentences jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_passage_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if jsonb_typeof(p_sentences) is distinct from 'array'
    or jsonb_array_length(p_sentences) not between 1 and 500 then
    raise exception 'A passage needs between 1 and 500 sentences' using errcode = '22023';
  end if;

  insert into public.passages (title, content)
  values (p_title, p_content)
  returning id into v_passage_id;

  insert into public.sentences (passage_id, paragraph, position, text)
  select
    v_passage_id,
    (item.value ->> 'paragraph')::integer,
    (item.ordinality - 1)::integer,
    item.value ->> 'text'
  from jsonb_array_elements(p_sentences) with ordinality as item (value, ordinality);

  return v_passage_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- record_review: applies one quiz result to a sentence's spaced repetition state.
--   clean    - rebuilt correctly on the first check without help: move up one box
--   assisted - rebuilt after a wrong check or a hint: stay in the box, see it again within a day
--   failed   - answer revealed: back to box 0
-- Box intervals: 0 = 10 minutes, 1 = 1 day, 2 = 3 days, 3 = 7 days, 4 = 14 days, 5 = 30 days.
-- ---------------------------------------------------------------------------------------------
create function public.record_review(p_sentence_id uuid, p_outcome text)
returns public.sentences
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_intervals constant interval[] := array[
    interval '10 minutes', interval '1 day', interval '3 days',
    interval '7 days', interval '14 days', interval '30 days'
  ];
  v_sentence public.sentences;
  v_box smallint;
  v_wait interval;
begin
  if p_outcome not in ('clean', 'assisted', 'failed') then
    raise exception 'Unknown review outcome: %', p_outcome using errcode = '22023';
  end if;

  -- Row level security limits this to the caller's own sentences.
  select * into v_sentence from public.sentences where id = p_sentence_id for update;
  if not found then
    raise exception 'Sentence not found' using errcode = 'P0002';
  end if;

  if p_outcome = 'clean' then
    v_box := least(v_sentence.box + 1, 5);
    v_wait := v_intervals[v_box + 1];
  elsif p_outcome = 'assisted' then
    v_box := v_sentence.box;
    v_wait := least(v_intervals[v_box + 1], interval '1 day');
  else
    v_box := 0;
    v_wait := v_intervals[1];
  end if;

  update public.sentences
  set
    box = v_box,
    due_at = now() + v_wait,
    reviews = reviews + 1,
    lapses = lapses + (case when p_outcome = 'failed' then 1 else 0 end),
    last_reviewed_at = now()
  where id = p_sentence_id
  returning * into v_sentence;

  return v_sentence;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_word: adds a looked-up word to the caller's vocabulary, or records another clicked form
-- of a word that is already saved.
-- ---------------------------------------------------------------------------------------------
create function public.save_word(
  p_word text,
  p_form text,
  p_entry jsonb,
  p_context text default null,
  p_passage_id uuid default null
)
returns public.vocabulary
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.vocabulary;
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.vocabulary as v (word, forms, entry, context, passage_id)
  values (lower(p_word), array[lower(p_form)], p_entry, p_context, p_passage_id)
  on conflict (user_id, word) do update
    set forms = (
      select array_agg(distinct form order by form)
      from unnest(v.forms || excluded.forms) as form
    )
  returning * into v_row;

  return v_row;
end;
$$;

revoke execute on function public.create_passage(text, text, jsonb) from public, anon;
revoke execute on function public.record_review(uuid, text) from public, anon;
revoke execute on function public.save_word(text, text, jsonb, text, uuid) from public, anon;
grant execute on function public.create_passage(text, text, jsonb) to authenticated;
grant execute on function public.record_review(uuid, text) to authenticated;
grant execute on function public.save_word(text, text, jsonb, text, uuid) to authenticated;
