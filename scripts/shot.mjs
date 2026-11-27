// 한 장면을 빠르게 찍어 보는 점검 도구. 로컬 서버(npm run dev)가 켜져 있어야 한다.
//
//   node scripts/shot.mjs "<주소 뒤 옵션>" <저장할 파일 이름> [--phone] [--landscape] [--do "동작,동작,..."]
//
// 예) node scripts/shot.mjs "space=library&quality=high" library-01
//     node scripts/shot.mjs "space=dullegil&spawn=bed&quality=high" bed-lie --do "W:1200,E,wait:2500"
//     node scripts/shot.mjs "space=summit" summit-phone --phone --do "click:공간 선택 열기"
//
// 동작: "W:1200"(키를 1.2초 누름), "E"(키 한 번), "wait:1500", "click:버튼 이름", "drag:200,-80"(화면 끌기)
// 결과는 docs/screenshots/work/ 에 저장된다(검수용 임시 폴더, 깃에 올리지 않는다).
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs", "screenshots", "work");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const args = process.argv.slice(2);
const query = args[0] ?? "";
const name = args[1] ?? "shot";
const phone = args.includes("--phone");
const landscape = args.includes("--landscape");
const doIndex = args.indexOf("--do");
const steps = doIndex >= 0 ? (args[doIndex + 1] ?? "").split(",").map((s) => s.trim()).filter(Boolean) : [];

const KEY = { W: "KeyW", A: "KeyA", S: "KeyS", D: "KeyD", E: "KeyE", Esc: "Escape", Enter: "Enter", Space: "Space" };
const device = phone
  ? { viewport: landscape ? { width: 844, height: 390 } : { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"],
});
const context = await browser.newContext(device);
const page = await context.newPage();
const problems = [];
page.on("console", (msg) => {
  const text = msg.text();
  if ((msg.type() === "error" || msg.type() === "warning") && !text.includes("THREE.Clock")) problems.push(`[${msg.type()}] ${text}`);
});
page.on("pageerror", (err) => problems.push(`[pageerror] ${err.message}`));

let failed = false;
try {
  await page.goto(`${base}/?${query}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);
  for (const step of steps) {
    const [head, value] = step.split(/:(.*)/s);
    if (head === "wait") await page.waitForTimeout(Number(value));
    else if (head === "click") await page.getByRole("button", { name: value }).first().click();
    else if (head === "text") await page.getByText(value, { exact: true }).first().click();
    else if (head === "drag") {
      const [dx, dy] = value.split(/\s*[x ]\s*|,/).map(Number);
      const { width, height } = device.viewport;
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.down();
      await page.mouse.move(width / 2 + dx, height / 2 + (dy || 0), { steps: 8 });
      await page.mouse.up();
    } else if (value) {
      await page.keyboard.down(KEY[head] ?? head);
      await page.waitForTimeout(Number(value));
      await page.keyboard.up(KEY[head] ?? head);
      await page.waitForTimeout(250);
    } else {
      await page.keyboard.press(KEY[head] ?? head);
      await page.waitForTimeout(400);
    }
  }
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  console.log(`저장: ${path.relative(root, file)}`);
} catch (err) {
  failed = true;
  console.log(`실패: ${err.message.split("\n")[0]}`);
}
for (const p of problems.slice(0, 8)) console.log("  " + p.slice(0, 300));
await browser.close();
process.exit(failed ? 1 : 0);
