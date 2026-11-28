// 대표 화면 캡처 도구: 공간과 흐름마다 PC·휴대전화 화면을 찍어 docs/screenshots/ 에 저장한다.
// 로컬 서버(npm run dev)를 켜 둔 상태에서 실행한다.
//
//   node scripts/capture.mjs            전체를 새로 찍는다(기존 대표 화면은 지우고 다시 만든다)
//   node scripts/capture.mjs library    이름에 "library"가 들어간 것만
//
// 휴대전화 화면은 PC의 Chrome이 화면 크기와 터치를 흉내 낸 것이다. 실제 기기의 화면이 아니다.
// 동작 표기는 scripts/shot.mjs 와 같다: "W:1200"(키 누르기), "E", "wait:1500", "click:버튼 이름", "text:글자"(글자를 눌러 고르기)
import { mkdir, readdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs", "screenshots");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const only = process.argv.slice(2);

const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// 긴 편집 화면을 한 장에 담기 위한 세로로 긴 화면.
const PHONE_TALL = { ...PHONE, viewport: { width: 390, height: 1900 } };
const PC_TALL = { ...PC, viewport: { width: 1440, height: 1900 } };
const KEY = { W: "KeyW", A: "KeyA", S: "KeyS", D: "KeyD", E: "KeyE", Esc: "Escape" };
const JOURNAL = "sanneomeosan:v1:journal";
const PROFILE = "sanneomeosan:v1:profile";
const CITY_HALL = { latitude: 37.5663, longitude: 126.9779, accuracy: 20 };

const record = (id, district) => ({
  id,
  createdAt: "2026-11-28T05:00:00.000Z",
  walk: "blocked",
  note: "점자블록 위에 킥보드가 놓여 있어 돌아가야 했다",
  hasPhoto: false,
  altText: "횡단보도 앞 점자블록 위에 전동 킥보드 두 대",
  location: { status: "inside", district, lat: 37.566, lng: 126.978, accuracy: 20, checkedAt: "2026-11-28T05:00:10.000Z" },
  report: "reported",
  confirmed: true,
  invitationId: null,
  step: 4,
  done: true,
});
const invitation = (id, regionId, recordId, district) => ({ id, regionId, issuedAt: "2026-11-28T06:00:00.000Z", recordId, walk: "blocked", district });
// 캡처용으로만 쓰는 예시 기록. 실제 방문자의 데이터가 아니다.
const BOTH_UNLOCKED = {
  records: [
    { ...record("rec-cap-1", "중구"), invitationId: "inv-cap-0001" },
    { ...record("rec-cap-2", "용산구"), invitationId: "inv-cap-0002" },
  ],
  invitations: [invitation("inv-cap-0001", "huam", "rec-cap-1", "중구"), invitation("inv-cap-0002", "namsan", "rec-cap-2", "용산구")],
  companion: { type: "cane", handle: "#3F6B4F", tip: "#C8553D" },
  escapeSeen: true,
};
const CANE = { companion: { type: "cane", handle: "#3F6B4F", tip: "#C8553D" }, escapeSeen: true };
const HUAM_ONLY = { records: [{ ...record("rec-cap-1", "중구"), invitationId: "inv-cap-0001" }], invitations: [invitation("inv-cap-0001", "huam", "rec-cap-1", "중구")] };
const DOG = { companion: { type: "dog", handle: "#3F6B4F", tip: "#C8553D" }, escapeSeen: true };

const RECORD_STEPS =
  "click:서울路의 시선 시작하기,text:끊어진 길,click:이 길 기록하기,fill:현장의 모습을 글로 남기기=횡단보도 앞 점자블록 위에 전동 킥보드 두 대가 서 있음,fill:무엇을 발견했나요?=점자블록이 막혀 돌아가야 했다";

/** [이름, 기기, 주소 옵션, 동작, 추가 설정] */
const SHOTS = [
  ["00-entry-pc", PC, "quality=high", ""],
  ["00-entry-phone", PHONE, "quality=high", ""],
  ["02-entry-story-phone", PHONE_TALL, "quality=low", "text:산넘어산 이야기,wait:700"],
  ["01-spaces-pc", PC, "quality=high", "click:남산으로 떠나기,wait:900"],
  ["01-spaces-phone", PHONE, "quality=high", "click:남산으로 떠나기,wait:900"],

  ["10-dullegil-pc", PC, "space=dullegil&quality=high", ""],
  ["10-dullegil-phone", PHONE, "space=dullegil&quality=high", ""],
  ["11-dullegil-view-bench-pc", PC, "space=dullegil&spawn=view&quality=high", "W:2600,E,wait:2800"],
  ["12-dullegil-forest-bed-pc", PC, "space=dullegil&spawn=bed&quality=high", "W:900"],
  ["12-dullegil-forest-bed-phone", PHONE, "space=dullegil&spawn=bed&quality=high", "W:900"],
  ["13-dullegil-lying-pc", PC, "space=dullegil&spawn=bed&quality=high", "W:1700,E,wait:3200"],
  ["13-dullegil-lying-phone", PHONE, "space=dullegil&spawn=bed&quality=high", "W:1700,E,wait:3200,click:접기"],
  // 점검용 카메라(?peek)로 누운 자세와 의자 크기를 옆에서 본다.
  ["14-dullegil-lying-side-pc", PC, "space=dullegil&spawn=bed&quality=high&peek=3.2,1.8,0.4", "W:1700,E,wait:3200,click:접기"],
  ["22-library-reading-side-pc", PC, "space=library&spawn=window&quality=high&peek=2.2,1.5,0.8", "click:창가 자리에 앉기,wait:3000,click:접기"],

  ["20-library-pc", PC, "space=library&quality=high", ""],
  ["20-library-phone", PHONE, "space=library&quality=high", ""],
  ["21-library-window-pc", PC, "space=library&spawn=window&quality=high", "click:창가 자리에 앉기,wait:3000"],
  ["21-library-window-phone", PHONE, "space=library&spawn=window&quality=high", "click:창가 자리에 앉기,wait:3000,click:접기"],

  ["30-cablecar-pc", PC, "space=cablecar&quality=high", ""],
  ["30-cablecar-phone", PHONE, "space=cablecar&quality=high", ""],
  ["31-cablecar-ride-pc", PC, "space=cablecar&spawn=board&quality=high", "click:케이블카 타기,wait:22000"],
  ["31-cablecar-ride-phone", PHONE, "space=cablecar&spawn=board&quality=high", "click:케이블카 타기,wait:22000"],
  ["32-cablecar-spring-inside-pc", PC, "space=cablecar&spawn=board&season=spring&quality=high", "click:케이블카 타기,wait:3000,click:안에서 보기,wait:17000"],
  ["33-cablecar-winter-phone", PHONE, "space=cablecar&spawn=board&season=winter&quality=high", "click:케이블카 타기,wait:20000"],
  ["34-cablecar-summer-bench-pc", PC, "space=cablecar&spawn=bench&season=summer&quality=high", "click:벤치에 앉기,wait:3000"],
  ["35-cablecar-arrived-pc", PC, "space=cablecar&spawn=board&ride=fast&quality=high", "click:케이블카 타기,wait:13500,click:내리기,wait:2600"],

  ["40-summit-pc", PC, "space=summit&quality=high", ""],
  ["40-summit-phone", PHONE, "space=summit&quality=high", ""],
  // 난간 너머의 원경은 기획자가 직접 찍은 실제 서울 야경 사진이다.
  ["41-summit-night-view-pc", PC, "space=summit&spawn=view&quality=high", "E,wait:2600"],
  ["41-summit-night-view-phone", PHONE, "space=summit&spawn=view&quality=high", "E,wait:2600,click:접기"],
  ["42-summit-locks-pc", PC, "space=summit&spawn=locks&quality=high", "E,wait:2600,click:접기"],

  ["50-escape-pc", PC, "open=escape", "wait:11500"],
  ["50-escape-phone", PHONE, "open=escape", "wait:11500"],
  ["51-companion-phone", PHONE, "open=escape", "click:건너뛰기,wait:400"],
  ["52-beyond-cane-pc", PC, "space=beyond&spawn=blocked&quality=high", "W:600,click:이 길 살펴보기,wait:600", { seed: CANE }],
  ["52-beyond-dog-phone", PHONE, "space=beyond&spawn=narrow&quality=high", "W:500", { seed: DOG }],
  ["53-beyond-good-path-pc", PC, "space=beyond&spawn=together&quality=high", "W:500", { seed: CANE }],

  ["60-seoullo-home-pc", PC, "open=seoullo", ""],
  ["60-seoullo-home-phone", PHONE, "open=seoullo", ""],
  ["61-seoullo-sight-phone", PHONE, "open=seoullo", RECORD_STEPS],
  ["62-seoullo-location-phone", PHONE, "open=seoullo", `${RECORD_STEPS},click:다음: 위치 확인,click:현재 위치 확인하기,wait:900`, { geo: CITY_HALL }],
  [
    "63-seoullo-walk-phone",
    PHONE,
    "open=seoullo",
    `${RECORD_STEPS},click:다음: 위치 확인,click:현재 위치 확인하기,wait:900,click:다음: 서울路의 걸음,wait:400`,
    { geo: CITY_HALL },
  ],
  ["64-collection-phone", PHONE_TALL, "open=journey", "", { seed: BOTH_UNLOCKED }],
  ["64-collection-pc", PC_TALL, "open=journey", "", { seed: BOTH_UNLOCKED }],
  ["65-magazine-region-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,wait:500", { seed: BOTH_UNLOCKED }],
  ["65-magazine-region-pc", PC_TALL, "open=seoullo", "click:VOL. 02,wait:500", { seed: BOTH_UNLOCKED }],
  ["66-magazine-place-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,click:바위위,wait:500", { seed: BOTH_UNLOCKED }],
  ["66-magazine-place-pc", PC_TALL, "open=seoullo", "click:VOL. 02,click:화이트스톤 갤러리,wait:500", { seed: BOTH_UNLOCKED }],
  ["66-magazine-place-locked-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,click:꿈앤펀,wait:500"],
  ["67-journey-phone", PHONE_TALL, "open=seoullo", "click:EDITOR'S JOURNEY,wait:500", { seed: BOTH_UNLOCKED }],
  ["67-journey-pc", PC_TALL, "open=seoullo", "click:EDITOR'S JOURNEY,wait:500", { seed: BOTH_UNLOCKED }],
  ["68-coming-soon-phone", PHONE, "open=seoullo", "click:VOL. 03,wait:400"],
  ["69-seoullo-home-magazine-phone", PHONE_TALL, "open=seoullo", "", { seed: BOTH_UNLOCKED }],
  ["72-essay-phone", PHONE_TALL, "open=seoullo:essay:namsan-today", "wait:1500"],
  ["72-essay-pc", PC_TALL, "open=seoullo:essay:namsan-today", "wait:1500"],
  ["73-magazine-place-senses-phone", PHONE_TALL, "open=seoullo:place:comfortable-namsan", "wait:500", { seed: BOTH_UNLOCKED }],
  ["70-share-huam-phone", PHONE_TALL, "/share/huam", ""],
  ["70-share-namsan-pc", PC_TALL, "/share/namsan", ""],
  ["71-share-journey-phone", PHONE_TALL, "/share/journey", ""],

  ["80-traveler-white-phone", PHONE, "open=traveler", "wait:1500"],
  ["81-traveler-sky-baguette-phone", PHONE, "open=traveler", "wait:1500", { seed: HUAM_ONLY, profile: { outfit: "sky", hat: "baguette" } }],
  ["82-traveler-lavender-tower-back-phone", PHONE, "open=traveler", "fill:돌려 보기=3.1,wait:1500", { seed: BOTH_UNLOCKED, profile: { outfit: "lavender", hat: "tower" } }],
  ["83-traveler-forest-side-phone", PHONE, "open=traveler", "fill:돌려 보기=1.57,click:걸어 보기,wait:1500", { seed: BOTH_UNLOCKED, profile: { outfit: "forest", hat: null } }],

  ["85-snapshot-pc", PC, "space=summit&spawn=view&quality=high", "click:순간 담기,click:여행자와 함께 담기,wait:1800"],
  ["85-snapshot-phone", PHONE, "space=dullegil&spawn=bed&quality=high", "click:순간 담기,click:풍경만 담기,wait:1800"],

  ["90-webgl-fallback-pc", PC, "webgl=off", ""],
  ["91-text-tour-phone", PHONE, "view=text", ""],
];

async function act(page, device, steps) {
  for (const step of steps.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [head, value] = step.split(/:(.*)/s);
    if (head === "wait") await page.waitForTimeout(Number(value));
    else if (head === "click") await page.getByRole("button", { name: value }).first().click();
    else if (head === "text") await page.getByText(value, { exact: true }).first().click();
    else if (head === "fill") {
      const [label, text] = value.split(/=(.*)/s);
      await page.getByLabel(label).fill(text);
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
}

await mkdir(outDir, { recursive: true });
if (only.length === 0) {
  for (const file of await readdir(outDir)) {
    if (/\.(png|jpg)$/.test(file)) await unlink(path.join(outDir, file));
  }
}
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"],
});

let failures = 0;
for (const [name, device, query, steps, extra = {}] of SHOTS) {
  if (only.length && !only.some((key) => name.includes(key))) continue;
  const context = await browser.newContext({
    ...device,
    ...(extra.geo ? { geolocation: extra.geo, permissions: ["geolocation"] } : {}),
  });
  const page = await context.newPage();
  if (extra.seed) {
    await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [JOURNAL, JSON.stringify(extra.seed)]);
  }
  if (extra.profile) {
    await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [PROFILE, JSON.stringify({ nickname: "느긋한 여행자", ...extra.profile })]);
  }
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error" && !text.includes("THREE.Clock")) problems.push(text);
  });
  page.on("pageerror", (err) => problems.push(err.message));
  const is3D = query.includes("space=") || query.includes("quality=");
  try {
    // "/"로 시작하면 주소 그대로(건네받은 링크의 화면), 아니면 첫 화면의 옵션으로 연다.
    await page.goto(query.startsWith("/") ? `${base}${query}` : `${base}/?${query}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(is3D ? 3500 : 700);
    await act(page, device, steps);
    await page.screenshot({ path: path.join(outDir, `${name}.jpg`), type: "jpeg", quality: 84 });
    console.log(`저장: ${name}.jpg${problems.length ? `  (오류 ${problems.length}건)` : ""}`);
  } catch (err) {
    failures++;
    console.log(`실패: ${name}: ${err.message.split("\n")[0]}`);
  }
  for (const p of problems.slice(0, 4)) console.log("   " + p.slice(0, 240));
  await context.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
