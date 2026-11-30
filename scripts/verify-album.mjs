// 18차 후속: 나의 여행 사진첩과 사진 우체통의 새 엽서를 실제 서버에서 검증한다(앱 서버 + 시험용 Supabase).
//
//   node scripts/verify-album.mjs --env <시험용 환경 파일> [앱 주소, 기본 http://localhost:3100]
//
// scripts/verify-server.mjs 와 같은 보호 장치를 쓴다: 환경 파일을 꼭 지정하고, 그 안의 Supabase 주소와 앱 주소가
// 모두 이 컴퓨터 안(localhost)이어야 한다. 운영 설정(.env.local)은 읽지 않는다. 검증이 실패하면 아무것도 시작하지 않는다.
// 시험용 익명 여행자와 관리자를 만들어 보관·10장 제한(동시 요청 포함)·삭제·엽서 공개·공개 취소·신고·운영자의 내림·
// 7일 전시·올리다 멈춘 줄의 정리·직접 접근 차단을 확인하고, 끝나면 만든 계정·줄·파일을 모두 지운다.
// 데이터베이스의 시각을 되돌려 보는 검사(7일, 10분)는 Docker 의 시험용 데이터베이스에 psql 로 직접 묻는다
// (--db-container <이름>, 기본 supabase_db_sns-verify). 운영 데이터베이스에는 닿지 않는다.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { envFileArg, requireTestEnv } from "./lib/test-env.mjs";

const argv = process.argv.slice(2);
const envAt = argv.indexOf("--env");
const dbAt = argv.indexOf("--db-container");
const container = dbAt >= 0 ? argv[dbAt + 1] : "supabase_db_sns-verify";
const base = argv.find((a, i) => !a.startsWith("--") && (envAt < 0 || i !== envAt + 1) && (dbAt < 0 || i !== dbAt + 1)) ?? "http://localhost:3100";
// 여기서 통과하지 못하면 바로 끝난다(아래의 어떤 코드도 실행되지 않는다).
const target = requireTestEnv({ envFile: envFileArg(argv), appUrl: base, required: ["CRON_SECRET"] });
const url = target.url;
const publishable = target.publishable;
const cron = target.values.CRON_SECRET;
console.log(`시험 대상: 앱 ${new URL(base).host}, Supabase ${new URL(url).host} (둘 다 이 컴퓨터 안)`);

