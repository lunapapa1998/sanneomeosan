import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

// 18차: 운영 서버에 시험 데이터를 만들지 않는다(18차 10절). 격리된 시험용 서버에 붙은 앱에서만 E2E_SERVER=1 로 돌린다.
test.skip(!process.env.E2E_SERVER, "운영 서버에 시험 데이터를 만들지 않는다(18차 10절). 격리된 시험용 서버에 붙은 앱에서만 E2E_SERVER=1 로 돌린다");

/**
 * 함께 걷기: 서로 다른 두 브라우저 세션이 같은 공간에서 서로를 본다.
 * 실제 서버에 익명 여행자 두 명이 잠깐 접속한다(?server=on). 그래서 이 파일은 한 번에 두 세션만 만든다.
 * 다른 자동 점검은 서버에 접속하지 않는다(serverAvailable 참고).
 */

function env(name: string): string {
  try {
    const line = readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith(`${name}=`));
    return line ? line.slice(name.length + 1).trim() : "";
  } catch {
    return "";
  }
}

/** 점검이 만든 익명 여행자는 끝나면 서버에서 지운다(비밀 키가 있을 때만). */
const made: string[] = [];
async function remember(page: Page) {
  const id = await page.evaluate(() => {
    try {
      return JSON.parse(window.localStorage.getItem("sanneomeosan:v1:auth") ?? "{}").user?.id ?? null;
    } catch {
      return null;
    }
  });
  if (id) made.push(id);
}
test.afterAll(async () => {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const secret = env("SUPABASE_SECRET_KEY");
  if (!url || !secret) return;
  const service = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  for (const id of made) await service.auth.admin.deleteUser(id);
});

async function traveler(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  const page = await context.newPage();
  await page.goto("/?quality=low&server=on");
  await page.getByLabel("여행자 이름").fill(name);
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

  await remember(a);
  await remember(b);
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
