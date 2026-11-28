-- Shared content foundation. Client writes are intentionally denied until validated server routes exist.
create table public.travel_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete restrict,
  kind text not null check (kind in ('forest','bookmark','lock','postcard')),
  status text not null default 'draft' check (status in ('draft','pending','approved','hidden','deleting')),
  nickname text not null check (char_length(btrim(nickname)) between 1 and 32),
  body text not null default '' check (char_length(body) <= 500),
  category text check (category is null or category in ('bird','animal','flower','tree','insect','nature_sound','other')),
  visited_on date,
  area text check (area is null or char_length(area) <= 100),
  book_title text check (book_title is null or char_length(book_title) between 1 and 150),
  book_author text check (book_author is null or char_length(book_author) between 1 and 100),
  quote text check (quote is null or char_length(quote) between 1 and 200),
  lock_color text check (lock_color is null or lock_color ~ '^#[0-9A-Fa-f]{6}$'),
  photo_path text,
  thumbnail_path text,
  audio_path text,
  audio_seconds numeric(5,2) check (audio_seconds is null or audio_seconds > 0 and audio_seconds <= 30),
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  reviewed_at timestamptz,
  delete_requested_at timestamptz,
  cleanup_attempts integer not null default 0 check (cleanup_attempts >= 0),
  last_cleanup_at timestamptz,
  check (photo_path is null or photo_path = id::text || '/photo.jpg'),
  check (thumbnail_path is null or thumbnail_path = id::text || '/thumb.jpg'),
  check (audio_path is null or audio_path in (id::text || '/audio.webm',id::text || '/audio.m4a',id::text || '/audio.mp4',id::text || '/audio.ogg',id::text || '/audio.mp3',id::text || '/audio.wav',id::text || '/audio.aac')),
  check (kind in ('forest','postcard') or (photo_path is null and thumbnail_path is null)),
  check (kind = 'forest' or (audio_path is null and audio_seconds is null)),
  check (kind = 'bookmark' or (book_title is null and book_author is null and quote is null)),
  check (kind = 'lock' or lock_color is null),
  check (status in ('draft','deleting') or (
    (kind = 'forest' and category is not null and visited_on is not null and nullif(btrim(area),'') is not null and (photo_path is not null or audio_path is not null)) or
    (kind = 'postcard' and visited_on is not null and photo_path is not null) or
    (kind = 'bookmark' and nullif(btrim(book_title),'') is not null and nullif(btrim(book_author),'') is not null and nullif(btrim(quote),'') is not null) or
    (kind = 'lock' and lock_color is not null and nullif(btrim(body),'') is not null)
  )),
  check (status in ('draft','deleting') or ((photo_path is null) = (thumbnail_path is null) and (audio_path is null) = (audio_seconds is null)))
);
create function public.travel_posts_set_expiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
    if new.kind <> old.kind then raise exception 'Post kind cannot change'; end if;
    if new.author_id <> old.author_id then raise exception 'Post author cannot change'; end if;
  end if;
  new.expires_at := case when new.kind in ('forest','postcard') then new.created_at + interval '720 hours' else null end;
  return new;
end;
$$;
revoke all on function public.travel_posts_set_expiry() from public, anon, authenticated;
create trigger travel_posts_expiry before insert or update on public.travel_posts for each row execute function public.travel_posts_set_expiry();
create index travel_posts_feed_idx on public.travel_posts(kind, created_at desc) where status='approved';
create index travel_posts_owner_idx on public.travel_posts(author_id,created_at desc);
create index travel_posts_review_idx on public.travel_posts(status,created_at);
create index travel_posts_expiry_idx on public.travel_posts(expires_at) where expires_at is not null;
alter table public.travel_posts enable row level security;
revoke all on public.travel_posts from public, anon, authenticated;
grant select on public.travel_posts to authenticated;
grant all on public.travel_posts to service_role;
create policy travel_posts_read on public.travel_posts for select to authenticated
using (status <> 'deleting' and (expires_at is null or expires_at > now()) and (author_id = (select auth.uid()) or status = 'approved'));

create table public.travel_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.travel_posts(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique(post_id,reporter_id)
);
alter table public.travel_reports enable row level security;
revoke all on public.travel_reports from public, anon, authenticated;
grant all on public.travel_reports to service_role;
create index travel_reports_review_idx on public.travel_reports(created_at) where resolved_at is null;

create table public.travel_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.travel_admins enable row level security;
revoke all on public.travel_admins from public, anon, authenticated;
grant all on public.travel_admins to service_role;

-- Private storage. No client upload/read policies: only validated server routes may issue signed URLs or write.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('travel-media','travel-media',false,5242880,array['image/jpeg','audio/webm','audio/mp4','audio/m4a','audio/x-m4a','audio/ogg','audio/mpeg','audio/wav','audio/x-wav','audio/aac']);

-- Four actual game spaces only. Clients must use private channels.
create policy travel_room_read on realtime.messages for select to authenticated
using ((select auth.uid()) is not null and (select realtime.topic()) in ('sanneomeosan:dullegil','sanneomeosan:library','sanneomeosan:summit','sanneomeosan:cablecar') and extension in ('broadcast','presence'));
create policy travel_room_write on realtime.messages for insert to authenticated
with check ((select auth.uid()) is not null and (select realtime.topic()) in ('sanneomeosan:dullegil','sanneomeosan:library','sanneomeosan:summit','sanneomeosan:cablecar') and extension in ('broadcast','presence'));
