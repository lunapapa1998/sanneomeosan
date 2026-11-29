import { expect, test, type Locator, type Page } from "@playwright/test";
import { KEYS, openSpace, seed } from "./helpers";

/**
 * 13차: 남산둘레길의 콘텐츠 구조와 공통 메뉴의 자리(prompts/13_trail_and_common_menu.md).
 * 여기서는 연결과 자리의 숫자만 본다. 실제로 어떻게 보이는지는 캡처를 눈으로 본다(docs/DESIGN_REVIEW.md 11절).
 */

type Spot = { x: number; z: number };
type Thing = Spot & { id: string; kind: string };

async function things(page: Page): Promise<Thing[]> {
  return page.evaluate(() => {
    const game = (window as unknown as { __game: { getState: () => { interactables: Thing[] } } }).__game;
    return game.getState().interactables.map((i) => ({ id: i.id, kind: i.kind, x: i.x, z: i.z }));
  });
}

async function player(page: Page): Promise<Spot & { heading: number }> {
  return page.evaluate(() => {
    const live = (window as unknown as { __live: { playerX: number; playerZ: number; heading: number } }).__live;
    return { x: live.playerX, z: live.playerZ, heading: live.heading };
  });
}

async function held(page: Page): Promise<{ seatedId: string | null; activity: string | null }> {
  return page.evaluate(() => {
    const game = (window as unknown as { __game: { getState: () => { seatedId: string | null; activity: string | null } } }).__game;
    const s = game.getState();
    return { seatedId: s.seatedId, activity: s.activity };
  });
}

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

async function box(target: Locator) {
  const b = await target.boundingBox();
  expect(b).not.toBeNull();
  return b!;
}

function overlaps(p: { x: number; y: number; width: number; height: number }, q: { x: number; y: number; width: number; height: number }) {
  const w = Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x);
  const h = Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y);
  return w > 1 && h > 1;
}

const common = (page: Page) => page.getByRole("navigation", { name: "공통 메뉴" });
const bar = (page: Page) => page.getByRole("navigation", { name: "행동 메뉴" });
const COMMON = ["순간 담기", "장소 이동", "더보기"];

const SPACE_ACTIONS: Record<string, string[]> = {
  dullegil: ["나의 돌탑", "명상하기"],
  library: ["책 읽기", "집중하기"],
  summit: ["앉기", "야경 감상", "자물쇠"],
  cablecar: ["탑승하기"],
};

for (const [space, actions] of Object.entries(SPACE_ACTIONS)) {
  test(`${space}: 공통 메뉴는 오른쪽 위에, 공간별 메뉴는 아래에 따로 있고 서로 겹치지 않는다 @all`, async ({ page }) => {
    await openSpace(page, space, "&squirrel=home");
    const view = page.viewportSize()!;

    // 오른쪽 위: 공통 메뉴 세 가지가 한 묶음으로 있다.
    const top = await box(common(page));
    expect(top.x + top.width / 2).toBeGreaterThan(view.width / 2);
    expect(top.y + top.height).toBeLessThan(view.height * 0.2);
    expect(top.x + top.width).toBeLessThanOrEqual(view.width);
    await expect(common(page).getByRole("button")).toHaveText(COMMON);

    // 아래: 이 공간에서 할 수 있는 일만 있다. 공통 메뉴의 버튼은 섞여 있지 않다.
    const bottom = await box(bar(page));
    expect(bottom.y).toBeGreaterThan(view.height * 0.7);
    expect(bottom.x).toBeGreaterThanOrEqual(0);
    expect(bottom.x + bottom.width).toBeLessThanOrEqual(view.width);
    for (const name of actions) await expect(bar(page).getByRole("button", { name, exact: true })).toBeVisible();
    for (const name of COMMON) await expect(bar(page).getByRole("button", { name, exact: true })).toHaveCount(0);

    // 날짜·공간 이름·시간대(왼쪽 위)와 소리 버튼은 그대로 있고, 공통 메뉴와 겹치지 않는다.
    const place = await box(page.locator(".hud-place"));
    const sound = await box(page.getByRole("button", { name: /소리 (끄기|켜기)/ }));
    expect(overlaps(place, top), "공간 이름과 공통 메뉴").toBe(false);
    expect(overlaps(sound, top), "소리 버튼과 공통 메뉴").toBe(false);
    expect(overlaps(top, bottom), "공통 메뉴와 공간별 메뉴").toBe(false);
    expect(sound.x + sound.width).toBeLessThanOrEqual(view.width);
    await expect(page.locator(".hud-place-time")).not.toBeEmpty();
  });
}

