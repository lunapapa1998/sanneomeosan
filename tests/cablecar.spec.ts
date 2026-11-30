import { expect, test, type Page } from "@playwright/test";
import { hold, openSpace, watchErrors } from "./helpers";

/** 남산케이블카(만나다): 탑승, 자동 이동, 도착과 하차, 사계절. */

test("첫 화면에서 남산케이블카를 골라 들어갈 수 있다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: /남산케이블카/ }).check({ force: true });
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산케이블카");
  await expect(page.getByRole("group", { name: "계절 고르기" })).toBeVisible();
});

test("케이블카를 타면 저절로 올라가 산 위 승강장에 내린다", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await openSpace(page, "cablecar", "&spawn=board&ride=fast");
  await page.getByRole("button", { name: "케이블카 타기" }).click();

  const status = page.locator(".cablecar-ride-status");
  await expect(status).toBeVisible();
  // 탑승 중에는 걷기 대신 풍경을 본다. 시점을 바꿔도 탑승이 이어진다.
  await page.getByRole("button", { name: "안에서 보기" }).click();
  await expect(page.getByRole("button", { name: "밖에서 보기" })).toBeVisible();

  await expect(status).toHaveText("도착했습니다.", { timeout: 45_000 });
  await page.getByRole("button", { name: "내리기" }).click();
  await expect(page.getByText("산 위 승강장에 내렸어요.")).toBeVisible({ timeout: 10_000 });
  await expect(status).toBeHidden();
  // 내린 뒤 객차 쪽으로 되돌아가면 다시 탈 수 있다(왕복).
  await page.waitForTimeout(1800);
  await hold(page, "KeyS", 1700);
  await expect(page.getByRole("button", { name: "케이블카 타기" })).toBeVisible({ timeout: 10_000 });
  expect(errors).toEqual([]);
});

test("도착한 뒤 아무것도 누르지 않아도 잠시 뒤에 내린다", async ({ page }) => {
  test.setTimeout(90_000);
  await openSpace(page, "cablecar", "&spawn=upperboard&ride=fast");
  await page.getByRole("button", { name: "케이블카 타기" }).click();
  await expect(page.locator(".cablecar-ride-status")).toHaveText("도착했습니다.", { timeout: 45_000 });
  await expect(page.getByText("아래 승강장에 내렸어요.")).toBeVisible({ timeout: 15_000 });
});

