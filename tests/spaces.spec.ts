import { expect, test } from "@playwright/test";
import { hold, KEYS, openSpace, readStore, regionCard, seed, watchErrors } from "./helpers";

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

test("서울로 진입(18차): 지역 카드가 먼저, 잠긴 동네를 처음 열면 암전·제한된 시야·독백 두 줄 뒤 검은 바탕의 이야기와 초대로 이어진다 @all", async ({ page }) => {
  await page.goto("/?open=seoullo");
  // 1~2. 동네 카드가 먼저다. 처음 온 여행자에게는 참여 방법과 숨은 이야기의 이름을 미리 보이지 않는다.
  await expect(page.getByRole("heading", { name: "어느 동네가 궁금한가요?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "서울로는 이렇게 여행해요." })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "남산탈출기 다시 보기" })).toHaveCount(0);
  // 확장 예정 지역은 준비 중으로만 보이고 누를 수 없다.
  const soon = page.locator(".region-ticket.is-soon");
  await expect(soon).toHaveCount(2);
  await expect(soon.nth(0)).toContainText("을지로");
  await expect(soon.nth(1)).toContainText("북촌");
  await expect(soon.nth(1)).toContainText("안국역 인근");
  await expect(soon.nth(0)).toContainText("준비 중");
  await expect(page.getByRole("button", { name: /을지로|북촌/ })).toHaveCount(0);

  // 3~5. 잠긴 동네를 열어 보려 하면 지역 화면 대신 화면이 어두워진다.
  await regionCard(page, "후암동").click();
  await expect(page.locator(".prologue-dim")).toBeVisible();
  const prologue = page.locator("main.prologue");
  await expect(prologue).toBeVisible({ timeout: 4000 });
  await expect(page.getByRole("heading", { name: "후암동" })).toHaveCount(0);
  // 고른 동네는 기기에 기억한다.
  expect((await readStore<{ destination: string | null }>(page, KEYS.journal))?.destination).toBe("huam");
  // 사진 한 장 위에 작은 원만 뚫린 검은 막.
  const photo = prologue.locator(".prologue-vision img");
  await expect(photo).toHaveAttribute("src", "/photos/originals/alley-tower.webp");
  await expect(photo).toHaveJSProperty("complete", true);
  expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(prologue.locator(".prologue-mask")).toHaveCount(1);
  await expect(prologue.locator("img")).toHaveCount(1);
  // 독백은 한 줄씩.
  await expect(prologue.getByText("아무것도 보이지 않아.")).toBeVisible({ timeout: 5000 });
  await expect(prologue.getByText("왜 보이지 않지?")).toHaveCount(0);
  // 원은 천천히 움직인다(같은 자리에 멈춰 있지 않다).
  const at = () => prologue.locator(".prologue-vision").evaluate((el) => getComputedStyle(el).getPropertyValue("--vx"));
  const first = await at();
  await page.waitForTimeout(600);
  expect(await at()).not.toBe(first);
  await expect(prologue.getByText("왜 보이지 않지?")).toBeVisible({ timeout: 6000 });

  // 6. 시야가 사라지고 검은 바탕에 흰 글씨의 이야기. 첫 문장은 홀로 선다(약 12초 안에).
  const story = page.getByRole("main", { name: "남산탈출기" });
  await expect(story.getByText("당신은 남산을 얼마나 알고 계신가요?")).toBeVisible({ timeout: 9000 });
  await expect(story).toHaveClass(/is-night/);
  await expect(story).toHaveClass(/is-solo/);
  await expect(story.locator("img")).toHaveCount(0);
  const next = story.getByRole("button", { name: "다음" });
  await next.click();
  await expect(story.getByText("왕돈까스와 케이블카.")).toBeVisible();
  await expect(story.getByText("우리가 사랑하는 남산의 익숙한 풍경입니다.")).toBeVisible();
  // 키보드의 오른쪽 화살표로도 넘긴다.
  await page.keyboard.press("ArrowRight");
  await expect(story.getByRole("heading", { name: "그런데 남산에는 또 하나의 풍경이 있습니다." })).toBeVisible();
  await expect(story.getByText("시각장애인들이 남산을 찾는 이유는 무엇일까요?")).toBeVisible();
  // 왼쪽 화살표는 이전.
  await page.keyboard.press("ArrowLeft");
  await expect(story.getByText("왕돈까스와 케이블카.")).toBeVisible();
  // 장면이 사라지는 동안(0.4초)의 두 번째 누름은 받지 않는다(읽지 않은 장면을 건너뛰지 않게). 장면마다 확인하고 넘긴다.
  await next.click();
  await expect(story.getByRole("heading", { name: "그런데 남산에는 또 하나의 풍경이 있습니다." })).toBeVisible();
  await next.click();
  await expect(story.getByText("그저, 걷기 위해서입니다.")).toBeVisible();
  await expect(story).toHaveClass(/is-solo/);
  await next.click();
  await expect(story.getByText("남산에는 '배려의 길'이라 불리는 길이 있습니다.")).toBeVisible();
  await next.click();
  await expect(story.getByRole("heading", { name: "그런데 왜, 걷기 위해 산을 찾아야 할까요?" })).toBeVisible();
  await next.click();
  await expect(story.getByText("모든 길이 산입니다.")).toBeVisible();
  await expect(story.getByText("우리가 넘어야 할 산은 남산이 아니었습니다.")).toBeVisible();
  await expect(story.getByText(/누군가의 시야를 재현한 것이 아닙니다/)).toBeVisible();
  await next.click();
  await expect(story.getByText("누군가에게 남산은 평범한 일상을 누릴 수 있는 소중한 장소입니다.")).toBeVisible();
  await next.click();
  await expect(story.getByRole("heading", { name: "이제 남산 너머의 서울을 만나보세요." })).toBeVisible();
  await expect(story.getByText("서울의 모든 길이 남산이 될 때까지.")).toBeVisible();
  await expect(story.getByText("9장면 가운데 9번째")).toHaveCount(1);
  await next.click();

  // 7. 초대: 고른 동네를 잊지 않았다.
  await expect(story.getByText("남산 너머, 더 넓은 서울을 만날 준비가 됐나요?")).toBeVisible();
  await expect(story.locator(".story-destination")).toHaveText(/고른 동네\s*후암동/);
  expect((await readStore<{ escapeSeen: boolean }>(page, KEYS.journal))?.escapeSeen).toBe(true);
  await story.getByRole("button", { name: "함께 걸을 동반자 고르기" }).click();
  await expect(page.getByRole("heading", { name: "누구와 함께 걸을까요?" })).toBeVisible();
});

test("이미 이야기를 본 여행자는 잠긴 동네를 눌러도 프롤로그 없이 지역 화면이 열린다. 여행 방법과 다시 보기가 보인다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, escapeSeen: true });
  await page.goto("/?open=seoullo");
  await expect(page.getByRole("heading", { name: "서울로는 이렇게 여행해요." })).toBeVisible();
  await expect(page.getByRole("button", { name: "남산탈출기 다시 보기" })).toBeVisible();
  await regionCard(page, "후암동").click();
  await expect(page.getByRole("heading", { name: "후암동" })).toBeVisible();
  await expect(page.getByText("후암동의 이야기를 만나는 미션")).toBeVisible();
  await expect(page.locator(".prologue, .prologue-dim")).toHaveCount(0);
  // 다시 보기는 언제든 처음(암전)부터 볼 수 있다.
  await page.getByRole("button", { name: "서울로 처음으로" }).first().click();
  await page.getByRole("button", { name: "남산탈출기 다시 보기" }).click();
  await expect(page.locator("main.prologue")).toBeVisible();
});

test("남산탈출기: 장면 건너뛰기, 이야기 건너뛰기, 글로 한 번에 읽기 @all", async ({ page }) => {
  await page.goto("/?open=escape");
  // 제한된 시야 장면은 바로 건너뛸 수 있다(처음부터 건너뛰기에 초점이 있다).
  await expect(page.getByRole("button", { name: "건너뛰기" })).toBeFocused();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page.getByText("당신은 남산을 얼마나 알고 계신가요?")).toBeVisible();
  // 이야기도 건너뛰면 초대로.
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page.getByText("남산 너머, 더 넓은 서울을 만날 준비가 됐나요?")).toBeVisible();
  await page.getByRole("button", { name: "함께 걸을 동반자 고르기" }).click();
  await expect(page.getByRole("heading", { name: "누구와 함께 걸을까요?" })).toBeVisible();
  // 동반자 설명은 문장마다 줄을 바꾼다. 안내견은 꾸미거나 모으는 대상이 아니다.
  await expect(page.locator(".walk-desc.is-lines").nth(0).locator("span")).toHaveText(["길의 모양을 먼저 읽어 주는 도구.", "본체는 흰색이고, 손잡이와 끝부분의 색을 고릅니다."]);
  await expect(page.locator(".walk-desc.is-lines").nth(1).locator("span")).toHaveText(["곁에서 반걸음 앞서 걷는 동반자.", "꾸미거나 모으는 대상이 아닙니다."]);

  await page.goto("/?open=escape:story");
  await page.getByRole("button", { name: "글로 확인하기" }).click();
  for (const text of [
    "당신은 남산을 얼마나 알고 계신가요?",
    "그저, 걷기 위해서입니다.",
    "그런데 왜, 걷기 위해 산을 찾아야 할까요?",
    "이제 남산 너머의 서울을 만나보세요.",
    "남산 너머, 더 넓은 서울을 만날 준비가 됐나요?",
  ]) {
    await expect(page.getByRole("heading", { name: text })).toBeVisible();
  }
  await expect(page.getByText("아무것도 보이지 않아.")).toBeVisible();
  await expect(page.getByText("왜 보이지 않지?")).toBeVisible();
  await expect(page.getByText("누군가에게 남산은 오르고 싶은 산이지만, 누군가에게는 남산 밖의 모든 길이 산입니다.")).toBeVisible();
  await expect(page.getByText("우리가 넘어야 할 산은 남산이 아니었습니다.")).toBeVisible();
});