test("공통 메뉴와 공간별 메뉴는 따로 움직인다: 공간별 행동을 하는 중에도 공통 메뉴를 쓸 수 있다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  await expect(page.getByRole("button", { name: /일어나기/ })).toBeVisible();
  // 누워 있는 채로 더보기를 열고 닫는다. 누운 자리는 그대로다.
  const seat = (await held(page)).seatedId;
  await common(page).getByRole("button", { name: "더보기", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "더보기" });
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "닫기" }).click();
  await expect(menu).toBeHidden();
  expect((await held(page)).seatedId).toBe(seat);
  // 장소 이동도 열린다.
  await common(page).getByRole("button", { name: "장소 이동", exact: true }).click();
  await expect(page.getByRole("dialog").first()).toBeVisible();
});

test("쉬어가기 버튼은 없다. 벤치와 평상은 그대로 있고 다가가서 앉는다(명상 화면과 타이머는 열리지 않는다) @all", async ({ page }) => {
  // 15차: 쉬어가기는 명상하기와 겹쳐 메뉴에서 뺐다. 아래 메뉴는 나의 돌탑, 명상하기, 숲의 발견이다.
  await openSpace(page, "dullegil", "&spawn=rest&squirrel=home");
  await expect(bar(page).getByRole("button", { name: "쉬어가기" })).toHaveCount(0);
  await expect(bar(page).getByRole("button").nth(0)).toHaveText("나의 돌탑");
  await expect(bar(page).getByRole("button").nth(1)).toHaveText("명상하기");
  // 벤치 넷과 평상은 그대로 앉을 수 있는 자리다.
  const seats = (await things(page)).filter((t) => t.kind === "seat").map((t) => t.id).sort();
  expect(seats).toEqual(["bench-peak", "bench-sun", "bench-view-a", "bench-view-b", "deck-rest"]);

  // 평상에 다가가 앉는다.
  await page.keyboard.down("KeyW");
  await expect(page.getByRole("button", { name: "평상에 앉기" })).toBeVisible();
  await page.keyboard.up("KeyW");
  await page.getByRole("button", { name: "평상에 앉기" }).click();
  await expect(page.getByRole("button", { name: /일어나기/ })).toBeVisible();
  expect(await held(page)).toEqual({ seatedId: "deck-rest", activity: null });
  // 앉기만 한다: 명상 화면·타이머·소리 고르기가 없다.
  await expect(page.getByRole("region", { name: "숲의 침대" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "명상 시작하기" })).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(page.getByText("오늘은 어떤 숲에 머물까요?")).toHaveCount(0);
  await page.getByRole("button", { name: /일어나기/ }).click();
  expect((await held(page)).seatedId).toBeNull();
  // 앉았다 일어나도 명상 기록은 생기지 않는다.
  const meditations = await page.evaluate(() => (JSON.parse(window.localStorage.getItem("sanneomeosan:v1:journal") ?? "{}").meditations ?? []).length);
  expect(meditations).toBe(0);
});

