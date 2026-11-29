import { expect, test, type Locator, type Page } from "@playwright/test";
import { openSpace } from "./helpers";

/**
 * 휴대전화 크기에서 창과 버튼이 서로 겹치지 않는지(11차 정정본 v2의 11-5).
 * 캡처를 눈으로 보다가 찾은 겹침이 다시 생기지 않게 지키는 점검이다.
 * 상자의 좌표만 비교하므로 "보기 좋은지"는 판정하지 못한다. 그것은 캡처를 직접 본다.
 */

async function box(target: Locator) {
  const b = await target.boundingBox();
  expect(b).not.toBeNull();
  return b!;
}

/** 두 상자가 조금이라도 겹치면 실패. */
async function expectApart(a: Locator, b: Locator, what: string) {
  const [p, q] = [await box(a), await box(b)];
  const overlapX = Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x);
  const overlapY = Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y);
  expect(overlapX > 1 && overlapY > 1, `${what}: 겹침 ${Math.round(overlapX)}×${Math.round(overlapY)}px`).toBe(false);
}

const bar = (page: Page) => page.getByRole("navigation", { name: "행동 메뉴" });

test("도서관: 펼친 책 읽기·집중하기 창이 일어나기 버튼과 아래 메뉴에 겹치지 않는다 @mobile", async ({ page }) => {
  await openSpace(page, "library", "&squirrel=home");
  await bar(page).getByRole("button", { name: "책 읽기", exact: true }).click();
  const panel = page.locator(".activity-panel");
  await expect(panel).toContainText("창밖의 남산 곁에서, 천천히 읽어요.");
  const stand = page.getByRole("button", { name: /일어나기/ });
  await expect(stand).toBeVisible();
  await page.waitForTimeout(600);
  await expectApart(panel, stand, "책 읽기 창과 일어나기");
  await expectApart(panel, bar(page), "책 읽기 창과 아래 메뉴");

  await panel.getByRole("button", { name: "집중하기로 바꾸기" }).click();
  await expect(panel).toContainText("집중할 시간");
  await expectApart(panel, stand, "집중하기 창과 일어나기");
  await expectApart(panel, bar(page), "집중하기 창과 아래 메뉴");
});

test("둘레길: 펼친 숲의 침대 창이 일어나기 버튼과 아래 메뉴에 겹치지 않는다 @mobile", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  const panel = page.locator(".activity-panel");
  await expect(panel).toContainText("명상 시작하기");
  const stand = page.getByRole("button", { name: /일어나기/ });
  await page.waitForTimeout(600);
  await expectApart(panel, stand, "숲의 침대 창과 일어나기");
  await expectApart(panel, bar(page), "숲의 침대 창과 아래 메뉴");
});

test("전망대: 펼친 야경 창과 자물쇠 창이 돌아가기 버튼과 아래 메뉴에 겹치지 않는다 @mobile", async ({ page }) => {
  await openSpace(page, "summit", "&squirrel=home");
  await bar(page).getByRole("button", { name: "야경 감상", exact: true }).click();
  const panel = page.locator(".activity-panel");
  await expect(panel).toContainText("서울의 밤에 머물다.");
  const back = page.getByRole("button", { name: /돌아가기/ });
  await page.waitForTimeout(600);
  await expectApart(panel, back, "야경 창과 돌아가기");
  await expectApart(panel, bar(page), "야경 창과 아래 메뉴");
  await back.click();

  await bar(page).getByRole("button", { name: "자물쇠", exact: true }).click();
  await expect(panel).toContainText("자물쇠 남기기");
  await page.waitForTimeout(600);
  await expectApart(panel, page.getByRole("button", { name: /돌아가기/ }), "자물쇠 창과 돌아가기");
  await expectApart(panel, bar(page), "자물쇠 창과 아래 메뉴");
});

test("케이블카: 타고 가는 동안의 판이 아래 메뉴에 가려지지 않고, 안에서 보기를 누를 수 있다 @mobile", async ({ page }) => {
  await openSpace(page, "cablecar", "&spawn=board&squirrel=home");
  await page.getByRole("button", { name: /케이블카 타기/ }).click();
  const ride = page.locator(".cablecar-ride");
  await expect(ride).toBeVisible();
  await page.waitForTimeout(800);
  // 타는 동안에는 아래 메뉴가 없다(13차). 공통 메뉴는 오른쪽 위에 그대로 있고 판과 겹치지 않는다.
  await expect(bar(page)).toHaveCount(0);
  await expectApart(ride, page.getByRole("navigation", { name: "공통 메뉴" }), "탑승 판과 공통 메뉴");
  // 가려져 있으면 누를 수 없다.
  await ride.getByRole("button", { name: "안에서 보기" }).click({ timeout: 5000 });
  await expect(ride.getByRole("button", { name: "밖에서 보기" })).toBeVisible();
});

test("PC(노트북 너비): 왼쪽 아래의 활동 창이 가운데의 아래 메뉴와 겹치지 않는다", async ({ page }) => {
  // 행동이 네 개라 아래 메뉴가 가장 넓은 전망대에서 본다. 점검 화면의 너비는 1280px이다.
  await openSpace(page, "summit", "&squirrel=home");
  await bar(page).getByRole("button", { name: "야경 감상", exact: true }).click();
  const panel = page.locator(".activity-panel");
  await expect(panel).toContainText("서울의 밤에 머물다.");
  await page.waitForTimeout(600);
  await expectApart(panel, bar(page), "야경 창과 아래 메뉴");
  await page.getByRole("button", { name: /돌아가기/ }).click();

  await bar(page).getByRole("button", { name: "자물쇠", exact: true }).click();
  await expect(panel).toContainText("자물쇠 남기기");
  await page.waitForTimeout(600);
  await expectApart(panel, bar(page), "자물쇠 창과 아래 메뉴");
});

test("PC(노트북 너비): 케이블카를 타는 동안의 판이 아래 메뉴와 겹치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 760 });
  await openSpace(page, "cablecar", "&spawn=board&squirrel=home");
  await page.getByRole("button", { name: /케이블카 타기/ }).click();
  const ride = page.locator(".cablecar-ride");
  await expect(ride).toBeVisible();
  await page.waitForTimeout(800);
  await expect(bar(page)).toHaveCount(0);
  await expectApart(ride, page.getByRole("navigation", { name: "공통 메뉴" }), "탑승 판과 공통 메뉴");
});
