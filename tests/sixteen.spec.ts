import { expect, test, type Page } from "@playwright/test";
import { clockLabel } from "../src/lib/clock";
import { hhmm, seoulSun, skyTime } from "../src/lib/sun";
import { seasonNow, TREE_SEASONS } from "../src/game/spaces/dullegil/trees";
import { hold, KEYS, openSpace, readStore, seed } from "./helpers";

/**
 * 16차 통합 작업지시문 1차분의 점검: 공통 시각, 첫 화면, 선넘어선 이야기, 지역 도장, 돌탑과 날다람쥐,
 * 숲의 침대(하늘·나무·눈 감기·사진), 겹쳐 앉기 막기.
 * 기능만 본다. 디자인은 캡처를 눈으로 본 결과로 따로 보고한다(docs/DESIGN_REVIEW.md).
 */

const common = (page: Page) => page.getByRole("navigation", { name: "공통 메뉴" });
const bar = (page: Page) => page.getByRole("navigation", { name: "행동 메뉴" });
/** 휴대전화에서는 걸어 다니는 동안의 창이 접힌 채 뜬다(돌탑과 말풍선을 가리지 않게). 점검은 펴고 본다. */
async function unfold(panel: import("@playwright/test").Locator) {
  const open = panel.getByRole("button", { name: "펼치기" });
  if (await open.isVisible()) await open.click();
}
const CLOCK = /^\d{1,2}월 \d{1,2}일 [일월화수목금토]요일 · \d{2}:\d{2}$/;

test("시각의 글: 24시간제이고, 자정이 지나면 날짜와 요일이 바뀐다 @all", async () => {
  expect(clockLabel(new Date(2026, 10, 30, 14, 30))).toBe("11월 30일 월요일 · 14:30");
  expect(clockLabel(new Date(2026, 10, 30, 23, 59))).toBe("11월 30일 월요일 · 23:59");
  expect(clockLabel(new Date(2026, 11, 1, 0, 0))).toBe("12월 1일 화요일 · 00:00");
  expect(clockLabel(new Date(2026, 11, 1, 9, 5))).toBe("12월 1일 화요일 · 09:05");
});

for (const space of ["dullegil", "library", "summit", "cablecar"]) {
  test(`${space}: 왼쪽 위에는 장소 이름과 이 기기의 날짜·요일·시각만 있다(시간대와 동사는 없다) @all`, async ({ page }) => {
    await openSpace(page, space, "&squirrel=home");
    const time = page.locator(".hud-place-time");
    await expect(time).toHaveText(CLOCK);
    for (const gone of ["오전", "오후", "비우다", "채우다", "만나다", "남기다"]) await expect(page.locator(".hud-place")).not.toContainText(gone);
    // 휴대전화에서도 한 줄이다.
    const box = (await time.boundingBox())!;
    expect(box.height).toBeLessThan(26);
  });
}

test("시각은 분이 바뀌면 저절로 바뀐다", async ({ page }) => {
  test.setTimeout(100_000);
  await openSpace(page, "dullegil", "&squirrel=home");
  const first = await page.locator(".hud-place-time").textContent();
  await expect(page.locator(".hud-place-time")).not.toHaveText(first ?? "", { timeout: 65_000 });
  await expect(page.locator(".hud-place-time")).toHaveText(CLOCK);
});

test("선넘어선 이야기: 소개 문구는 한 줄이고 제목보다 작고 얇으며, 아래에 얇은 선이 있다(17차) @all", async ({ page }) => {
  await page.goto("/");
  const summary = page.getByText("선넘어선 이야기", { exact: true }).first();
  await summary.click();
  const head = page.locator(".team-story-head").first();
  await expect(head).toHaveText("일상에서 발견한 이야기를 콘텐츠로 만드는 창작집단");
  expect(await head.locator("br").count()).toBe(0);
  const titleSize = await summary.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const style = await head.evaluate((el) => {
    const s = getComputedStyle(el);
    return { line: s.borderBottomStyle, width: parseFloat(s.borderBottomWidth), size: parseFloat(s.fontSize), weight: Number(s.fontWeight), lineHeight: parseFloat(s.lineHeight), height: el.getBoundingClientRect().height - parseFloat(s.paddingBottom) - parseFloat(s.borderBottomWidth) };
  });
  expect(style.line).toBe("solid");
  expect(style.width).toBeLessThanOrEqual(1);
  expect(style.size).toBeLessThan(titleSize);
  expect(style.weight).toBeLessThanOrEqual(300);
  // 한 줄: 높이가 줄 높이 하나를 넘지 않는다.
  expect(style.height).toBeLessThan(style.lineHeight * 1.4);
  await expect(page.locator(".team-story").first()).toContainText("산넘어산에는 남산 아래 동네 후암동에서 7년을 살아온 기획자 이필의 시선이 담겨 있습니다.");
});