test("명상하기는 숲의 침대의 침대의자 세 개 가운데 하나로 간다. 3분·5분·10분·자유를 고를 수 있다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  // 침대의자는 세 개이고, 벤치와 평상과는 다른 대상이다.
  const list = await things(page);
  expect(list.filter((t) => t.id.startsWith("forest-bed-")).map((t) => t.kind)).toEqual(["activity", "activity", "activity"]);
  expect(list.filter((t) => t.kind === "seat").map((t) => t.id).sort()).toEqual(["bench-peak", "bench-sun", "bench-view-a", "bench-view-b", "deck-rest"]);

  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  const panel = page.getByRole("region", { name: "숲의 침대" });
  await expect(panel).toBeVisible();
  const now = await held(page);
  expect(now.seatedId).toMatch(/^forest-bed-[123]$/);
  expect(now.activity).toBe("forest-bed");
  await expect(panel.getByRole("group", { name: "명상 시간" }).getByRole("button")).toHaveText(["3분", "5분", "10분", "자유"]);
  // 시간을 골라 시작하면 타이머가 가고, 언제든 일어날 수 있다.
  await panel.getByRole("button", { name: "10분", exact: true }).click();
  await panel.getByRole("button", { name: "명상 시작하기" }).click();
  await expect(panel.getByRole("timer")).toContainText(/^(10:00|09:5\d)$/);
  await page.getByRole("button", { name: /일어나기/ }).click();
  await expect(panel).toBeHidden();
  expect((await held(page)).seatedId).toBeNull();
});

test("정해 둔 명상 시간이 다 되면 명상이 끝났다고 알리고 개인 기록에 남는다", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  const meditations = () => page.evaluate(() => (JSON.parse(window.localStorage.getItem("sanneomeosan:v1:journal") ?? "{}").meditations ?? []) as { seconds: number; completed?: boolean }[]);
  expect(await meditations()).toHaveLength(0);

  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  const panel = page.getByRole("region", { name: "숲의 침대" });
  await panel.getByRole("button", { name: "3분", exact: true }).click();
  await panel.getByRole("button", { name: "명상 시작하기" }).click();
  await expect(panel.getByRole("timer")).toBeVisible();
  // 3분을 기다리지 않고 기기의 시계를 앞으로 돌린다. 끝나는 처리는 실제와 같은 길을 탄다(종소리는 귀로 확인해야 한다).
  await page.evaluate(() => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + 181_000;
  });
  await expect(panel).toContainText("3분의 명상을 마쳤습니다.");
  await expect(panel).toContainText("지금까지 명상 1번");
  const logs = await meditations();
  expect(logs).toHaveLength(1);
  expect(logs[0].seconds).toBe(180);
});

test("숲의 관찰소는 들머리 안내판의 맞은편에 있다(길을 사이에 두고 마주 본다)", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  const me = await player(page);
  const list = await things(page);
  const sign = list.find((t) => t.id === "sign-entrance")!;
  const watch = list.find((t) => t.id === "forest-watch")!;
  // 둘 다 들머리(출발 지점)에서 가깝다.
  expect(far(me, sign)).toBeLessThan(10);
  expect(far(me, watch)).toBeLessThan(10);
  // 길 너비만큼 떨어져 마주 본다(길의 너비 3.4m에 양쪽 여유).
  expect(far(sign, watch)).toBeGreaterThan(6);
  expect(far(sign, watch)).toBeLessThan(8.5);
  // 걸어가는 방향에서 보아 하나는 왼쪽, 하나는 오른쪽이다.
  const side = (t: Spot) => Math.sin(me.heading) * (t.z - me.z) - Math.cos(me.heading) * (t.x - me.x);
  expect(side(sign) * side(watch)).toBeLessThan(0);
  // 걸어가는 방향으로 같은 만큼 앞에 있다(하나가 더 들어간 곳에 있지 않다).
  const ahead = (t: Spot) => Math.sin(me.heading) * (t.x - me.x) + Math.cos(me.heading) * (t.z - me.z);
  expect(ahead(sign)).toBeGreaterThan(4);
  expect(ahead(watch)).toBeGreaterThan(4);
  expect(Math.abs(ahead(sign) - ahead(watch))).toBeLessThan(2.5);
});

