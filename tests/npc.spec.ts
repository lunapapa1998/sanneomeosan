import { expect, test, type Page } from "@playwright/test";
import { KEYS, openSpace, seed } from "./helpers";

/**
 * 남산골 밤주먹(18차 정정으로 바뀐 날다람쥐의 이름, 남산의 수호자). 운영자의 닉네임(후암동 불주먹)과 다르다.
 * 공간마다 한 마리만, 정해진 자리에 있다. 이 기기에서 처음 만날 때 한 번만 다가와 튜토리얼을 들려주고,
 * 그 뒤로는 어느 공간에서도 먼저 다가오지 않는다. 여행자가 곁에 가서 말을 걸면 메뉴(말 걸기, 의견 전달하기)를 보여 준다.
 * 이 기기 안에서만 움직이며, 함께 걷기의 서버로는 아무것도 보내지 않는다(자동 점검은 서버에 접속하지 않는다).
 */

const talk = (page: Page) => page.getByRole("dialog", { name: "남산골 밤주먹과의 대화" });
const call = (page: Page) => page.getByRole("button", { name: "남산골 밤주먹에게 말 걸기" });
const TUTORIAL_KEY = "sanneomeosan:v1:squirrel";
/** 튜토리얼을 이미 마친 기기로 시작한다. */
const tutorialDone = (page: Page) => seed(page, TUTORIAL_KEY, { tutorial: true });

test("둘레길의 남산골 밤주먹은 나의 돌탑 곁에 있고, 출발 지점까지 먼저 찾아오지 않는다", async ({ page }) => {
  await openSpace(page, "dullegil");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
  const home = await page.evaluate(() => {
    const w = window as unknown as { __game: { getState: () => { interactables: { id: string; x: number; z: number }[] } }; __squirrelAt?: { x: number; z: number } };
    const cairn = w.__game.getState().interactables.find((i) => i.id === "cairn")!;
    return { cairn, at: w.__squirrelAt };
  });
  expect(home.at).toBeTruthy();
  expect(Math.hypot(home.at!.x - home.cairn.x, home.at!.z - home.cairn.z)).toBeLessThan(2.2);
  await page.waitForTimeout(8000);
  await expect(talk(page)).toHaveCount(0);
});

test("처음 만나면 한 번 다가와 튜토리얼을 들려주고, 마친 뒤에는 다시 들어와도 먼저 다가오지 않는다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=squirrel");
  await expect(talk(page)).toBeVisible({ timeout: 20_000 });
  await expect(talk(page)).toContainText("남산골 밤주먹");
  await expect(talk(page)).toContainText("남산의 수호자");
  await expect(talk(page)).toContainText("어이, 신참 여행자! 남산은 내가 좀 알지. 길은… 거의 다 외웠어!");
  for (let i = 0; i < 4; i++) await talk(page).getByRole("button", { name: "다음" }).click();
  await talk(page).getByRole("button", { name: "고마워" }).click();
  await expect(talk(page)).toBeHidden();
  // 튜토리얼을 마쳤다고 이 기기에 적어 둔다.
  const saved = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}"), TUTORIAL_KEY);
  expect(saved.tutorial).toBe(true);

  // 다시 들어와도(새로 고침) 먼저 다가오거나 대화창을 열지 않는다. 곁에 있으면 여행자가 말을 걸 수 있다.
  await page.reload();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  await page.waitForTimeout(8000);
  await expect(talk(page)).toHaveCount(0);
  await expect(call(page)).toBeVisible({ timeout: 10_000 });
  await call(page).click();
  // 재방문 인사와 메뉴.
  await expect(talk(page)).toContainText("오, 또 왔구먼! 흠흠, 기다린 건 아니고 마침 순찰 중이었어.");
  await talk(page).getByRole("button", { name: "말 걸기" }).click();
  await expect(talk(page)).toContainText("숲의 침대");
  await talk(page).getByRole("button", { name: "다음" }).click();
  await talk(page).getByRole("button", { name: "다른 이야기" }).click();
  await talk(page).getByRole("button", { name: "숲을 지키는 이야기" }).click();
  await expect(talk(page)).toContainText("잠깐! 쓰레기는 주머니에 쏙. 남산 수호자로서 이건 못 넘어가!");
  // 18h: 숲을 지키는 이야기의 세 마디(무단투기·흡연·밤주먹)를 차례로 화면에서 확인한다.
  await talk(page).getByRole("button", { name: "다음" }).click();
  await expect(talk(page)).toContainText("숲에서 담배는 안 돼! 나무도, 새도, 나도 콜록거린다고.");
  await talk(page).getByRole("button", { name: "다음" }).click();
  await expect(talk(page)).toContainText("내 밤주먹 맛 좀 볼래? …주먹은 작아도 남산 지키는 마음은 크다고!");
  await talk(page).getByRole("button", { name: "고마워" }).click();
  await expect(talk(page)).toBeHidden();
  // 작별 인사는 머리 위의 말풍선(화면 읽기에도 전해진다).
  await expect(page.locator("[data-squirrel-says]")).toContainText("또 와! 남산은 내가 지키고 있을게. 낮잠 시간만 빼고!");
});