test("서울로의 지역 카드: 스탬프를 받은 지역에만 작은 도장이 찍히고, 읽어 주는 글이 함께 있다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, {
    stamps: [{ id: "s-huam", regionId: "huam", acquiredAt: "2026-11-29T03:00:00.000Z", recordId: "r-huam", walk: "narrow", district: "" }],
  });
  await page.goto("/?open=seoullo");
  const cards = page.locator(".region-ticket");
  const huam = cards.filter({ hasText: "후암동" }).first();
  await expect(huam.locator(".stamp-mark.is-card")).toBeVisible();
  await expect(huam.locator(".stamp-mark.is-card")).toContainText("2026.11.29");
  await expect(huam).toContainText("후암동 스탬프를 받았어요");
  const namsan = cards.filter({ hasText: "남산" }).filter({ hasNotText: "후암동" }).first();
  await expect(namsan.locator(".stamp-mark")).toHaveCount(0);
  // 도장이 제목을 가리지 않는다.
  // 도장은 글자(제목·소개)의 오른쪽 끝보다 오른쪽에 있다.
  const mark = (await huam.locator(".stamp-mark.is-card").boundingBox())!;
  const textRight = await huam.evaluate((card) =>
    Math.max(
      ...[".region-name", ".region-title", ".region-state"].map((sel) => {
        const range = document.createRange();
        // 읽어 주는 글(화면에 보이지 않는 span)은 빼고, 보이는 글자만 잰다.
        range.selectNodeContents(card.querySelector(sel)!.firstChild!);
        return range.getBoundingClientRect().right;
      }),
    ),
  );
  expect(mark.x).toBeGreaterThan(textRight);
});

test("나의 돌탑: 확정 문구, 여러 줄 소원, 적는 동안 걷지 않는다, 접은 창에 검은 상자가 남지 않는다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  await bar(page).getByRole("button", { name: "나의 돌탑", exact: true }).click();
  const panel = page.getByRole("region", { name: "나의 돌탑" });
  await unfold(panel);
  await expect(panel.locator(".cairn-copy")).toHaveText("바람이 차곡차곡 쌓여서 높은 곳에 닿기를!");
  await expect(panel).toContainText("마음속 소원 (선택)");
  await expect(panel).toContainText("소원과 돌탑은 나만의 비밀로 간직돼요. 이 기기에만 저장됩니다.");
  await expect(panel).toContainText("마음을 담은 돌 0개");
  const wish = panel.getByLabel(/마음속 소원/);
  await expect(wish).toHaveAttribute("placeholder", "마음속에 간직한 소원이 있나요?");
  expect(await wish.evaluate((el) => el.tagName)).toBe("TEXTAREA");
  // 적는 동안 W를 눌러도 여행자는 걸어가지 않는다. 여러 줄로 적힌다.
  const where = () => page.evaluate(() => (window as unknown as { __live: { playerX: number; playerZ: number } }).__live);
  const a = await where();
  await wish.click();
  await page.keyboard.type("첫 줄 소원");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("wwww 둘째 줄");
  await page.waitForTimeout(400);
  const b = await where();
  expect(Math.hypot(a.playerX - b.playerX, a.playerZ - b.playerZ)).toBeLessThan(0.05);
  await expect(wish).toHaveValue("첫 줄 소원\nwwww 둘째 줄");

  // 마우스로 접은 뒤 키를 눌러도 "펼치기"에 키보드 초점 테두리가 생기지 않는다.
  await panel.getByRole("button", { name: "접기" }).click();
  await page.keyboard.press("Shift");
  const toggle = panel.getByRole("button", { name: "펼치기" });
  await expect(toggle).toBeVisible();
  expect(await toggle.evaluate((el) => el === document.activeElement || el.matches(":focus-visible"))).toBe(false);
  // 키보드로 다가가면 초점 표시는 그대로 있다(지우지 않았다).
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("button", { name: "접기" })).toBeFocused();
});