test("숲의 발견 버튼을 누르면 관찰소 앞으로 가서 숲의 발견이 열린다. 닫으면 관찰소 앞에 서 있다 @all", async ({ page }) => {
  // 자동 점검은 서버에 닿지 않는다: 목록은 빈 목록으로 답하게 한다.
  await page.route("**/api/travel/**", (route) => route.fulfill({ json: { posts: [] } }));
  await page.route(/supabase\.co/, (route) => route.abort());
  await openSpace(page, "dullegil", "&squirrel=home&server=on");
  await bar(page).getByRole("button", { name: "숲의 발견", exact: true }).click();
  await expect(page.getByText("이번 주, 숲에서 만난 것들.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "돌아가기" }).first().click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  const watch = (await things(page)).find((t) => t.id === "forest-watch")!;
  const me = await player(page);
  expect(far(me, watch)).toBeGreaterThan(1.2);
  expect(far(me, watch)).toBeLessThan(3.2);
  // 그 자리에서 다시 E로 열 수 있다.
  await expect(page.getByRole("button", { name: /숲의 관찰소 둘러보기/ }).first()).toBeVisible();
});

test("숲의 발견을 건네는 양식은 사진 한 장, 사진의 종류 네 가지, 짧은 설명뿐이다 @all", async ({ page }) => {
  await page.route("**/api/travel/**", (route) => route.fulfill({ json: { posts: [] } }));
  await page.route(/supabase\.co/, (route) => route.abort());
  await page.goto("/?quality=low&server=on&view=text&open=shared:forest");
  await expect(page.getByRole("heading", { name: "이번 주, 숲에서 만난 것들." })).toBeVisible();
  await page.getByRole("button", { name: "발견 건네기" }).first().click();

  await expect(page.locator('input[type="file"][accept="image/*"]')).toHaveCount(1);
  await expect(page.getByRole("group", { name: "어떤 사진인가요?" }).getByRole("button")).toHaveText(["새", "나무", "꽃", "숲길"]);
  await expect(page.getByLabel("짧은 설명 (선택)")).toBeVisible();
  await expect(page.getByText(/건네는 이름:/)).toBeVisible();
  // 녹음, 장소, 날짜는 묻지 않는다.
  await expect(page.locator('input[type="file"][accept="audio/*"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /녹음/ })).toHaveCount(0);
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  // 건네기 전에 확인할 것.
  await expect(page.locator(".shared-promises")).toContainText("다른 사람의 얼굴, 개인정보, 사적인 대화가 담겨 있지 않습니다.");
  await expect(page.locator(".shared-promises")).toContainText("둥지나 굴처럼 야생동물이 사는 정확한 자리를 드러내지 않았습니다.");
  await expect(page.locator(".shared-promises")).toContainText("관리자가 확인한 뒤 공개되고, 건넨 때부터 7일 뒤에 사진과 함께 지워집니다.");
  // 사진이 없으면 건넬 수 없다.
  await page.getByLabel(/공개하는 데 동의/).check();
  await page.getByRole("button", { name: "발견 건네기" }).last().click();
  await expect(page.locator(".shared-error")).toContainText("건넬 사진을 골라 주세요.");
});

const stonesNow = (page: Page) => page.evaluate(() => JSON.parse(window.localStorage.getItem("sanneomeosan:v1:profile") ?? "{}").cairnStones as number);
const cairnPanel = (page: Page) => page.getByRole("region", { name: "나의 돌탑" });

test("나의 돌탑: 아래 메뉴로 돌탑 앞에 가서 소원을 적고 돌을 올리면, 가운데 알림 없이 날다람쥐가 곁에서 한마디 건넨다", async ({ page }) => {
  // 서버로 나가는 요청이 없는지 본다(개인 소원과 돌탑은 이 기기에만 남는다).
  const sent: string[] = [];
  page.on("request", (r) => {
    // 서버(공동 콘텐츠의 서버 경로, 데이터베이스)로 가는 요청만 센다. 화면의 코드 조각을 받는 요청은 세지 않는다.
    if (/supabase[.]co|[/]api[/]travel/.test(r.url())) sent.push(`${r.method()} ${r.url()}`);
  });
  await openSpace(page, "dullegil", "&squirrel=home");
  await bar(page).getByRole("button", { name: "나의 돌탑", exact: true }).click();
  const panel = cairnPanel(page);
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("바람이 차곡차곡 쌓여서 높은 곳에 닿기를!");
  // 돌탑 앞에 서 있다.
  const cairn = (await things(page)).find((t) => t.id === "cairn")!;
  expect(far(await player(page), cairn)).toBeLessThan(3);

  await panel.getByLabel(/나의 소원/).fill("점검용 소원");
  const before = await page.evaluate(() => document.querySelectorAll("[data-squirrel-says]").length);
  expect(before).toBe(0);
  await panel.getByRole("button", { name: "돌 하나 올리기" }).click();
  await expect(panel).toContainText("지금까지 1개를 올렸어요.");
  // 날다람쥐의 한마디(말풍선의 글. 화면 낭독기에도 같은 글이 전해진다). 대화 창이나 가운데 알림은 뜨지 않는다.
  await expect(page.locator("[data-squirrel-says]")).toHaveText("날다람쥐: 차곡차곡 쌓아 올린 마음이 높아졌어요!");
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "날다람쥐와의 대화" })).toHaveCount(0);
  await expect(page.locator(".scrim")).toHaveCount(0);
  // 날다람쥐는 여전히 한 마리다.
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");

  // E로 올려도 같다(다가가서 누르는 기존 방식).
  await page.locator(".action-button", { hasText: "돌 하나 올리기" }).click();
  await expect(panel).toContainText("지금까지 2개를 올렸어요.");
  expect(await stonesNow(page)).toBe(2);
  const profile = await page.evaluate(() => JSON.parse(window.localStorage.getItem("sanneomeosan:v1:profile") ?? "{}"));
  expect(profile.cairnWish).toBe("점검용 소원");

  // 새로 들어와도 돌의 수와 소원이 남아 있다.
  await page.reload();
  await expect(page.locator(".hud-place-name")).toBeVisible();
  expect(await stonesNow(page)).toBe(2);
  expect(sent, "개인 돌탑 기록을 서버로 보내지 않는다").toEqual([]);
});

test("나의 돌탑: 허물고 새로 올리기는 확인을 거치고, 이전 소원은 이 기기에 간직되어 나의 여정에서 볼 수 있다", async ({ page }) => {
  await seed(page, KEYS.profile, { nickname: "점검", visits: 1, cairnStones: 3, cairnWish: "첫 번째 소원" });
  await openSpace(page, "dullegil", "&spawn=cairn&squirrel=home");
  const panel = cairnPanel(page);
  await expect(panel).toContainText("지금까지 3개를 올렸어요.");
  await expect(panel.getByLabel(/나의 소원/)).toHaveValue("첫 번째 소원");

  // 그만두면 그대로다.
  await panel.getByRole("button", { name: "허물고 새로 올리기" }).click();
  await expect(panel).toContainText("지금까지 쌓은 돌탑을 허물고 새로운 소원을 시작할까요?");
  await expect(panel).toContainText("이전 소원은 나만의 기록으로 간직됩니다.");
  await panel.getByRole("button", { name: "그만두기" }).click();
  expect(await stonesNow(page)).toBe(3);

  // 확인하면 돌탑이 비고 새 소원을 적을 수 있다.
  await panel.getByRole("button", { name: "허물고 새로 올리기" }).click();
  await panel.getByRole("button", { name: "허물고 새로 시작하기" }).click();
  await expect(panel).toContainText("아직 올린 돌이 없어요.");
  await expect(panel.getByLabel(/나의 소원/)).toHaveValue("");
  expect(await stonesNow(page)).toBe(0);
  const wishes = await page.evaluate(() => JSON.parse(window.localStorage.getItem("sanneomeosan:v1:journal") ?? "{}").wishes as { wish: string; stones: number }[]);
  expect(wishes).toHaveLength(1);
  expect(wishes[0]).toMatchObject({ wish: "첫 번째 소원", stones: 3 });

  await panel.getByLabel(/나의 소원/).fill("두 번째 소원");
  await panel.getByRole("button", { name: "돌 하나 올리기" }).click();
  expect(await stonesNow(page)).toBe(1);

  // 나의 여정: 실제 활동의 이름으로 적히고, 지난 소원이 남아 있다.
  await page.goto("/?open=journey");
  await expect(page.getByRole("heading", { name: "나의 여정", exact: true })).toBeVisible();
  const summary = page.locator(".summary");
  await expect(summary).toContainText("나의 돌탑");
  await expect(summary).toContainText("쌓은 돌 1개, 간직한 지난 소원 1개");
  for (const gone of ["비우다", "채우다", "남기다"]) await expect(summary).not.toContainText(gone);
  await page.getByText("돌탑에 담은 소원 보기").click();
  await expect(page.locator(".wish-list")).toContainText("첫 번째 소원");
  await expect(page.locator(".wish-list")).toContainText("두 번째 소원");
});

test("돌탑은 아홉 개까지 쌓이고, 다 쌓이면 충분히 높아졌다고 알린다", async ({ page }) => {
  await seed(page, KEYS.profile, { nickname: "점검", visits: 1, cairnStones: 8 });
  await openSpace(page, "dullegil", "&spawn=cairn&squirrel=home");
  const panel = cairnPanel(page);
  const add = page.locator(".action-button", { hasText: "돌 하나 올리기" });
  await add.click();
  await expect(panel).toContainText("돌탑이 충분히 높아졌어요.");
  expect(await stonesNow(page)).toBe(9);
  // 다 쌓인 뒤에는 더 올라가지 않는다. 허물고 새로 올릴 수 있다.
  await expect(panel.getByRole("button", { name: "돌 하나 올리기" })).toBeDisabled();
  await add.click();
  expect(await stonesNow(page)).toBe(9);
  await expect(panel.getByRole("button", { name: "허물고 새로 올리기" })).toBeVisible();
});

test("숲길의 작은 발견은 가까이 가야 읽을 수 있고, 아래 메뉴나 기록에는 아무것도 생기지 않는다", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  // 세 가지가 길가에 있다. 아래 메뉴에는 없다.
  const finds = (await things(page)).filter((t) => t.id.startsWith("find-"));
  expect(finds.map((f) => f.id).sort()).toEqual(["find-bird", "find-flowers", "find-stump"]);
  await expect(bar(page).getByRole("button")).toHaveText(["나의 돌탑", "명상하기", "숲의 발견"]);
  // 들머리에서는 아무 안내도 뜨지 않는다(찾으라고 시키지 않는다).
  await expect(page.getByRole("button", { name: /살펴보기|바라보기|들여다보기/ })).toHaveCount(0);

  const before = await page.evaluate(() => window.localStorage.getItem("sanneomeosan:v1:journal"));
  await openSpace(page, "dullegil", "&spawn=stump&squirrel=home");
  await page.getByRole("button", { name: "그루터기 살펴보기" }).click();
  const sheet = page.getByRole("dialog", { name: "이끼 낀 그루터기" });
  await expect(sheet).toContainText("오래된 그루터기에 이끼가 앉고, 밑동에 작은 버섯이 돋았어요.");
  await page.getByRole("button", { name: "덮기", exact: true }).click();
  await expect(sheet).toBeHidden();
  // 읽어도 기록이나 스탬프가 생기지 않는다.
  expect(await page.evaluate(() => window.localStorage.getItem("sanneomeosan:v1:journal"))).toBe(before);
});
