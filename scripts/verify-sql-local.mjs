// 실행 전 SQL을 운영과 분리된 시험용 PostgreSQL(PGlite, 이 컴퓨터의 메모리 안)에서 검증한다(17차 검토).
//
//   npm install --no-save --save-exact @electric-sql/pglite@0.5.16   (임시 개발용. package.json 에 남기지 않는다)
//   node scripts/verify-sql-local.mjs
//
// 순서: Supabase 의 역할·스키마를 시험용 최소 모형으로 만든다 → 이미 적용된 마이그레이션 3개를 차례로 적용한다 →
// 예전 판의 게시물(숲의 발견·사진 우체통·책갈피·자물쇠, 신고)을 넣고 그대로 찍어 둔다 → 새 SQL 을 적용한다 → 다시 적용한다 →
// 기존 줄이 한 글자도 바뀌지 않았는지 견준다 → 의견의 보관·확인 시각·비공개 규칙을 하나씩 시험한다.
// 만료 정리의 대상은 서버의 실제 조건(src/server/retention.ts 의 cleanupFilter)을 SQL 로 풀어 데이터베이스에 그대로 묻는다.
// 운영 데이터베이스에는 접속하지 않는다. 결과는 "통과/실패" 목록, 하나라도 실패하면 종료 코드 1.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { cleanupFilter, KEEP_DAYS } from "../src/server/retention.ts";

const MIGRATIONS = [
  "supabase/migrations/20261128030539_sanneomeosan_shared_content_foundation.sql",
  "supabase/migrations/20261128031458_sanneomeosan_seven_day_media_retention.sql",
  "supabase/migrations/20261128073704_sanneomeosan_server_only_post_reads.sql",
];
const NEW_SQL = "supabase/migrations/20261130120000_sanneomeosan_forest_no_category_and_feedback.sql";
const HOUR = 3600_000;
const DAY = 24 * HOUR;

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "통과" : "실패"}  ${name}${detail ? `  (${detail})` : ""}`);
}
async function fails(db, sql, params = []) {
  try {
    await db.query(sql, params);
    return null;
  } catch (error) {
    return error;
  }
}

/** 서버의 만료 정리 조건(PostgREST 의 or 필터)을 SQL 로 푼다. 서버가 쓰는 연산자(lt, eq, neq, is.null)만 다룬다. */
function filterToSql(filter, params) {
  const split = (text) => {
    const parts = [];
    let depth = 0;
    let cur = "";
    for (const ch of text) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) {
        parts.push(cur);
        cur = "";
      } else cur += ch;
    }
    parts.push(cur);
    return parts;
  };
  const atom = (a) => {
    const [col, op, ...rest] = a.split(".");
    if (!/^[a-z_]+$/.test(col)) throw new Error(`모르는 열: ${a}`);
    const raw = rest.join(".").replace(/^"|"$/g, "");
    if (op === "is" && raw === "null") return `${col} is null`;
    params.push(raw);
    const p = `$${params.length}`;
    if (op === "eq") return `${col} = ${p}`;
    if (op === "neq") return `${col} <> ${p}`;
    if (op === "lt") return `${col} < ${p}::timestamptz`;
    throw new Error(`모르는 조건: ${a}`);
  };
  return split(filter)
    .map((part) => (part.startsWith("and(") ? `(${split(part.slice(4, -1)).map(atom).join(" and ")})` : `(${atom(part)})`))
    .join(" or ");
}

/** 기준 시각 asOf(밀리초)에 만료 정리가 이 줄을 고르는지. 서버와 같은 조건을 데이터베이스에 그대로 묻는다. */
async function cleanupPicks(db, id, asOf) {
  const params = [];
  const where = filterToSql(cleanupFilter(new Date(asOf).toISOString(), new Date(asOf - KEEP_DAYS * DAY).toISOString(), new Date(Date.now() - HOUR).toISOString()), params);
  params.push(id);
  const res = await db.query(`select id from public.travel_posts where (${where}) and id = $${params.length}`, params);
  return res.rows.length === 1;
}

const db = new PGlite();

// ---------- Supabase 의 역할과 스키마(시험용 최소 모형) ----------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create schema realtime;
  create table realtime.messages (id bigserial primary key, topic text, extension text);
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
`);

// ---------- 1) 이미 적용된 마이그레이션 3개 → 예전 판의 게시물 → 새 SQL 차례로 ----------
let applied = true;
for (const file of MIGRATIONS) {
  try {
    await db.exec(readFileSync(file, "utf8"));
  } catch (error) {
    applied = false;
    console.log(`  ${file}: ${error.message}`);
  }
}
check("이미 적용된 마이그레이션 3개를 차례로 적용한다", applied);

