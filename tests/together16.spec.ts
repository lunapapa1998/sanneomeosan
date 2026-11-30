import { expect, test, type Browser, type Page } from "@playwright/test";
import { assertTestApp, trackTraveler, serverTestsOnly } from "./server-helpers";

/**
 * 16차: 두 브라우저 세션(서로 다른 익명 여행자)이 같은 둘레길에서
 * 명상 자세가 서로에게 같게 보이는지, 남이 누운 침대에 겹쳐 눕지 않는지, 떠나면 자리가 풀리는지 본다.
 * 실시간 연결에 잠깐 접속한다(?server=on). 저장하는 것은 없다.
 *
 * 18차(운영 서버 보호): 시험용 환경 파일(E2E_SERVER_ENV)을 지정했을 때만 돈다(이 컴퓨터 안의 시험용 Supabase). 운영 설정(.env.local)을 읽지 않는다.
 * 만든 계정은 번호를 확보하는 즉시 정리 목록에 올리고, 점검이 끝나면(실패해도) 지운다.
 * 예전에는 화면이 뜬 직후 번호를 한 번만 읽어, 로그인이 늦으면 계정이 남았다(운영에 7개가 남은 원인, docs/AI_WORKLOG.md 165).
 */
serverTestsOnly();

async function traveler(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  const page = await context.newPage();
  await page.goto("/?quality=low&server=on&squirrel=home");
  // 계정을 만들기 전에(공간에 들어서기 전에) 앱이 시험용 Supabase 를 보는지 확인한다.
  await assertTestApp(page);
  await page.getByLabel("여행자 이름").fill(name);
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  // 익명 로그인이 끝나 번호가 저장되면 바로 정리 목록에 올린다.
  await trackTraveler(page);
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
  // 17차: 다른 여행자가 있으면 앉기 전에 0.8초쯤 서로의 자리를 확인한다.
  await visit(a, ["forest-bed-2"]);
  await expect.poll(() => game(a)).toBe("forest-bed-2");
  await expect.poll(() => peerPose(b), { timeout: 15_000 }).toBe("lie");
  await visit(b, ["forest-bed-2"]);
  await expect(b.locator(".toast")).toContainText("다른 여행자가 쉬고 있는 자리예요.");
  expect(await game(b)).toBeNull();
  // 18차: 먼저 누운 A는 B가 고른 뒤에도 그대로 누워 있다(예전에는 1.5초 안에 고르면 번호 순서로 A가 밀려날 수 있었다).
  await a.waitForTimeout(1500);
  expect(await game(a)).toBe("forest-bed-2");
  await visit(b, ["forest-bed-1", "forest-bed-2", "forest-bed-3"]);
  await expect.poll(() => game(b)).not.toBeNull();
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
  await expect.poll(() => game(b)).toBe("forest-bed-2");
  await b.context().close();
});

/** 함께 걷기로 받은 다른 여행자(하나뿐)의 자리와 몰입 상태. */
const peerSeat = (page: Page) =>
  page.evaluate(() => {
    const t = (window as unknown as { __together?: { getState: () => { peers: { seat: string | null; focusAt: number | null; breakAt: number | null }[] } } }).__together;
    const p = t?.getState().peers[0];
    return p ? { seat: p.seat, focus: p.focusAt !== null, rest: p.breakAt !== null } : null;
  });

for (const [space, seat] of [
  ["dullegil", "forest-bed-4"],
  ["library", "table-1-n-0"],
] as const) {
  test(`두 여행자가 거의 동시에 같은 자리(${seat})를 고르면 한 사람만 앉고, 다른 사람은 선 채로 알림을 받는다(17차)`, async ({ browser }) => {
    test.setTimeout(150_000);
    const a = await traveler(browser, "동시가");
    const b = await traveler(browser, "동시나");
    if (space === "library") {
      for (const p of [a, b]) {
        await p.getByRole("button", { name: "장소 이동" }).click();
        await p.getByRole("radio", { name: /남산도서관/ }).check({ force: true });
        await p.getByRole("button", { name: "이곳으로 이동하기" }).click();
        await expect(p.locator(".hud-place-name")).toHaveText("남산도서관");
      }
    }
    await expect(a.locator(".hud-together")).toHaveText("함께 2명", { timeout: 30_000 });
    await expect(b.locator(".hud-together")).toHaveText("함께 2명", { timeout: 30_000 });
    // 같은 순간에 고른다.
    await Promise.all([visit(a, [seat]), visit(b, [seat])]);
    await a.waitForTimeout(3000);
    const seated = [await game(a), await game(b)];
    expect(seated.filter((s) => s === seat)).toHaveLength(1);
    expect(seated.filter((s) => s === null)).toHaveLength(1);
    const loser = seated[0] === null ? a : b;
    const winner = loser === a ? b : a;
    await expect(loser.locator(".toast")).toContainText("다른 여행자");
    // 이긴 사람의 자리가 상대에게 알려진다.
    await expect.poll(() => peerSeat(loser), { timeout: 15_000 }).toMatchObject({ seat });

    if (space === "library") {
      // 몰입을 시작하면 상대에게 몰입 상태가, 잠시 쉬면 쉬는 상태가 전해진다.
      const focus = winner.getByRole("region", { name: "책 읽기" });
      await focus.getByRole("button", { name: "몰입하기로 바꾸기" }).click();
      await winner.getByRole("region", { name: "몰입하기" }).getByRole("button", { name: "몰입 시작" }).click();
      await expect.poll(() => peerSeat(loser), { timeout: 15_000 }).toMatchObject({ seat, focus: true, rest: false });
      await winner.getByRole("region", { name: "몰입하기" }).getByRole("button", { name: "잠시 멈추기" }).click();
      await expect.poll(() => peerSeat(loser), { timeout: 15_000 }).toMatchObject({ focus: true, rest: true });
    }

    if (space === "dullegil") {
      // 18차: 창을 닫지 않고 일어나기만 해도 자리가 풀려, 다른 사람이 누울 수 있다. 확인한 뒤 다시 비워 둔다.
      await winner.getByRole("button", { name: /일어나기/ }).first().click();
      await expect.poll(() => peerSeat(loser), { timeout: 15_000 }).toMatchObject({ seat: null });
      // 자리 소식(Presence)과 자세 소식(Broadcast)은 따로 온다. 일어선 자세까지 닿은 뒤에 고른다(그 전이면 "쉬고 있는 자리" 안내가 맞다).
      await expect.poll(() => peerPose(loser), { timeout: 15_000 }).toBe("stand");
      await visit(loser, [seat]);
      await expect.poll(() => game(loser)).toBe(seat);
      await loser.getByRole("button", { name: /일어나기/ }).first().click();
      await expect.poll(() => game(loser)).toBeNull();
    }

    // 이긴 사람이 떠나면(접속 종료) 자리가 풀려 다른 사람이 앉을 수 있다.
    await winner.context().close();
    await expect(loser.locator(".hud-together")).toHaveCount(0, { timeout: 30_000 });
    await visit(loser, [seat]);
    await expect.poll(() => game(loser)).toBe(seat);
    await loser.context().close();
  });
}

