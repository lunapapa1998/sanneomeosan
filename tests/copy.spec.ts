import { expect, test } from "@playwright/test";
import { KEYS, openSpace, seed, stampedJournal } from "./helpers";

/**
 * 11차 정정본 v2: 기획자의 확정 문구가 "코드에 있다"가 아니라 "화면에 보인다"를 확인한다.
 * 문구 전체(214개)의 대조는 scripts/copy-audit.mjs 가 하고, 여기서는 빠지기 쉬운 것과 이번에 고친 것을 지킨다.
 * 줄바꿈은 화면마다 다르므로 문장 단위로 본다.
 */

test("첫 화면에 입장 문구와 장소 질문이 원문 그대로 보인다 @all", async ({ page }) => {
  await page.goto("/?quality=low&squirrel=home");
  const panel = page.locator(".entry2-panel");
  // 14차: 태그라인은 첫 화면에 내놓지 않는다. 확정된 입장 제목이 제목 자리에 온다.
  await expect(panel).not.toContainText("작은 서울을 여행하고, 진짜 서울을 만나다.");
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("일상 너머, 당신만의 남산으로.");
  // 15차: 제목은 한 줄이고, 소개문의 마지막 문장은 줄을 바꿔 따로 둔다.
  const title = await panel.getByRole("heading", { level: 1 }).boundingBox();
  expect(title!.height).toBeLessThan(40);
  await expect(panel.locator(".entry2-body")).toContainText("숲길을 걷고, 창가에서 책을 읽고, 서울의 밤을 바라보세요. 케이블카를 타고 여행자들이 남긴 풍경도 만나보세요.");
  // 17차: 세 문장은 한 문장씩 따로, 같은 간격으로 놓인다. 마지막 문장은 따로 한 줄이다.
  const lines = panel.locator(".entry2-line");
  await expect(lines).toHaveText([
    "숲길을 걷고, 창가에서 책을 읽고, 서울의 밤을 바라보세요.",
    "케이블카를 타고 여행자들이 남긴 풍경도 만나보세요.",
    "마음에 드는 공간에서 원하는 만큼 머물다 가세요.",
  ]);
  const boxes = await Promise.all([0, 1, 2].map((i) => lines.nth(i).boundingBox()));
  const gapA = boxes[1]!.y - (boxes[0]!.y + boxes[0]!.height);
  const gapB = boxes[2]!.y - (boxes[1]!.y + boxes[1]!.height);
  expect(Math.abs(gapA - gapB)).toBeLessThan(1.5);
  await expect(panel).toContainText("오늘은 어디에 머물까요?");
  // 16차: 장소 카드에는 그림과 이름만 있다. 날짜·시간·공간의 동사와 설명은 없다.
  const cards = panel.locator(".place-card2-text");
  await expect(cards).toHaveCount(4);
  await expect(cards).toHaveText(["남산둘레길", "남산도서관", "남산 전망대", "남산케이블카"]);
  await expect(panel.locator(".place-card2-date")).toHaveCount(0);
  for (const gone of ["비우다", "채우다", "만나다", "남기다", "산책과 명상", "독서와 몰입", "야경과 마음", "풍경과 기록", "오전", "요일"]) {
    await expect(panel.locator(".picker")).not.toContainText(gone);
  }
  // 서울로로 들어가는 카드(16차): 제목 아래에 "아직 만나지 못한 서울 이야기". 철학 문장은 내렸다.
  const beyond = panel.locator(".region-card2.is-beyond");
  await expect(beyond.locator(".region-card2-name")).toHaveText("남산 너머의 서울로");
  await expect(beyond.locator(".region-card2-state")).toHaveText("아직 만나지 못한 서울 이야기");
  await expect(panel).not.toContainText("발밑의 길을 살피면");
  await expect(panel).not.toContainText("더 넓은 서울 둘러보기");
});

