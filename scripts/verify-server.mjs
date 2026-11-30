// 공동 콘텐츠 서버를 실제로 검증한다(앱 서버 + Supabase).
//
//   node scripts/verify-server.mjs --env <시험용 환경 파일> [앱 주소, 기본 http://localhost:3100]
//
// 시험용 익명 여행자와 시험용 관리자를 만들어, 등록·검수·신고·삭제·만료 정리와
// 접근 권한을 확인하고, 끝나면 만든 것을 모두 지운다. 실제 여행자의 게시물은 건드리지 않는다.
// 결과는 "통과/실패" 목록으로 찍는다. 하나라도 실패하면 종료 코드 1.
//
// 18차(운영 서버 보호): 이 점검은 이 컴퓨터 안의 시험용 Supabase(Docker 의 로컬 Supabase)에서만 돈다.
// - 환경 파일을 꼭 지정한다(--env). 운영 설정(.env.local)은 읽지 않고, 지정해도 거절한다. 운영에서 돌리는 우회 옵션은 없다.
// - 파일 이름만 보지 않는다. 그 안의 Supabase 주소와 앱 주소가 모두 이 컴퓨터 안(localhost)이어야 한다
//   (운영 값을 다른 이름의 파일에 옮겨 적어도 거절된다).
// - 이 검증은 Supabase 연결을 만들거나 요청을 보내기 전에 끝난다. 실패하면 익명 가입도, 게시물 등록도, 관리자 계정 만들기도 시작하지 않는다.
// - 앱 서버도 같은 시험용 Supabase 를 보도록 따로 띄워야 한다(기본 3100번. 운영 설정으로 켜 둔 3000번을 쓰지 않는다).
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { envFileArg, requireTestEnv } from "./lib/test-env.mjs";

const argv = process.argv.slice(2);
if (argv.includes("--production-ok")) {
  console.error("--production-ok 옵션은 없앴습니다(18차). 이 점검은 운영에서 돌리지 않습니다.");
  process.exit(1);
}
const envAt = argv.indexOf("--env");
const base = argv.find((a, i) => !a.startsWith("--") && (envAt < 0 || i !== envAt + 1)) ?? "http://localhost:3100";
// 여기서 통과하지 못하면 바로 끝난다(아래의 어떤 코드도 실행되지 않는다).
const target = requireTestEnv({ envFile: envFileArg(argv), appUrl: base, required: ["CRON_SECRET"] });
const url = target.url;
const publishable = target.publishable;
const secret = target.secret;
const cron = target.values.CRON_SECRET;
// 어디를 시험하는지 먼저 알린다(비밀 값은 찍지 않는다).
console.log(`시험 대상: 앱 ${new URL(base).host}, Supabase ${new URL(url).host} (둘 다 이 컴퓨터 안)`);