test("계절을 고르면 표시가 바뀌고, 공간을 떠났다 돌아와도 3D 화면이 이어진다", async ({ page }) => {
  const errors = watchErrors(page);
  await openSpace(page, "cablecar");
  const seasons = page.getByRole("group", { name: "계절 고르기" });
  // 17차: 처음 고른 계절은 겨울이다.
  await expect(seasons.getByRole("button", { name: "겨울" })).toHaveAttribute("aria-pressed", "true");
  for (const name of ["봄", "여름", "가을"]) {
    await seasons.getByRole("button", { name }).click();
    await expect(seasons.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(400);
  }
  await expect(seasons.getByRole("button", { name: "겨울" })).toHaveAttribute("aria-pressed", "false");

  // 다른 공간에 다녀와도 고른 계절이 남아 있고 화면이 멈추지 않는다.
  await page.getByRole("button", { name: "장소 이동" }).click();
  await page.getByRole("radio", { name: /남산둘레길/ }).check({ force: true });
  await page.getByRole("button", { name: "이곳으로 이동하기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  await expect(page.getByRole("group", { name: "계절 고르기" })).toHaveCount(0);
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "장소 이동" }).click();
  await page.getByRole("radio", { name: /남산케이블카/ }).check({ force: true });
  await page.getByRole("button", { name: "이곳으로 이동하기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산케이블카");
  // 마지막에 고른 계절(가을)이 그대로 남아 있다.
  await expect(page.getByRole("group", { name: "계절 고르기" }).getByRole("button", { name: "가을" })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(800);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("3D 화면이 멈췄습니다")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("3D 없이 글로 둘러보기에서 케이블카의 길과 사계절을 읽을 수 있다 @all", async ({ page }) => {
  await page.goto("/?view=text");
  await expect(page.getByRole("heading", { name: "산 아래 승강장" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "서울의 사계절" })).toBeVisible();
  await expect(page.locator(".cablecar-tour-seasons dt")).toHaveText(["봄", "여름", "가을", "겨울"]);
});

type Spot = { id: string; x: number; z: number };
const spots = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __game: { getState: () => { interactables: Spot[] } } }).__game
      .getState()
      .interactables.map(({ id, x, z }) => ({ id, x, z })),
  );

test("18차 후속: 타는 곳 안내판은 타는 문의 오른쪽 곁에, 계절 게시판은 예전 타는 곳 자리에 있다 @all", async ({ page }) => {
  await openSpace(page, "cablecar", "&squirrel=home");
  const list = await spots(page);
  const boarding = list.find((i) => i.id === "board-lower")!;
  const sign = list.find((i) => i.id === "sign-lower")!;
  const season = list.find((i) => i.id === "sign-upper")!;
  // 객차 문을 보고 선 여행자는 -z 를 본다. 그 사람의 오른쪽은 +x 다.
  expect(sign.x - boarding.x).toBeGreaterThan(2);
  expect(Math.hypot(sign.x - boarding.x, sign.z - boarding.z)).toBeLessThan(4);
  // 계절을 건너는 길은 17차까지 타는 곳 안내판이 서 있던 자리(서쪽 난간 곁)로 옮겼다.
  expect(season.x).toBeCloseTo(-4.7, 5);
  expect(season.z).toBeCloseTo(121.4, 5);
  // 타는 자리에 서면 안내판 읽기가 아니라 타기가 잡힌다.
  await page.goto("/?space=cablecar&quality=low&spawn=board&squirrel=home");
  await expect(page.locator(".action-button", { hasText: "케이블카 타기" })).toBeVisible({ timeout: 20_000 });
});

test("18차 후속: 타는 동안의 조작 세 개가 PC와 휴대전화 너비에서 한 줄에 겹치지 않고, 누르기 충분한 높이다 @all", async ({ page }) => {
  await openSpace(page, "cablecar", "&spawn=board&ride=fast&squirrel=home");
  await page.getByRole("button", { name: "케이블카 타기" }).click();
  const panel = page.locator(".cablecar-ride");
  const buttons = page.locator(".cablecar-ride-controls > button");
  await expect(buttons).toHaveText(["조금 빨리", "이동 건너뛰기", "안에서 보기"]);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
    await page.waitForTimeout(200);
    const p = (await panel.boundingBox())!;
    const boxes = await buttons.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, clipped: el.scrollWidth > el.clientWidth + 0.5 };
      }),
    );
    for (const [i, b] of boxes.entries()) {
      expect(b.y, `${width}px: 한 줄`).toBeCloseTo(boxes[0].y, 0);
      expect(b.h, `${width}px: 높이 44px 이상`).toBeGreaterThanOrEqual(44);
      expect(b.clipped, `${width}px: 글자가 버튼 밖으로 넘치지 않음`).toBe(false);
      if (i > 0) expect(b.x, `${width}px: 이웃 버튼과 겹치지 않음`).toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].w);
    }
    const last = boxes[boxes.length - 1];
    expect(last.x + last.w, `${width}px: 판 안에 들어감`).toBeLessThanOrEqual(p.x + p.width);
    expect(p.x + p.width, `${width}px: 화면 안에 들어감`).toBeLessThanOrEqual(width);
  }
});

test("모바일: 케이블카에 타면 탑승 화면이 뜨고 계절 버튼과 겹치지 않는다 @mobile", async ({ page }) => {
  await openSpace(page, "cablecar", "&spawn=board&ride=fast");
  await page.getByRole("button", { name: "케이블카 타기" }).click();
  const ride = page.locator(".cablecar-ride");
  await expect(ride).toBeVisible();
  const a = await ride.boundingBox();
  const b = await page.getByRole("group", { name: "계절 고르기" }).boundingBox();
  expect(a && b).toBeTruthy();
  // 계절 버튼은 위쪽, 탑승 화면은 아래쪽에 있어 서로 겹치지 않는다.
  expect(b!.y + b!.height).toBeLessThanOrEqual(a!.y);
});
