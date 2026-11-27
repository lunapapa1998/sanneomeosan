import { expect, test } from "@playwright/test";
import { hold, KEYS, openSpace, readStore, watchErrors } from "./helpers";

/** 공간 선택, 숲의 침대와 명상, 남산탈출기, 남산 너머의 길(가상 튜토리얼). */

test("장소 이동은 언제든 열 수 있고, 잠긴 지역도 고를 수 있다", async ({ page }) => {
  await openSpace(page, "dullegil");
  await page.getByRole("button", { name: "장소 이동" }).click();
  const menu = page.getByRole("dialog", { name: "장소 이동" });
  await expect(menu).toBeVisible();
  for (const name of ["남산둘레길", "남산도서관", "남산케이블카", "남산 전망대"]) {
    await expect(menu.getByRole("radio", { name: new RegExp(name) })).toBeEnabled();
  }
  await expect(menu.getByText("지금 여기")).toBeVisible();
  await expect(menu.getByText("잠겨 있어요")).toHaveCount(2);
  await expect(menu.getByRole("button", { name: "지금 머무는 곳이에요" })).toBeDisabled();
  await menu.getByRole("radio", { name: /남산도서관/ }).check({ force: true });
  await menu.getByRole("button", { name: "이곳으로 이동하기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산도서관");
});

test("아래 행동 메뉴를 누르면 그 자리로 가서 바로 시작한다", async ({ page }) => {
  await openSpace(page, "dullegil");
  await page.getByRole("button", { name: "명상하기" }).click();
  await expect(page.getByRole("region", { name: "숲의 침대" })).toBeVisible();
  await page.getByRole("button", { name: "일어나기" }).click();
  await page.getByRole("button", { name: "쉬어가기" }).click();
  await expect(page.getByRole("button", { name: "일어나기" })).toBeVisible();
});

test("침대의자에 누웠다가 일어나고, 화면 UI를 숨겼다가 되돌린다", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=bed");
  await hold(page, "KeyW", 1700);
  await expect(page.getByRole("button", { name: "침대의자에 눕기" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const panel = page.getByRole("region", { name: "숲의 침대" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("천천히 몸과 마음을 누이는 시간.");
  await expect(panel).toContainText("타이머 없이 그냥 누워 있어도 좋습니다.");

  await page.getByRole("button", { name: "화면 UI 숨기기" }).click();
  await expect(panel).toBeHidden();
  await page.getByRole("button", { name: "화면 UI 다시 보기" }).click();
  await expect(panel).toBeVisible();

  await page.getByRole("button", { name: "일어나기" }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: "침대의자에 눕기" })).toBeVisible();
});

test("명상 타이머를 시작하고 마치면 기록이 남는다", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=bed");
  await hold(page, "KeyW", 1700);
  await page.keyboard.press("KeyE");
  await page.getByRole("button", { name: "자유", exact: true }).click();
  await page.getByRole("button", { name: "명상 시작하기" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.waitForTimeout(6200);
  await page.getByRole("button", { name: "명상 마치기" }).click();
  await expect(page.getByText(/지금까지 명상 1번/)).toBeVisible();
  const saved = await readStore<{ meditations: { seconds: number; planned: number | null }[] }>(page, KEYS.journal);
  expect(saved?.meditations).toHaveLength(1);
  expect(saved?.meditations[0].seconds).toBeGreaterThanOrEqual(5);
  expect(saved?.meditations[0].planned).toBeNull();
});

test("3D 없이 글로 둘러보기에서도 명상 타이머를 쓸 수 있다 @all", async ({ page }) => {
  await page.goto("/?view=text");
  await expect(page.getByRole("heading", { name: "온라인 남산, 글로 걷기" })).toBeVisible();
  await page.getByRole("button", { name: "3분", exact: true }).click();
  await page.getByRole("button", { name: "명상 시작하기" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByRole("button", { name: "명상 마치기" })).toBeVisible();
});

test("남산탈출기: 문장이 순서대로 나오고, 글로 한 번에 확인하거나 건너뛸 수 있다 @all", async ({ page }) => {
  await page.goto("/?open=escape");
  await expect(page.getByText("누군가에게 남산은")).toBeVisible();
  await page.getByRole("button", { name: "글로 확인하기" }).click();
  await expect(page.getByText("모든 길이 산입니다.")).toBeVisible();
  await expect(page.getByText("우리가 넘어야 할 산은 남산이 아니었습니다.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "남산탈출기" })).toBeVisible();
  await expect(page.getByText(/누군가의 시야를 재현한 것이 아닙니다/)).toBeVisible();

  await page.goto("/?open=escape");
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page.getByRole("heading", { name: "누구와 함께 걸을까요?" })).toBeVisible();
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
  // 잠긴 지역을 고르면 남산탈출기로 이어진다.
  await page.getByRole("button", { name: "장소 이동" }).click();
  await page.getByRole("radio", { name: /후암동/ }).check({ force: true });
  await page.getByRole("button", { name: "남산 너머로 떠나기" }).click();
  await expect(page.getByText("어! 아무것도 보이지 않아.")).toBeVisible();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await page.getByRole("button", { name: "흰지팡이와 함께 걷기" }).click();
  await page.getByRole("button", { name: "남산 너머의 길 걸어 보기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산 너머");
  await page.waitForTimeout(1500);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("3D 화면이 멈췄습니다")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("가상 튜토리얼을 모두 마쳐도 초대장이나 지역이 열리지 않는다", async ({ page }) => {
  for (const [anchor, title] of [
    ["blocked", "걸음 01 끊어진 길"],
    ["broken", "걸음 02 이어지지 않는 길"],
    ["narrow", "걸음 03 좁아진 길"],
    ["together", "걸음 04 함께 걷는 길"],
  ]) {
    await openSpace(page, "beyond", `&spawn=${anchor}`);
    await hold(page, "KeyW", 500);
    await page.getByRole("button", { name: "이 길 살펴보기" }).click();
    await expect(page.getByRole("region", { name: title })).toBeVisible();
  }
  await page.getByRole("button", { name: "계속 걷기" }).click();
  await expect(page.getByText(/실제 신고가 접수되거나 도시의 문제가 해결된 것이 아니며/)).toBeVisible();
  await page.getByRole("button", { name: "서울路 열기" }).click();

  await expect(page.getByRole("button", { name: /후암동.*초대장이 있으면/ })).toBeVisible();
  const saved = await readStore<{ tutorialFound: string[]; invitations: unknown[]; records: unknown[] }>(page, KEYS.journal);
  expect(saved?.tutorialFound).toHaveLength(4);
  expect(saved?.invitations).toHaveLength(0);
  expect(saved?.records).toHaveLength(0);
});