test("선넘어선 이야기에 기획자가 준 원고가 글자 그대로 보이고, 내부 기획 용어는 보이지 않는다 @all", async ({ page }) => {
  await page.goto("/?quality=low&squirrel=home");
  const panel = page.locator(".entry2-panel");
  await expect(panel.getByText("산넘어산 이야기", { exact: true })).toHaveCount(0);
  await panel.getByText("선넘어선 이야기", { exact: true }).click();
  const story = panel.locator(".team-story");
  for (const line of [
    "일상에서 발견한 이야기를 콘텐츠로 만드는 창작집단",
    "선넘어선은 우리가 살아가는 도시와 일상에 관심을 기울이며, 익숙한 풍경 속에서 새로운 이야기를 발견하는 작업을 합니다.",
    "산넘어산에는 남산 아래 동네 후암동에서 7년을 살아온 기획자 이필의 시선이 담겨 있습니다.",
    "일상 속에서 누려온 남산의 여유와 낭만을 더 많은 사람에게 건네고 싶어 이 공간을 만들었습니다.",
    "제가 사랑하는 남산이 모두에게 조금 더 가까워지면 좋겠습니다.",
  ]) {
    await expect(story).toContainText(line);
  }
  // 15차: 굵은 글씨로 강조하지 않고, 글꼴의 출처는 오른쪽 아래에 작게 적는다.
  await expect(story.locator("strong")).toHaveCount(0);
  await expect(story.locator(".team-story-credit")).toHaveText("제목 글꼴: 서울알림체(서울특별시)");
  await expect(story.locator(".team-story-credit")).toHaveCSS("text-align", "right");
  // 내부 기획 용어와, 지어낸 연락처가 없다.
  await expect(panel).not.toContainText("PLAYABLE CITY MAGAZINE");
  await expect(story.locator("a")).toHaveCount(0);
  await expect(story).not.toContainText("@");
});

