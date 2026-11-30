import { expect, test } from "@playwright/test";
import { hold, KEYS, openSpace, readStore, watchErrors } from "./helpers";

/** 공간 선택, 숲의 침대와 명상, 남산탈출기, 남산 너머의 길(가상 튜토리얼). */

test("장소 이동은 언제든 열 수 있고, 남산 너머의 지역은 늘어놓지 않고 한 줄로 둔다", async ({ page }) => {
  await openSpace(page, "dullegil");
  await page.getByRole("button", { name: "장소 이동" }).click();
  const menu = page.getByRole("dialog", { name: "장소 이동" });
  await expect(menu).toBeVisible();
  for (const name of ["남산둘레길", "남산도서관", "남산케이블카", "남산 전망대"]) {
    await expect(menu.getByRole("radio", { name: new RegExp(name) })).toBeEnabled();
  }
  await expect(menu.getByText("지금 여기")).toBeVisible();
  // 지역 목록은 여기에 펼치지 않는다. "남산 너머의 서울" 하나만 있고, 고르면 지역을 고르는 창이 따로 열린다.
  await expect(menu.getByRole("radio")).toHaveCount(5);
  await expect(menu.getByRole("radio", { name: /남산 너머의 서울/ })).toBeEnabled();
  await expect(menu.getByText("후암동")).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "지금 머무는 곳이에요" })).toBeDisabled();
  await menu.getByRole("radio", { name: /남산도서관/ }).check({ force: true });
  await menu.getByRole("button", { name: "이곳으로 이동하기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산도서관");
});

test("아래 행동 메뉴: 명상하기는 그 자리에서 설정창을 열고, 나의 돌탑은 돌탑 앞으로 간다", async ({ page }) => {
  await openSpace(page, "dullegil");
  // 16차: 명상하기는 숲의 침대로 옮겨 가지 않는다. 지금 선 자리에서 설정창이 열린다.
  await page.getByRole("button", { name: "명상하기" }).click();
  await expect(page.getByRole("region", { name: "숲에 머물기" })).toBeVisible();
  await page.getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "나의 돌탑" }).click();
  await expect(page.getByRole("region", { name: "나의 돌탑" })).toBeVisible();
});

