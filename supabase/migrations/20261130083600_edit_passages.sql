-- Editing a passage.
--
-- update_passage replaces a passage's title, text and sentences in one transaction.
-- `p_sentences` is a JSON array of {"paragraph": number, "text": string} in reading order, as
-- for create_passage. A sentence whose text is the same as before keeps its progress; a new or
-- changed sentence starts unrebuilt. Runs under the caller's row level security, so only the
-- owner can edit a passage. The share link, if any, stays and shows the new text.

create function public.update_passage(
  p_passage_id uuid,
  p_title text,
  p_content text,
  p_sentences jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- Sentence text -> when it was rebuilt, for the sentences rebuilt before the edit.
  v_completed jsonb;
begin
  if jsonb_typeof(p_sentences) is distinct from 'array'
    or jsonb_array_length(p_sentences) not between 1 and 500 then
    raise exception 'A passage needs between 1 and 500 sentences' using errcode = '22023';
  end if;

  update public.passages
  set title = p_title, content = p_content
  where id = p_passage_id;

  if not found then
    raise exception 'Passage not found' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_object_agg(done.text, done.completed_at), '{}'::jsonb)
  into v_completed
  from (
    select s.text, max(s.completed_at) as completed_at
    from public.sentences s
    where s.passage_id = p_passage_id and s.completed_at is not null
    group by s.text
  ) as done;

  delete from public.sentences where passage_id = p_passage_id;

  insert into public.sentences (passage_id, paragraph, position, text, completed_at)
  select
    p_passage_id,
    (item.value ->> 'paragraph')::integer,
    (item.ordinality - 1)::integer,
    item.value ->> 'text',
    (v_completed ->> (item.value ->> 'text'))::timestamptz
  from jsonb_array_elements(p_sentences) with ordinality as item (value, ordinality);
end;
$$;

revoke execute on function public.update_passage(uuid, text, text, jsonb) from public, anon;
grant execute on function public.update_passage(uuid, text, text, jsonb) to authenticated;