const service = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "통과" : "실패"}  ${name}${detail ? `  (${detail})` : ""}`);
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

// 구조가 올바른 아주 작은 JPEG(8x8). 위치정보가 든 것처럼 꾸민 EXIF 덩어리를 일부러 끼워 넣어, 서버가 걷어 내는지 본다.
// (그림으로 열리는 사진은 브라우저 점검에서 실제로 올려 본다. 여기서는 서버의 형식 검사와 부가 정보 제거만 본다.)
function segment(marker, payload) {
  return Buffer.concat([Buffer.from([0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]), payload]);
}
const TINY_JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from([0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0])),
  segment(0xdb, Buffer.alloc(65, 1)),
  segment(0xc0, Buffer.from([8, 0, 8, 0, 8, 1, 1, 0x11, 0])),
  segment(0xc4, Buffer.alloc(17, 0)),
  segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
  Buffer.from([0x00, 0xff, 0xd9]),
]);
function jpegWithExif() {
  const payload = Buffer.concat([Buffer.from("Exif\0\0"), Buffer.from("GPSLatitude=37.5512;GPSLongitude=126.9882;Make=TestPhone")]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]), payload]);
  return Buffer.concat([TINY_JPEG.subarray(0, 2), app1, TINY_JPEG.subarray(2)]);
}
function wav(seconds) {
  const rate = 22050;
  const count = Math.floor(seconds * rate);
  const buffer = Buffer.alloc(44 + count * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + count * 2, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) buffer.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 880) * 6000), 44 + i * 2);
  return buffer;
}
function form(fields, files = {}) {
  const data = new FormData();
  for (const [k, v] of Object.entries({ nickname: "점검여행자", consent: "yes", ...fields })) data.set(k, v);
  for (const [k, [bytes, name, type]] of Object.entries(files)) data.set(k, new Blob([bytes], { type }), name);
  return data;
}
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const made = [];
const users = [];

try {
  const a = await anonymous();
  const b = await anonymous();
  users.push(a.id, b.id);

  // 관리자: 시험용 계정을 만들어 관리자 표에 올린다.
  const adminEmail = `verify-${randomBytes(5).toString("hex")}@sanneomeosan.invalid`;
  const adminPassword = randomBytes(18).toString("base64url");
  const createdAdmin = await service.auth.admin.createUser({ email: adminEmail, password: adminPassword, email_confirm: true });
  if (createdAdmin.error) throw createdAdmin.error;
  users.push(createdAdmin.data.user.id);
  await service.from("travel_admins").insert({ user_id: createdAdmin.data.user.id });
  const adminClient = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const adminToken = (await adminClient.auth.signInWithPassword({ email: adminEmail, password: adminPassword })).data.session.access_token;

  console.log("\n[1] 브라우저에서 표와 저장소에 직접 쓸 수 없다");
  const direct = await a.client.from("travel_posts").insert({ author_id: a.id, kind: "lock", nickname: "직접", body: "직접 쓰기", lock_color: "#E8604F", consent_at: new Date().toISOString() });
  check("표에 직접 쓰기가 거부된다", !!direct.error, direct.error?.code ?? "오류 없음");
  const directFile = await a.client.storage.from("travel-media").upload(`${randomBytes(8).toString("hex")}/photo.jpg`, TINY_JPEG, { contentType: "image/jpeg" });
  check("저장소에 직접 올리기가 거부된다", !!directFile.error);
  const admins = await a.client.from("travel_admins").select("*");
  check("관리자 표를 읽을 수 없다", !!admins.error || (admins.data ?? []).length === 0);
  const reportsRead = await a.client.from("travel_reports").select("*");
  check("신고 표를 읽을 수 없다", !!reportsRead.error || (reportsRead.data ?? []).length === 0);

  console.log("\n[2] 등록과 검수");
  check("익명 번호 없이는 건넬 수 없다", (await api("/api/travel/posts", null, { method: "POST", body: form({ kind: "lock", lockColor: "#E8604F", body: "x" }) })).status === 401);
  const lock = await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "lock", lockColor: "#E8604F", body: `점검용 자물쇠 ${randomBytes(3).toString("hex")}` }) });
  check("자물쇠를 건네면 확인 대기로 저장된다", lock.status === 200 && lock.body?.post?.status === "pending", `status ${lock.status} ${lock.body?.error ?? ""}`);
  const lockId = lock.body?.post?.id;
  if (lockId) made.push(lockId);
  check("응답에 글쓴이 번호가 없다", lock.body?.post && !("author_id" in lock.body.post) && !JSON.stringify(lock.body).includes(a.id));
  const feedB = await api("/api/travel/posts?kind=lock", b.token);
  check("승인 전에는 다른 여행자에게 보이지 않는다", feedB.status === 200 && !feedB.body.posts.some((p) => p.id === lockId));
  const feedA = await api("/api/travel/posts?kind=lock", a.token);
  check("건넨 사람에게는 확인 대기로 보인다", feedA.body.posts.some((p) => p.id === lockId && p.mine && p.status === "pending"));
  const directRead = await b.client.from("travel_posts").select("id").eq("id", lockId);
  check("승인 전의 글은 표를 직접 읽어도 다른 여행자에게 안 나온다", (directRead.data ?? []).length === 0);

  check("여행자는 관리자 화면의 내용을 받을 수 없다", (await api("/api/travel/admin", a.token)).status === 403);
  check("여행자는 승인할 수 없다", (await api(`/api/travel/admin/posts/${lockId}`, a.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve" }) })).status === 403);
  check("다른 여행자의 글을 지울 수 없다", (await api(`/api/travel/posts/${lockId}`, b.token, { method: "DELETE" })).status === 403);

  const overview = await api("/api/travel/admin", adminToken);
  check("관리자에게 확인 대기 목록이 보인다", overview.status === 200 && overview.body.pending.some((p) => p.id === lockId));
  check("관리자가 승인한다", (await api(`/api/travel/admin/posts/${lockId}`, adminToken, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve" }) })).status === 200);
  const feedB2 = await api("/api/travel/posts?kind=lock", b.token);
  check("승인 뒤에는 다른 여행자에게 보인다", feedB2.body.posts.some((p) => p.id === lockId && !p.mine && p.status === undefined));
  check("익명 번호 없이도 공개된 것은 읽을 수 있다", (await api("/api/travel/posts?kind=lock", null)).body.posts.some((p) => p.id === lockId));

  // 공개된 글이라도 표를 직접 읽을 수는 없어야 한다(서버 이력 20261128073704_sanneomeosan_server_only_post_reads).
  // 읽기는 서버 경로만 하고, 서버 경로는 글쓴이 번호를 빼고 내어 준다.
  const blocked = (result) => !!result.error && (result.data ?? []).length === 0;
  const readOther = await b.client.from("travel_posts").select("id,author_id").eq("id", lockId);
  check("공개된 글도 다른 여행자가 표에서 직접 읽을 수 없다", blocked(readOther), readOther.error?.code ?? `오류 없음, ${(readOther.data ?? []).length}줄`);
  const readOwn = await a.client.from("travel_posts").select("id,author_id").eq("id", lockId);
  check("건넨 사람도 자기 글을 표에서 직접 읽을 수 없다", blocked(readOwn), readOwn.error?.code ?? `오류 없음, ${(readOwn.data ?? []).length}줄`);
  const visitor = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const readAnon = await visitor.from("travel_posts").select("id").limit(1);
  check("로그인하지 않은 방문자도 표를 직접 읽을 수 없다", blocked(readAnon), readAnon.error?.code ?? `오류 없음, ${(readAnon.data ?? []).length}줄`);

  console.log("\n[3] 신고와 공개 중단");
  check("신고를 받는다", (await api(`/api/travel/posts/${lockId}/report`, b.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "점검용 신고" }) })).status === 200);
  check("같은 신고를 두 번 해도 오류가 아니다", (await api(`/api/travel/posts/${lockId}/report`, b.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "점검용 신고" }) })).status === 200);
  const overview2 = await api("/api/travel/admin", adminToken);
  check("관리자에게 신고된 까닭이 보인다", overview2.body.approved.some((p) => p.id === lockId && p.reports.includes("점검용 신고")));
  await api(`/api/travel/admin/posts/${lockId}`, adminToken, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "hide" }) });
  check("공개를 멈추면 다른 여행자에게 안 보인다", !(await api("/api/travel/posts?kind=lock", b.token)).body.posts.some((p) => p.id === lockId));

  console.log("\n[4] 사진과 소리");
  check("JPEG가 아닌 파일은 받지 않는다", (await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today }, { photo: [Buffer.from("not a jpeg at all"), "photo.jpg", "image/jpeg"], thumb: [TINY_JPEG, "thumb.jpg", "image/jpeg"] }) })).body?.error === "photo");
  // 18차 후속: 사진 우체통은 바깥 사진을 새로 받지 않는다(엽서는 사진첩의 사진으로만, scripts/verify-album.mjs).
  const legacy = await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "postcard", visitedOn: today, body: "점검용" }, { photo: [TINY_JPEG, "photo.jpg", "image/jpeg"], thumb: [TINY_JPEG, "thumb.jpg", "image/jpeg"] }) });
  check("예전 방식의 사진 우체통(바깥 사진)으로는 새로 건넬 수 없다", legacy.status === 410 && legacy.body?.error === "closed", `status ${legacy.status} ${legacy.body?.error ?? ""}`);
  check("30초가 넘는 소리는 받지 않는다", (await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, category: "bird", area: "북측순환로" }, { audio: [wav(31), "audio.wav", "audio/wav"] }) })).body?.error === "audio");
  check("WAV가 아닌 소리는 받지 않는다", (await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, category: "bird", area: "북측순환로" }, { audio: [Buffer.from("ID3 fake mp3 data ".repeat(10)), "audio.mp3", "audio/mpeg"] }) })).body?.error === "audio");
  // 17차: 숲의 발견은 장소를 받지 않는다(보내 와도 담지 않는다). 소리만 보낸 것은 사진이 없어 받지 않는다.
  check("숲의 발견은 장소를 보내도 받지 않고, 사진 없는 것은 거절한다", (await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, category: "bird", area: "둥지가 있는 정확한 자리" }, { audio: [wav(1), "audio.wav", "audio/wav"] }) })).body?.error === "invalid");
  check("동의 표시가 없으면 받지 않는다", (await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "lock", lockColor: "#E8604F", body: "동의 없음", consent: "no" }) })).body?.error === "consent");

  // 18차 후속: 사진 검사(위치정보 걷어 내기·비공개 저장소)는 사진을 받는 숲의 발견으로 본다.
  const card = await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, body: "점검용 사진" }, { photo: [jpegWithExif(), "photo.jpg", "image/jpeg"], thumb: [jpegWithExif(), "thumb.jpg", "image/jpeg"] }) });
  const cardId = card.body?.post?.id;
  if (cardId) made.push(cardId);
  check("사진을 건네면 저장된다", card.status === 200 && !!card.body?.post?.photoUrl, `status ${card.status} ${card.body?.error ?? ""}`);
  if (cardId) {
    const stored = Buffer.from(await (await fetch(card.body.post.photoUrl)).arrayBuffer());
    check("저장된 사진에 위치정보(EXIF)가 남아 있지 않다", stored.length > 100 && !stored.includes("Exif") && !stored.includes("GPSLatitude"));
    check("사진 게시물에 사라지는 날이 붙는다", !!card.body.post.expiresOn);
    const publicUrl = `${url}/storage/v1/object/public/travel-media/${cardId}/photo.jpg`;
    check("저장소는 비공개다(주소를 알아도 열리지 않는다)", (await fetch(publicUrl)).status !== 200);
    const authed = await fetch(`${url}/storage/v1/object/authenticated/travel-media/${cardId}/photo.jpg`, { headers: { apikey: publishable, Authorization: `Bearer ${b.token}` } });
    check("다른 여행자가 저장소에서 직접 내려받을 수 없다", authed.status !== 200);
  }

  // 15차: 숲의 발견은 사진 한 장이 필수다. 소리만으로는 받지 않는다.
  const soundOnly = await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, category: "bird", area: "북측순환로", body: "점검용 소리" }, { audio: [wav(2), "audio.wav", "audio/wav"] }) });
  if (soundOnly.body?.post?.id) made.push(soundOnly.body.post.id);
  check("소리만으로는 숲의 발견을 건넬 수 없다(사진이 필수)", soundOnly.status !== 200 && soundOnly.body?.error === "invalid", `status ${soundOnly.status} ${soundOnly.body?.error ?? ""}`);
  const find = await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, category: "other", area: "그 밖의 남산", body: "점검용 숲길 사진" }, { photo: [TINY_JPEG, "photo.jpg", "image/jpeg"], thumb: [TINY_JPEG, "thumb.jpg", "image/jpeg"] }) });
  const findId = find.body?.post?.id;
  if (findId) made.push(findId);
  // 17차: 분류·장소를 보내 와도 담지 않는다(새 글은 분류값 없이 저장).
  check("사진 한 장으로 숲의 발견을 건넬 수 있고, 분류·장소 없이 저장된다", find.status === 200 && !!find.body?.post?.photoUrl && find.body?.post?.category === null && find.body?.post?.area === null && !find.body?.post?.audioUrl, `status ${find.status} ${find.body?.error ?? ""}`);
  // 16차: 분류가 일곱으로 늘었다. 데이터베이스의 값은 그대로이고(B175), 새로 고를 수 있게 된 곤충·하늘·그 밖의 발견이 서버를 그대로 통과하는지 본다.
  // 하루에 건넬 수 있는 수를 넘지 않도록 따로 만든 여행자로 건넨다(끝나면 함께 지운다).
  const c = await anonymous();
  users.push(c.id);
  {
    // 17차: 등록 화면이 보내는 그대로(분류도 장소도 없이) 건넨다.
    const sent = await api("/api/travel/posts", c.token, { method: "POST", body: form({ kind: "forest", visitedOn: today, body: "점검용 분류 없는 발견" }, { photo: [TINY_JPEG, "photo.jpg", "image/jpeg"], thumb: [TINY_JPEG, "thumb.jpg", "image/jpeg"] }) });
    if (sent.body?.post?.id) made.push(sent.body.post.id);
    check("분류를 보내지 않은 숲의 발견도 건넬 수 있고, 검수를 기다린다(17차)", sent.status === 200 && sent.body?.post?.category === null && sent.body?.post?.status === "pending", `status ${sent.status} ${sent.body?.error ?? ""}`);
  }

  const folder = async (id) => ((await service.storage.from("travel-media").list(id)).data ?? []).length;
  const exists = async (id) => !!(await service.from("travel_posts").select("id").eq("id", id).maybeSingle()).data;

  console.log("\n[4-2] 날다람쥐(남산골 밤주먹)에게 건네는 의견(17차, 검토 반영 3판): 공개되지 않고, 확인 전 90일·확인 뒤 7일, 본인만 지운다");
  {
    const HOUR = 3600_000;
    const admin = (id, action) => api(`/api/travel/admin/posts/${id}`, adminToken, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    const fbRow = async (id) => (await service.from("travel_posts").select("status,body,area,nickname,created_at,reviewed_at,expires_at").eq("id", id).maybeSingle()).data;
    const sendFeedback = async (who, body) => {
      const res = await api("/api/travel/posts", who.token, { method: "POST", body: form({ kind: "feedback", nickname: "점검용", topic: "불편사항·오류 제보", body, place: "남산둘레길" }) });
      if (res.body?.post?.id) made.push(res.body.post.id);
      return res;
    };
    const cleanupAt = (id, at) => api(`/api/travel/cleanup?only=${id}&asOf=${encodeURIComponent(new Date(at).toISOString())}`, cron);

    const fb = await sendFeedback(c, "점검용 의견입니다");
    const fbId = fb.body?.post?.id;
    check("의견을 건네면 확인 대기로 저장된다", fb.status === 200 && fb.body?.post?.status === "pending" && fb.body?.post?.kind === "feedback", `status ${fb.status} ${fb.body?.error ?? ""}`);
    check("보낸 사람에게도 의견의 내용을 되돌려 주지 않는다(번호와 상태만)", fb.status === 200 && !("body" in (fb.body?.post ?? {})) && !("nickname" in (fb.body?.post ?? {})));
    const row = fbId ? await fbRow(fbId) : null;
    check("의견에 갈래·장소·닉네임·작성 시각이 함께 남는다", !!row && row.body === "[불편사항·오류 제보] 점검용 의견입니다" && row.area === "남산둘레길" && row.nickname === "점검용" && !!row.created_at);
    const unconfirmedHours = row?.expires_at ? (Date.parse(row.expires_at) - Date.parse(row.created_at)) / HOUR : NaN;
    check("확인 전 의견: 확인 시각은 비어 있고, 만료 시각은 보낸 때부터 2160시간(90일) 뒤", !!row && row.reviewed_at === null && Math.abs(unconfirmedHours - 2160) < 0.001, `만료까지 ${unconfirmedHours}시간`);
    if (fbId) {
      await service.from("travel_posts").update({ reviewed_at: new Date().toISOString() }).eq("id", fbId);
      check("확인 전에는 서버 전용 키로도 확인 시각을 적을 수 없다(데이터베이스가 비워 둔다)", (await fbRow(fbId))?.reviewed_at === null);
    }

    // 공개되지 않는다: 공개 조회 경로, 다른 종류의 목록, 표 직접 읽기, 신고 모두.
    check("공개 조회 경로가 의견을 받지 않는다(익명 번호 있이)", (await api("/api/travel/posts?kind=feedback", c.token)).status === 400);
    check("공개 조회 경로가 의견을 받지 않는다(익명 번호 없이)", (await api("/api/travel/posts?kind=feedback", null)).status === 400);
    let leaked = false;
    for (const kind of ["forest", "bookmark", "lock", "postcard"]) {
      const list = await api(`/api/travel/posts?kind=${kind}`, c.token);
      if ((list.body?.posts ?? []).some((p) => p.id === fbId || p.kind === "feedback")) leaked = true;
    }
    check("일반 공개 목록(네 종류)에 의견이 섞이지 않는다", !leaked);
    const direct = await c.client.from("travel_posts").select("id,body").eq("id", fbId);
    check("보낸 사람도 표에서 의견을 직접 읽을 수 없다", !!direct.error || (direct.data ?? []).length === 0, direct.error?.code ?? `오류 없음, ${(direct.data ?? []).length}줄`);
    check("의견은 신고할 수 없다(공개된 글이 아니다)", (await api(`/api/travel/posts/${fbId}/report`, b.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "점검" }) })).status === 404);
    check("갈래가 없으면 받지 않는다", (await api("/api/travel/posts", c.token, { method: "POST", body: form({ kind: "feedback", body: "갈래 없음" }) })).body?.error === "invalid");

    // 관리자만 본다. 공개 검수 목록(확인 기다림·공개 중·공개 멈춤)과 섞이지 않는다.
    const ov = await api("/api/travel/admin", adminToken);
    check("관리자 화면의 의견 목록(확인 전)에 보이고, 지워질 날이 붙는다", ov.status === 200 && ov.body.feedback?.unread?.some((p) => p.id === fbId && !!p.createdAt && !!p.expiresOn) && (ov.body.feedback?.unreadTotal ?? 0) >= 1);
    const inModeration = ov.status === 200 && [...ov.body.pending, ...ov.body.approved, ...ov.body.hidden].some((p) => p.kind === "feedback");
    check("관리자의 공개 검수 목록(확인 기다림·공개 중·공개 멈춤)에 의견이 섞이지 않는다", ov.status === 200 && !inModeration);
    check("여행자는 관리자 화면을 받을 수 없다", (await api("/api/travel/admin", c.token)).status === 403);

    // 승인은 서버와 데이터베이스 모두 막는다.
    check("관리자도 의견을 공개 승인할 수 없다(서버)", fbId ? (await admin(fbId, "approve")).status === 400 : false);
    check("의견에는 공개 멈춤 대신 확인 완료만 있다(서버)", fbId ? (await admin(fbId, "hide")).status === 400 : false);
    if (fbId) {
      const forced = await service.from("travel_posts").update({ status: "approved" }).eq("id", fbId);
      const stillPending = (await fbRow(fbId))?.status === "pending";
      check("서버 전용 키로 바로 고쳐도 데이터베이스가 의견의 승인을 막는다", !!forced.error && stillPending, forced.error?.code ?? "오류 없음(승인됨)");
      if (!forced.error) await service.from("travel_posts").delete().eq("id", fbId); // 막지 못했으면 시험 글을 바로 지운다
    }

    // 확인 전 보관: 보낸 지 89일에는 남고, 91일에는 만료 정리가 지운다(따로 보낸 의견으로).
    const old = await sendFeedback(c, `점검용 오래 둔 의견 ${randomBytes(2).toString("hex")}`);
    const oldId = old.body?.post?.id;
    const oldRow = oldId ? await fbRow(oldId) : null;
    if (oldId && oldRow) {
      const keep = await cleanupAt(oldId, Date.parse(oldRow.created_at) + 89 * 24 * HOUR);
      check("확인 전 의견은 보낸 지 89일을 기준으로 한 정리에서 남는다", keep.status === 200 && keep.body.found === 0 && (await exists(oldId)), JSON.stringify(keep.body));
      const drop = await cleanupAt(oldId, Date.parse(oldRow.created_at) + 91 * 24 * HOUR);
      check("확인 전 의견은 보낸 지 91일을 기준으로 한 정리에서 지워진다", drop.status === 200 && drop.body.removed === 1 && !(await exists(oldId)), JSON.stringify(drop.body));
    } else {
      check("오래 둔 의견을 건넬 수 있다", false, `status ${old.status} ${old.body?.error ?? ""}`);
    }

    // 확인 완료: 확인 시각은 데이터베이스의 now() 로 한 번만 적히고, 그때부터 168시간 뒤가 만료 시각이 된다.
    if (fbId) {
      const asked = Date.now();
      check("관리자가 확인 완료를 누른다", (await admin(fbId, "confirm")).status === 200);
      const done = await fbRow(fbId);
      const hours = done?.reviewed_at && done?.expires_at ? (Date.parse(done.expires_at) - Date.parse(done.reviewed_at)) / HOUR : NaN;
      check("확인하면 공개하지 않음 상태, 확인 시각, 확인한 때부터 168시간 뒤의 만료 시각", done?.status === "hidden" && !!done?.reviewed_at && Math.abs(hours - 168) < 0.001, `확인 ${done?.reviewed_at}, 만료 ${done?.expires_at}`);
      check("확인 시각은 확인을 누른 그때(데이터베이스 시각)다", !!done?.reviewed_at && Math.abs(Date.parse(done.reviewed_at) - asked) < 2 * 60_000, `확인 ${done?.reviewed_at}`);
      check("다시 확인 완료를 눌러도 확인 시각이 바뀌지 않는다", (await admin(fbId, "confirm")).status === 200 && (await fbRow(fbId))?.reviewed_at === done?.reviewed_at);
      await service.from("travel_posts").update({ reviewed_at: new Date(Date.now() + 365 * 24 * HOUR).toISOString() }).eq("id", fbId);
      check("확인 시각은 서버 전용 키로도 바꿀 수 없다(보관 기간을 늘릴 수 없다)", (await fbRow(fbId))?.reviewed_at === done?.reviewed_at);
      const back = await service.from("travel_posts").update({ status: "pending" }).eq("id", fbId);
      check("확인한 의견을 확인 전으로 되돌릴 수 없다(데이터베이스)", !!back.error && (await fbRow(fbId))?.status === "hidden", back.error?.code ?? "오류 없음");
      const ov2 = await api("/api/travel/admin", adminToken);
      check("관리자 화면의 의견 목록(확인함)으로 옮겨 가고, 지워지는 날이 보인다", ov2.body.feedback?.confirmed?.some((p) => p.id === fbId && !!p.reviewedAt && !!p.expiresOn) && ![...ov2.body.pending, ...ov2.body.hidden].some((p) => p.id === fbId));
      if (done?.reviewed_at) {
        const early = await cleanupAt(fbId, Date.parse(done.reviewed_at) + 167 * HOUR);
        check("확인한 지 167시간을 기준으로 하면 남는다", early.status === 200 && early.body.found === 0 && (await exists(fbId)), JSON.stringify(early.body));
        const run = await cleanupAt(fbId, Date.parse(done.reviewed_at) + 169 * HOUR);
        check("확인한 지 169시간을 기준으로 한 정리에서 지워진다", run.status === 200 && run.body.removed === 1 && !(await exists(fbId)), JSON.stringify(run.body));
      }
    }

    // 서버가 보낸 확인 시각은 쓰지 않는다: 서버 전용 키로 옛 날짜를 넣어 확인해도 데이터베이스의 지금 시각이 적힌다.
    const now2 = await sendFeedback(c, `점검용 확인 시각 ${randomBytes(2).toString("hex")}`);
    const now2Id = now2.body?.post?.id;
    if (now2Id) {
      await service.from("travel_posts").update({ status: "hidden", reviewed_at: "2000-01-01T00:00:00Z" }).eq("id", now2Id);
      const r2 = await fbRow(now2Id);
      check("확인 시각은 서버가 보낸 값이 아니라 데이터베이스의 now() 로 적힌다", !!r2?.reviewed_at && Date.parse(r2.reviewed_at) > Date.parse("2020-01-01"), `확인 ${r2?.reviewed_at}`);
    }

    // 본인만 지운다: 다른 여행자는 지울 수 없고, 보낸 사람은 지울 수 있다.
    const mine = await sendFeedback(c, `점검용 지울 의견 ${randomBytes(2).toString("hex")}`);
    const mineId = mine.body?.post?.id;
    if (mineId) {
      check("다른 여행자는 남의 의견을 지울 수 없다", (await api(`/api/travel/posts/${mineId}`, b.token, { method: "DELETE" })).status === 403 && (await exists(mineId)));
      check("보낸 사람은 자기 의견을 지울 수 있다", (await api(`/api/travel/posts/${mineId}`, c.token, { method: "DELETE" })).status === 200 && !(await exists(mineId)));
    } else {
      check("지울 의견을 건넬 수 있다", false, `status ${mine.status} ${mine.body?.error ?? ""}`);
    }

    // 확인을 기다리는 의견이 쌓이지 않게: 한 사람에 5개까지. 의견은 다른 글의 검수 대기 수에 세지 않는다.
    const d = await anonymous();
    users.push(d.id);
    let accepted = 0;
    for (let i = 0; i < 5; i++) {
      const sent = await sendFeedback(d, `점검용 쌓임 ${i} ${randomBytes(2).toString("hex")}`);
      if (sent.status === 200) accepted++;
    }
    const sixth = await sendFeedback(d, `점검용 여섯째 ${randomBytes(2).toString("hex")}`);
    check("확인을 기다리는 의견은 한 사람에 5개까지 받는다", accepted === 5 && sixth.status === 429 && sixth.body?.error === "too_many_feedback", `받음 ${accepted}, 여섯째 ${sixth.status} ${sixth.body?.error ?? ""}`);
  }

  console.log("\n[5] 지우기와 만료 정리(보관 기간 7일 = 168시간)");

  if (cardId) {
    check("건넨 사람이 직접 지운다", (await api(`/api/travel/posts/${cardId}`, a.token, { method: "DELETE" })).status === 200);
    check("지우면 표의 줄과 사진·썸네일 파일이 함께 없어진다", !(await exists(cardId)) && (await folder(cardId)) === 0);
  }

  check("비밀 값 없이는 정리를 돌릴 수 없다", (await api("/api/travel/cleanup", null)).status === 403);

  // 사진·썸네일·소리를 모두 가진 숲의 발견 한 건으로 만료를 확인한다.
  const full = await api("/api/travel/posts", b.token, {
    method: "POST",
    body: form({ kind: "forest", visitedOn: today, category: "flower", area: "야외식물원 근처", body: "점검용: 만료 확인" }, { photo: [TINY_JPEG, "photo.jpg", "image/jpeg"], thumb: [TINY_JPEG, "thumb.jpg", "image/jpeg"], audio: [wav(1), "audio.wav", "audio/wav"] }),
  });
  const fullId = full.body?.post?.id;
  if (fullId) {
    made.push(fullId);
    // 예전에 건넨 것처럼 소리가 딸린 게시물도 그대로 저장되고 들을 수 있다(예전 자료와의 호환).
    check("사진에 딸린 소리 파일을 잠깐 유효한 주소로 받을 수 있다", Math.abs((full.body.post.audioSeconds ?? 0) - 1) < 0.1 && (await fetch(full.body.post.audioUrl)).status === 200);
    // 서버가 실제로 매긴 만료 시각을 읽어, 그 한 시간 전과 한 시간 뒤를 기준으로 정리를 돌려 본다.
    const row = (await service.from("travel_posts").select("created_at,expires_at").eq("id", fullId).single()).data;
    const keptHours = (Date.parse(row.expires_at) - Date.parse(row.created_at)) / 3600_000;
    check("숲의 발견의 만료 시각이 건넨 때부터 168시간(7일) 뒤다", Math.abs(keptHours - 168) < 0.001, `서버가 매긴 보관 시간: ${keptHours.toFixed(3)}시간`);
    const hourBefore = new Date(Date.parse(row.expires_at) - 3600_000).toISOString();
    const hourAfter = new Date(Date.parse(row.expires_at) + 3600_000).toISOString();
    const before = await folder(fullId);
    const early = await api(`/api/travel/cleanup?only=${fullId}&asOf=${encodeURIComponent(hourBefore)}`, cron);
    check("만료 한 시간 전을 기준으로 하면 지워지지 않는다", early.status === 200 && early.body.found === 0 && (await exists(fullId)) && (await folder(fullId)) === 3, JSON.stringify(early.body));
    const run = await api(`/api/travel/cleanup?only=${fullId}&asOf=${encodeURIComponent(hourAfter)}`, cron);
    check("만료 한 시간 뒤를 기준으로 한 정리가 만료된 게시물을 찾아 지운다", run.status === 200 && run.body.removed === 1, JSON.stringify(run.body));
    check("표의 줄과 사진·썸네일·소리 파일이 함께 없어진다", before === 3 && !(await exists(fullId)) && (await folder(fullId)) === 0, `정리 전 파일 ${before}개`);
  } else {
    check("만료 확인용 게시물을 건넬 수 있다", false, `status ${full.status} ${full.body?.error ?? ""}`);
  }
  // 책갈피와 자물쇠도 건넨 때부터 7일이다(10차). 데이터베이스는 이 둘의 만료 시각을 비워 두고, 서버 코드가 건넨 때로 센다.
  if (lockId) {
    const row = (await service.from("travel_posts").select("created_at,expires_at").eq("id", lockId).single()).data;
    check("자물쇠는 데이터베이스의 만료 시각이 비어 있다(구조를 바꾸지 않았다)", row.expires_at === null);
    await api(`/api/travel/admin/posts/${lockId}`, adminToken, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve" }) });
    const shown = (await api("/api/travel/posts?kind=lock", b.token)).body.posts.find((p) => p.id === lockId);
    // 17차 검토: 사라지는 날은 서울 날짜다.
    const expectDay = new Date(Date.parse(row.created_at) + 168 * 3600_000 + 9 * 3600_000).toISOString().slice(0, 10);
    check("공개 자물쇠에 사라지는 날(건넨 때부터 7일 뒤)이 붙는다", shown?.expiresOn === expectDay, `받은 값 ${shown?.expiresOn}, 기대 ${expectDay}`);
    const hourBefore = new Date(Date.parse(row.created_at) + 167 * 3600_000).toISOString();
    const hourAfter = new Date(Date.parse(row.created_at) + 169 * 3600_000).toISOString();
    const early = await api(`/api/travel/cleanup?only=${lockId}&asOf=${encodeURIComponent(hourBefore)}`, cron);
    check("자물쇠는 건넨 지 167시간을 기준으로 하면 지워지지 않는다", early.status === 200 && early.body.found === 0 && (await exists(lockId)), JSON.stringify(early.body));
    const run = await api(`/api/travel/cleanup?only=${lockId}&asOf=${encodeURIComponent(hourAfter)}`, cron);
    check("자물쇠는 건넨 지 169시간을 기준으로 한 정리에서 지워진다", run.status === 200 && run.body.removed === 1 && !(await exists(lockId)), JSON.stringify(run.body));
  }
  {
    const quote = await api("/api/travel/posts", a.token, { method: "POST", body: form({ kind: "bookmark", bookTitle: "점검용 책", bookAuthor: "점검용 저자", quote: `점검용 문장 ${randomBytes(3).toString("hex")}`, body: "" }) });
    const quoteId = quote.body?.post?.id;
    if (quoteId) {
      made.push(quoteId);
      const row = (await service.from("travel_posts").select("created_at").eq("id", quoteId).single()).data;
      check("책속 문장은 건네자마자 공개되지 않는다(확인 대기)", quote.body.post.status === "pending" && !(await api("/api/travel/posts?kind=bookmark", b.token)).body.posts.some((p) => p.id === quoteId));
      const early = await api(`/api/travel/cleanup?only=${quoteId}&asOf=${encodeURIComponent(new Date(Date.parse(row.created_at) + 167 * 3600_000).toISOString())}`, cron);
      check("책속 문장은 건넨 지 167시간을 기준으로 하면 지워지지 않는다", early.status === 200 && early.body.found === 0 && (await exists(quoteId)), JSON.stringify(early.body));
      const run = await api(`/api/travel/cleanup?only=${quoteId}&asOf=${encodeURIComponent(new Date(Date.parse(row.created_at) + 169 * 3600_000).toISOString())}`, cron);
      check("책속 문장은 건넨 지 169시간을 기준으로 한 정리에서 지워진다", run.status === 200 && run.body.removed === 1 && !(await exists(quoteId)), JSON.stringify(run.body));
    } else {
      check("점검용 책속 문장을 건넬 수 있다", false, `status ${quote.status} ${quote.body?.error ?? ""}`);
    }
  }

  // 지우다 멈춘 것(파일은 남고 줄은 "지우는 중")을 일부러 만들어, 다음 정리가 다시 처리하는지 본다.
  if (findId) {
    await service.from("travel_posts").update({ status: "deleting", cleanup_attempts: 1, last_cleanup_at: new Date().toISOString() }).eq("id", findId);
    check("지우는 중인 것은 누구에게도 보이지 않는다", !(await api("/api/travel/posts?kind=forest", a.token)).body.posts.some((p) => p.id === findId));
    const overview3 = await api("/api/travel/admin", adminToken);
    check("관리자 화면에 실패한 정리가 드러난다", overview3.body.cleanup.deleting >= 1 && overview3.body.cleanup.failures >= 1);
    const retry = await api(`/api/travel/cleanup?only=${findId}&asOf=${encodeURIComponent(new Date().toISOString())}`, cron);
    check("다음 정리가 실패했던 것을 다시 처리해 사진 파일까지 지운다", retry.status === 200 && retry.body.removed === 1 && !(await exists(findId)) && (await folder(findId)) === 0);
  }
} catch (error) {
  check("검증 도중 예외가 나지 않는다", false, String(error?.message ?? error));
} finally {
  // 시험으로 만든 것을 모두 지운다.
  for (const id of made) {
    const files = ((await service.storage.from("travel-media").list(id)).data ?? []).map((f) => `${id}/${f.name}`);
    if (files.length) await service.storage.from("travel-media").remove(files);
    await service.from("travel_posts").delete().eq("id", id);
  }
  for (const id of users) {
    await service.from("travel_posts").delete().eq("author_id", id);
    // 18차 후속: 사진첩 표가 있는 시험 환경이면 그 계정의 사진첩 줄·파일·신고도 지운다(계정 삭제를 막지 않게).
    const album = await service.from("travel_album").select("id").eq("owner_id", id);
    for (const row of album.data ?? []) {
      const folder = row.id;
      const files = ((await service.storage.from("travel-album").list(folder)).data ?? []).map((f) => `${folder}/${f.name}`);
      if (files.length) await service.storage.from("travel-album").remove(files);
      await service.from("travel_album").delete().eq("id", row.id);
    }
    if (!album.error) await service.from("travel_album_reports").delete().eq("reporter_id", id);
    await service.from("travel_admins").delete().eq("user_id", id);
    await service.auth.admin.deleteUser(id);
  }
}

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length}건 가운데 ${results.length - failed}건 통과, ${failed}건 실패`);
process.exit(failed ? 1 : 0);
