// 18차 후속: 관리자 화면의 "새 엽서" 탭을 시험용 서버에서 찍는다(기록용).
//
//   node scripts/capture-album-admin.mjs --env <시험용 환경 파일> [앱 주소, 기본 http://localhost:3100]
//
// scripts/verify-album.mjs 와 같은 보호 장치: 환경 파일의 Supabase 주소와 앱 주소가 모두 이 컴퓨터 안이어야 한다(운영 거절).
// 시험용 여행자 둘과 관리자 하나를 만들어, 사진 한 장을 엽서로 넣고 다른 여행자가 신고한 상태를 찍은 뒤 모두 지운다.
// 사진은 이 도구가 만든 색 띠 그림이고, 메시지는 "기획 검토용 샘플"이라고 적는다(실제 여행자의 글이 아니다).
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import sharp from "sharp";
import { envFileArg, requireTestEnv } from "./lib/test-env.mjs";

const argv = process.argv.slice(2);
const envAt = argv.indexOf("--env");
const base = argv.find((a, i) => !a.startsWith("--") && (envAt < 0 || i !== envAt + 1)) ?? "http://localhost:3100";
const target = requireTestEnv({ envFile: envFileArg(argv), appUrl: base, required: [] });
const service = createClient(target.url, target.secret, { auth: { persistSession: false, autoRefreshToken: false } });
const users = [];

async function anonymous() {
  const client = createClient(target.url, target.publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  users.push(data.user.id);
  return { id: data.user.id, token: data.session.access_token };
}
async function api(path, token, init = {}) {
  const response = await fetch(`${base}${path}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  return response.json().catch(() => null);
}
async function band(width, height) {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      raw[i] = 80 + (x * 120) / width;
      raw[i + 1] = 140 + (y * 80) / height;
      raw[i + 2] = 120;
    }
  return sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 80 }).toBuffer();
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const a = await anonymous();
  const b = await anonymous();
  const form = new FormData();
  form.set("space", "cablecar");
  form.set("place", "남산케이블카");
  form.set("season", "winter");
  form.set("photo", new Blob([await band(640, 400)], { type: "image/jpeg" }), "photo.jpg");
  form.set("thumb", new Blob([await band(240, 150)], { type: "image/jpeg" }), "thumb.jpg");
  const saved = await api("/api/travel/album", a.token, { method: "POST", body: form });
  const id = saved.photo.id;
  await api(`/api/travel/album/${id}/post`, a.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: "기획 검토용 샘플 엽서", nickname: "검토용" }) });
  await api(`/api/travel/album/${id}/report`, b.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "남산과 관계없거나 불편한 내용이에요" }) });

  const email = `capture-${randomBytes(5).toString("hex")}@sanneomeosan.invalid`;
  const password = randomBytes(18).toString("base64url");
  const admin = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (admin.error) throw admin.error;
  users.push(admin.data.user.id);
  await service.from("travel_admins").insert({ user_id: admin.data.user.id });

  for (const [label, opts] of [
    ["pc", { viewport: { width: 1440, height: 900 } }],
    ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ]) {
    const page = await (await browser.newContext(opts)).newPage();
    // 자동화 브라우저는 ?server=on 이 있어야(그리고 Supabase 가 이 컴퓨터 안이어야) 서버에 연결한다(src/lib/supabase.ts). 없으면 로그인 창이 뜨지 않는다.
    await page.goto(`${base}/admin?server=on`);
    await page.getByLabel("아이디(이메일 형식)").fill(email);
    await page.getByLabel("비밀번호").fill(password);
    await page.getByRole("button", { name: "로그인" }).click();
    await page.getByRole("button", { name: /^새 엽서/ }).click({ timeout: 30_000 });
    await page.getByText("기획 검토용 샘플 엽서").waitFor({ timeout: 15_000 });
    await page.screenshot({ path: `docs/screenshots/work/h-admin-album-${label}.png`, fullPage: label === "phone" });
    console.log(`저장: docs/screenshots/work/h-admin-album-${label}.png`);
    await page.context().close();
  }
} finally {
  await browser.close();
  for (const id of users) {
    const rows = (await service.from("travel_album").select("id").eq("owner_id", id)).data ?? [];
    for (const row of rows) {
      const names = ((await service.storage.from("travel-album").list(row.id)).data ?? []).map((f) => `${row.id}/${f.name}`);
      if (names.length) await service.storage.from("travel-album").remove(names);
      await service.from("travel_album").delete().eq("id", row.id);
    }
    await service.from("travel_album_reports").delete().eq("reporter_id", id);
    await service.from("travel_admins").delete().eq("user_id", id);
    await service.auth.admin.deleteUser(id);
  }
  console.log("정리: 시험 계정·사진·신고를 지웠습니다.");
}
