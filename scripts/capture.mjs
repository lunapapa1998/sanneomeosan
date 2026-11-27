// 화면 점검용 캡처 도구.
// 로컬 서버(npm run dev)를 켜 둔 상태에서 실행한다: node scripts/capture.mjs [이름 ...]
// 결과는 docs/screenshots/ 에 저장된다. 설치된 Chrome을 그대로 쓴다.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs", "screenshots");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const only = process.argv.slice(2);

const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const phonePortrait = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const phoneLandscape = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function enter(page) {
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await page.waitForTimeout(3200);
}

const shots = [
  { name: "01-entry-desktop", device: desktop, url: "/?quality=high", run: async () => {} },
  { name: "02-walk-desktop", device: desktop, url: "/?quality=high", run: enter },
  {
    name: "03-walking-desktop",
    device: desktop,
    url: "/?quality=high",
    run: async (page) => {
      await enter(page);
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(4200);
      await page.keyboard.up("KeyW");
      await page.waitForTimeout(600);
    },
  },
  {
    name: "04-bench-view-desktop",
    device: desktop,
    url: "/?quality=high&spawn=view",
    run: async (page) => {
      await enter(page);
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(2600);
      await page.keyboard.up("KeyW");
      await page.waitForTimeout(400);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(2800);
    },
  },
  { name: "05-peak-desktop", device: desktop, url: "/?quality=high&spawn=peak", run: enter },
  { name: "06-rest-desktop", device: desktop, url: "/?quality=high&spawn=rest", run: enter },
  {
    name: "07-cairn-desktop",
    device: desktop,
    url: "/?quality=high&spawn=cairn",
    run: async (page) => {
      await enter(page);
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(500);
      await page.keyboard.up("KeyW");
      await page.waitForTimeout(500);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(700);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(900);
    },
  },
  {
    name: "08-sign-desktop",
    device: desktop,
    url: "/?quality=high",
    run: async (page) => {
      await enter(page);
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(1500);
      await page.keyboard.up("KeyW");
      await page.waitForTimeout(500);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(800);
    },
  },
  { name: "10-entry-phone", device: phonePortrait, url: "/?quality=high", run: async () => {} },
  { name: "11-walk-phone", device: phonePortrait, url: "/?quality=high", run: enter },
  { name: "12-entry-phone-landscape", device: phoneLandscape, url: "/?quality=high", run: async () => {} },
  { name: "13-walk-phone-landscape", device: phoneLandscape, url: "/?quality=high&spawn=view", run: enter },
  { name: "20-fallback", device: desktop, url: "/?webgl=off", run: async () => {} },
  { name: "21-text-tour-phone", device: phonePortrait, url: "/?view=text", run: async () => {} },
  {
    name: "22-menu-desktop",
    device: desktop,
    url: "/?quality=high",
    run: async (page) => {
      await enter(page);
      await page.getByRole("button", { name: "안내와 설정 열기" }).click();
      await page.waitForTimeout(500);
    },
  },
];

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"],
});

let failures = 0;
for (const shot of shots) {
  if (only.length && !only.some((key) => shot.name.includes(key))) continue;
  const context = await browser.newContext(shot.device);
  const page = await context.newPage();
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on("pageerror", (err) => problems.push(`[pageerror] ${err.message}`));
  try {
    await page.goto(base + shot.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(shot.url.includes("webgl=off") || shot.url.includes("view=text") ? 800 : 3500);
    await shot.run(page);
    await page.screenshot({ path: path.join(outDir, `${shot.name}.png`) });
    console.log(`저장: ${shot.name}.png${problems.length ? `  (콘솔 메시지 ${problems.length}건)` : ""}`);
  } catch (err) {
    failures++;
    console.log(`실패: ${shot.name}: ${err.message.split("\n")[0]}`);
  }
  for (const p of problems.slice(0, 6)) console.log("   " + p.slice(0, 300));
  await context.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
