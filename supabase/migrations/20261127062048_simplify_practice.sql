-- Practice becomes a plain "rebuild every sentence in order" exercise.
--
-- The review boxes and due dates are removed. A sentence now only remembers whether the learner
-- has rebuilt it; starting a passage over clears that for all of its sentences.

alter table public.sentences add column completed_at timestamptz;

-- Carry over what was already learned under the old scheme.
update public.sentences
set completed_at = last_reviewed_at
where reviews > 0 and box > 0;

-- The view and the function depend on the columns that go away.
drop view public.passage_overview;
drop function public.record_review(uuid, text);
drop index public.sentences_user_due_idx;

alter table public.sentences
  drop column box,
  drop column due_at,
  drop column reviews,
  drop column lapses,
  drop column last_reviewed_at;

-- Library overview: one row per passage with its progress.
-- `security_invoker` makes the view obey the caller's row level security.
create view public.passage_overview
with (security_invoker = true) as
select
  p.id,
  p.user_id,
  p.title,
  left(p.content, 240) as excerpt,
  p.created_at,
  count(s.id)::integer as sentence_count,
  (count(s.id) filter (where s.completed_at is not null))::integer as completed_count
from public.passages p
left join public.sentences s on s.passage_id = p.id
group by p.id;

revoke all on table public.passage_overview from anon, public;
grant select on table public.passage_overview to authenticated;
