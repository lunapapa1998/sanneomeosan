// 한 장면을 빠르게 찍어 보는 점검 도구. 로컬 서버(npm run dev)가 켜져 있어야 한다.
//
//   node scripts/shot.mjs "<주소 뒤 옵션>" <저장할 파일 이름> [--phone] [--landscape] [--do "동작,동작,..."] [--sample-locks 개수]
//
// 예) node scripts/shot.mjs "space=library&quality=high" library-01
//     node scripts/shot.mjs "space=dullegil&spawn=bed&quality=high" bed-lie --do "W:1200,E,wait:2500"
//     node scripts/shot.mjs "space=summit" summit-phone --phone --do "click:공간 선택 열기"
//
// 동작: "W:1200"(키를 1.2초 누름), "E"(키 한 번), "wait:1500", "click:버튼 이름", "drag:200,-80"(화면 끌기), "visit:자리 이름"(그 자리에 앉기)
// 결과는 docs/screenshots/work/ 에 저장된다(검수용 임시 폴더, 깃에 올리지 않는다).
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs", "screenshots", "work");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const args = process.argv.slice(2);
// 18차(운영 서버 보호): 샘플 자물쇠는 서버에 연결하지 않는 모의 방식(?server=mock)으로 본다. 응답은 이 도구가 끼워 준다.
// 예전에는 server=on 을 붙여야 해서, 화면만 찍는데도 자동화 브라우저가 운영에 익명 계정을 만들 수 있었다.
const wantsSample = args.includes("--sample-locks");
let query = args[0] ?? "";
if (wantsSample) {
  query = query.split("&").filter((part) => part && !part.startsWith("server=")).concat("server=mock").join("&");
}
if (/(^|&)server=on(&|$)/.test(query)) {
  // 실제 서버 연결은 시험용 환경으로 따로 띄운 앱(이 컴퓨터 안)에서만 뜻이 있다. 앱의 연결 코드가 운영 Supabase 접속을 막고 있다.
  const { requireLocalApp } = await import("./lib/test-env.mjs");
  requireLocalApp(base);
  console.log("알림: server=on 은 시험용 Supabase 를 보는 앱에서만 연결됩니다. 운영 설정의 로컬 서버에서는 서버 없이 뜹니다(화면만 볼 때는 server=mock).");
}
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
// 공개 자물쇠가 걸린 모습을 미리 볼 때: --sample-locks <개수>. 서버 응답을 "기획 검토용 샘플"로 바꿔 끼운다
// (실제 서버에는 아무것도 보내지 않는다. 실제 여행자의 글이 아니다). 주소 옵션에 server=on 을 함께 붙인다.
const sampleIndex = args.indexOf("--sample-locks");
if (sampleIndex >= 0) {
  const colors = ["#E8604F", "#F29BB4", "#F2C94C", "#6FBF8B", "#5B9BE0", "#A88BD9"];
  const posts = Array.from({ length: Number(args[sampleIndex + 1]) || 6 }, (_, i) => ({
    id: `sample-${i}`, kind: "lock", nickname: "기획 검토용 샘플", body: `기획 검토용 샘플 한 줄 ${i + 1}`, category: null, visitedOn: null, area: null,
    bookTitle: null, bookAuthor: null, quote: null, lockColor: colors[i % colors.length], createdOn: "2026-11-28", expiresOn: null,
    photoUrl: null, thumbUrl: null, audioUrl: null, audioSeconds: null, mine: false,
  }));
  await page.route("**/api/travel/posts?kind=*", (route) => route.fulfill({ json: { posts: new URL(route.request().url()).searchParams.get("kind") === "lock" ? posts : [] } }));
}
const problems = [];
page.on("console", (msg) => {
  const text = msg.text();
  if ((msg.type() === "error" || msg.type() === "warning") && !text.includes("THREE.Clock")) problems.push(`[${msg.type()}] ${text}`);
});
page.on("pageerror", (err) => problems.push(`[pageerror] ${err.message}`));

let failed = false;
try {
  await page.goto(`${base}/?${query}`, { waitUntil: "networkidle" });
  // 개발 서버가 화면 구석에 띄우는 둥근 표시(운영 화면에는 없다)가 메뉴를 가리지 않게 숨긴다.
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(3500);
  for (const step of steps) {
    const [head, value] = step.split(/:(.*)/s);
    if (head === "wait") await page.waitForTimeout(Number(value));
    else if (head === "click") await page.getByRole("button", { name: value }).first().click();
    else if (head === "text") await page.getByText(value, { exact: true }).first().click();
    // "visit:bench-sun": 그 자리로 걸어가 앉는다(점검용 고리 __game 을 쓴다. 자동 점검 브라우저에서만 있다).
    else if (head === "visit") await page.evaluate((id) => window.__game.getState().visit([id]), value);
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
