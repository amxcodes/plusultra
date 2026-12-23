begin;

create table public.title_comments (
  id uuid primary key default gen_random_uuid(),
  tmdb_id bigint not null check (tmdb_id > 0),
  media_type text not null check (media_type in ('movie', 'tv')),
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index title_comments_thread_idx
  on public.title_comments (media_type, tmdb_id, created_at desc, id desc);
create index title_comments_author_idx on public.title_comments (author_id);

create table public.title_comment_votes (
  comment_id uuid not null references public.title_comments(id) on delete cascade,
  voter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  primary key (comment_id, voter_id)
);
create index title_comment_votes_voter_idx on public.title_comment_votes (voter_id);

alter table public.title_comments enable row level security;
alter table public.title_comment_votes enable row level security;
revoke all on public.title_comments, public.title_comment_votes from public, anon, authenticated;
grant select, delete on public.title_comments to authenticated;
grant insert (tmdb_id, media_type, body) on public.title_comments to authenticated;
grant select, delete on public.title_comment_votes to authenticated;
grant insert (comment_id, voter_id, vote) on public.title_comment_votes to authenticated;
grant update (vote, comment_id, voter_id) on public.title_comment_votes to authenticated;

create policy title_comments_read on public.title_comments for select to authenticated using (true);
create policy title_comments_post on public.title_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and not coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy title_comments_remove on public.title_comments for delete to authenticated
  using (author_id = (select auth.uid()));
create policy title_comment_votes_read_own on public.title_comment_votes for select to authenticated
  using (voter_id = (select auth.uid()));
create policy title_comment_votes_insert_own on public.title_comment_votes for insert to authenticated
  with check (voter_id = (select auth.uid()) and not coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy title_comment_votes_update_own on public.title_comment_votes for update to authenticated
  using (voter_id = (select auth.uid()))
  with check (voter_id = (select auth.uid()) and not coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy title_comment_votes_delete_own on public.title_comment_votes for delete to authenticated
  using (voter_id = (select auth.uid()));

-- Return totals and the caller's own vote without exposing voting identities.
create function public.get_title_comment_totals(comment_ids uuid[])
returns table (comment_id uuid, likes integer, dislikes integer, my_vote smallint)
language sql stable security definer set search_path = ''
as $$
  select v.comment_id, (count(*) filter (where v.vote = 1))::int,
    (count(*) filter (where v.vote = -1))::int,
    max(v.vote) filter (where v.voter_id = auth.uid())
  from public.title_comment_votes v
  where auth.uid() is not null and v.comment_id = any(comment_ids[1:50])
  group by v.comment_id;
$$;
revoke all on function public.get_title_comment_totals(uuid[]) from public, anon, authenticated;
grant execute on function public.get_title_comment_totals(uuid[]) to authenticated;

commit;