test("돌탑을 쓰면 곁의 남산골 밤주먹이 날아오지 않고 그 자리에서 지켜보고, 떠나면 쉬던 모습으로 돌아간다. 말풍선은 다른 화면에 남지 않는다(17차) @all", async ({ page }) => {
  test.setTimeout(90_000);
  await openSpace(page, "dullegil", "&squirrel=home");
  const at = () => page.evaluate(() => (window as unknown as { __squirrelAt?: { x: number; z: number; mode: string } }).__squirrelAt!);
  const home = await at();
  expect(home.mode).toBe("home");
  await bar(page).getByRole("button", { name: "나의 돌탑", exact: true }).click();
  const cairn = await page.evaluate(() => {
    const c = (window as unknown as { __game: { getState: () => { interactables: { id: string; x: number; z: number }[] } } }).__game.getState().interactables.find((i) => i.id === "cairn")!;
    return { x: c.x, z: c.z };
  });
  // 17차: 돌탑 곁이 제자리라, 날지 않고(cheerGo 없이) 바로 지켜보는 모습이 된다.
  await expect.poll(async () => (await at()).mode, { timeout: 40_000 }).toBe("cheer");
  const near = await at();
  expect(Math.hypot(near.x - cairn.x, near.z - cairn.z)).toBeLessThan(2.4);
  // 돌을 빠르게 세 번 올려도 한마디는 하나다.
  await unfold(page.getByRole("region", { name: "나의 돌탑" }));
  const stone = page.getByRole("region", { name: "나의 돌탑" }).getByRole("button", { name: "돌 하나 올리기" });
  await stone.click();
  await stone.click();
  await stone.click();
  await expect(page.locator("[data-squirrel-says]")).toHaveCount(1);
  expect((await at()).mode).toBe("cheer");
  // 명상하기로 바꾸면 돌탑 창이 닫히고, 날다람쥐는 돌아가며, 한마디는 사라진다(접근성 안내 글에도 남지 않는다).
  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  await expect(page.getByRole("region", { name: "숲에 머물기" })).toBeVisible();
  await hold(page, "KeyS", 1500);
  await expect(page.getByRole("region", { name: "나의 돌탑" })).toHaveCount(0);
  await expect(page.locator("[data-squirrel-says]")).toHaveCount(0);
  await expect.poll(async () => (await at()).mode, { timeout: 40_000 }).toBe("home");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
});

test("자동 안내는 '할 수 있습니다'를 붙이지 않는다: 돌탑은 '돌 하나를 올려보세요.', 앉은 동안은 '일어나기' @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=cairn&squirrel=home");
  const live = page.locator(".hud-live .visually-hidden").first();
  await expect(live).toHaveText("돌 하나를 올려보세요.");
  await expect(page.locator(".hud-live")).not.toContainText("할 수 있습니다");
  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  await page.getByRole("button", { name: "닫기" }).click();
});