test("움직임 감소 설정이면 시야의 원이 움직이지 않는다 @all", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?open=escape");
  const vision = page.locator(".prologue-vision");
  await expect(page.getByText("아무것도 보이지 않아.")).toBeVisible({ timeout: 5000 });
  const first = await vision.evaluate((el) => getComputedStyle(el).getPropertyValue("--vx"));
  await page.waitForTimeout(800);
  expect(await vision.evaluate((el) => getComputedStyle(el).getPropertyValue("--vx"))).toBe(first);
});

test("흰지팡이의 색을 고르거나 안내견을 고르면 저장된다", async ({ page }) => {
  await page.goto("/?open=escape:companion");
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

test("남산에서 남산 너머의 서울로 가면 지역 고르기가 먼저 열리고, 프롤로그를 지나 남산 너머의 길로 3D 화면이 이어진다", async ({ page }) => {
  const errors = watchErrors(page);
  await openSpace(page, "dullegil");
  // 18차: 남산 너머의 서울을 고르면 숨은 이야기가 아니라 지역 고르기가 먼저 열린다.
  await page.getByRole("button", { name: "장소 이동" }).click();
  await page.getByRole("radio", { name: /남산 너머의 서울/ }).check({ force: true });
  await page.getByRole("button", { name: "남산 너머의 서울로 떠나기" }).click();
  await expect(page.getByRole("heading", { name: "어느 동네가 궁금한가요?" })).toBeVisible();
  await expect(page.locator("main.prologue")).toHaveCount(0);
  await regionCard(page, "남산").click();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await page.getByRole("button", { name: "함께 걸을 동반자 고르기" }).click();
  await page.getByRole("button", { name: "흰지팡이와 함께 걷기" }).click();
  await expect(page.locator(".escape-destination")).toHaveText(/고른 동네\s*남산/);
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
  // 고른 동네가 없으면 서울로의 지역 고르기로.
  await page.getByRole("button", { name: "서울로 열기" }).click();

  await expect(page.locator(".region-ticket", { hasText: "VOL. 01" })).toContainText("지역 이야기와 미션 보기");
  const saved = await readStore<{ tutorialFound: string[]; stamps: unknown[]; records: unknown[] }>(page, KEYS.journal);
  expect(saved?.tutorialFound).toHaveLength(4);
  expect(saved?.stamps).toHaveLength(0);
  expect(saved?.records).toHaveLength(0);
});

test("튜토리얼을 마치면 지역을 다시 고르지 않고 고른 동네의 미션으로 이어진다. 튜토리얼만으로는 스탬프가 없다(18차 지시 4)", async ({ page }) => {
  await seed(page, KEYS.journal, {
    schema: 2,
    escapeSeen: true,
    destination: "huam",
    companion: { type: "dog", handle: "#24382E", tip: "#C8553D" },
    tutorialFound: ["blocked", "broken", "narrow", "together"],
  });
  await openSpace(page, "beyond");
  await page.getByRole("button", { name: "후암동 미션 시작하기" }).click();
  await expect(page.getByText("후암동의 이야기를 만나는 미션")).toBeVisible();
  await expect(page.getByRole("heading", { name: "어떤 길을 발견했나요?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "어느 동네가 궁금한가요?" })).toHaveCount(0);
  const saved = await readStore<{ stamps: unknown[]; records: { regionId: string | null; done: boolean }[]; destination: string | null }>(page, KEYS.journal);
  expect(saved?.stamps).toHaveLength(0);
  expect(saved?.records).toHaveLength(1);
  expect(saved?.records[0].regionId).toBe("huam");
  expect(saved?.records[0].done).toBe(false);
  expect(saved?.destination).toBe("huam");
});
