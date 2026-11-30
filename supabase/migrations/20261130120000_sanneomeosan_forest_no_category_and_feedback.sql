-- 17차 (2026-11-30) · 기획자 검토 반영 3판. 아직 실행하지 않은 파일이라 같은 파일을 고쳤다.
--
-- 기획자가 승인한 최소 변경 두 가지와, 두 번의 검토에서 요청한 의견(feedback)의 보관·비공개 규칙이다.
--
-- [지키는 것]
--   - 이 파일에는 표의 줄(게시물)을 고치거나 지우는 문장이 하나도 없다(update·delete·truncate 없음).
--     기존 게시물, 사진, 분류값, 공개 자물쇠는 그대로다. 스탬프와 개인 자물쇠는 기기에만 있어 데이터베이스와 상관없다.
--   - 새 조건을 붙일 때 데이터베이스는 기존 줄을 검사만 한다(바꾸지 않는다). 기존 줄은 모두 새 조건을 이미 만족한다
--     (분류 조건은 느슨해질 뿐이고, 의견 줄은 아직 하나도 없다).
--   - 숲의 발견·사진 우체통의 만료(건넨 때부터 168시간), 책갈피·자물쇠의 만료(서버가 건넨 때부터 7일로 셈)는 한 글자도 바뀌지 않는다.
--   - begin … commit: 모두 적용되거나, 하나라도 실패하면 아무것도 바뀌지 않는다. 두 번 실행해도 결과가 같다.
--
-- [바뀌는 것]
-- 1) 숲의 발견: 새 글은 분류·장소 없이 저장할 수 있게, 공개 대기 이상의 숲의 발견에 분류와 장소를 요구하던 조건만 뺀다.
--    분류 값의 목록 검사, 사진 또는 소리가 있어야 하는 조건, 날짜 조건은 그대로다.
-- 2) 후암동불주먹에게 건넨 의견(feedback): 공동 콘텐츠 표에 종류 하나를 더한다.
--    (가) 비공개: 데이터베이스가 의견의 승인(approved)을 막는다. 여행자 계정(anon·authenticated)은 의견 줄을 읽거나 쓸 수 없다.
--         지금도 여행자 계정에는 이 표의 권한이 전혀 없다(2026-11-28 server_only_post_reads). 나중에 권한을 다시 주더라도
--         의견만은 막히도록 제한 정책 한 겹을 더한다. 관리자 화면은 관리자임을 확인한 서버가 서버 전용 키로 읽는다.
--    (나) 확인 시각: 관리자가 "확인 완료"하면 상태가 'hidden'(공개하지 않음)이 되고, 확인 시각(reviewed_at)은 데이터베이스의
--         now() 로만 적힌다(서버가 보낸 값은 쓰지 않는다). 확인 전에는 늘 비어 있다. 한 번 적히면 서버도 관리자도 바꿀 수 없고,
--         확인한 의견의 상태는 'hidden'(확인함)이나 'deleting'(지우는 중) 말고는 될 수 없다.
--    (다) 보관: 확인 전 의견은 보낸 때부터 2160시간(90일) 뒤, 확인한 의견은 확인한 때부터 168시간(7일) 뒤가 만료 시각이다.
--         데이터베이스가 매긴다. 확인 전 보관 기간(90일)이 지난 의견은 확인할 수 없다(보관 기간이 다시 늘어나지 않게).
--    (라) 서버의 만료 정리(src/server/retention.ts 의 cleanupFilter, src/server/travel.ts 의 cleanup)는 이 파일과 같은 규칙이다:
--         ① 만료 시각이 지난 줄을 지운다 — 숲의 발견·사진 우체통(건넨 지 7일), 확인 전 의견(보낸 지 90일), 확인한 의견(확인한 지 7일)
--         ② 만료 시각이 빈 줄(책갈피·자물쇠)은 건넨 지 7일이 지나면 지운다 — 의견은 만료 시각이 늘 있어 여기에 들지 않고, 조건에서도 뺐다
--         ③ 지우다 멈춘 줄, 한 시간 넘게 남은 올리다 만 줄을 지운다
--
-- 실행 방법: Supabase 화면 → SQL Editor → 이 파일의 내용을 붙여 넣고 Run. 결과에 오류가 없으면 끝이다.

