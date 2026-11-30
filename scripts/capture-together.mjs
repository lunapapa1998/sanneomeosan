// 함께 걷기 화면을 찍는다: 두 개의 독립된 브라우저 세션이 실시간 서버로 같은 공간에 들어간다.
//   node scripts/capture-together.mjs --env <시험용 환경 파일> [공간=dullegil]
//
// 18차(운영 서버 보호): 익명 여행자 두 명을 실제로 만들므로, 이 컴퓨터 안의 시험용 Supabase 에서만 돈다.
// 앱은 시험용 환경으로 3100번에 띄워 둔다(바꾸려면 BASE_URL). 운영 설정(.env.local)은 읽지 않는다.
// 아래 검증은 브라우저를 열거나 계정을 만들기 전에 끝난다. 만든 계정은 끝나면(실패해도) 지운다.
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { envFileArg, requireTestEnv } from "./lib/test-env.mjs";

const args = process.argv.slice(2);
const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const target = requireTestEnv({ envFile: envFileArg(args), appUrl: BASE });
const envAt = args.indexOf("--env");
const space = args.find((a, i) => !a.startsWith("--") && (envAt < 0 || i !== envAt + 1)) ?? "dullegil";
const service = createClient(target.url, target.secret, { auth: { persistSession: false, autoRefreshToken: false } });
const made = [];
const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"] });

async function open(name, viewport) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript((nickname) => {
    const key = "sanneomeosan:v1:profile";
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, JSON.stringify({ nickname, visits: 1 }));
  }, name);
  const page = await context.newPage();
  await page.goto(`${BASE}/?quality=high&server=on&space=${space}`);
  await page.locator(".hud-place-name").waitFor();
  // 익명 로그인이 끝나 번호가 저장되면 바로 정리 목록에 올린다.
  const id = await (
    await page.waitForFunction(() => JSON.parse(window.localStorage.getItem("sanneomeosan:v1:auth") ?? "{}").user?.id ?? null, null, { timeout: 30000 })
  ).jsonValue();
  made.push(id);
  return page;
}

try {
  const me = await open("느긋한 산책자", { width: 1280, height: 800 });
  const other = await open("새벽의 솔방울", { width: 900, height: 600 });
  await me.locator(".hud-together").waitFor({ timeout: 30000 });
  // 다른 여행자가 앞으로 걸어 나가 화면 안에 들어오게 한다.
  await other.keyboard.down("KeyW");
  await other.waitForTimeout(1300);
  await other.keyboard.up("KeyW");
  await other.keyboard.down("KeyD");
  await other.waitForTimeout(500);
  await other.keyboard.up("KeyD");
  await me.waitForTimeout(1500);
  await me.screenshot({ path: `docs/screenshots/90-together-${space}-pc.jpg`, quality: 85, type: "jpeg" });
  await me.getByRole("button", { name: "더보기" }).click();
  await me.getByText("함께 여행하는 사람들").click();
  await me.waitForTimeout(400);
  await me.screenshot({ path: `docs/screenshots/91-together-list-pc.jpg`, quality: 85, type: "jpeg" });
  console.log("saved");
} finally {
  await browser.close();
  // 만든 익명 여행자를 지운다(이 목록의 번호만 다룬다). 지우지 못하면 알린다.
  for (const id of made) {
    const { error } = await service.auth.admin.deleteUser(id);
    if (error) console.error("시험 계정을 지우지 못했습니다:", error.message);
  }
}
