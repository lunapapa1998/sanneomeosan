import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { pickLine } from "../src/game/core/squirrelState";
import { DULLEGIL_TEXT } from "../src/game/spaces/dullegil/content";
import { seasonNow, TREE_SEASONS } from "../src/game/spaces/dullegil/trees";
import { LIBRARY_SEAT_IDS, seatNoteLines } from "../src/game/spaces/library/seats";
import { acceptNickname } from "../src/lib/profile";
import { FEEDBACK_KEEP_AFTER_CONFIRM_DAYS, FEEDBACK_KEEP_UNCONFIRMED_DAYS } from "../src/lib/travel";
import { cleanupFilter, FEEDBACK_CONFIRMED_KEEP_HOURS, FEEDBACK_UNCONFIRMED_KEEP_HOURS, KEEP_DAYS, MEDIA_KEEP_HOURS } from "../src/server/retention";
import { KEYS, openSpace, seed } from "./helpers";

/**
 * 17차 최종 통합 작업지시문의 점검(자동). 실제 휴대전화와 사람이 두 기기로 하는 점검은 여기에 들지 않는다.
 * 서버에 접속하는 점검(숲의 발견 분류 없이 저장, 의견 전달)은 scripts/verify-server.mjs 에 있다.
 */

type Game = {
  getState: () => {
    seatedId: string | null;
    pinned: boolean;
    interactables: { id: string; kind: string; x: number; z: number; label: string; seat?: { x: number; z: number; heading: number } }[];
    visit: (ids: string[]) => void;
  };
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { __game: Game }).__game.getState());
const bar = (page: Page) => page.getByRole("navigation", { name: "행동 메뉴" });

test("이름: 새로 적는 이름은 8자까지, 예전의 9~10자 이름은 지우거나 자르지 않고 줄일 때만 바뀐다 @all", async ({ page }) => {
  // 저장 단계의 규칙(입력 단계와 같은 함수).
  expect(acceptNickname("가나다라마바사아", "")).toBe("가나다라마바사아");
  expect(acceptNickname("가나다라마바사아자", "가나다라마바사아")).toBe("가나다라마바사아");
  expect(acceptNickname("가나다라마바사아자", "가나다라마바사아자차")).toBe("가나다라마바사아자");
  expect(acceptNickname("가나다라마바사아자차카", "가나다라마바사아자차")).toBe("가나다라마바사아자차");

  await seed(page, KEYS.profile, { nickname: "열글자이름입니다요" + "요" });
  await page.goto("/?open=traveler");
  const box = page.getByRole("textbox", { name: "여행자 이름" });
  await expect(box).toHaveValue("열글자이름입니다요요");
  await expect(page.locator(".nickname-count")).toContainText("10/8");
  await expect(page.locator(".nickname-count")).toContainText("이름을 줄여 주세요.");
  // 늘리는 것은 받지 않고, 줄이는 것은 받는다.
  await box.press("End");
  await box.press("A");
  await expect(box).toHaveValue("열글자이름입니다요요");
  await box.press("Backspace");
  await expect(box).toHaveValue("열글자이름입니다요");
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("sanneomeosan:v1:profile") ?? "{}"));
  expect(saved.nickname).toBe("열글자이름입니다요");
});

test("남산둘레길의 벤치: 앉은 여행자의 등 뒤에 남산(골짜기 너머 봉우리와 타워)이 온다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  const s = await state(page);
  // 둘레길 배경의 남산 봉우리와 타워 자리(dullegil/Backdrop.tsx 의 PEAK).
  const PEAK = { x: 14, z: -265 };
  for (const b of s.interactables.filter((i) => i.id.startsWith("bench-"))) {
    const seat = b.seat!;
    const facing = { x: Math.sin(seat.heading), z: Math.cos(seat.heading) };
    const toPeak = { x: PEAK.x - seat.x, z: PEAK.z - seat.z };
    const l = Math.hypot(toPeak.x, toPeak.z);
    // 앉은 방향과 봉우리 쪽의 각: 90도보다 크면(내적 < 0) 봉우리가 등 뒤나 옆 뒤쪽이다.
    expect((facing.x * toPeak.x + facing.z * toPeak.z) / l, b.id).toBeLessThan(0.05);
  }
});

