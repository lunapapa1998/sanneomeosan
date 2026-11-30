-- 17차 (2026-11-30): 기획자가 승인한 최소 변경 두 가지. 기존 행과 값은 지우거나 바꾸지 않는다.
--
-- 1) 숲의 발견: 새 글은 분류와 장소 없이 저장한다(지시 6). 예전 글의 분류·장소 값은 그대로 둔다.
--    예전 조건은 공개 대기 이상의 숲의 발견에 분류(category)와 장소(area)를 꼭 요구했다. 그 요구만 뺀다.
--    분류 값의 목록(category 검사)과 사진 또는 소리가 있어야 하는 조건, 날짜 조건은 그대로다.
-- 2) 후암동불주먹의 "의견 전달하기"(지시 8-4): 공동 콘텐츠 표에 'feedback' 종류를 더한다.
--    본문(의견)이 꼭 있어야 하고, 사진·소리·책·자물쇠 칸은 쓰지 않는다(기존 조건이 그대로 막는다).
--    공개되지 않는다(관리자 화면에서 읽기만 하고 승인하지 않는다. 서버 코드가 승인을 막는다).
--    만료 시각은 비워 두므로, 책갈피·자물쇠와 같이 건넨 때부터 7일 뒤 만료 정리가 지운다(정리 코드는 그대로).
--
-- 이름 없이 만든 검사 조건이라 이름을 정의로 찾아 바꾼다. 여러 번 실행해도 결과가 같다.

do $$
declare
  c record;
begin
  -- 종류 검사: 'feedback' 을 더한다.
  for c in
    select conname from pg_constraint
    where conrelid = 'public.travel_posts'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%' and pg_get_constraintdef(oid) like '%bookmark%'
      and pg_get_constraintdef(oid) like '%postcard%' and pg_get_constraintdef(oid) not like '%status%'
      and pg_get_constraintdef(oid) not like '%photo_path%' and pg_get_constraintdef(oid) not like '%book_title%'
  loop
    execute format('alter table public.travel_posts drop constraint %I', c.conname);
  end loop;
  -- 공개 대기 이상의 글이 갖춰야 할 것(종류별): 숲의 발견에서 분류·장소 요구를 빼고, 의견을 더한다.
  for c in
    select conname from pg_constraint
    where conrelid = 'public.travel_posts'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%category IS NOT NULL%'
  loop
    execute format('alter table public.travel_posts drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.travel_posts drop constraint if exists travel_posts_kind_check_v2;
alter table public.travel_posts add constraint travel_posts_kind_check_v2
  check (kind in ('forest','bookmark','lock','postcard','feedback'));

alter table public.travel_posts drop constraint if exists travel_posts_ready_check_v2;
alter table public.travel_posts add constraint travel_posts_ready_check_v2
  check (status in ('draft','deleting') or (
    (kind = 'forest' and visited_on is not null and (photo_path is not null or audio_path is not null)) or
    (kind = 'postcard' and visited_on is not null and photo_path is not null) or
    (kind = 'bookmark' and nullif(btrim(book_title),'') is not null and nullif(btrim(book_author),'') is not null and nullif(btrim(quote),'') is not null) or
    (kind = 'lock' and lock_color is not null and nullif(btrim(body),'') is not null) or
    (kind = 'feedback' and nullif(btrim(body),'') is not null)
  ));