const U1 = "00000000-0000-4000-8000-000000000001";
const U2 = "00000000-0000-4000-8000-000000000002";
const ID = {
  forestPhoto: "10000000-0000-4000-8000-000000000001",
  forestSound: "10000000-0000-4000-8000-000000000002",
  forestHidden: "10000000-0000-4000-8000-000000000003",
  postcard: "10000000-0000-4000-8000-000000000004",
  bookmark: "10000000-0000-4000-8000-000000000005",
  lockApproved: "10000000-0000-4000-8000-000000000006",
  lockPending: "10000000-0000-4000-8000-000000000007",
  lockHidden: "10000000-0000-4000-8000-000000000008",
};
await db.exec(`
  insert into auth.users(id) values ('${U1}'), ('${U2}');
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, category, visited_on, area, photo_path, thumbnail_path, consent_at)
    values ('${ID.forestPhoto}', '${U1}', 'forest', 'approved', '숲여행자', '오목눈이를 봤어요', 'bird', '2026-11-27', '북측순환로', '${ID.forestPhoto}/photo.jpg', '${ID.forestPhoto}/thumb.jpg', now());
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, category, visited_on, area, audio_path, audio_seconds, consent_at)
    values ('${ID.forestSound}', '${U1}', 'forest', 'pending', '소리여행자', '바람 소리', 'nature_sound', '2026-11-26', '그 밖의 남산', '${ID.forestSound}/audio.wav', 2.5, now());
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, category, visited_on, area, photo_path, thumbnail_path, consent_at, reviewed_at)
    values ('${ID.forestHidden}', '${U2}', 'forest', 'hidden', '숲여행자둘', '', 'animal', '2026-11-25', '남측순환로', '${ID.forestHidden}/photo.jpg', '${ID.forestHidden}/thumb.jpg', now(), now());
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, visited_on, photo_path, thumbnail_path, consent_at)
    values ('${ID.postcard}', '${U2}', 'postcard', 'approved', '엽서여행자', '케이블카에서', '2026-11-24', '${ID.postcard}/photo.jpg', '${ID.postcard}/thumb.jpg', now());
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, book_title, book_author, quote, consent_at)
    values ('${ID.bookmark}', '${U1}', 'bookmark', 'approved', '책여행자', '', '점검용 책', '점검용 저자', '한 줄의 문장', now());
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, lock_color, consent_at)
    values ('${ID.lockApproved}', '${U1}', 'lock', 'approved', '자물쇠하나', '다음에도 같이 오자', '#E8604F', now()),
           ('${ID.lockPending}', '${U2}', 'lock', 'pending', '자물쇠둘', '검수 대기', '#5B9BE0', now());
  insert into public.travel_posts (id, author_id, kind, status, nickname, body, lock_color, consent_at, reviewed_at)
    values ('${ID.lockHidden}', '${U2}', 'lock', 'hidden', '자물쇠셋', '공개 멈춤', '#F2C94C', now(), now());
  insert into public.travel_reports (post_id, reporter_id, reason) values ('${ID.lockApproved}', '${U2}', '점검용 신고');
`);
const snapshot = async () => {
  const posts = await db.query("select * from public.travel_posts order by id");
  const reports = await db.query("select * from public.travel_reports order by id");
  const buckets = await db.query("select * from storage.buckets order by id");
  return JSON.stringify({ posts: posts.rows, reports: reports.rows, buckets: buckets.rows });
};
const before = await snapshot();

let first = null;
try {
  await db.exec(readFileSync(NEW_SQL, "utf8"));
} catch (error) {
  first = error;
}
check("이어서 새 SQL 을 적용한다", first === null, first?.message ?? "");
const afterFirst = await snapshot();
check("기존 게시물·사진 경로·분류값·자물쇠·신고·저장소 설정이 한 글자도 바뀌지 않는다(새 SQL 적용 뒤)", afterFirst === before);

const constraints = async () =>
  (await db.query("select conname, pg_get_constraintdef(oid) as def from pg_constraint where conrelid = 'public.travel_posts'::regclass and contype = 'c' order by conname")).rows;
