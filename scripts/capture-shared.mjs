// 공동 콘텐츠가 실제 서버에서 동작하는 모습을 찍는다(로컬 서버 + 실제 Supabase).
//   node scripts/capture-shared.mjs
//
// "기획 검토용 샘플"이라고 적은 게시물 두 건(사진 한 장, 소리 하나)을 시험용 여행자로 건네고,
// 관리자 화면에서 승인한 뒤, 객실 액자·엽서·숲의 침대의 소리 고르기를 찍고, 관리자 화면에서 지운다.
// 사진은 화면에서 그린 그림이고 소리는 기계음이다. 실제 여행자의 글이나 남산의 사진·소리가 아니다.
// 끝나면 시험용 여행자와 게시물이 서버에 남지 않는다.
import { chromium, devices } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { envFileArg, requireTestEnv } from "./lib/test-env.mjs";

// 18차(운영 서버 보호): 이 스크립트는 게시물을 실제로 건네고 관리자 화면에서 승인하므로, 이 컴퓨터 안의 시험용 Supabase 에서만 돈다.
//   node scripts/capture-shared.mjs --env <시험용 환경 파일>      (앱은 시험용 환경으로 3100번에 띄워 둔다. 바꾸려면 BASE_URL)
// 운영 설정(.env.local)과 관리자 로그인 파일(.admin-login.txt)은 읽지 않는다. 시험용 관리자의 아이디와 비밀번호는
// 시험 환경 파일의 E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD 에 적는다. 없으면 시작하지 않는다.
// 아래 검증은 브라우저를 열거나 계정을 만들기 전에 끝난다.
const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const target = requireTestEnv({ envFile: envFileArg(process.argv.slice(2)), appUrl: BASE, required: ["E2E_ADMIN_EMAIL", "E2E_ADMIN_PASSWORD"] });
const service = createClient(target.url, target.secret, { auth: { persistSession: false, autoRefreshToken: false } });
const login = { 아이디: target.values.E2E_ADMIN_EMAIL, 비밀번호: target.values.E2E_ADMIN_PASSWORD };
const SAMPLE = "기획 검토용 샘플";
const shot = (page, name) => page.screenshot({ path: `docs/screenshots/${name}.jpg`, type: "jpeg", quality: 85 });

const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"] });
const traveler = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await traveler.addInitScript((nickname) => {
  const key = "sanneomeosan:v1:profile";
  if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, JSON.stringify({ nickname, visits: 1 }));
}, "샘플 여행자");
const page = await traveler.newPage();
let userId = null;