const service = createClient(url, target.secret, { auth: { persistSession: false, autoRefreshToken: false } });
const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "통과" : "실패"}  ${name}${detail ? `  (${detail})` : ""}`);
}

/** 시험용 데이터베이스(Docker 안)에 SQL 한 줄을 묻는다. 트리거를 잠깐 건너뛰어 시각을 되돌릴 때만 쓴다. */
function psql(sql) {
  return execFileSync("docker", ["exec", "-i", container, "psql", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-c", sql], { encoding: "utf8" }).trim();
}

async function anonymous() {
  const client = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  return { client, id: data.user.id, token: data.session.access_token };
}

async function api(path, token, init = {}) {
  const response = await fetch(`${base}${path}`, { ...init, headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const json = (data) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

/** 그림으로 열리는 진짜 JPEG(색 띠). 순간 담기가 만드는 것과 같은 형식이다. */
async function jpeg(width, height, hue = 0) {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      raw[i] = (x * 255) / width;
      raw[i + 1] = (y * 255) / height;
      raw[i + 2] = hue;
    }
  return sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 80 }).toBuffer();
}
const PHOTO = await jpeg(640, 400, 120);
const THUMB = await jpeg(240, 150, 120);

function shot(fields = {}, files = {}) {
  const data = new FormData();
  for (const [k, v] of Object.entries({ space: "cablecar", place: "남산케이블카", season: "winter", ...fields })) data.set(k, v);
  const all = { photo: [PHOTO, "photo.jpg"], thumb: [THUMB, "thumb.jpg"], ...files };
  for (const [k, value] of Object.entries(all)) if (value) data.set(k, new Blob([value[0]], { type: "image/jpeg" }), value[1]);
  return data;
}
const save = (token, fields, files) => api("/api/travel/album", token, { method: "POST", body: shot(fields, files) });
const album = async (token) => (await api("/api/travel/album", token)).body?.photos ?? [];
const publicCards = async (token) => ((await api("/api/travel/posts?kind=postcard", token)).body?.posts ?? []).filter((p) => p.source === "album");
/** 사진첩 저장소 전체의 파일 수(시험용 데이터베이스에는 시험 계정의 것만 있다). 줄 없이 남은 파일이 있는지 본다. */
async function bucketFiles() {
  const top = (await service.storage.from("travel-album").list("", { limit: 1000 })).data ?? [];
  let n = 0;
  for (const f of top) n += ((await service.storage.from("travel-album").list(f.name)).data ?? []).length;
  return n;
}
async function rowsOf(owner) {
  return (await service.from("travel_album").select("id").eq("owner_id", owner)).data?.length ?? -1;
}

const users = [];

try {
  const a = await anonymous();
  const b = await anonymous();
  const c = await anonymous();
  users.push(a.id, b.id, c.id);
  const adminEmail = `verify-album-${randomBytes(5).toString("hex")}@sanneomeosan.invalid`;
  const adminPassword = randomBytes(18).toString("base64url");
  const createdAdmin = await service.auth.admin.createUser({ email: adminEmail, password: adminPassword, email_confirm: true });
  if (createdAdmin.error) throw createdAdmin.error;
  users.push(createdAdmin.data.user.id);
  await service.from("travel_admins").insert({ user_id: createdAdmin.data.user.id });
  const adminToken = (await createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email: adminEmail, password: adminPassword })).data.session.access_token;

  console.log("\n[1] 브라우저는 사진첩의 표와 저장소에 직접 닿지 못한다");
  const direct = await a.client.from("travel_album").insert({ owner_id: a.id, space: "cablecar", place: "직접", season: "winter" });
  check("사진첩 표에 직접 쓰기가 거부된다", !!direct.error, direct.error?.code ?? "오류 없음");
  const directRead = await a.client.from("travel_album").select("*");
  check("사진첩 표를 직접 읽을 수 없다", !!directRead.error || (directRead.data ?? []).length === 0);
  const directFile = await a.client.storage.from("travel-album").upload(`${randomBytes(8).toString("hex")}/photo.jpg`, PHOTO, { contentType: "image/jpeg" });
  check("사진첩 저장소에 직접 올리기가 거부된다", !!directFile.error);
  const directReports = await a.client.from("travel_album_reports").select("*");
  check("엽서 신고 표를 직접 읽을 수 없다", !!directReports.error || (directReports.data ?? []).length === 0);

  console.log("\n[2] 보관하기");
  check("익명 번호 없이는 보관할 수 없다", (await save(null)).status === 401);
  check("익명 번호 없이는 사진첩을 열 수 없다", (await api("/api/travel/album", null)).status === 401);
  check("JPEG가 아닌 파일은 받지 않는다", (await save(a.token, {}, { photo: [Buffer.from("not a jpeg"), "photo.jpg"] })).body?.error === "photo");
  check("긴 변이 1600px 넘는 사진은 받지 않는다", (await save(a.token, {}, { photo: [await jpeg(1700, 900), "photo.jpg"] })).body?.error === "photo");
  check("작은 그림이 480px 넘으면 받지 않는다", (await save(a.token, {}, { thumb: [await jpeg(500, 300), "thumb.jpg"] })).body?.error === "photo");
  check("모르는 공간은 받지 않는다", (await save(a.token, { space: "seoul" })).body?.error === "invalid");
  check("모르는 계절은 받지 않는다", (await save(a.token, { season: "rainy" })).body?.error === "invalid");
  check("실패한 보관은 줄도 파일도 남기지 않는다", (await rowsOf(a.id)) === 0 && (await bucketFiles()) === 0);
  const first = await save(a.token);
  const firstId = first.body?.photo?.id;
  check("사진을 보관하면 사진첩에 들어간다", first.status === 200 && !!firstId && !!first.body.photo.photoUrl && !!first.body.photo.thumbUrl, `status ${first.status} ${first.body?.error ?? ""}`);
  check("응답에 주인의 번호가 없다(사진의 짧은 주소에도)", !JSON.stringify(first.body).includes(a.id));
  check("찍은 곳과 계절이 함께 남는다", first.body?.photo?.place === "남산케이블카" && first.body?.photo?.season === "winter" && first.body?.photo?.postcard === null);
  check("내 사진첩에 보인다", (await album(a.token)).some((p) => p.id === firstId));
  check("다른 여행자의 사진첩에는 보이지 않는다", !(await album(b.token)).some((p) => p.id === firstId));
  check("보관한 사진은 공개 전시에 나오지 않는다(엽서로 넣기 전)", !(await publicCards(b.token)).some((p) => p.id === firstId));
  const signed = await fetch(first.body.photo.photoUrl);
  check("내게 내어 준 짧은 주소로는 사진이 열린다", signed.status === 200);
  check("저장소는 비공개다(주소를 알아도 열리지 않는다)", (await fetch(`${url}/storage/v1/object/public/travel-album/${firstId}/photo.jpg`)).status !== 200);
  const authed = await fetch(`${url}/storage/v1/object/authenticated/travel-album/${firstId}/photo.jpg`, { headers: { apikey: publishable, Authorization: `Bearer ${b.token}` } });
  check("다른 여행자가 저장소에서 직접 내려받을 수 없다", authed.status !== 200);
  check("다른 여행자는 내 사진을 지울 수 없다", (await api(`/api/travel/album/${firstId}`, b.token, { method: "DELETE" })).status === 403);
  check("다른 여행자는 내 사진을 엽서로 넣을 수 없다", (await api(`/api/travel/album/${firstId}/post`, b.token, { method: "POST", ...json({ message: "남의 사진", nickname: "남" }) })).status === 403);

  console.log("\n[3] 한 사람에 10장");
  for (let i = 0; i < 9; i++) await save(a.token, { place: `남산둘레길`, space: "dullegil", season: "autumn" });
  const ten = await album(a.token);
  check("10장까지 보관된다", ten.length === 10, `${ten.length}장`);
  const eleventh = await save(a.token);
  check("11장째는 서버가 거절한다(album_full, 409)", eleventh.status === 409 && eleventh.body?.error === "album_full", `status ${eleventh.status} ${eleventh.body?.error ?? ""}`);
  check("가득 찼을 때 오래된 사진을 저절로 지우지 않는다", (await album(a.token)).some((p) => p.id === firstId) && (await album(a.token)).length === 10);
  check("거절된 보관은 파일을 남기지 않는다(10장 × 사진·작은 그림 2개)", (await bucketFiles()) === 20, `${await bucketFiles()}개`);
  const oneOut = ten.find((p) => p.id !== firstId);
  check("한 장을 직접 지우면", (await api(`/api/travel/album/${oneOut.id}`, a.token, { method: "DELETE" })).status === 200);
  check("다시 한 장을 보관할 수 있다", (await save(a.token)).status === 200 && (await album(a.token)).length === 10);
  // 동시에 여러 장: 8장을 가진 여행자가 다섯 장을 한꺼번에 보내도 10장을 넘지 않는다(여러 창·기기에서 동시에 눌러도).
  for (let i = 0; i < 8; i++) await save(c.token, { space: "library", place: "남산도서관", season: "spring" });
  const burst = await Promise.all(Array.from({ length: 5 }, () => save(c.token, { space: "summit", place: "남산 전망대", season: "summer" })));
  const okCount = burst.filter((r) => r.status === 200).length;
  const fullCount = burst.filter((r) => r.status === 409 && r.body?.error === "album_full").length;
  const cRows = (await service.from("travel_album").select("id").eq("owner_id", c.id)).data?.length ?? -1;
  check("동시에 다섯 장을 보내도 10장을 넘지 않는다(2장 보관, 3장 거절)", okCount === 2 && fullCount === 3 && cRows === 10, `보관 ${okCount}, 거절 ${fullCount}, 줄 ${cRows}`);
  check("동시 요청 뒤에도 파일 수가 줄 수와 맞다(남은 파일 없음, 두 사람 20장 × 2)", (await bucketFiles()) === 40, `${await bucketFiles()}개`);
  const dbFull = psql(`select count(*) from public.travel_album where owner_id = '${c.id}'`);
  check("데이터베이스도 11번째 줄을 막는다(서버를 거치지 않아도)", (() => {
    try {
      psql(`insert into public.travel_album(owner_id, space, place, season) values ('${c.id}', 'summit', '직접', 'summer')`);
      return false;
    } catch (error) {
      return /travel_album_full/.test(String(error?.stderr ?? error));
    }
  })() && dbFull === "10");

  console.log("\n[4] 우체통에 엽서로 넣기");
  const tooLong = await api(`/api/travel/album/${firstId}/post`, a.token, { method: "POST", ...json({ message: "가".repeat(41), nickname: "점검" }) });
  check("메시지가 40자를 넘으면 받지 않는다", tooLong.body?.error === "invalid");
  check("메시지 없이 넣을 수 없다", (await api(`/api/travel/album/${firstId}/post`, a.token, { method: "POST", ...json({ message: "  ", nickname: "점검" }) })).body?.error === "invalid");
  check("닉네임 없이 넣을 수 없다", (await api(`/api/travel/album/${firstId}/post`, a.token, { method: "POST", ...json({ message: "나 왔다 감!", nickname: "" }) })).body?.error === "invalid");
  const posted = await api(`/api/travel/album/${firstId}/post`, a.token, { method: "POST", ...json({ message: "나 왔다 감!", nickname: "점검여행자" }) });
  check("엽서로 넣으면 바로 공개된다(사전 승인 없음)", posted.status === 200 && posted.body?.photo?.postcard?.showing === true, `status ${posted.status} ${posted.body?.error ?? ""}`);
  const seenB = (await publicCards(b.token)).find((p) => p.id === firstId);
  check("다른 여행자에게 공개 전시로 보인다(메시지·닉네임·장소·계절)", !!seenB && seenB.body === "나 왔다 감!" && seenB.nickname === "점검여행자" && seenB.place === "남산케이블카" && seenB.season === "winter" && seenB.mine === false);
  check("익명 번호 없이도 공개 전시는 읽힌다", (await publicCards(null)).some((p) => p.id === firstId));
  check("공개 전시의 응답에 주인의 번호가 없다", !JSON.stringify(await api("/api/travel/posts?kind=postcard", b.token)).includes(a.id));
  check("넣은 사람에게는 내 엽서로 보인다", (await publicCards(a.token)).some((p) => p.id === firstId && p.mine));
  const sameFile = seenB && (await service.storage.from("travel-album").list(firstId)).data?.length === 2 && seenB.photoUrl.includes(`${firstId}/photo.jpg`);
  check("공개 전시와 사진첩이 같은 파일을 쓴다(사진을 두 번 저장하지 않음)", !!sameFile);
  const stampedBefore = psql(`select posted_at from public.travel_album where id = '${firstId}'`);
  await service.from("travel_album").update({ posted_at: "2001-01-01T00:00:00Z", message: "나 왔다 감!", nickname: "점검여행자" }).eq("id", firstId);
  const stampedAfter = psql(`select posted_at > now() - interval '1 minute' from public.travel_album where id = '${firstId}'`);
  check("넣은 시각은 데이터베이스가 적는다(서버가 보낸 옛 시각을 쓰지 않음)", !!stampedBefore && stampedAfter === "t");
  const unposted = await api(`/api/travel/album/${firstId}/post`, a.token, { method: "DELETE" });
  check("공개를 취소하면 전시에서 내려간다", unposted.status === 200 && !(await publicCards(b.token)).some((p) => p.id === firstId));
  check("공개를 취소해도 사진은 사진첩에 남는다", (await album(a.token)).some((p) => p.id === firstId && p.postcard === null));
  check("다른 여행자는 내 엽서의 공개를 취소할 수 없다", (await api(`/api/travel/album/${firstId}/post`, b.token, { method: "DELETE" })).status === 403);
  await api(`/api/travel/album/${firstId}/post`, a.token, { method: "POST", ...json({ message: "오늘 남산 정복 완료!", nickname: "점검여행자" }) });
  check("다시 넣으면 다시 공개된다", (await publicCards(b.token)).some((p) => p.id === firstId && p.body === "오늘 남산 정복 완료!"));

  console.log("\n[5] 신고와 운영자의 사후 조치");
  check("익명 번호 없이는 신고할 수 없다", (await api(`/api/travel/album/${firstId}/report`, null, { method: "POST", ...json({ reason: "점검" }) })).status === 401);
  check("다른 여행자가 신고할 수 있다", (await api(`/api/travel/album/${firstId}/report`, b.token, { method: "POST", ...json({ reason: "점검용 신고" }) })).status === 200);
  check("같은 신고를 두 번 해도 오류가 아니다", (await api(`/api/travel/album/${firstId}/report`, b.token, { method: "POST", ...json({ reason: "점검용 신고" }) })).status === 200);
  check("공개되지 않은 사진은 신고할 수 없다", (await api(`/api/travel/album/${oneOut.id}/report`, b.token, { method: "POST", ...json({ reason: "점검" }) })).status === 404);
  check("여행자는 관리자 조치를 할 수 없다", (await api(`/api/travel/admin/album/${firstId}`, b.token, { method: "POST", ...json({ action: "hide" }) })).status === 403);
  const overview = await api("/api/travel/admin", adminToken);
  check("관리자 화면에 신고된 새 엽서와 까닭이 보인다", overview.status === 200 && !!overview.body?.album?.reported?.some((p) => p.id === firstId && p.reports.includes("점검용 신고")));
  check("관리자가 공개를 내린다", (await api(`/api/travel/admin/album/${firstId}`, adminToken, { method: "POST", ...json({ action: "hide" }) })).status === 200);
  check("내린 엽서는 공개 전시에서 빠진다", !(await publicCards(null)).some((p) => p.id === firstId));
  check("내린 엽서는 주인의 사진첩에 '공개 멈춤'으로 남는다", (await album(a.token)).some((p) => p.id === firstId && p.postcard?.hidden === true && p.postcard?.showing === false));
  check("내린 엽서는 다시 넣을 수 없다(서버)", (await api(`/api/travel/album/${firstId}/post`, a.token, { method: "POST", ...json({ message: "다시", nickname: "점검여행자" }) })).body?.error === "hidden");
  await api(`/api/travel/album/${firstId}/post`, a.token, { method: "DELETE" });
  const reHidden = await service.from("travel_album").update({ posted_at: new Date().toISOString(), message: "다시", nickname: "점검" }).eq("id", firstId);
  check("내린 엽서는 공개를 취소한 뒤에도 다시 넣을 수 없다(데이터베이스)", !!reHidden.error && /travel_album_hidden/.test(reHidden.error.message));
  const reportsLeft = (await service.from("travel_album_reports").select("id").eq("album_id", firstId).is("resolved_at", null)).data?.length;
  check("내리면 그 엽서의 신고가 처리된 것으로 닫힌다", reportsLeft === 0);

  console.log("\n[6] 전시 기간 7일과 사진 지우기");
  const second = (await album(a.token)).find((p) => p.id !== firstId);
  await api(`/api/travel/album/${second.id}/post`, a.token, { method: "POST", ...json({ message: "이 풍경 오래 기억하고 싶다.", nickname: "점검여행자" }) });
  psql(`set session_replication_role = replica; update public.travel_album set posted_at = now() - interval '167 hours' where id = '${second.id}'`);
  check("넣은 지 167시간이면 아직 전시에 보인다", (await publicCards(b.token)).some((p) => p.id === second.id));
  psql(`set session_replication_role = replica; update public.travel_album set posted_at = now() - interval '169 hours' where id = '${second.id}'`);
  check("넣은 지 169시간이면 전시에서 빠진다", !(await publicCards(b.token)).some((p) => p.id === second.id));
  check("전시 기간이 끝나도 사진첩의 사진은 지우지 않는다", (await album(a.token)).some((p) => p.id === second.id && p.postcard && !p.postcard.showing));
  const cleaned = await api("/api/travel/cleanup", cron);
  check("만료 정리가 사진첩의 사진(전시가 끝난 엽서 포함)을 지우지 않는다", cleaned.status === 200 && (await album(a.token)).length === 10, JSON.stringify(cleaned.body?.album ?? null));
  await api(`/api/travel/album/${second.id}/post`, a.token, { method: "POST", ...json({ message: "다시 넣기", nickname: "점검여행자" }) });
  check("우체통에서 다시 넣으면 그때부터 다시 7일 보인다", (await publicCards(b.token)).some((p) => p.id === second.id));
  const del = await api(`/api/travel/album/${second.id}`, a.token, { method: "DELETE" });
  check("엽서로 넣은 사진을 지우면 사진첩과 공개 전시에서 함께 사라진다", del.status === 200 && !(await publicCards(b.token)).some((p) => p.id === second.id) && !(await album(a.token)).some((p) => p.id === second.id));
  check("지운 사진의 파일도 저장소에서 사라진다", ((await service.storage.from("travel-album").list(second.id)).data ?? []).length === 0);

  console.log("\n[7] 올리다 멈춘 줄");
  // 서버가 줄을 만든 뒤 파일을 올리기 전에 멈춘 것처럼, 파일 없는 줄을 만들고 시각을 11분 전으로 되돌린다.
  const stuck = psql(`insert into public.travel_album(owner_id, space, place, season) values ('${b.id}', 'dullegil', '남산둘레길', 'spring') returning id`).split("\n")[0];
  check("파일을 올리는 중인 줄은 사진첩 목록에 보이지 않는다", !(await album(b.token)).some((p) => p.id === stuck));
  psql(`set session_replication_role = replica; update public.travel_album set created_at = now() - interval '11 minutes' where id = '${stuck}'`);
  const sweep = await api("/api/travel/cleanup", cron);
  check("정리가 10분 넘게 멈춘 줄을 지운다", sweep.status === 200 && (sweep.body?.album?.removed ?? 0) >= 1 && psql(`select count(*) from public.travel_album where id = '${stuck}'`) === "0", JSON.stringify(sweep.body?.album ?? null));

  console.log("\n[8] 예전 사진 우체통의 게시물은 그대로");
  const legacy = await service
    .from("travel_posts")
    .insert({ author_id: b.id, kind: "postcard", status: "draft", nickname: "예전 엽서", body: "점검용 예전 엽서", visited_on: new Date().toISOString().slice(0, 10), consent_at: new Date().toISOString() })
    .select("id")
    .single();
  if (legacy.data) {
    const id = legacy.data.id;
    await service.storage.from("travel-media").upload(`${id}/photo.jpg`, PHOTO, { contentType: "image/jpeg" });
    await service.storage.from("travel-media").upload(`${id}/thumb.jpg`, THUMB, { contentType: "image/jpeg" });
    await service.from("travel_posts").update({ status: "approved", photo_path: `${id}/photo.jpg`, thumbnail_path: `${id}/thumb.jpg` }).eq("id", id);
    // 새 엽서 하나를 예전 엽서보다 나중에 넣어, 한 목록에서 최근 것부터 오는지 본다.
    const third = (await album(a.token)).find((p) => p.id !== firstId);
    await api(`/api/travel/album/${third.id}/post`, a.token, { method: "POST", ...json({ message: "케이블카 타고 올라왔어요.", nickname: "점검여행자" }) });
    const merged = (await api("/api/travel/posts?kind=postcard", null)).body?.posts ?? [];
    check("예전에 승인된 엽서도 새 엽서와 함께 우체통에 보인다", merged.some((p) => p.id === id && !p.source) && merged.some((p) => p.id === third.id && p.source === "album"));
    const at = (pid) => merged.findIndex((p) => p.id === pid);
    check("새 엽서와 예전 엽서가 한 목록에서 최근 것부터", at(third.id) >= 0 && at(id) >= 0 && at(third.id) < at(id));
    const files2 = ((await service.storage.from("travel-media").list(id)).data ?? []).map((f) => `${id}/${f.name}`);
    if (files2.length) await service.storage.from("travel-media").remove(files2);
    await service.from("travel_posts").delete().eq("id", id);
  } else {
    check("점검용 예전 엽서를 만들 수 있다", false, legacy.error?.message ?? "");
  }
} catch (error) {
  check("검증 도중 예외가 나지 않는다", false, String(error?.message ?? error));
} finally {
  // 시험으로 만든 계정의 사진첩 줄·파일·신고와 계정을 모두 지운다.
  for (const id of users) {
    const rows = (await service.from("travel_album").select("id").eq("owner_id", id)).data ?? [];
    for (const row of rows) {
      const folder = row.id;
      const names = ((await service.storage.from("travel-album").list(folder)).data ?? []).map((f) => `${folder}/${f.name}`);
      if (names.length) await service.storage.from("travel-album").remove(names);
      await service.from("travel_album").delete().eq("id", row.id);
    }
    await service.from("travel_album_reports").delete().eq("reporter_id", id);
    await service.from("travel_posts").delete().eq("author_id", id);
    await service.from("travel_admins").delete().eq("user_id", id);
    const gone = await service.auth.admin.deleteUser(id);
    if (gone.error) console.log(`알림: 시험 계정 하나를 지우지 못했습니다(${gone.error.message})`);
  }
  const leftRows = psql("select count(*) from public.travel_album");
  const leftUsers = psql("select count(*) from auth.users");
  console.log(`정리 뒤: 사진첩 줄 ${leftRows}, 계정 ${leftUsers}`);
}

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length}건 가운데 ${results.length - failed}건 통과, ${failed}건 실패`);
process.exit(failed ? 1 : 0);
