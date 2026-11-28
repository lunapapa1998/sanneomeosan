// 함께 걷기 화면을 찍는다: 두 개의 독립된 브라우저 세션이 실제 서버로 같은 공간에 들어간다.
// 사용: node scripts/capture-together.mjs [공간=dullegil]   (로컬 서버가 켜져 있어야 한다)
import { chromium } from "@playwright/test";

const space = process.argv[2] ?? "dullegil";
const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"] });

async function open(name, viewport) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript((nickname) => {
    const key = "sanneomeosan:v1:profile";
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, JSON.stringify({ nickname, visits: 1 }));
  }, name);
  const page = await context.newPage();
  await page.goto(`http://localhost:3000/?quality=high&server=on&space=${space}`);
  await page.locator(".hud-place-name").waitFor();
  return page;
}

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
await browser.close();
console.log("saved");