test("명상: 하나의 명상 상태로 자세·화면·이동을 함께 지키고, 끝내면 함께 풀린다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  await bar(page).getByRole("button", { name: "명상하기", exact: true }).click();
  await page.getByRole("button", { name: "가부좌 앉기" }).click();
  await page.getByRole("button", { name: "명상 시작하기" }).click();
  await expect.poll(async () => (await state(page)).seatedId).toBe("meditate-here");
  expect((await state(page)).pinned).toBe(true);
  // 정면 3/4 구도가 켜져 있다.
  expect(await page.evaluate(() => !!(window as unknown as { __live: { focus: unknown } }).__live.focus)).toBe(true);
  // 걷기 키를 눌러도 자세가 풀리지 않고 창도 그대로다(예전 오류: 자세만 풀리고 창이 남음).
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1500);
  await page.keyboard.up("KeyW");
  expect((await state(page)).seatedId).toBe("meditate-here");
  await expect(page.getByRole("region", { name: "명상" })).toBeVisible();
  // Esc 로도 풀리지 않는다(끝내기는 창의 버튼으로).
  await page.keyboard.press("Escape");
  expect((await state(page)).seatedId).toBe("meditate-here");
  // 일어나기: 자세·창·구도·이동 제한이 함께 풀린다.
  await page.getByRole("region", { name: "명상" }).getByRole("button", { name: "일어나기" }).click();
  await expect.poll(async () => (await state(page)).seatedId).toBeNull();
  expect((await state(page)).pinned).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { __live: { focus: unknown } }).__live.focus)).toBeNull();
  await expect(page.getByRole("region", { name: "명상" })).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test("돌탑의 대사: 열 개 가운데에서 고르고, 바로 앞의 말은 다시 하지 않는다 @all", async () => {
  const pool = DULLEGIL_TEXT.cairn.cheers;
  expect(pool).toHaveLength(10);
  expect(pool[0]).toBe("차곡차곡 쌓아 올린 마음이 높아졌어요!");
  let last = "";
  const seen = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const line = pickLine(pool);
    expect(line).not.toBe(last);
    last = line;
    seen.add(line);
  }
  expect(seen.size).toBe(10);
});

test("나무 바라보기: 11월~2월은 겨울이고, 겨울의 나무는 샘플이 아니며 자생·식재를 밝힌다 @all", async () => {
  expect(seasonNow(new Date("2026-11-30T12:00:00+09:00"))).toBe("winter");
  expect(seasonNow(new Date("2026-12-15T12:00:00+09:00"))).toBe("winter");
  expect(seasonNow(new Date("2026-10-10T12:00:00+09:00"))).toBe("autumn");
  const winter = TREE_SEASONS.winter;
  expect(winter.sample).toBeFalsy();
  expect(winter.trees.map((t) => t.name)).toEqual(["소나무", "노간주나무", "전나무", "팥배나무"]);
  for (const t of winter.trees) expect(t.origin, t.name).toBeTruthy();
});

test("남산도서관: 모든 의자(34개)에 앉을 수 있고, 머리 위 표시는 착석·몰입 시간을 따로 센다 @all", async ({ page }) => {
  expect(LIBRARY_SEAT_IDS).toHaveLength(34);
  expect(new Set(LIBRARY_SEAT_IDS).size).toBe(34);
  // 머리 위 표시의 글(앉은 지 12분, 몰입한 지 8분 / 잠시 쉬는 중).
  const now = Date.parse("2026-11-30T15:00:00+09:00");
  expect(seatNoteLines(now, now - 12 * 60_000, now - 8 * 60_000, null)).toEqual(["착석 12분", "몰입 08분"]);
  expect(seatNoteLines(now, now - 12 * 60_000, now - 8 * 60_000, now - 60_000)).toEqual(["착석 12분", "잠시 쉬는 중"]);
  expect(seatNoteLines(now, now - 70 * 60_000, null, null)).toEqual(["착석 1시간 10분"]);
  expect(seatNoteLines(now, null, null, null)).toBeNull();

  await openSpace(page, "library", "&squirrel=home");
  const seats = (await state(page)).interactables.filter((i) => LIBRARY_SEAT_IDS.includes(i.id));
  expect(seats).toHaveLength(34);
  // 열람 책상 의자에도 앉는다.
  await page.evaluate(() => (window as unknown as { __game: Game }).__game.getState().visit(["table-0-n-1"]));
  await expect.poll(async () => (await state(page)).seatedId).toBe("table-0-n-1");
  await page.getByRole("button", { name: "일어나기" }).first().click();
  // 아래 메뉴의 몰입하기: "몰입 시작"·"몰입 종료"(몰입 마치기라는 말은 없다).
  await bar(page).getByRole("button", { name: "몰입하기", exact: true }).click();
  const focus = page.getByRole("region", { name: "몰입하기" });
  await focus.getByRole("button", { name: "몰입 시작" }).click();
  await expect(focus.getByRole("button", { name: "몰입 종료" })).toBeVisible();
  await expect(page.getByText("몰입 마치기")).toHaveCount(0);
  await expect(page.getByText(/집중/)).toHaveCount(0);
});