const c1 = await constraints();
let second = null;
try {
  await db.exec(readFileSync(NEW_SQL, "utf8"));
} catch (error) {
  second = error;
}
check("새 SQL 을 한 번 더 실행해도 오류 없이 같은 결과다", second === null && JSON.stringify(await constraints()) === JSON.stringify(c1), second?.message ?? "");
check("다시 실행한 뒤에도 기존 게시물이 그대로다", (await snapshot()) === before);
const names = c1.map((c) => c.conname);
check(
  "새 조건 네 개가 있고, 예전의 종류 목록·필수 항목 조건은 없다",
  ["travel_posts_kind_check_v2", "travel_posts_ready_check_v2", "travel_posts_feedback_private_check", "travel_posts_feedback_review_check"].every((n) => names.includes(n)) &&
    !c1.some((c) => !c.conname.endsWith("_v2") && /kind = ANY/.test(c.def) && /'bookmark'/.test(c.def) && !/status|photo_path/.test(c.def)) &&
    !c1.some((c) => /category IS NOT NULL/.test(c.def)),
  names.join(", "),
);
const policies = (await db.query("select policyname, permissive, roles::text as roles, cmd from pg_policies where tablename = 'travel_posts'")).rows;
check(
  "여행자 계정(anon·authenticated)에 의견을 막는 제한 정책이 하나 있다",
  policies.length === 1 && policies[0].policyname === "travel_posts_feedback_private" && policies[0].permissive === "RESTRICTIVE" && /anon/.test(policies[0].roles) && /authenticated/.test(policies[0].roles) && policies[0].cmd === "ALL",
  JSON.stringify(policies),
);

// ---------- 2) 기존 종류의 동작이 그대로인지 ----------
await db.query("update public.travel_posts set status = 'hidden', reviewed_at = now() where id = $1", [ID.forestPhoto]);
const forestNow = (await db.query("select created_at, expires_at, reviewed_at from public.travel_posts where id = $1", [ID.forestPhoto])).rows[0];
check("숲의 발견의 만료 시각은 예전처럼 건넨 때부터 168시간(검수 상태를 바꿔도)", forestNow.expires_at - forestNow.created_at === 168 * HOUR && forestNow.reviewed_at !== null);
const lockNow = (await db.query("select expires_at from public.travel_posts where id = $1", [ID.lockApproved])).rows[0];
check("책갈피·자물쇠의 만료 시각은 예전처럼 비어 있다(서버가 건넨 때부터 7일로 셈)", lockNow.expires_at === null);
const plainForest = await fails(db, "insert into public.travel_posts (id, author_id, kind, status, nickname, body, visited_on, photo_path, thumbnail_path, consent_at) values ('20000000-0000-4000-8000-000000000001', $1, 'forest', 'pending', '새숲', '', current_date, '20000000-0000-4000-8000-000000000001/photo.jpg', '20000000-0000-4000-8000-000000000001/thumb.jpg', now())", [U1]);
check("새 숲의 발견은 분류·장소 없이 저장된다", !plainForest, plainForest?.message ?? "");
check("사진도 소리도 없는 숲의 발견은 여전히 받지 않는다", !!(await fails(db, "insert into public.travel_posts (author_id, kind, status, nickname, visited_on, consent_at) values ($1, 'forest', 'pending', '빈숲', current_date, now())", [U1])));

// ---------- 3) 의견: 확인 전 ----------
const FB = "30000000-0000-4000-8000-000000000001";
await db.query("insert into public.travel_posts (id, author_id, kind, status, nickname, body, area, consent_at, reviewed_at) values ($1, $2, 'feedback', 'draft', '의견여행자', '[서비스 의견] 점검', '남산둘레길', now(), '2000-01-01')", [FB, U1]);
await db.query("update public.travel_posts set status = 'pending' where id = $1", [FB]);
let fb = (await db.query("select * from public.travel_posts where id = $1", [FB])).rows[0];
check("확인 전 의견: 확인 시각은 비어 있다(넣어 보내도 데이터베이스가 비운다)", fb.reviewed_at === null);
check("확인 전 의견: 만료 시각은 보낸 때부터 2160시간(90일)", fb.expires_at - fb.created_at === 2160 * HOUR);
await db.query("update public.travel_posts set reviewed_at = now() where id = $1", [FB]);
check("확인 전에는 확인 시각을 적을 수 없다", (await db.query("select reviewed_at from public.travel_posts where id = $1", [FB])).rows[0].reviewed_at === null);
check("확인 전 의견은 보낸 지 89일에는 만료 정리 대상이 아니다", !(await cleanupPicks(db, FB, fb.created_at.getTime() + 89 * DAY)));
check("확인 전 의견은 보낸 지 91일에는 만료 정리 대상이다", await cleanupPicks(db, FB, fb.created_at.getTime() + 91 * DAY));
check("확인 전 의견은 데이터베이스가 승인(공개)을 막는다", !!(await fails(db, "update public.travel_posts set status = 'approved' where id = $1", [FB])));
check("확인 시각 없이 '확인함'으로 넣을 수 없다", !!(await fails(db, "insert into public.travel_posts (author_id, kind, status, nickname, body, consent_at) values ($1, 'feedback', 'hidden', '가짜', '[서비스 의견] x', now())", [U1])));