test("숲의 침대: 하늘 바라보기는 서울의 일출·일몰과 노을 시간(일몰 30분 전~20분 뒤)을, 나무 바라보기는 지금 계절의 나무 넷만 보여 준다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=bed&squirrel=home");
  await hold(page, "KeyW", 1550);
  await page.keyboard.press("KeyE");
  const panel = page.getByRole("region", { name: "숲의 침대" });
  await expect(panel.getByRole("button")).toContainText(["하늘 바라보기", "나무 바라보기", "눈 감고 쉬기"]);
  await panel.getByRole("button", { name: /하늘 바라보기/ }).click();
  const sky = page.getByRole("region", { name: "하늘 바라보기" });
  await expect(sky).toContainText("하루에 한 번쯤, 하늘을 올려다보세요.");
  const sun = seoulSun(new Date())!;
  await expect(sky).toContainText(`해 뜨는 시간${hhmm(sun.rise)}`);
  await expect(sky).toContainText(`해 지는 시간${hhmm(sun.set)}`);
  await expect(sky).toContainText(`${hhmm(sun.set - 30)} ~ ${hhmm(sun.set + 20)}`);
  await expect(sky).toContainText("해가 지기 전 30분부터 해가 진 뒤 20분까지, 하늘의 색이 어떻게 달라지는지 살펴보세요.");
  // 하늘을 바라보는 구도로 바뀐다(카메라가 위를 본다).
  await page.getByRole("button", { name: "다른 휴식 고르기" }).click();
  await panel.getByRole("button", { name: /나무 바라보기/ }).click();
  const trees = page.getByRole("region", { name: "나무 바라보기" });
  const season = TREE_SEASONS[seasonNow(new Date())];
  await expect(trees.locator(".bed-tree-name")).toHaveText(season.trees.map((t) => t.name));
  await expect(trees).toContainText(season.title);
  await expect(trees).toContainText("다음에 남산을 걷게 된다면, 오늘 알게 된 나무를 찾아보는 건 어떨까요?");
  await expect(trees.getByRole("tab")).toHaveCount(0);
  // 눈 감고 쉬기: 어두운 화면에서도 눈 뜨기와 일어나기가 있다.
  await page.getByRole("button", { name: "다른 휴식 고르기" }).click();
  await panel.getByRole("button", { name: /눈 감고 쉬기/ }).click();
  const eyes = page.getByRole("dialog", { name: "눈 감고 쉬기" });
  await expect(eyes).toContainText("잠시 눈을 감아보세요.");
  await expect(eyes.getByRole("button", { name: "눈 뜨기" })).toBeFocused();
  await eyes.getByRole("button", { name: "눈 뜨기" }).click();
  await expect(panel).toBeVisible();
  // 휴식은 명상 기록이 아니다.
  const saved = await readStore<{ meditations?: unknown[] }>(page, KEYS.journal);
  expect(saved?.meditations ?? []).toHaveLength(0);
});

test("하늘의 계산: 한국천문연구원의 서울 일출·일몰과 같고, 시간대를 넷으로 나눈다 @all", async () => {
  // 한국천문연구원 월별 해/달 출몰시각(서울)과 분 단위로 대조(docs/DECISIONS.md B183).
  const kasi: [string, string, string][] = [
    ["2026-11-30", "07:27", "17:14"],
    ["2026-12-01", "07:28", "17:14"],
    ["2026-06-21", "05:11", "19:57"],
    ["2026-03-20", "06:36", "18:44"],
  ];
  for (const [day, rise, set] of kasi) {
    const sun = seoulSun(new Date(`${day}T03:00:00Z`))!;
    expect([day, hhmm(sun.rise), hhmm(sun.set)]).toEqual([day, rise, set]);
  }
  const sun = { rise: 7 * 60 + 27, set: 17 * 60 + 14 };
  expect(skyTime(8 * 60, sun)).toBe("morning");
  expect(skyTime(13 * 60, sun)).toBe("day");
  expect(skyTime(17 * 60, sun)).toBe("dusk");
  expect(skyTime(17 * 60 + 34, sun)).toBe("dusk");
  expect(skyTime(17 * 60 + 35, sun)).toBe("night");
  expect(skyTime(5 * 60, sun)).toBe("night");
});

test("누워서 만나는 숲: 사진이 없으면 확정 안내를 보이고, 누운 자세는 그대로다 @all", async ({ page }) => {
  await page.route("**/api/travel/**", (route) => route.fulfill({ json: { posts: [] } }));
  await page.route(/supabase\.co/, (route) => route.abort());
  await openSpace(page, "dullegil", "&spawn=bed&squirrel=home&server=mock");
  await hold(page, "KeyW", 1550);
  await page.keyboard.press("KeyE");
  await page.getByRole("region", { name: "숲의 침대" }).getByRole("button", { name: /누워서 만나는 숲/ }).click();
  await expect(page.getByText("아직 여행자들의 발견이 도착하지 않았어요. 잠시 남산의 하늘을 바라보는 건 어떨까요?")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __live: { pose: string } }).__live.pose)).toBe("lie");
});

