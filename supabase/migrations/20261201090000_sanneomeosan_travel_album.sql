-- 18차 후속 (2026-12-01) · 나의 여행 사진첩과 사진 우체통의 엽서. 아직 운영에 실행하지 않은 파일이다(기획자 승인 뒤 실행).
--
-- 지시: prompts/18h_followup_integration.md PART 7~9.
--   순간 담기로 찍은 사진(산넘어산 안에서 찍은 캐릭터와 풍경)을 서버의 개인 사진첩에 보관하고(본인만, 한 사람에 10장),
--   게임 속 우체통 앞에서 그중 한 장을 엽서로 넣으면 운영자의 사전 승인 없이 공개한다(신고와 사후 내림, 작성자 삭제).
--
-- [지키는 것]
--   - 기존 표(travel_posts, travel_reports, travel_admins)와 기존 저장소(travel-media)는 한 글자도 건드리지 않는다.
--     예전 사진 우체통(실물 사진, 관리자 승인, 건넨 때부터 7일)의 게시물·파일·만료 규칙·정리 작업은 그대로다.
--   - 표의 줄을 고치거나 지우는 문장(update·delete·truncate)이 없다. 새 표와 새 저장소를 만들 뿐이다.
--   - begin … commit: 모두 적용되거나 하나도 적용되지 않는다. 두 번 실행해도 결과가 같다(if not exists, or replace, on conflict).
--
-- [새로 만드는 것]
--   1) travel_album: 사진첩의 사진 한 장 = 한 줄. 엽서로 넣으면 같은 줄에 메시지·닉네임·넣은 시각이 적힌다.
--      공개 전시와 개인 보관이 같은 파일을 쓴다(사진을 두 번 저장하지 않는다). 사진을 지우면 줄과 함께 전시에서도 사라진다.
--   2) 한 사람에 10장: 데이터베이스가 넣기 전에 센다(travel_album_guard). 같은 사람의 넣기를 잠금으로 줄 세워
--      여러 창·여러 요청이 동시에 와도 10장을 넘지 않는다. 오래된 사진을 저절로 지우지 않는다(가득 차면 넣기를 거절할 뿐).
--      파일을 올리는 중인 줄(올린 시각이 빈 줄)은 10분 동안만 수에 든다. 서버가 올리다 실패하면 그 줄을 바로 지우고,
--      서버가 멈춰 남은 줄은 10분 뒤부터 수에 들지 않으며 다음 넣기나 정리 때 지워진다(파일 없이 칸만 차지하지 않게).
--   3) 시각은 데이터베이스가 적는다: 만든 때, 파일을 올린 때(한 번만), 엽서로 넣은 때, 운영자가 내린 때(한 번 내리면 그대로).
--   4) travel_album_reports: 공개된 엽서의 신고. 운영자가 관리자 화면에서 보고 내린다.
--   5) travel-album 저장소: 비공개. 사진(긴 변 1600px 이하 JPEG)과 작은 그림(480px 이하). 한 파일 1MB 이하.
--      브라우저는 표와 저장소에 직접 닿지 못하고(권한 없음), 서버가 서버 전용 키로만 읽고 쓴다(기존과 같은 방식).
--
-- [공개 기간] 엽서는 넣은 때부터 7일 동안 공개 전시에 보인다(기존 공동 콘텐츠의 7일 규칙). 이것은 서버의 조회 조건으로만 정하고,
--   7일이 지나도 사진첩의 사진은 지우지 않는다(지시 21-5: 오래된 사진을 저절로 지우지 않음). docs/DECISIONS.md 참고.
--
-- 실행 방법(승인 뒤): Supabase 화면 → SQL Editor → 이 파일의 내용을 붙여 넣고 Run. 오류가 없으면 끝이다.

begin;

create table if not exists public.travel_album (
  id uuid primary key default gen_random_uuid(),
  -- 익명 계정을 지우기 전에 사진(파일)부터 지우도록 막아 둔다(기존 표와 같은 restrict). 파일만 남는 일이 없게.
  owner_id uuid not null references auth.users(id) on delete restrict,
  space text not null check (space in ('dullegil','library','cablecar','summit','beyond')),
  place text not null check (char_length(btrim(place)) between 1 and 40),
  season text not null check (season in ('spring','summer','autumn','winter')),
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  photo_path text,
  thumbnail_path text,
  posted_at timestamptz,
  message text check (message is null or char_length(btrim(message)) between 1 and 40),
  nickname text check (nickname is null or char_length(btrim(nickname)) between 1 and 32),
  hidden_at timestamptz,
  -- 파일 경로에 주인의 번호를 넣지 않는다. 공개 전시에 내어 주는 짧은 주소에 경로가 드러나므로, 사진 번호만 쓴다.
  constraint travel_album_photo_path check (photo_path is null or photo_path = id::text || '/photo.jpg'),
  constraint travel_album_thumb_path check (thumbnail_path is null or thumbnail_path = id::text || '/thumb.jpg'),
  constraint travel_album_uploaded check ((uploaded_at is null) = (photo_path is null) and (photo_path is null) = (thumbnail_path is null)),
  constraint travel_album_postcard check ((posted_at is null) = (message is null) and (posted_at is null) = (nickname is null)),
  constraint travel_album_post_after_upload check (posted_at is null or uploaded_at is not null)
);

