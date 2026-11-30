// 확정 문구가 실제 화면에 글자 그대로 보이는지 대조하는 도구. 로컬 서버(npm run dev)가 켜져 있어야 한다.
//
//   node scripts/copy-audit.mjs            결과를 docs/screenshots/work/copy-audit.json 에 적고 요약을 출력한다
//
// 문구 목록(scripts/confirmed-copy.json)은 11차 정정본 v2에 실린 기획자의 확정 문구에, 14차에 받은 원고(선넘어선 이야기, 둘레길 안내판, 장소 이동)를 더한 것이다. 고치지 않는다.
// "코드에 있다"와 "화면에 보인다"는 다른 일이라, 화면을 하나씩 열어 보이는 글을 모은 뒤 문구마다 어느 화면에서 보였는지 적는다.
// 줄바꿈과 공백만 무시하고 글자와 문장부호는 그대로 비교한다.
// PC의 Chrome으로 여는 것이며 실제 휴대전화의 확인이 아니다. 서버에는 아무것도 보내지 않는다(공동 콘텐츠의 응답은 빈 목록으로 바꿔 끼운다).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const items = JSON.parse(await readFile(path.join(root, "scripts", "confirmed-copy.json"), "utf8"));

const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const KEY = { W: "KeyW", A: "KeyA", S: "KeyS", D: "KeyD", E: "KeyE", Esc: "Escape" };
const JOURNAL = "sanneomeosan:v1:journal";

// 점검용으로만 쓰는 예시 기록(두 지역의 스탬프, 남산의 네 공간 방문). 실제 방문자의 데이터가 아니다.
const record = (id, regionId, stampId) => ({
  id,
  createdAt: "2026-11-28T05:00:00.000Z",
  walk: "blocked",
  note: "점자블록 위에 킥보드가 놓여 있어 돌아가야 했다",
  hasPhoto: false,
  altText: "횡단보도 앞 점자블록 위에 전동 킥보드 두 대",
  location: { status: "unknown" },
  report: "skipped",
  confirmed: true,
  regionId,
  stampId,
  step: 4,
  done: true,
});
const stamp = (id, regionId, recordId) => ({ id, regionId, acquiredAt: "2026-11-28T06:00:00.000Z", recordId, walk: "blocked", district: null });
const STAMPED = {
  schema: 2,
  records: [record("rec-audit-1", "huam", "st-audit-1"), record("rec-audit-2", "namsan", "st-audit-2")],
  stamps: [stamp("st-audit-1", "huam", "rec-audit-1"), stamp("st-audit-2", "namsan", "rec-audit-2")],
  visited: ["dullegil", "library", "summit", "cablecar"],
  companion: { type: "cane", handle: "#3F6B4F", tip: "#C8553D" },
  escapeSeen: true,
};

const SAMPLE_QUOTE = {
  id: "sample-quote", kind: "bookmark", nickname: "기획 검토용 샘플", body: null, category: null, visitedOn: null, area: null,
  bookTitle: "기획 검토용 샘플", bookAuthor: "기획 검토용 샘플", quote: "기획 검토용 샘플 문장입니다.", lockColor: null, createdOn: "2026-11-28", expiresOn: "2026-12-05",
  photoUrl: null, thumbUrl: null, audioUrl: null, audioSeconds: null, mine: false,
};
// 18차: 장면이 사라지는 0.4초 동안의 누름은 받지 않으므로 넉넉히 기다린다.
const NEXT = "click:다음,wait:650";
const many = (n) => Array.from({ length: n }, () => NEXT).join(",");