test("남산케이블카: 겨울이 처음 계절이고, 계절 게시판은 타는 곳에, 사진 우체통과 추억의 난간은 산 위에 있으며, 이동을 건너뛸 수 있다 @all", async ({ page }) => {
  await openSpace(page, "cablecar", "&ride=fast&squirrel=home");
  await expect(page.getByRole("group", { name: "계절 고르기" }).getByRole("button", { name: "겨울" })).toHaveAttribute("aria-pressed", "true");
  const list = (await state(page)).interactables;
  const board = list.find((i) => i.id === "sign-upper")!;
  const postbox = list.find((i) => i.id === "photo-postbox")!;
  // 아래 승강장은 z > 0, 산 위 승강장은 z < 0.
  expect(board.z).toBeGreaterThan(0);
  expect(postbox.z).toBeLessThan(0);
  const rail = list.find((i) => i.id === "memory-rail");
  if (rail) expect(rail.z).toBeLessThan(0);
  await page.evaluate(() => (window as unknown as { __game: Game }).__game.getState().visit(["board-lower"]));
  const skip = page.getByRole("button", { name: "이동 건너뛰기" });
  await expect(skip).toBeVisible({ timeout: 15_000 });
  await skip.click();
  await expect(page.getByRole("button", { name: "내리기" })).toBeVisible({ timeout: 30_000 });
});

test("전망대: 아래의 앉기 메뉴가 없고, 의자 곁에 가면 그 의자의 앉기가 뜬다 @all", async ({ page }) => {
  await openSpace(page, "summit", "&squirrel=home");
  await expect(bar(page).getByRole("button", { name: "앉기", exact: true })).toHaveCount(0);
  const bench = (await state(page)).interactables.find((i) => i.id === "bench-west")!;
  await page.evaluate(({ x, z }) => {
    (window as unknown as { __live: { warp: unknown } }).__live.warp = { x: x + 1.2, z, heading: -Math.PI / 2 };
  }, bench);
  await expect(page.locator(".action-button", { hasText: "벤치에 앉기" })).toBeVisible({ timeout: 10_000 });
});

/**
 * 18차 후속(prompts/18h_followup_integration.md 20·22): 사진 우체통은 바깥의 실물 사진을 받지 않는다.
 * 엽서는 나의 여행 사진첩의 사진으로, 게임 속 우체통 앞에서만 넣는다. 우체통이 아닌 곳(글로 둘러보기 등)에서 연 창에는
 * 사진 고르기·확인 항목 대신 우체통으로 가라는 안내만 있다. 17차의 다섯 가지 확인 항목은 예전 방식과 함께 닫았다.
 */
