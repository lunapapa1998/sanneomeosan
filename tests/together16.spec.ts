import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/**
 * 16차: 두 브라우저 세션(서로 다른 익명 여행자)이 같은 둘레길에서
 * 명상 자세가 서로에게 같게 보이는지, 남이 누운 침대에 겹쳐 눕지 않는지, 떠나면 자리가 풀리는지 본다.
 * together.spec 과 같은 방식으로 실제 서버의 실시간 연결에 잠깐 접속한다(?server=on). 저장하는 것은 없다.
 * 끝나면 점검이 만든 익명 여행자를 지운다(비밀 키가 있을 때만).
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
  await page.goto("/?quality=low&server=on&squirrel=home");
  await page.getByLabel("여행자 이름").fill(name);
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  return page;
}

type Game = { getState: () => { seatedId: string | null; visit: (ids: string[]) => void; interactables: { id: string; anchor?: { x: number; z: number } }[] } };
const game = (page: Page) => page.evaluate(() => (window as unknown as { __game: Game }).__game.getState().seatedId);
const visit = (page: Page, ids: string[]) => page.evaluate((list) => (window as unknown as { __game: Game }).__game.getState().visit(list), ids);
/** 상대 화면이 받은 다른 여행자의 자세(하나뿐). */
const peerPose = (page: Page) =>
  page.evaluate(() => {
    const spots = (window as unknown as { __peerSpots?: Map<string, { pose: string; x: number; z: number }> }).__peerSpots;
    const list = spots ? [...spots.values()] : [];
    return list.length ? list[0].pose : "none";
  });

test("두 여행자: 명상 자세가 서로 같게 보이고, 남이 누운 침대에는 겹쳐 눕지 않으며, 떠나면 자리가 풀린다", async ({ browser }) => {
  test.setTimeout(180_000);
  const a = await traveler(browser, "점검가");
  const b = await traveler(browser, "점검나");
  await remember(a);
  await remember(b);
  // 서로 보인다(함께 2명).
  await expect(a.locator(".hud-together")).toHaveText("함께 2명", { timeout: 30_000 });
  await expect(b.locator(".hud-together")).toHaveText("함께 2명", { timeout: 30_000 });

  // A가 지금 자리에서 가부좌로 명상한다 → B의 화면에서도 가부좌다.
  await a.getByRole("navigation", { name: "행동 메뉴" }).getByRole("button", { name: "명상하기", exact: true }).click();
  await a.getByRole("button", { name: "가부좌 앉기" }).click();
  await a.getByRole("button", { name: "명상 시작하기" }).click();
  await expect.poll(() => peerPose(b), { timeout: 15_000 }).toBe("lotus");
  // 무릎 감싸 안기로 다시 → B도 바뀐다.
  await a.getByRole("button", { name: "일어나기" }).click();
  await expect.poll(() => peerPose(b), { timeout: 15_000 }).toBe("stand");
  await a.getByRole("navigation", { name: "행동 메뉴" }).getByRole("button", { name: "명상하기", exact: true }).click();
  await a.getByRole("button", { name: "무릎 감싸 안기" }).click();
  await a.getByRole("button", { name: "명상 시작하기" }).click();
  await expect.poll(() => peerPose(b), { timeout: 15_000 }).toBe("hug");
  await a.getByRole("button", { name: "일어나기" }).click();

  // A가 두 번째 침대에 눕는다 → B는 그 침대에 겹쳐 눕지 못하고, 다른 빈 침대로 간다.
  await visit(a, ["forest-bed-2"]);
  expect(await game(a)).toBe("forest-bed-2");
  await expect.poll(() => peerPose(b), { timeout: 15_000 }).toBe("lie");
  await visit(b, ["forest-bed-2"]);
  await expect(b.locator(".toast")).toContainText("다른 여행자가 쉬고 있는 자리예요.");
  expect(await game(b)).toBeNull();
  await visit(b, ["forest-bed-1", "forest-bed-2", "forest-bed-3"]);
  expect(["forest-bed-1", "forest-bed-3"]).toContain(await game(b));

  // A가 침대에서 사진 화보를 보는 동안에도 누운 자세 그대로다.
  await a.getByRole("region", { name: "숲의 침대" }).getByRole("button", { name: /누워서 만나는 숲/ }).click();
  await a.waitForTimeout(1500);
  expect(await peerPose(b)).toBe("lie");

  // A가 떠나면(창을 닫으면) B의 화면에서 A가 사라지고, 두 번째 침대가 비어 B가 누울 수 있다.
  await a.context().close();
  await expect(b.locator(".hud-together")).toHaveCount(0, { timeout: 30_000 });
  await b.getByRole("button", { name: /일어나기/ }).first().click();
  await visit(b, ["forest-bed-2"]);
  expect(await game(b)).toBe("forest-bed-2");
  await b.context().close();
});