create index if not exists travel_album_owner_idx on public.travel_album(owner_id, created_at desc);
create index if not exists travel_album_public_idx on public.travel_album(posted_at desc) where posted_at is not null and hidden_at is null;

create or replace function public.travel_album_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  kept integer;
begin
  if TG_OP = 'INSERT' then
    -- 같은 사람의 넣기를 차례로 줄 세운다. 잠금은 이 넣기가 끝날 때(commit) 풀리고, 다음 넣기는 앞의 줄을 본 뒤에 센다.
    perform pg_advisory_xact_lock(hashtextextended('travel_album:' || new.owner_id::text, 0));
    select count(*) into kept
    from public.travel_album
    where owner_id = new.owner_id
      and (uploaded_at is not null or created_at > now() - interval '10 minutes');
    if kept >= 10 then
      raise exception 'travel_album_full' using errcode = 'P0001';
    end if;
    -- 처음 넣을 때는 사진 칸만 만든다. 파일·엽서·내림은 서버가 차례로 채운다(보낸 값은 쓰지 않는다).
    new.created_at := now();
    new.uploaded_at := null;
    new.photo_path := null;
    new.thumbnail_path := null;
    new.posted_at := null;
    new.message := null;
    new.nickname := null;
    new.hidden_at := null;
    return new;
  end if;

  if new.owner_id <> old.owner_id then raise exception 'Album owner cannot change'; end if;
  new.created_at := old.created_at;
  new.space := old.space;
  new.place := old.place;
  new.season := old.season;

  -- 파일을 올린 시각은 한 번만 적는다. 한 번 올린 사진의 경로는 바뀌지 않는다.
  if old.uploaded_at is not null then
    new.uploaded_at := old.uploaded_at;
    new.photo_path := old.photo_path;
    new.thumbnail_path := old.thumbnail_path;
  elsif new.photo_path is not null then
    new.uploaded_at := now();
  else
    new.uploaded_at := null;
  end if;

  -- 엽서로 넣은 시각은 데이터베이스가 적는다. 서버가 넣은 시각을 바꾸려 하면(다시 넣기) 지금 시각으로 다시 적는다.
  if new.posted_at is not null and (old.posted_at is null or new.posted_at is distinct from old.posted_at) then
    -- 운영자가 내린 엽서는 다시 공개할 수 없다(작성자가 공개를 취소했다가 다시 넣는 것도 막는다).
    if old.hidden_at is not null then raise exception 'travel_album_hidden' using errcode = 'P0001'; end if;
    new.posted_at := now();
  end if;

  -- 운영자가 내린 엽서는 내린 시각을 지울 수 없다(다시 공개되지 않는다). 처음 내릴 때의 시각도 데이터베이스가 적는다.
  if old.hidden_at is not null then
    new.hidden_at := old.hidden_at;
  elsif new.hidden_at is not null then
    new.hidden_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.travel_album_guard() from public, anon, authenticated;
drop trigger if exists travel_album_guard on public.travel_album;
create trigger travel_album_guard before insert or update on public.travel_album for each row execute function public.travel_album_guard();

alter table public.travel_album enable row level security;
revoke all on public.travel_album from public, anon, authenticated;
grant all on public.travel_album to service_role;

create table if not exists public.travel_album_reports (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.travel_album(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (album_id, reporter_id)
);
create index if not exists travel_album_reports_review_idx on public.travel_album_reports(created_at) where resolved_at is null;
alter table public.travel_album_reports enable row level security;
revoke all on public.travel_album_reports from public, anon, authenticated;
grant all on public.travel_album_reports to service_role;

-- 비공개 저장소. 브라우저의 올리기·읽기 정책은 두지 않는다(서버만 서명한 짧은 주소를 내어 준다).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('travel-album', 'travel-album', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

commit;