begin;

-- ---------------------------------------------------------------------------
-- (1) 이름 없이 만든 두 검사 조건(종류 목록, 공개 대기 이상의 필수 항목)을 정의로 찾아 지운다.
--     각각 정확히 하나를 찾지 못하면(이미 적용된 경우는 빼고) 멈추고 아무것도 바꾸지 않는다.
-- ---------------------------------------------------------------------------
do $$
declare
  kind_checks text[];
  ready_checks text[];
  mine constant text[] := array['travel_posts_kind_check_v2', 'travel_posts_ready_check_v2', 'travel_posts_feedback_private_check', 'travel_posts_feedback_review_check'];
  c text;
begin
  -- 종류 목록 검사: CHECK ((kind = ANY (ARRAY['forest'::text, 'bookmark'::text, 'lock'::text, 'postcard'::text])))
  select coalesce(array_agg(conname), '{}') into kind_checks
  from pg_constraint
  where conrelid = 'public.travel_posts'::regclass and contype = 'c'
    and conname <> all (mine)
    and pg_get_constraintdef(oid) like '%kind = ANY%'
    and pg_get_constraintdef(oid) like '%''bookmark''%'
    and pg_get_constraintdef(oid) like '%''postcard''%'
    and pg_get_constraintdef(oid) not like '%status%'
    and pg_get_constraintdef(oid) not like '%photo_path%';

  -- 공개 대기 이상의 필수 항목: 숲의 발견에 category IS NOT NULL 을 요구하는 조건(이 조건에만 있다)
  select coalesce(array_agg(conname), '{}') into ready_checks
  from pg_constraint
  where conrelid = 'public.travel_posts'::regclass and contype = 'c'
    and conname <> all (mine)
    and pg_get_constraintdef(oid) like '%category IS NOT NULL%';

  if coalesce(array_length(kind_checks, 1), 0) > 1
     or (coalesce(array_length(kind_checks, 1), 0) = 0
         and not exists (select 1 from pg_constraint where conrelid = 'public.travel_posts'::regclass and conname = 'travel_posts_kind_check_v2')) then
    raise exception '종류 검사 조건을 정확히 하나 찾지 못해 멈춘다: %', kind_checks;
  end if;
  if coalesce(array_length(ready_checks, 1), 0) > 1
     or (coalesce(array_length(ready_checks, 1), 0) = 0
         and not exists (select 1 from pg_constraint where conrelid = 'public.travel_posts'::regclass and conname = 'travel_posts_ready_check_v2')) then
    raise exception '필수 항목 조건을 정확히 하나 찾지 못해 멈춘다: %', ready_checks;
  end if;

  foreach c in array kind_checks || ready_checks loop
    execute format('alter table public.travel_posts drop constraint %I', c);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- (2) 새 조건. 이름을 붙여 두어 나중에 찾기 쉽다.
-- ---------------------------------------------------------------------------
alter table public.travel_posts drop constraint if exists travel_posts_kind_check_v2;
alter table public.travel_posts add constraint travel_posts_kind_check_v2
  check (kind in ('forest','bookmark','lock','postcard','feedback'));

-- 예전 조건에서 숲의 발견의 "category is not null"과 "area 가 비어 있지 않음"만 빼고, 의견 줄을 더했다. 나머지는 글자 그대로다.
alter table public.travel_posts drop constraint if exists travel_posts_ready_check_v2;
alter table public.travel_posts add constraint travel_posts_ready_check_v2
  check (status in ('draft','deleting') or (
    (kind = 'forest' and visited_on is not null and (photo_path is not null or audio_path is not null)) or
    (kind = 'postcard' and visited_on is not null and photo_path is not null) or
    (kind = 'bookmark' and nullif(btrim(book_title),'') is not null and nullif(btrim(book_author),'') is not null and nullif(btrim(quote),'') is not null) or
    (kind = 'lock' and lock_color is not null and nullif(btrim(body),'') is not null) or
    (kind = 'feedback' and nullif(btrim(body),'') is not null)
  ));