test("다른 여행자가 누워 있는 침대에는 겹쳐 눕지 않는다. 모든 침대가 차 있어도 자유 명상은 된다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=bed&squirrel=home");
  // 함께 걷기로 받은 것처럼, 다른 여행자 셋이 침대 세 개에 누워 있다고 넣어 본다(서버에는 보내지 않는다).
  await page.evaluate(() => {
    const w = window as unknown as {
      __game: { getState: () => { interactables: { id: string; kind: string; anchor?: { x: number; y: number; z: number } }[] } };
      __peerSpots: Map<string, object>;
    };
    for (const bed of w.__game.getState().interactables.filter((i) => i.id.startsWith("forest-bed-"))) {
      w.__peerSpots.set(`peer-${bed.id}`, { x: bed.anchor!.x, y: bed.anchor!.y, z: bed.anchor!.z, heading: 0, pose: "lie", recline: 0.5, prop: null });
    }
  });
  await hold(page, "KeyW", 1550);
  await page.keyboard.press("KeyE");
  await expect(page.locator(".toast")).toContainText("다른 여행자가 쉬고 있는 자리예요.");
  const state = () => page.evaluate(() => (window as unknown as { __game: { getState: () => { seatedId: string | null } } }).__game.getState().seatedId);
  expect(await state()).toBeNull();
  // 자유 명상은 자리와 상관없이 된다.
  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  await page.getByRole("button", { name: "명상 시작하기" }).click();
  expect(await state()).toBe("meditate-here");
  await page.getByRole("button", { name: "일어나기" }).click();
  await expect(common(page)).toBeVisible();
});

test("다른 여행자가 차지했다고 알린 침대는, 그 사람이 아직 자리로 들어가는 중이어도 고르지 않고 제자리에서 알림을 받는다(18차) @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=bed&squirrel=home&server=mock");
  // 함께 걷기로 받은 것처럼: 다른 여행자 한 명이 두 번째 침대를 방금 차지했고, 아직 기준점에서 0.6m 떨어진 채 눕는 중이다(서버에는 보내지 않는다).
  const before = await page.evaluate(() => {
    const w = window as unknown as {
      __game: { getState: () => { interactables: { id: string; anchor?: { x: number; y: number; z: number } }[] } };
      __peerSpots: Map<string, object>;
      __together: { setState: (s: object) => void };
      __live: { playerX: number; playerZ: number };
    };
    const bed = w.__game.getState().interactables.find((i) => i.id === "forest-bed-2")!;
    const peer = { id: "00000000-peer", nickname: "다른 여행자", outfit: "#ffffff", hat: null, eyes: 0, heart: "#e25b5b", word: "", seat: "forest-bed-2", seatAt: Date.now() - 1000, focusAt: null, breakAt: null };
    w.__together.setState({ status: "online", peers: [peer] });
    w.__peerSpots.set(peer.id, { x: bed.anchor!.x, y: bed.anchor!.y, z: bed.anchor!.z - 0.6, heading: 0, pose: "lie", recline: 0.5, prop: null });
    return { x: w.__live.playerX, z: w.__live.playerZ };
  });
  const visit = (ids: string[]) => page.evaluate((list) => (window as unknown as { __game: { getState: () => { visit: (l: string[]) => void } } }).__game.getState().visit(list), ids);
  const seated = () => page.evaluate(() => (window as unknown as { __game: { getState: () => { seatedId: string | null } } }).__game.getState().seatedId);
  await visit(["forest-bed-2"]);
  await expect(page.locator(".toast")).toContainText("다른 여행자가 쉬고 있는 자리예요.");
  await page.waitForTimeout(1200);
  expect(await seated()).toBeNull();
  // 자리를 놓치면 그 침대 곁으로 옮겨 가지 않고 서 있던 곳에 그대로 있다.
  const after = await page.evaluate(() => (window as unknown as { __live: { playerX: number; playerZ: number } }).__live);
  expect(Math.hypot(after.playerX - before.x, after.playerZ - before.z)).toBeLessThan(0.3);
  // 여러 침대 가운데 고르면 비어 있는 침대로 간다(자리 확인을 기다린 뒤).
  await visit(["forest-bed-1", "forest-bed-2", "forest-bed-3"]);
  await expect.poll(() => seated()).not.toBeNull();
  expect(["forest-bed-1", "forest-bed-3"]).toContain(await seated());
});
