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
  await expect(panel).toContainText("작은 서울을 여행하고, 진짜 서울을 만나다.");
  await expect(panel).toContainText("일상 너머, 당신만의 남산으로.");
  await expect(panel).toContainText(
    "숲길을 걷고, 창가에서 책을 읽고, 서울의 밤을 바라보세요. 케이블카를 타고 여행자들이 남긴 풍경도 만나보세요. 마음에 드는 공간에서 원하는 만큼 머물다 가세요.",
  );
  await expect(panel).toContainText("오늘은 어디에 머물까요?");
  for (const line of ["비우다", "산책과 명상", "채우다", "독서와 몰입", "만나다", "야경과 마음", "남기다", "풍경과 기록", "남산 너머의 서울"]) {
    await expect(panel).toContainText(line);
  }
});

test("산넘어산 이야기에 선언문 다섯 줄과 브랜드 흐름이 줄이지 않고 보인다", async ({ page }) => {
  await page.goto("/?quality=low&squirrel=home");
  await page.getByText("산넘어산 이야기", { exact: true }).first().click();
  for (const line of [
    "마음껏 남산을 즐기세요.",
    "그리고 남산 너머의 서울이 궁금하다면,",
    "그곳의 풍경도 함께 만나보세요.",
    "우리가 누리는 서울을",
    "더 많은 사람도 누릴 수 있도록!",
    "머물다 → 담다 → 건네다 → 만나다",
    "함께 있지만 혼자여도 좋은 곳.",
    "서울의 취향을 수집하다.",
    "서울의 모든 길이 남산이 될 때까지.",
  ]) {
    await expect(page.getByText(line, { exact: false }).first()).toBeVisible();
  }
});

test("서울로 처음 화면에 핵심 카피와 핵심 경험이 원문 그대로 보인다 @all", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await expect(page.getByText("당신의 발견으로 남산 너머의 서울을 만나보세요.", { exact: true })).toBeVisible();
  // 10차에 문구만 정해 두고 화면에 넣지 않았던 것(11차에 발견해 넣음).
  await expect(page.getByText("일상에서 발견한다 → 새로운 시선을 갖는다 → 서울의 다른 지역을 만난다", { exact: true })).toBeVisible();
  await expect(page.getByText("서울의 모든 길이 남산이 될 때까지.", { exact: true })).toBeVisible();
  // 이용자 화면에는 한자를 쓰지 않는다.
  await expect(page.locator("body")).not.toContainText("路");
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
  await openSpace(page, "dullegil", "&spawn=watch&squirrel=home&server=on");
  await expect(page.getByRole("button", { name: /숲의 관찰소 둘러보기/ }).first()).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.getByText("이번 주, 숲에서 만난 것들.", { exact: true })).toBeVisible();
  await expect(page.getByText(/무심코 지나쳤던 작은 생명들\.\s*누군가 발견한 남산의 자연을 만나보세요\./)).toBeVisible();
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
