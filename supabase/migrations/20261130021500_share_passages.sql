-- Sharing a passage by link.
--
-- A passage stays private until its owner creates a link for it. The link carries a random
-- token; whoever holds it can read the passage's title and text and add a copy of it to their
-- own library. Saved words and practice progress are never part of what is shared, and a copy
-- belongs entirely to the person who added it.

alter table public.passages
  add column share_token text unique
  check (share_token is null or share_token ~ '^[0-9a-f]{32}$');

-- ---------------------------------------------------------------------------------------------
-- share_passage: returns the passage's share token, creating one on the first call.
-- Runs under the caller's row level security, so only the owner can share a passage.
-- Sharing stops when the owner sets the column back to null, and a later call makes a new token.
-- ---------------------------------------------------------------------------------------------
create function public.share_passage(p_passage_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_token text;
begin
  update public.passages
  -- A version 4 UUID carries 122 random bits from the server's cryptographic generator.
  set share_token = coalesce(share_token, replace(gen_random_uuid()::text, '-', ''))
  where id = p_passage_id
  returning share_token into v_token;

  if not found then
    raise exception 'Passage not found' using errcode = 'P0002';
  end if;

  return v_token;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- get_shared_passage: the one place where a passage is readable by someone other than its owner.
-- `security definer` lets it look past row level security, so it returns exactly one passage,
-- only for a matching token, and only the title, the text and the sentence split. It returns
-- null for an unknown token. `passage_id` is filled in only when the caller owns the passage.
-- ---------------------------------------------------------------------------------------------
create function public.get_shared_passage(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', p.title,
    'content', p.content,
    'passage_id', case when p.user_id = (select auth.uid()) then p.id end,
    'sentences', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('paragraph', s.paragraph, 'text', s.text)
          order by s.position
        )
        from public.sentences s
        where s.passage_id = p.id
      ),
      '[]'::jsonb
    )
  )
  from public.passages p
  where p.share_token = p_token;
$$;

revoke execute on function public.share_passage(uuid) from public, anon;
grant execute on function public.share_passage(uuid) to authenticated;

-- Visitors who are not signed in can open a shared link, so `anon` may call this one function.
-- It still has no access to any table.
revoke execute on function public.get_shared_passage(text) from public;
grant execute on function public.get_shared_passage(text) to anon, authenticated;