/** [화면 이름, 주소 옵션, 동작, 스탬프가 있는 기록을 넣을지] */
const SCREENS = [
  ["첫 화면", "quality=low", "wait:600"],
  ["첫 화면 > 선넘어선 이야기", "quality=low", "text:선넘어선 이야기,wait:700"],
  ["장소 고르기", "quality=low", "click:남산으로 떠나기,wait:900"],
  ["둘레길", "space=dullegil&quality=low", "wait:800"],
  ["둘레길 > 장소 이동", "space=dullegil&quality=low", "click:장소 이동,wait:700"],
  ["둘레길 > 더보기", "space=dullegil&quality=low", "click:더보기,wait:600"],
  ["둘레길 > 더보기 > 선넘어선 이야기", "space=dullegil&quality=low", "click:더보기,wait:400,text:선넘어선 이야기,wait:600"],
  ["둘레길 > 안내판", "space=dullegil&quality=low", "W:1500,A:500,wait:400,E,wait:800"],
  ["둘레길 > 숲의 관찰소", "space=dullegil&spawn=watch&quality=low", "E,wait:1500"],
  ["숲의 발견(공동 콘텐츠 화면)", "open=shared:forest&server=mock", "wait:1500"],
  ["둘레길 > 날다람쥐", "space=dullegil&spawn=squirrel&quality=low&squirrel=greet", "wait:7000"],
  ["도서관 > 책 읽기", "space=library&quality=low", "click:책 읽기,wait:3200"],
  ["도서관 > 책 읽기 > 문장 남기기", "space=library&quality=low", "click:책 읽기,wait:3200,click:문장 남기기,wait:400"],
  ["도서관 > 몰입하기(17차에 이름이 바뀜)", "space=library&quality=low", "click:몰입하기,wait:3200"],
  ["여행자의 책갈피(공동 콘텐츠 화면)", "open=shared:bookmark&server=mock", "wait:1500"],
  ["여행자의 책갈피(기획 검토용 샘플 한 줄)", "open=shared:bookmark&server=mock", "wait:1500"],
  ["전망대", "space=summit&quality=low", "wait:800"],
  ["전망대 > 난간 앞", "space=summit&spawn=view&quality=low", "wait:800"],
  ["전망대 > 야경 바라보기", "space=summit&spawn=view&quality=low", "E,wait:2600"],
  ["전망대 > 자물쇠", "space=summit&spawn=locks&quality=low", "E,wait:2600"],
  ["전망대 > 자물쇠 > 함께 남긴 마음", "space=summit&spawn=locks&quality=low&server=mock", "E,wait:2600,click:함께 남긴 마음,wait:1200"],
  ["함께 남긴 마음(공동 콘텐츠 화면)", "open=shared:lock&server=mock", "wait:1500"],
  ["케이블카 승강장", "space=cablecar&quality=low", "wait:800"],
  ["케이블카 > 아래 안내판", "space=cablecar&spawn=sign&quality=low", "E,wait:900"],
  ["케이블카 > 위 안내판", "space=cablecar&spawn=uppersign&quality=low", "E,wait:900"],
  ["케이블카 > 타는 곳", "space=cablecar&spawn=board&quality=low", "wait:800"],
  ["케이블카 > 산 위 벤치", "space=cablecar&spawn=bench&quality=low", "click:벤치에 앉기,wait:3000"],
  ["글로 둘러보기", "view=text", "wait:600"],
  // 18차 후속(18h 4·5): 남산 이야기(예전 이름 남산탈출기)는 세 단계 프롤로그로 시작하고, 메인 버튼 뒤에 검은 바탕의 아홉 장면, 끝에 초대의 문장.
  // ①의 글은 ②가 끝날 때까지(약 6초) 화면에 남는다. ③은 마지막 단계라 넉넉히 기다리면 언제나 그 자리다(③에서 Enter 는 메인 버튼을 눌러 버리므로 쓰지 않는다).
  ["남산 이야기 > 프롤로그 ①②(18차 후속)", "open=escape", "wait:100"],
  ["남산 이야기 > 프롤로그 ③(18차 후속)", "open=escape", "wait:7000"],
  ["남산 이야기 1", "open=escape:story", "wait:2500"],
  ["남산 이야기 2", "open=escape:story", `${many(1)},wait:3500`],
  ["남산 이야기 3", "open=escape:story", `${many(2)},wait:3500`],
  ["남산 이야기 4", "open=escape:story", `${many(3)},wait:2500`],
  ["남산 이야기 5", "open=escape:story", `${many(4)},wait:6000`],
  ["남산 이야기 6", "open=escape:story", `${many(5)},wait:3500`],
  ["남산 이야기 7", "open=escape:story", `${many(6)},wait:7200`],
  ["남산 이야기 8", "open=escape:story", `${many(7)},wait:3500`],
  ["남산 이야기 9", "open=escape:story", `${many(8)},wait:4500`],
  ["남산 이야기 > 초대(18차)", "open=escape:invite", "wait:2500"],
  ["남산 이야기 > 글로 확인하기", "open=escape:story", "click:글로 확인하기,wait:500"],
  ["남산 이야기 > 동반자 고르기", "open=escape:companion", "wait:500"],
  ["서울로 처음 화면", "open=seoullo", "wait:600"],
  ["서울로 처음 화면(스탬프 뒤)", "open=seoullo", "wait:600", true],
  ["서울로 > 후암동 미리보기", "open=seoullo:region:huam", "wait:600"],
  ["서울로 > 후암동(스탬프 뒤)", "open=seoullo:region:huam", "wait:600", true],
  ["서울로 > 남산(스탬프 뒤)", "open=seoullo:region:namsan", "wait:600", true],
  // 18차: 처음 온 기기에서 지역 카드를 누르면 프롤로그가 먼저 열리므로, 지역 화면을 주소로 바로 열어 미션으로 간다.
  ["서울로 > 미션 > 발견 고르기", "open=seoullo:region:huam", "click:미션 시작하기,wait:500"],
  ["매거진 > 바위위", "open=seoullo:place:bawiwi", "wait:600", true],
  ["매거진 > 꿈앤펀", "open=seoullo:place:kkumnfun", "wait:600", true],
  ["매거진 > 화이트스톤 갤러리", "open=seoullo:place:whitestone", "wait:600", true],
  ["매거진 > 콤포타블 남산", "open=seoullo:place:comfortable-namsan", "wait:600", true],
  ["매거진 > 기획전", "open=seoullo:exhibition:romance-under-namsan", "wait:600", true],
  ["매거진 > 화보", "open=seoullo:essay:namsan-today", "wait:1200"],
  ["스탬프를 받은 화면(시연용)", "demo=1&open=seoullo", "click:시연용 후암동 스탬프 받기,wait:600"],
  ["나의 여정", "open=journey", "wait:600", true],
  ["나의 여정(처음)", "open=journey", "wait:600"],
  ["둘레길 > 나의 돌탑(돌을 올린 뒤)", "space=dullegil&quality=low", "click:나의 돌탑,wait:1200,click:돌 하나 올리기,wait:2500"],
  ["둘레길 > 나의 돌탑(허물기 확인)", "space=dullegil&quality=low", "click:나의 돌탑,wait:1200,click:돌 하나 올리기,wait:2500,click:허물고 새로 올리기,wait:500"],
  ["둘레길 > 돌탑 곁(16차)", "space=dullegil&spawn=cairn&quality=low&squirrel=home", "wait:1500"],
  ["순간 담기 > 고르기(16차)", "space=dullegil&quality=low&squirrel=home", "click:순간 담기,wait:600"],
  ["순간 담기 > 촬영 모드(16차)", "space=dullegil&quality=low&squirrel=home", "click:순간 담기,wait:600,click:여행자와 함께,wait:700"],
  ["순간 담기 > 엽서(16차)", "space=dullegil&quality=low&squirrel=home", "click:순간 담기,wait:600,click:여행자와 함께,wait:700,click:촬영하기,wait:2500"],
  ["명상하기 > 설정(16차)", "space=dullegil&quality=low&squirrel=home", "click:명상하기,wait:600,click:자유,wait:300"],
  ["명상하기 > 마침(16차)", "space=dullegil&quality=low&squirrel=home", "click:명상하기,wait:600,click:자유,click:명상 시작하기,wait:1500,click:명상 마치기,wait:600"],
  ["숲의 침대 > 고르기(16차)", "space=dullegil&spawn=bed&quality=low&squirrel=home", "W:1550,E,wait:1500"],
  ["숲의 침대 > 하늘(16차)", "space=dullegil&spawn=bed&quality=low&squirrel=home", "W:1550,E,wait:1500,text:하늘 바라보기,wait:1200"],
  ["숲의 침대 > 나무(16차)", "space=dullegil&spawn=bed&quality=low&squirrel=home", "W:1550,E,wait:1500,text:나무 바라보기,wait:1200"],
  ["숲의 침대 > 눈 감기(16차)", "space=dullegil&spawn=bed&quality=low&squirrel=home", "W:1550,E,wait:1500,text:눈 감고 쉬기,wait:800"],
  ["숲의 침대 > 사진(16차)", "space=dullegil&spawn=bed&quality=low&squirrel=home&server=mock", "W:1550,E,wait:1500,text:누워서 만나는 숲,wait:1500"],
  ["숲의 관찰소 > 둘러보기(16차)", "space=dullegil&quality=low&squirrel=home&server=mock", "click:숲의 발견,wait:1800"],
  ["숲의 관찰소 > 남기기(16차)", "space=dullegil&quality=low&squirrel=home&server=mock", "click:숲의 발견,wait:1800,click:발견 남기기,wait:500,text:사진 등록 안내,wait:300"],
  ["도서관 > 안내판(17차)", "space=library&quality=low&squirrel=home", "visit:library-sign,wait:300,E,wait:900"],
  ["케이블카 > 탑승 안내(17차)", "space=cablecar&spawn=sign&quality=low&squirrel=home", "E,wait:900"],
  ["전망대 > 파노라마(17차)", "space=summit&spawn=beyond&quality=low&squirrel=home", "click:서울 파노라마 바로보기,wait:900"],
  ["둘레길 > 남산골 밤주먹 처음(17차)", "space=dullegil&spawn=squirrel&quality=low", "wait:6000"],
  ["나의 여행자", "open=traveler", "wait:1200", true],
  ["나의 여행자(처음)", "open=traveler", "wait:1200"],
];