test("사진 우체통: 우체통 앞이 아닌 곳에서는 엽서를 넣을 수 없고, 바깥 사진을 고르는 칸이 없다", async ({ page }) => {
  await page.goto("/?quality=low&view=text&open=shared:postcard");
  const compose = page.getByRole("button", { name: "나의 남산 건네기" });
  // 공동 콘텐츠가 꺼진 환경에서는 우체통이 없다.
  if ((await compose.count()) === 0) return;
  await compose.first().click();
  await expect(page.getByText("엽서는 산 위 승강장(남산케이블카)의 사진 우체통 앞에서, 나의 여행 사진첩의 사진으로 넣을 수 있어요.")).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

/**
 * 17차 검토 반영: SQL 파일과 서버의 보관 규칙이 같은지(데이터베이스 없이 글과 규칙만 대조한다).
 * 실제 데이터베이스에서의 동작(89일·91일, 167·169시간, 확인 시각, 본인 삭제)은 SQL 실행 뒤 scripts/verify-server.mjs 로 확인한다.
 */
test("의견의 보관 규칙: SQL의 시간 값, 서버의 정리 조건, 화면 안내가 같고, SQL은 줄을 고치거나 지우지 않는다 @all", async () => {
  const sql = readFileSync("supabase/migrations/20261130120000_sanneomeosan_forest_no_category_and_feedback.sql", "utf8");
  // 주석을 뺀 실제 문장만 본다.
  const code = sql
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n");
  const hoursOf = (re: RegExp) => Number(code.match(re)?.[1]);
  const media = hoursOf(/when new\.kind in \('forest','postcard'\) then new\.created_at \+ interval '(\d+) hours'/);
  const confirmed = hoursOf(/when new\.kind = 'feedback' and new\.reviewed_at is not null then new\.reviewed_at \+ interval '(\d+) hours'/);
  const unconfirmed = hoursOf(/when new\.kind = 'feedback' then new\.created_at \+ interval '(\d+) hours'/);
  expect(media).toBe(MEDIA_KEEP_HOURS);
  expect(confirmed).toBe(FEEDBACK_CONFIRMED_KEEP_HOURS);
  expect(unconfirmed).toBe(FEEDBACK_UNCONFIRMED_KEEP_HOURS);
  expect(confirmed).toBe(FEEDBACK_KEEP_AFTER_CONFIRM_DAYS * 24);
  expect(unconfirmed).toBe(FEEDBACK_KEEP_UNCONFIRMED_DAYS * 24);
  // 확인 시각은 데이터베이스의 now() 로만, 확인 전에는 비움, 한 번 적히면 그대로.
  expect(code).toContain("new.reviewed_at := now();");
  expect(code).toContain("new.reviewed_at := null;");
  expect(code).toContain("new.reviewed_at := old.reviewed_at;");
  // 의견의 승인 금지, 여행자 계정 차단.
  expect(code).toContain("check (kind <> 'feedback' or status <> 'approved')");
  expect(code).toMatch(/as restrictive for all to anon, authenticated\s+using \(kind <> 'feedback'\)/);
  // 기존 줄을 고치거나 지우는 문장이 없다.
  expect(code).not.toMatch(/\bupdate\s+public\.travel_posts\b/i);
  expect(code).not.toMatch(/\bdelete\s+from\b/i);
  expect(code).not.toMatch(/\btruncate\b/i);

  // 서버의 정리 조건(PostgREST 의 or 필터)을 그대로 풀어, SQL의 시간 값으로 매긴 만료 시각에 적용해 본다.
  const HOUR = 3600_000;
  type Row = { kind: string; status: string; created_at: number; expires_at: number | null };
  const matches = (filter: string, row: Row): boolean => {
    const parts: string[] = [];
    let depth = 0;
    let cur = "";
    for (const ch of filter) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) {
        parts.push(cur);
        cur = "";
      } else cur += ch;
    }
    parts.push(cur);
    const atom = (a: string): boolean => {
      const [col, op, ...rest] = a.split(".");
      const raw = rest.join(".").replace(/^"|"$/g, "");
      const value = (row as unknown as Record<string, string | number | null>)[col];
      if (op === "is" && raw === "null") return value === null;
      if (op === "eq") return value === raw;
      if (op === "neq") return value !== raw;
      if (op === "lt") return value !== null && Number(value) < Date.parse(raw);
      throw new Error(`모르는 조건: ${a}`);
    };
    return parts.some((p) => (p.startsWith("and(") ? p.slice(4, -1).split(",").every(atom) : atom(p)));
  };
  const selectAt = (row: Row, asOf: number) =>
    matches(cleanupFilter(new Date(asOf).toISOString(), new Date(asOf - KEEP_DAYS * 24 * HOUR).toISOString(), new Date(Date.now() - HOUR).toISOString()), row);
  const t0 = Date.parse("2026-12-01T00:00:00Z");
  const unread: Row = { kind: "feedback", status: "pending", created_at: t0, expires_at: t0 + unconfirmed * HOUR };
  expect(selectAt(unread, t0 + 89 * 24 * HOUR)).toBe(false);
  expect(selectAt(unread, t0 + 91 * 24 * HOUR)).toBe(true);
  const reviewed = t0 + 30 * 24 * HOUR;
  const read: Row = { kind: "feedback", status: "hidden", created_at: t0, expires_at: reviewed + confirmed * HOUR };
  expect(selectAt(read, reviewed + 167 * HOUR)).toBe(false);
  expect(selectAt(read, reviewed + 169 * HOUR)).toBe(true);
  // 만료 시각이 비어 있어도 의견은 건넨 때로 지우지 않는다. 책갈피·자물쇠는 예전처럼 7일, 숲의 발견은 168시간.
  expect(selectAt({ kind: "feedback", status: "pending", created_at: t0, expires_at: null }, t0 + 400 * 24 * HOUR)).toBe(false);
  expect(selectAt({ kind: "lock", status: "approved", created_at: t0, expires_at: null }, t0 + 6 * 24 * HOUR)).toBe(false);
  expect(selectAt({ kind: "lock", status: "approved", created_at: t0, expires_at: null }, t0 + 8 * 24 * HOUR)).toBe(true);
  expect(selectAt({ kind: "forest", status: "approved", created_at: t0, expires_at: t0 + media * HOUR }, t0 + 167 * HOUR)).toBe(false);
  expect(selectAt({ kind: "forest", status: "approved", created_at: t0, expires_at: t0 + media * HOUR }, t0 + 169 * HOUR)).toBe(true);
});
