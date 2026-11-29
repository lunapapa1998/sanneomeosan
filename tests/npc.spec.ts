import { expect, test } from "@playwright/test";
import { KEYS, openSpace, seed } from "./helpers";

/**
 * 날다람쥐, 남산의 터줏대감.
 * 공간마다 한 마리만, 정해진 자리에 있다. 처음 한 번만 다가와 말을 걸고, 그 뒤로는 여행자가 부를 때만 이야기한다.
 * 이 기기 안에서만 움직이며, 함께 걷기의 서버로는 아무것도 보내지 않는다(자동 점검은 서버에 접속하지 않는다).
 */

const talk = (page: import("@playwright/test").Page) => page.getByRole("dialog", { name: "날다람쥐와의 대화" });

test("둘레길의 날다람쥐는 해맞이 벤치 옆에 있고, 출발 지점까지 먼저 찾아오지 않는다", async ({ page }) => {
  // 13차: 둘레길의 자리는 일반 벤치(해맞이 벤치)의 옆이다. 출발 지점(벤치에서 약 12m)에서는 제자리에 있다.
  await openSpace(page, "dullegil");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
  await page.waitForTimeout(8000);
  await expect(talk(page)).toHaveCount(0);
});

test("관찰소 앞에서는 날다람쥐가 나타나지 않는다(자리가 벤치 옆으로 바뀌었고, 공동 콘텐츠가 열려 있어도 옮겨 가지 않는다)", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=watch");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
  await page.waitForTimeout(8000);
  await expect(talk(page)).toHaveCount(0);
});

test("벤치에 다가가면 날다람쥐가 한 번 다가와 말을 걸고, 닫으면 다시 붙잡지 않는다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&spawn=squirrel");
  // 이 공간의 날다람쥐는 한 마리뿐이다.
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
  await expect(talk(page)).toBeVisible({ timeout: 20_000 });
  await expect(talk(page)).toContainText("날다람쥐");
  await expect(talk(page)).toContainText("남산의 터줏대감");
  await expect(talk(page)).toContainText("어서 와요. 나는 남산에 오래 산 날다람쥐예요.");
  await talk(page).getByRole("button", { name: "다음" }).click();
  await expect(talk(page)).toContainText("숲의 침대");
  await talk(page).getByRole("button", { name: "다음" }).click();
  await talk(page).getByRole("button", { name: "고마워요" }).click();
  await expect(talk(page)).toBeHidden();

  // 대화를 닫은 뒤에는 다시 다가와 말을 걸지 않는다.
  await page.waitForTimeout(7000);
  await expect(talk(page)).toBeHidden();
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
});

test("대화는 닫기나 Esc로 언제든 끝낼 수 있고, 걷는 화면을 그대로 둔다", async ({ page }) => {
  await openSpace(page, "library", "&spawn=window");
  await expect(talk(page)).toBeVisible({ timeout: 20_000 });
  await expect(talk(page)).toContainText("깜빡 졸았어요");
  // 대화 창이 떠 있어도 걷던 공간과 아래 메뉴는 그대로 있다.
  await expect(page.locator(".hud-place-name")).toHaveText("남산도서관");
  await expect(page.getByRole("navigation", { name: "행동 메뉴" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(talk(page)).toBeHidden();

  // 곁에 있으면 여행자가 먼저 부를 수 있다. 다시 부르면 인사 없이 안내부터 한다.
  const call = page.getByRole("button", { name: "날다람쥐와 이야기하기" });
  await expect(call).toBeVisible({ timeout: 15_000 });
  await call.click();
  await expect(talk(page)).toBeVisible();
  await expect(talk(page)).toContainText("창가 자리에 앉으면");
  await talk(page).getByRole("button", { name: "닫기" }).click();
  await expect(talk(page)).toBeHidden();
});

test("전망대에서는 정자에 있던 날다람쥐가 광장으로 날아와 말을 건다", async ({ page }) => {
  await openSpace(page, "summit");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "1");
  await expect(talk(page)).toBeVisible({ timeout: 25_000 });
  await expect(talk(page)).toContainText("서울의 밤을 보러 왔군요.");
});

test("자리를 정해 주지 않은 케이블카에는 날다람쥐가 없다", async ({ page }) => {
  await openSpace(page, "cablecar");
  await expect(page.locator(".hud")).toHaveAttribute("data-squirrels", "0");
  await page.waitForTimeout(6000);
  await expect(talk(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "날다람쥐와 이야기하기" })).toHaveCount(0);
});

test("네 공간을 모두 다녀오면 날다람쥐가 새로 쓸 수 있는 왕돈까스를 한 번 알려 준다", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, records: [], stamps: [], visited: ["library", "summit", "cablecar"] });
  await openSpace(page, "dullegil", "&spawn=squirrel");
  await expect(talk(page)).toBeVisible({ timeout: 20_000 });
  await talk(page).getByRole("button", { name: "다음" }).click();
  await expect(talk(page)).toContainText("남산 왕돈까스");
});
