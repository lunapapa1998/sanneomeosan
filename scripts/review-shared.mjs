// 공동 콘텐츠 화면의 모양만 미리 본다(디자인 검토용).
// 서버 응답을 "기획 검토용 샘플"로 바꿔 끼워 화면을 찍는다. 실제 서버에는 아무것도 보내지 않고,
// 결과는 깃에 올라가지 않는 docs/screenshots/work/ 에만 저장한다. 실제 여행자의 글이 아니다.
//   node scripts/review-shared.mjs
import { chromium, devices } from "@playwright/test";

const picture = (a, b) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><text x="320" y="250" text-anchor="middle" font-size="30" fill="#ffffff">기획 검토용 샘플</text></svg>`);
const base = { nickname: "기획 검토용 샘플", body: "", category: null, visitedOn: "2026-11-27", area: null, bookTitle: null, bookAuthor: null, quote: null, lockColor: null, createdOn: "2026-11-28", expiresOn: null, photoUrl: null, thumbUrl: null, audioUrl: null, audioSeconds: null, mine: false };
const SAMPLES = {
  forest: [
    { ...base, id: "f1", kind: "forest", category: "bird", area: "북측순환로", body: "기획 검토용 샘플 문장입니다. 실제 여행자의 글이 아닙니다.", thumbUrl: picture("#91C3E7", "#345443"), photoUrl: picture("#91C3E7", "#345443"), expiresOn: "2026-12-28", mine: true, status: "pending" },
    { ...base, id: "f2", kind: "forest", category: "nature_sound", area: "남측순환로", body: "기획 검토용 샘플: 소리만 건넨 발견.", audioUrl: "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQAAAAA=", audioSeconds: 12, expiresOn: "2026-12-28" },
    { ...base, id: "f3", kind: "forest", category: "flower", area: "야외식물원 근처", body: "", thumbUrl: picture("#B7A7D8", "#F4F0E7"), photoUrl: picture("#B7A7D8", "#F4F0E7"), expiresOn: "2026-12-27" },
  ],
  bookmark: [
    { ...base, id: "b1", kind: "bookmark", quote: "기획 검토용 샘플 인용문입니다. 실제 책의 문장이 아닙니다.", bookTitle: "샘플 책 제목", bookAuthor: "샘플 저자", body: "기획 검토용 샘플 감상.", mine: true, status: "approved" },
    { ...base, id: "b2", kind: "bookmark", quote: "두 번째 기획 검토용 샘플 인용문.", bookTitle: "샘플 책 제목 2", bookAuthor: "샘플 저자 2" },
  ],
  lock: ["#E8604F", "#F29BB4", "#F2C94C", "#6FBF8B", "#5B9BE0", "#A88BD9"].map((c, i) => ({ ...base, id: "l" + i, kind: "lock", lockColor: c, body: "기획 검토용 샘플 한 줄 " + (i + 1), mine: i === 0, ...(i === 0 ? { status: "pending" } : {}) })),
  postcard: [
    { ...base, id: "p1", kind: "postcard", body: "기획 검토용 샘플: 사진에 붙인 짧은 이야기.", thumbUrl: picture("#F2C94C", "#E8604F"), photoUrl: picture("#F2C94C", "#E8604F"), expiresOn: "2026-12-28" },
    { ...base, id: "p2", kind: "postcard", body: "", thumbUrl: picture("#345443", "#91C3E7"), photoUrl: picture("#345443", "#91C3E7"), expiresOn: "2026-12-20" },
  ],
};

const browser = await chromium.launch({ channel: "chrome" });
async function shoot(name, kind, options, act) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.route("**/api/travel/posts?kind=*", (route) => route.fulfill({ json: { posts: SAMPLES[new URL(route.request().url()).searchParams.get("kind")] ?? [] } }));
  await page.goto(`http://localhost:3000/?view=text&server=mock&open=shared:${kind}`);
  await page.locator(".shared-list, .shared-empty").first().waitFor();
  if (act) await act(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `docs/screenshots/work/review-${name}.png`, fullPage: true });
  await context.close();
}
const pc = { viewport: { width: 1280, height: 900 } };
const phone = { ...devices["Pixel 7"] };
for (const kind of ["forest", "bookmark", "lock", "postcard"]) {
  await shoot(`${kind}-pc`, kind, pc);
  await shoot(`${kind}-phone`, kind, phone);
}
await shoot("forest-compose-pc", "forest", pc, (p) => p.getByRole("button", { name: "발견 건네기" }).first().click());
await shoot("forest-compose-phone", "forest", phone, (p) => p.getByRole("button", { name: "발견 건네기" }).first().click());
await shoot("lock-compose-pc", "lock", pc, (p) => p.getByRole("button", { name: "자물쇠 걸기" }).first().click());
await shoot("postcard-open-pc", "postcard", pc, (p) => p.getByRole("button", { name: /사진 크게 보기/ }).first().click());
await shoot("postcard-open-phone", "postcard", phone, (p) => p.getByRole("button", { name: /사진 크게 보기/ }).first().click());
await shoot("lock-report-pc", "lock", pc, (p) => p.getByRole("button", { name: "신고하기" }).first().click());
await browser.close();
console.log("saved");