test("의견 전달하기: 갈래와 이야기를 적는 창이 뜨고, 함께 전해지는 것과 보관 기간을 알려 준다(보내지는 않음)", async ({ page }) => {
  await tutorialDone(page);
  await openSpace(page, "dullegil", "&spawn=squirrel");
  await expect(call(page)).toBeVisible({ timeout: 15_000 });
  await call(page).click();
  const feedback = talk(page).getByRole("button", { name: "의견 전달하기" });
  // 공동 콘텐츠가 꺼진 환경에서는 의견 전달하기가 없다(보내는 곳이 없으면 가짜로 보내지 않는다).
  if ((await feedback.count()) === 0) return;
  await feedback.click();
  const form = page.getByRole("dialog", { name: "남산골 밤주먹에게 의견 전달하기" });
  await expect(form).toContainText("뭐든 말해 봐! 운영자한테 한 글자도 안 빼고 전해 줄게.");
  await expect(form.getByRole("button", { name: /서비스 의견|불편사항·오류 제보|새로운 콘텐츠 아이디어|기존 기능 개선 제안/ })).toHaveCount(4);
  await expect(form).toContainText("보낸 시각이 함께 전해져요");
  // 17차 검토: 확인하면 그때부터 7일 뒤, 확인하지 않아도 보낸 날부터 90일 뒤 지워진다.
  await expect(form).toContainText("운영자가 확인하면 그때부터 7일 뒤, 확인하지 않아도 보낸 날부터 90일 뒤 지워져요.");
  // 갈래를 고르지 않으면 보내지 않고 알려 준다.
  await form.getByRole("button", { name: "의견 보내기" }).click();
  await expect(form.getByRole("alert")).toContainText("어떤 이야기인지 하나를 골라 주세요.");
});