test("침대의자에 누우면 숲의 침대의 휴식 넷이 뜨고, 하나를 고르면 위아래 메뉴가 잠시 거둬진다", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=bed&squirrel=home");
  await hold(page, "KeyW", 1550);
  await expect(page.getByRole("button", { name: "침대의자에 눕기" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const panel = page.getByRole("region", { name: "숲의 침대" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("오늘은 나무와 하늘 사이에 누워보세요.");
  // 16차: 명상 타이머는 여기에 없다(명상하기와 떨어진 독립 휴식).
  await expect(panel.getByRole("button", { name: "명상 시작하기" })).toHaveCount(0);
  await panel.getByRole("button", { name: /하늘 바라보기/ }).click();
  await expect(page.getByRole("region", { name: "하늘 바라보기" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "공통 메뉴" })).toHaveCount(0);
  await page.getByRole("button", { name: "다른 휴식 고르기" }).click();
  await expect(panel).toBeVisible();
  await expect(page.getByRole("navigation", { name: "공통 메뉴" })).toBeVisible();
  await page.getByRole("button", { name: /일어나기/ }).first().click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: "침대의자에 눕기" })).toBeVisible();
});

test("자유 명상을 시작하고 마치면 기록이 한 번 남고, 자유 명상에는 시계가 없다", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  await page.getByRole("button", { name: "명상하기" }).click();
  await page.getByRole("button", { name: "자유", exact: true }).click();
  await expect(page.getByText("시간을 정하지 않고 자유롭게 머물러요.")).toBeVisible();
  await page.getByRole("button", { name: "명상 시작하기" }).click();
  await expect(page.getByRole("button", { name: "명상 마치기" })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(0);
  await page.waitForTimeout(6200);
  await page.getByRole("button", { name: "명상 마치기" }).click();
  await expect(page.getByText("조금은 가벼워졌나요?")).toBeVisible();
  const saved = await readStore<{ meditations: { seconds: number; planned: number | null }[] }>(page, KEYS.journal);
  expect(saved?.meditations).toHaveLength(1);
  expect(saved?.meditations[0].seconds).toBeGreaterThanOrEqual(5);
  expect(saved?.meditations[0].planned).toBeNull();
  await page.getByRole("button", { name: "일어나기" }).click();
  await expect(page.getByRole("navigation", { name: "공통 메뉴" })).toBeVisible();
  const again = await readStore<{ meditations: unknown[] }>(page, KEYS.journal);
  expect(again?.meditations).toHaveLength(1);
});

test("3D 없이 글로 둘러보기에서도 명상 타이머를 쓸 수 있다 @all", async ({ page }) => {
  await page.goto("/?view=text");
  await expect(page.getByRole("heading", { name: "온라인 남산, 글로 걷기" })).toBeVisible();
  await page.getByRole("button", { name: "3분", exact: true }).click();
  await page.getByRole("button", { name: "명상 시작하기" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByRole("button", { name: "명상 마치기" })).toBeVisible();
});

test("남산탈출기: 익숙한 남산에서 시작해 여덟 장면이 순서대로 이어진다 @all", async ({ page }) => {
  await page.goto("/?open=escape");
  const story = page.getByRole("main", { name: "남산탈출기" });
  const next = story.getByRole("button", { name: "다음" });

  // 1. 익숙한 남산: 기획자가 직접 찍은 사진과 함께.
  await expect(story.getByRole("heading", { name: "당신은 남산을 얼마나 알고 있나요?" })).toBeVisible();
  await expect(story.getByText("왕돈까스와 케이블카.")).toBeVisible();
  await expect(story.getByText("우리가 사랑하는 남산의 익숙한 풍경입니다.")).toBeVisible();
  await expect(story.getByText("사진: 서울로 로컬 에디터")).toBeVisible();
  const photo = story.locator(".story-photo img");
  await expect(photo).toHaveJSProperty("complete", true);
  expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  // 문장은 한 줄에 하나씩 놓인다.
  await expect(story.locator(".story-lines p")).toHaveCount(3);
  await next.click();

  // 2. 낯선 풍경
  await expect(story.getByRole("heading", { name: "그런데 남산에는 또 하나의 풍경이 있습니다." })).toBeVisible();
  await expect(story.getByText("시각장애인들이 남산을 찾는 이유는 무엇일까요?")).toBeVisible();
  await next.click();

  // 3. 반전: 한 문장만 혼자 선다.
  await expect(story).toHaveClass(/is-solo/);
  await expect(story.locator(".story-lines p")).toHaveCount(1);
  await expect(story.getByText("그저, 걷기 위해서입니다.")).toBeVisible();
  await next.click();
  await expect(story.getByText("남산에는 '배려의 길'이라 불리는 길이 있습니다.")).toBeVisible();
  await expect(story.getByText("우리가 남산에서 누리는 평범한 일상을 그들도 누리고 있습니다.")).toBeVisible();
  await next.click();

  // 4. 질문: 남산 밖의 길(어둠).
  await expect(story).toHaveClass(/is-dark/);
  await expect(story.getByRole("heading", { name: "그런데 왜, 걷기 위해 산을 찾아야 할까요?" })).toBeVisible();
  await next.click();

  // 처음부터 있던 문장은 앞의 이야기를 들은 뒤에 만난다.
  await expect(story.getByText("누군가에게 남산은")).toBeVisible();
  await expect(story.getByText("모든 길이 산입니다.")).toBeVisible();
  await expect(story.getByText("우리가 넘어야 할 산은 남산이 아니었습니다.")).toBeVisible();
  await expect(story.getByText(/누군가의 시야를 재현한 것이 아닙니다/)).toBeVisible();
  await next.click();

  // 5. 핵심 메시지: 혼자 선다.
  await expect(story).toHaveClass(/is-solo/);
  await expect(story.getByText("누군가에게 남산은 특별한 여행지이지만,")).toBeVisible();
  await expect(story.getByText("누군가에게 남산은 평범한 일상을 누릴 수 있는 소중한 장소입니다.")).toBeVisible();
  await next.click();

  // 6. 행동으로: 남산 너머의 서울.
  await expect(story.getByRole("heading", { name: "이제 남산 너머의 서울을 만나보세요." })).toBeVisible();
  await expect(story.getByText("당신의 발견으로 남산 너머의 서울을 만나보세요.")).toBeVisible();
  await expect(story.getByText("서울의 모든 길이 남산이 될 때까지.")).toBeVisible();
  await expect(story.getByText("8 / 8")).toBeVisible();
  // 이전으로 돌아갈 수 있다.
  await story.getByRole("button", { name: "이전" }).click();
  await expect(story.getByText("7 / 8")).toBeVisible();
  await next.click();
  await story.getByRole("button", { name: "함께 걸을 동반자 고르기" }).click();
  await expect(page.getByRole("heading", { name: "누구와 함께 걸을까요?" })).toBeVisible();
});

test("남산탈출기: 글로 한 번에 읽거나 건너뛸 수 있다 @all", async ({ page }) => {
  await page.goto("/?open=escape");
  await page.getByRole("button", { name: "글로 확인하기" }).click();
  for (const text of [
    "당신은 남산을 얼마나 알고 있나요?",
    "그저, 걷기 위해서입니다.",
    "그런데 왜, 걷기 위해 산을 찾아야 할까요?",
    "이제 남산 너머의 서울을 만나보세요.",
  ]) {
    await expect(page.getByRole("heading", { name: text })).toBeVisible();
  }
  await expect(page.getByText("누군가에게 남산은 오르고 싶은 산이지만, 누군가에게는 남산 밖의 모든 길이 산입니다.")).toBeVisible();
  await expect(page.getByText("우리가 넘어야 할 산은 남산이 아니었습니다.")).toBeVisible();

  await page.goto("/?open=escape");
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page.getByRole("heading", { name: "누구와 함께 걸을까요?" })).toBeVisible();
  // 동반자 설명은 문장마다 줄을 바꾼다. 안내견은 꾸미거나 모으는 대상이 아니다.
  await expect(page.locator(".walk-desc.is-lines").nth(0).locator("span")).toHaveText(["길의 모양을 먼저 읽어 주는 도구.", "본체는 흰색이고, 손잡이와 끝부분의 색을 고릅니다."]);
  await expect(page.locator(".walk-desc.is-lines").nth(1).locator("span")).toHaveText(["곁에서 반걸음 앞서 걷는 동반자.", "꾸미거나 모으는 대상이 아닙니다."]);
});

test("흰지팡이의 색을 고르거나 안내견을 고르면 저장된다", async ({ page }) => {
  await page.goto("/?open=escape");
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await page.getByRole("group", { name: "손잡이 색" }).getByText("하늘빛").click({ force: true });
  await page.getByRole("group", { name: "끝부분 색" }).getByText("볕빛").click({ force: true });
  await page.getByRole("button", { name: "흰지팡이와 함께 걷기" }).click();
  let saved = await readStore<{ companion: { type: string; handle: string; tip: string }; escapeSeen: boolean }>(page, KEYS.journal);
  expect(saved?.companion).toEqual({ type: "cane", handle: "#9FC3DA", tip: "#F4D58D" });
  expect(saved?.escapeSeen).toBe(true);

  await page.getByRole("button", { name: "동반자 다시 고르기" }).click();
  await page.getByText("안내견", { exact: true }).click();
  await page.getByRole("button", { name: "안내견과 함께 걷기" }).click();
  saved = await readStore(page, KEYS.journal);
  expect(saved?.companion.type).toBe("dog");
});

test("남산에서 남산 너머의 길로 공간을 옮겨도 3D 화면이 이어진다", async ({ page }) => {
  const errors = watchErrors(page);
  await openSpace(page, "dullegil");
  // 남산 너머의 서울을 고르면 남산탈출기가 먼저 시작된다.
  await page.getByRole("button", { name: "장소 이동" }).click();
  await page.getByRole("radio", { name: /남산 너머의 서울/ }).check({ force: true });
  await page.getByRole("button", { name: "남산 너머의 서울로 떠나기" }).click();
  await expect(page.getByRole("heading", { name: "당신은 남산을 얼마나 알고 있나요?" })).toBeVisible();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await page.getByRole("button", { name: "흰지팡이와 함께 걷기" }).click();
  await page.getByRole("button", { name: "남산 너머의 길 걸어 보기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산 너머");
  await page.waitForTimeout(1500);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("3D 화면이 멈췄습니다")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("가상 튜토리얼을 모두 마쳐도 스탬프가 찍히거나 지역이 열리지 않는다", async ({ page }) => {
  for (const [anchor, title] of [
    ["blocked", "01 끊어진 길"],
    ["broken", "02 이어지지 않는 길"],
    ["narrow", "03 좁아진 길"],
    ["together", "04 함께 걷는 길"],
  ]) {
    await openSpace(page, "beyond", `&spawn=${anchor}`);
    await hold(page, "KeyW", 500);
    await page.getByRole("button", { name: "이 길 살펴보기" }).click();
    await expect(page.getByRole("region", { name: title })).toBeVisible();
  }
  await page.getByRole("button", { name: "계속 걷기" }).click();
  await expect(page.getByText(/실제 신고가 접수되거나 도시의 문제가 해결된 것이 아니며/)).toBeVisible();
  await page.getByRole("button", { name: "서울로 열기" }).click();

  await expect(page.locator(".region-card", { hasText: "VOL. 01" })).toContainText("지역 이야기와 미션 보기");
  const saved = await readStore<{ tutorialFound: string[]; stamps: unknown[]; records: unknown[] }>(page, KEYS.journal);
  expect(saved?.tutorialFound).toHaveLength(4);
  expect(saved?.stamps).toHaveLength(0);
  expect(saved?.records).toHaveLength(0);
});