test("서울로 처음 화면은 이용 방법 네 걸음과 지역 입장권만 보여 주고, 독립 매거진 항목은 없다 @all", async ({ page }) => {
  // 18차: 이용 방법 네 걸음은 숨은 이야기를 본 여행자에게만 보인다(처음 온 여행자는 spaces.spec 에서 본다).
  await seed(page, KEYS.journal, { schema: 2, escapeSeen: true });
  await page.goto("/?open=seoullo");
  await expect(page.getByRole("heading", { name: "서울로", exact: true })).toBeVisible();
  await expect(page.getByText("남산 너머의 서울 이야기", { exact: true })).toBeVisible();
  await expect(page.getByText("한 걸음의 시선으로, 더 넓은 서울을 만나보세요.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "서울로는 이렇게 여행해요." })).toBeVisible();
  await expect(page.locator(".howto-title")).toHaveText(["가고 싶은 동네 선택", "일상에서 발견하기", "지역 스탬프 모으기", "새로운 동네의 이야기 만나기"]);
  await expect(page.locator(".howto-body")).toHaveText([
    "궁금한 지역의 이야기를 살펴보세요.",
    "그 동네에 가지 않아도 돼요. 지금 걷는 길에서 미션을 수행하세요.",
    "발견과 기록을 완료하면 스탬프를 얻어요.",
    "매거진과 장소별 콘텐츠가 열립니다.",
  ]);
  // 지금 제공하는 두 지역만, 네 가지 요소로.
  await expect(page.getByRole("heading", { name: "어느 동네가 궁금한가요?" })).toBeVisible();
  // 18차: 받을 수 있는 두 지역과, 준비 중으로만 보이는 확장 예정 지역 둘(을지로, 북촌).
  const regions = page.locator(".region-tickets .region-ticket");
  await expect(regions).toHaveCount(4);
  await expect(regions.nth(2)).toHaveText(/을지로.*준비 중/);
  await expect(regions.nth(3)).toHaveText(/안국역 인근\s*북촌\s*오래된 골목, 새로운 감각\s*준비 중/);
  await expect(regions.nth(0)).toHaveText(/VOL\. 01\s*후암동\s*예술이 일상이 되는 동네\.\s*지역 이야기와 미션 보기/);
  await expect(regions.nth(1)).toHaveText(/VOL\. 02\s*남산\s*익숙한 남산의 새로운 발견\.\s*지역 이야기와 미션 보기/);
  // 18차 후속(18h 3): 독립 "서울로 매거진" 항목(기획전·화보 카드)은 내렸다. 매거진은 지역 → 장소를 탐험하다 만난다.
  await expect(page.getByRole("heading", { name: "서울로 매거진" })).toHaveCount(0);
  await expect(page.getByText("미션을 완료하면 지역 에디터가 발견한 장소와 이야기, 특별한 콘텐츠를 만날 수 있어요.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /남산 아래의 낭만/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /서울의 오늘을 마주하는 곳, 남산/ })).toHaveCount(0);
  // 내보이지 않는 것: 준비 중인 지역, 되풀이하던 선언, 제작 분류, 가상 공간의 발견 연습, 캠페인 문구.
  const main = page.locator("main.page");
  for (const gone of ["서울역", "준비하고 있는 지역", "일상에서 발견한다 → 새로운 시선을 갖는다", "EDITOR'S JOURNEY", "ORIGINALS", "PHOTO ESSAY", "발견 연습하기", "서울의 모든 길이 남산이 될 때까지."]) {
    await expect(main).not.toContainText(gone);
  }
  // 실제 기능이 있는 문은 그대로 있다.
  await expect(page.getByRole("button", { name: "나의 여정", exact: true })).toBeVisible();
  // 18차 후속(18h 5): 다시 보기는 남기되 예전 이름(남산탈출기)은 쓰지 않는다.
  await expect(page.getByRole("button", { name: "남산 이야기 다시 보기" })).toBeVisible();
  await expect(main).not.toContainText("남산탈출기");
});


test("스탬프 티켓에는 스탬프의 뜻이 확정 문장 그대로 적히고, 방문 인증이 아니라는 안내가 붙는다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("huam"));
  await page.goto("/?open=journey");
  const ticket = page.getByRole("article", { name: "후암동 스탬프 티켓" });
  await expect(ticket).toContainText("해당 지역의 이야기를 만나기 위해 나의 일상에서 발견하고 실천했다는 기록.");
  await expect(ticket).toContainText("이 지역에 다녀왔다는 인증은 아닙니다.");
});

test("둘레길의 숲의 관찰소는 가까이에서 열 수 있고, 제목은 7일 보관에 맞춘 문장이다", async ({ page }) => {
  // 자동 점검은 서버에 닿지 않는다: 목록은 빈 목록으로 답하게 한다.
  await page.route("**/api/travel/**", (route) => route.fulfill({ json: { posts: [] } }));
  await page.route(/supabase\.co/, (route) => route.abort());
  await openSpace(page, "dullegil", "&spawn=watch&squirrel=home&server=mock");
  await expect(page.getByRole("button", { name: /숲의 관찰소 둘러보기/ }).first()).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.getByText("오늘, 숲에서 무엇을 만났나요?", { exact: true })).toBeVisible();
  await expect(page.getByText(/무심코 지나쳤던 작은 생명들\.\s*여행자들이 발견한 남산의 자연을 만나보세요\./)).toBeVisible();
});

for (const space of ["dullegil", "library", "summit", "cablecar"]) {
  test(`휴대전화 크기에서 ${space}의 공통 메뉴(순간 담기·장소 이동·더보기)는 오른쪽 위 화면 안에 있다 @mobile`, async ({ page }) => {
    await openSpace(page, space, "&squirrel=home");
    const width = page.viewportSize()?.width ?? 0;
    for (const name of ["순간 담기", "장소 이동", "더보기"]) {
      const box = await page.getByRole("navigation", { name: "공통 메뉴" }).getByRole("button", { name, exact: true }).boundingBox();
      expect(box, `${name} 버튼`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      // 손가락으로 누를 만한 크기(40px 이상).
      expect(box!.width).toBeGreaterThanOrEqual(40);
      expect(box!.height).toBeGreaterThanOrEqual(40);
    }
  });
}