try {
  // 1) 아무것도 없는 실제 상태
  await page.goto(`${BASE}/?view=text&server=on&open=shared:lock`);
  await page.locator(".shared-empty").waitFor();
  await shot(page, "92-shared-lock-empty-pc");

  // 2) 사진 한 장 건네기(화면에서 그린 그림)
  await page.goto(`${BASE}/?view=text&server=on&open=shared:postcard`);
  await page.getByRole("button", { name: "나의 남산 건네기" }).first().click();
  const png = await page.evaluate((label) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    const sky = ctx.createLinearGradient(0, 0, 0, 1200);
    sky.addColorStop(0, "#F2C94C");
    sky.addColorStop(0.55, "#E8604F");
    sky.addColorStop(1, "#345443");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1600, 1200);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 96px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, 800, 620);
    return canvas.toDataURL("image/png").split(",")[1];
  }, SAMPLE);
  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "sample.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.getByAltText("고른 사진 미리 보기").waitFor();
  await page.getByLabel("짧은 이야기 (선택)").fill(`${SAMPLE}: 화면에서 그린 그림입니다. 실제 남산 사진이 아닙니다.`);
  await page.getByLabel(/공개하는 데 동의/).check();
  await shot(page, "93-shared-postcard-compose-pc");
  await page.getByRole("button", { name: "사진 건네기" }).click();
  await page.locator(".shared-card", { hasText: SAMPLE }).waitFor();
  userId = await page.evaluate(() => JSON.parse(window.localStorage.getItem("sanneomeosan:v1:auth") ?? "{}").user?.id ?? null);
  await shot(page, "94-shared-postcard-pending-pc");

  // 3) 소리 하나 건네기(2초짜리 기계음)
  await page.goto(`${BASE}/?view=text&server=on&open=shared:forest`);
  await page.getByRole("button", { name: "발견 건네기" }).first().click();
  const rate = 44100;
  const seconds = 4;
  const wav = Buffer.alloc(44 + rate * seconds * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + rate * seconds * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(rate * seconds * 2, 40);
  for (let i = 0; i < rate * seconds; i++) wav.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * (900 + 300 * Math.sin(i / 3000))) * 3000), 44 + i * 2);
  await page.locator('input[type="file"][accept="audio/*"]').setInputFiles({ name: "sample.wav", mimeType: "audio/wav", buffer: wav });
  await page.getByRole("button", { name: "담은 소리 듣기" }).waitFor();
  await page.getByRole("button", { name: "바람·빗소리" }).click();
  await page.getByLabel("짧은 이야기 (선택)").fill(`${SAMPLE}: 기계로 만든 소리입니다. 실제 남산의 소리가 아닙니다.`);
  await page.getByLabel(/공개하는 데 동의/).check();
  await page.getByRole("button", { name: "발견 건네기" }).last().click();
  await page.locator(".shared-card", { hasText: SAMPLE }).waitFor();

  // 4) 관리자 화면: 확인 기다림, 승인
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const admin = await adminContext.newPage();
  await admin.goto(`${BASE}/admin`);
  await admin.getByLabel("아이디(이메일 형식)").waitFor();
  await shot(admin, "95-admin-login-pc");
  await admin.getByLabel("아이디(이메일 형식)").fill(login["아이디"]);
  await admin.getByLabel("비밀번호").fill(login["비밀번호"]);
  await admin.getByRole("button", { name: "로그인" }).click();
  await admin.locator(".admin-item").first().waitFor();
  await admin.waitForTimeout(800);
  await shot(admin, "96-admin-pending-pc");
  for (let i = 0; i < 2; i++) {
    await admin.locator(".admin-item", { hasText: SAMPLE }).first().getByRole("button", { name: "공개 승인" }).click();
    await admin.waitForTimeout(1500);
  }
  await admin.getByRole("button", { name: "저장과 정리" }).click();
  await admin.waitForTimeout(500);
  await shot(admin, "97-admin-state-pc");

  // 5) 공개된 모습: 목록, 엽서
  await page.goto(`${BASE}/?view=text&server=on&open=shared:postcard`);
  await page.locator(".shared-card", { hasText: SAMPLE }).waitFor();
  await page.getByRole("button", { name: /사진 크게 보기/ }).first().click();
  await page.getByRole("dialog", { name: /의 엽서/ }).waitFor();
  await page.waitForTimeout(600);
  await shot(page, "98-shared-postcard-open-pc");

  // 6) 케이블카 객실의 액자와 "액자 속 사진 보기"
  // 액자가 걸린 벽이 보이도록 객실 안의 맞은편 위에서 본다(점검용 ?peek).
  await page.goto(`${BASE}/?quality=high&server=on&space=cablecar&spawn=board&peek=${process.env.PEEK ?? "-1.0,1.5,0.1"}`);
  await page.locator(".hud-place-name").waitFor();
  await page.waitForTimeout(2500);
  await page.keyboard.press("KeyE");
  await page.getByRole("button", { name: "안에서 보기" }).click();
  await page.waitForTimeout(3500);
  await shot(page, "99-cablecar-frame-pc");
  const frameButton = page.getByRole("button", { name: "액자 속 사진 보기" });
  console.log("액자 속 사진 보기 버튼:", await frameButton.count());
  if (await frameButton.count()) {
    await frameButton.click();
    await page.getByRole("dialog", { name: /의 엽서/ }).waitFor();
    await page.waitForTimeout(500);
    await shot(page, "100-cablecar-frame-postcard-pc");
  }

  // 7) 숲의 침대: 어떤 소리를 들을지 고르기
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const mobile = await phone.newPage();
  await mobile.goto(`${BASE}/?quality=low&server=on&space=dullegil&spawn=bed`);
  await mobile.locator(".hud-place-name").waitFor();
  await mobile.waitForTimeout(2200);
  await mobile.getByRole("button", { name: "명상하기" }).click();
  await mobile.getByText("오늘은 어떤 숲에 머물까요?").click();
  await mobile.locator(".forest-sound").nth(1).click();
  await mobile.getByRole("button", { name: /녹음 듣기/ }).waitFor();
  await mobile.waitForTimeout(600);
  await shot(mobile, "101-forest-bed-sounds-phone");
  console.log("침대에서 고를 수 있는 소리 수:", await mobile.locator(".forest-sound").count());

  // 8) 관리자가 샘플을 지운다
  await admin.getByRole("button", { name: /공개 중/ }).click();
  for (let i = 0; i < 2; i++) {
    const item = admin.locator(".admin-item", { hasText: SAMPLE }).first();
    await item.getByRole("button", { name: "삭제" }).click();
    await item.getByRole("button", { name: "지울게요" }).click();
    await admin.waitForTimeout(2000);
  }
  console.log("관리자 화면에 남은 샘플:", await admin.locator(".admin-item", { hasText: SAMPLE }).count());
} finally {
  // 무슨 일이 있어도 샘플과 시험용 여행자는 남기지 않는다.
  if (userId) {
    const posts = await service.from("travel_posts").select("id").eq("author_id", userId);
    for (const post of posts.data ?? []) {
      const files = ((await service.storage.from("travel-media").list(post.id)).data ?? []).map((f) => `${post.id}/${f.name}`);
      if (files.length) await service.storage.from("travel-media").remove(files);
      await service.from("travel_posts").delete().eq("id", post.id);
    }
    await service.auth.admin.deleteUser(userId);
  }
  const left = await service.from("travel_posts").select("id", { count: "exact", head: true });
  console.log("서버에 남은 게시물 수:", left.count);
  await browser.close();
}
