import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * 함께 걷기: 서로 다른 두 브라우저 세션이 같은 공간에서 서로를 본다.
 * 실제 서버에 익명 여행자 두 명이 잠깐 접속한다(?server=on). 그래서 이 파일은 한 번에 두 세션만 만든다.
 * 다른 자동 점검은 서버에 접속하지 않는다(serverAvailable 참고).
 */

async function traveler(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  const page = await context.newPage();
  await page.goto("/?quality=low&server=on");
  await page.getByLabel("여행자의 이름").fill(name);
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toBeVisible();
  return page;
}

async function openTogether(page: Page) {
  await page.getByRole("button", { name: "더보기" }).click();
  const more = page.getByRole("dialog", { name: "더보기" });
  await more.getByText("함께 여행하는 사람들").click();
  return more;
}

test("두 여행자가 같은 공간에서 서로 보이고, 한 명이 떠나면 사라진다", async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await traveler(browser, "점검하나");
  const b = await traveler(browser, "점검둘");

  // 실제 접속 인원이 양쪽에 같게 보인다.
  await expect(a.locator(".hud-together")).toHaveText("함께 2명", { timeout: 30_000 });
  await expect(b.locator(".hud-together")).toHaveText("함께 2명", { timeout: 30_000 });
  const more = await openTogether(a);
  await expect(more.getByText("나를 포함해 2명이 있어요.")).toBeVisible();
  await expect(more.locator(".together-list")).toContainText("점검둘");
  await a.keyboard.press("Escape");

  // b가 걸으면 a의 화면에서 b의 자리가 따라 움직인다.
  const spotOfPeer = () =>
    a.evaluate(() => {
      const spots = (window as unknown as { __peerSpots?: Map<string, { x: number; z: number }> }).__peerSpots;
      const first = spots ? [...spots.values()][0] : undefined;
      return first ? { x: first.x, z: first.z } : null;
    });
  await expect.poll(spotOfPeer, { timeout: 20_000 }).not.toBeNull();
  const before = (await spotOfPeer())!;
  await b.keyboard.down("KeyW");
  await b.waitForTimeout(1500);
  await b.keyboard.up("KeyW");
  await expect.poll(async () => {
    const now = await spotOfPeer();
    return now ? Math.hypot(now.x - before.x, now.z - before.z) : 0;
  }).toBeGreaterThan(1);

  // 다른 공간으로 옮기면 이전 공간에서는 사라진다.
  await b.goto("/?quality=low&server=on&space=library");
  await expect(b.locator(".hud-place-name")).toHaveText("남산도서관");
  await expect(a.locator(".hud-together")).toHaveCount(0, { timeout: 30_000 });

  await a.context().close();
  await b.context().close();
});

test("서버에 연결하지 못해도 혼자 걷는 데에는 문제가 없다", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  // 서버로 가는 연결을 모두 끊는다.
  await context.route(/supabase\.co/, (route) => route.abort());
  const page = await context.newPage();
  await page.goto("/?quality=low&server=on");
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  await page.waitForTimeout(2200);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(800);
  await page.keyboard.up("KeyW");
  await expect(page.getByText("W A S D 또는 방향키로 걷고")).toBeHidden();
  // 접속 인원은 보이지 않고, 연결하지 못했다는 안내만 보인다.
  await expect(page.locator(".hud-together")).toHaveCount(0);
  const more = await openTogether(page);
  await expect(more.getByText(/서버에 연결하지 못했어요/)).toBeVisible();
  await context.close();
});