async function act(page, steps) {
  for (const step of steps.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [head, value] = step.split(/:(.*)/s);
    if (head === "wait") await page.waitForTimeout(Number(value));
    else if (head === "click") await page.getByRole("button", { name: value }).first().click({ timeout: 8000 });
    else if (head === "text") await page.getByText(value, { exact: true }).first().click({ timeout: 8000 });
    // 17차: 그 자리로 옮겨 간다(점검용 고리 __game).
    else if (head === "visit") await page.evaluate((id) => window.__game.getState().visit([id]), value);
    else if (value) {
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

const squash = (s) => s.replace(/\s+/g, "");
const only = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"] });
const seen = [];
for (const [name, query, steps, stamped] of SCREENS) {
  if (only.length && !only.some((key) => name.includes(key))) continue;
  const context = await browser.newContext(PC);
  const page = await context.newPage();
  // 실제 서버에는 닿지 않는다: 공동 콘텐츠의 목록은 빈 목록으로 답하고, 그 밖의 서버 요청은 끊는다.
  await page.route("**/api/travel/**", (route) => {
    // "내 책갈피에 담기"는 다른 여행자의 문장이 있어야 보인다. 이 화면에서만 "기획 검토용 샘플" 한 줄을 끼워 본다(실제 여행자의 글이 아니다).
    const sample = name.includes("샘플") && new URL(route.request().url()).searchParams.get("kind") === "bookmark";
    return route.fulfill({ json: { posts: sample ? [SAMPLE_QUOTE] : [] } });
  });
  await page.route(/supabase\.co/, (route) => route.abort());
  if (stamped) await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [JOURNAL, JSON.stringify(STAMPED)]);
  let note = "";
  try {
    const quiet = query.includes("squirrel=") ? "" : "&squirrel=home";
    await page.goto(`${base}/?${query}${quiet}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(query.includes("space=") ? 3000 : 600);
    await act(page, steps);
  } catch (err) {
    note = err.message.split("\n")[0];
  }
  // 보이는 글에 더해, 그림의 설명(alt)과 버튼의 이름(aria-label)도 화면의 글로 본다.
  const text = await page.evaluate(() => {
    const labels = [...document.querySelectorAll("[aria-label], img[alt]")].map((el) => el.getAttribute("aria-label") ?? el.getAttribute("alt") ?? "");
    return `${document.body.innerText}\n${labels.join("\n")}`;
  });
  seen.push({ name, text, note });
  console.log(`${note ? "실패" : "확인"}: ${name}${note ? `  (${note})` : ""}  글자 ${text.length}`);
  await context.close();
}
await browser.close();

const result = items.map((item) => {
  const needle = squash(item.text);
  return { ...item, screens: seen.filter((s) => squash(s.text).includes(needle)).map((s) => s.name) };
});
const outDir = path.join(root, "docs", "screenshots", "work");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "copy-audit.json"), JSON.stringify({ at: new Date().toISOString(), screens: seen.map((s) => ({ name: s.name, note: s.note, chars: s.text.length })), result }, null, 1), "utf8");
await writeFile(path.join(outDir, "copy-audit-text.json"), JSON.stringify(seen, null, 1), "utf8");
const missing = result.filter((r) => r.screens.length === 0);
console.log(`\n문구 ${result.length}개 가운데 화면에서 본 것 ${result.length - missing.length}개, 보지 못한 것 ${missing.length}개`);
for (const m of missing) console.log(`  - [${m.group}] ${m.text}`);