test("대화는 닫기나 Esc로 언제든 끝낼 수 있고, 걷는 화면을 그대로 둔다", async ({ page }) => {
  await openSpace(page, "library", "&spawn=window");
  await expect(talk(page)).toBeVisible({ timeout: 20_000 });
  await expect(talk(page)).toContainText("어이, 신참 여행자!");
  await expect(page.locator(".hud-place-name")).toHaveText("남산도서관");
  await expect(page.getByRole("navigation", { name: "행동 메뉴" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(talk(page)).toBeHidden();

  // 곁에 있으면 여행자가 먼저 말을 걸 수 있다. 다시 말을 걸면 인사와 메뉴부터.
  await expect(call(page)).toBeVisible({ timeout: 15_000 });
  await call(page).click();
  await talk(page).getByRole("button", { name: "말 걸기" }).click();
  await talk(page).getByRole("button", { name: "다음" }).click();
  await expect(talk(page)).toContainText("몰입하기");
  await talk(page).getByRole("button", { name: "닫기" }).click();
  await expect(talk(page)).toBeHidden();
});

test("전망대: 남산골 밤주먹은 광장 모퉁이에 있고, 멀리 있으면 말 걸기 버튼이 뜨지 않으며 먼저 날아오지 않는다", async ({ page }) => {
  await tutorialDone(page);
  await openSpace(page, "summit");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
  await page.waitForTimeout(6000);
  await expect(talk(page)).toHaveCount(0);
  await expect(call(page)).toHaveCount(0);
  // 걸어서 곁에 가면(점검용으로 자리를 옮김) 그때 말 걸기가 뜬다.
  await page.evaluate(() => {
    const w = window as unknown as { __live: { warp: unknown }; __squirrelAt: { x: number; z: number } };
    w.__live.warp = { x: w.__squirrelAt.x + 1.4, z: w.__squirrelAt.z + 0.6, heading: -1.6 };
  });
  await expect(call(page)).toBeVisible({ timeout: 10_000 });
});

test("자리를 정해 주지 않은 케이블카에는 남산골 밤주먹이 없다", async ({ page }) => {
  await openSpace(page, "cablecar");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "0");
  await page.waitForTimeout(6000);
  await expect(talk(page)).toHaveCount(0);
  await expect(call(page)).toHaveCount(0);
});

test("네 공간을 모두 다녀오면 말 걸기에서 새로 쓸 수 있는 왕돈까스를 한 번 알려 준다", async ({ page }) => {
  await tutorialDone(page);
  await seed(page, KEYS.journal, { schema: 2, records: [], stamps: [], visited: ["library", "summit", "cablecar"] });
  await openSpace(page, "dullegil", "&spawn=squirrel");
  await expect(call(page)).toBeVisible({ timeout: 15_000 });
  await call(page).click();
  await talk(page).getByRole("button", { name: "말 걸기" }).click();
  await expect(talk(page)).toContainText("남산 왕돈까스");
});

test("의견을 보낸 뒤 본인이 지울 수 있고, 지우기 전에 한 번 더 묻는다(서버 응답은 점검용으로 흉내 냄)", async ({ page }) => {
  // 서버에 연결하지 않는 모의 방식(?server=mock, 18차): 공동 콘텐츠의 서버 경로를 이 점검이 대신 답한다. 함께 걷기는 끈다.
  const id = "11111111-1111-4111-8111-111111111111";
  await tutorialDone(page);
  await seed(page, KEYS.profile, { nickname: "점검여행자", together: false });
  await seed(page, "sanneomeosan:v1:auth", {
    access_token: "test-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 86_400,
    refresh_token: "test-refresh",
    user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: "2026-11-30T00:00:00Z" },
  });
  const calls: string[] = [];
  await page.route("**/api/travel/posts**", async (route) => {
    const req = route.request();
    // 모의 방식의 요청은 실제로 없는 주소(/__mock/…)로만 간다.
    calls.push(`${req.method()} ${new URL(req.url()).pathname.replace("/__mock", "")}`);
    if (req.method() === "GET") return route.fulfill({ json: { posts: [] } });
    if (req.method() === "POST") return route.fulfill({ json: { post: { id, kind: "feedback", status: "pending" } } });
    if (req.method() === "DELETE") return route.fulfill({ json: { deleted: true } });
    return route.abort();
  });
  await openSpace(page, "dullegil", "&spawn=squirrel&server=mock");
  await expect(call(page)).toBeVisible({ timeout: 15_000 });
  await call(page).click();
  const feedback = talk(page).getByRole("button", { name: "의견 전달하기" });
  if ((await feedback.count()) === 0) return;
  await feedback.click();
  const form = page.getByRole("dialog", { name: "남산골 밤주먹에게 의견 전달하기" });
  await expect(form).toContainText("운영자가 확인하면 그때부터 7일 뒤, 확인하지 않아도 보낸 날부터 90일 뒤 지워져요.");
  await form.getByRole("button", { name: "서비스 의견" }).click();
  await form.getByRole("textbox").fill("점검용 의견");
  await form.getByRole("button", { name: "의견 보내기" }).click();
  // 18차 정정: 의견을 읽는 사람은 운영자 "후암동 불주먹"이다(날다람쥐 남산골 밤주먹과 다른 이름).
  await expect(form.getByRole("status")).toHaveText("의견을 보냈어요. 운영자 후암동 불주먹이 관리자 화면에서 확인합니다.");
  // 지우기 전에 한 번 더 묻는다. "그대로 둘게요"를 누르면 지우지 않는다.
  await form.getByRole("button", { name: "보낸 의견 지우기" }).click();
  await expect(form.getByRole("group", { name: "보낸 의견 지우기" })).toContainText("이 의견을 지울까요?");
  await form.getByRole("button", { name: "그대로 둘게요" }).click();
  expect(calls.filter((c) => c.startsWith("DELETE"))).toHaveLength(0);
  await form.getByRole("button", { name: "보낸 의견 지우기" }).click();
  await form.getByRole("button", { name: "네, 지울게요" }).click();
  await expect(form.getByRole("status")).toHaveText("보낸 의견을 지웠어요.");
  expect(calls).toContain(`DELETE /api/travel/posts/${id}`);
  await expect(form.getByRole("button", { name: "보낸 의견 지우기" })).toHaveCount(0);
});