// ---------- 4) 의견: 확인 완료 ----------
const asked = Date.now();
await db.query("update public.travel_posts set status = 'hidden', reviewed_at = '2000-01-01T00:00:00Z' where id = $1", [FB]);
fb = (await db.query("select * from public.travel_posts where id = $1", [FB])).rows[0];
check("확인 시각은 보낸 값(2000년)이 아니라 데이터베이스의 now() 로 적힌다", fb.reviewed_at !== null && Math.abs(fb.reviewed_at.getTime() - asked) < 60_000, `확인 ${fb.reviewed_at?.toISOString()}`);
check("확인한 의견의 만료 시각은 확인한 때부터 168시간", fb.expires_at - fb.reviewed_at === 168 * HOUR);
check("확인한 지 167시간에는 만료 정리 대상이 아니다", !(await cleanupPicks(db, FB, fb.reviewed_at.getTime() + 167 * HOUR)));
check("확인한 지 169시간에는 만료 정리 대상이다", await cleanupPicks(db, FB, fb.reviewed_at.getTime() + 169 * HOUR));
const reviewed = fb.reviewed_at.getTime();
await db.query("update public.travel_posts set reviewed_at = '2099-01-01T00:00:00Z' where id = $1", [FB]);
await db.query("update public.travel_posts set status = 'hidden' where id = $1", [FB]);
check("확인 시각은 한 번 적히면 바꿀 수 없다(직접 고쳐도, 다시 확인해도)", (await db.query("select reviewed_at from public.travel_posts where id = $1", [FB])).rows[0].reviewed_at.getTime() === reviewed);
check("확인한 의견을 확인 전으로 되돌릴 수 없다", !!(await fails(db, "update public.travel_posts set status = 'pending' where id = $1", [FB])));
check("확인한 의견도 승인(공개)할 수 없다", !!(await fails(db, "update public.travel_posts set status = 'approved' where id = $1", [FB])));
check("확인한 의견은 지우는 중(deleting)으로는 바꿀 수 있다(서버의 지우기 과정)", !(await fails(db, "update public.travel_posts set status = 'deleting' where id = $1", [FB])));

// 보관 기간(90일)이 지난 확인 전 의견은 확인할 수 없다(시험용으로 트리거를 잠시 끄고 옛날 줄을 만든다).
const OLD = "30000000-0000-4000-8000-000000000002";
await db.query("insert into public.travel_posts (id, author_id, kind, status, nickname, body, consent_at) values ($1, $2, 'feedback', 'pending', '옛의견', '[서비스 의견] 오래됨', now())", [OLD, U2]);
await db.exec(`alter table public.travel_posts disable trigger travel_posts_expiry;
  update public.travel_posts set created_at = now() - interval '91 days', expires_at = now() - interval '1 day' where id = '${OLD}';
  alter table public.travel_posts enable trigger travel_posts_expiry;`);
check("보관 기간(90일)이 지난 의견은 확인할 수 없다", !!(await fails(db, "update public.travel_posts set status = 'hidden' where id = $1", [OLD])));

// ---------- 5) 여행자 계정은 의견을 읽거나 쓸 수 없다 ----------
await db.exec("set role authenticated");
check("여행자 계정(authenticated)은 표를 직접 읽을 수 없다(지금의 권한)", !!(await fails(db, "select id from public.travel_posts")));
await db.exec("reset role; set role anon");
check("로그인하지 않은 방문자(anon)도 표를 직접 읽을 수 없다", !!(await fails(db, "select id from public.travel_posts")));
await db.exec("reset role");
// 나중에 누가 읽기·쓰기 권한과 "모두 허용" 정책을 열어도 의견만은 막히는지(시험 뒤 되돌린다).
await db.exec("begin");
await db.exec(`grant select, insert, update, delete on public.travel_posts to authenticated;
  create policy test_open_all on public.travel_posts for all to authenticated using (true) with check (true);
  set local role authenticated;`);
const kinds = (await db.query("select distinct kind from public.travel_posts order by kind")).rows.map((r) => r.kind);
check("권한이 다시 열려도 여행자 계정에는 의견이 보이지 않는다(다른 글은 보인다)", !kinds.includes("feedback") && kinds.includes("lock"), kinds.join(", "));
const sneak = await fails(db, "insert into public.travel_posts (author_id, kind, status, nickname, body, consent_at) values ($1, 'feedback', 'pending', '몰래', '[서비스 의견] x', now())", [U1]);
check("권한이 다시 열려도 여행자 계정은 의견을 쓸 수 없다", !!sneak);
await db.exec("rollback");
check("시험으로 연 권한과 정책은 되돌려졌다", (await db.query("select count(*)::int as n from pg_policies where tablename = 'travel_posts'")).rows[0].n === 1);

await db.close();
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length}건 가운데 ${results.length - failed}건 통과, ${failed}건 실패`);
process.exit(failed ? 1 : 0);