-- 의견은 공개(승인)될 수 없다. 서버의 코드와 별개로 데이터베이스가 직접 막는다.
alter table public.travel_posts drop constraint if exists travel_posts_feedback_private_check;
alter table public.travel_posts add constraint travel_posts_feedback_private_check
  check (kind <> 'feedback' or status <> 'approved');

-- 의견의 "확인함(hidden)"과 확인 시각은 늘 함께 있다(확인 시각 없이 확인함이 되거나, 확인 전에 시각이 적히는 일이 없다).
alter table public.travel_posts drop constraint if exists travel_posts_feedback_review_check;
alter table public.travel_posts add constraint travel_posts_feedback_review_check
  check (kind <> 'feedback' or status = 'deleting' or (status = 'hidden') = (reviewed_at is not null));

-- ---------------------------------------------------------------------------
-- (3) 여행자 계정(anon·authenticated)은 의견 줄을 읽기·쓰기·고치기·지우기 모두 할 수 없다(제한 정책).
--     지금은 이 표에 여행자 계정의 권한과 허용 정책이 없어 이 정책이 없어도 막혀 있다. 권한이 다시 생겨도 의견은 막히게 하는 한 겹이다.
--     서버 전용 키(service_role)는 정책을 거치지 않으므로, 관리자임을 확인한 서버만 의견을 읽는다.
-- ---------------------------------------------------------------------------
drop policy if exists travel_posts_feedback_private on public.travel_posts;
create policy travel_posts_feedback_private on public.travel_posts
  as restrictive for all to anon, authenticated
  using (kind <> 'feedback')
  with check (kind <> 'feedback');

-- ---------------------------------------------------------------------------
-- (4) 만료 시각을 매기는 함수. 2026-11-28 seven_day_media_retention 의 함수에 의견의 부분만 더했다.
--     의견이 아닌 줄은 확인 시각과 상태를 건드리지 않고, 만료 계산(숲의 발견·사진 우체통 168시간, 그 밖은 비움)도 예전 그대로다.
-- ---------------------------------------------------------------------------
create or replace function public.travel_posts_set_expiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
    if new.kind <> old.kind then raise exception 'Post kind cannot change'; end if;
    if new.author_id <> old.author_id then raise exception 'Post author cannot change'; end if;
  end if;

  if new.kind = 'feedback' then
    if TG_OP = 'UPDATE' and old.reviewed_at is not null then
      -- 이미 확인한 의견: 확인 시각은 그대로(서버도 관리자도 바꿀 수 없다). 상태는 확인함(hidden)이나 지우는 중(deleting)만.
      new.reviewed_at := old.reviewed_at;
      if new.status not in ('hidden', 'deleting') then
        raise exception 'Confirmed feedback cannot change status to %', new.status;
      end if;
    elsif TG_OP = 'UPDATE' and new.status = 'hidden' then
      -- 처음 확인 완료: 확인 시각은 데이터베이스의 now() 로만 적는다. 확인 전 보관 기간(90일)이 지난 의견은 확인할 수 없다.
      if old.expires_at is not null and old.expires_at <= now() then
        raise exception 'Feedback past its 90-day retention cannot be confirmed';
      end if;
      new.reviewed_at := now();
    else
      -- 확인 전: 확인 시각은 늘 비어 있다(서버가 값을 보내도 쓰지 않는다).
      new.reviewed_at := null;
    end if;
  end if;

  new.expires_at := case
    when new.kind in ('forest','postcard') then new.created_at + interval '168 hours'
    -- 의견: 확인한 것은 확인한 때부터 168시간(7일), 확인 전인 것은 보낸 때부터 2160시간(90일).
    when new.kind = 'feedback' and new.reviewed_at is not null then new.reviewed_at + interval '168 hours'
    when new.kind = 'feedback' then new.created_at + interval '2160 hours'
    else null
  end;
  return new;
end;
$$;
revoke all on function public.travel_posts_set_expiry() from public, anon, authenticated;

commit;
