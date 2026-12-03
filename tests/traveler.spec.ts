import { expect, test } from "@playwright/test";
import { KEYS, openSpace, readStore, seed, stampedJournal } from "./helpers";

/**
 * 작은 여행자의 수집과 꾸미기.
 * 옷과 바게트, 눈 모양은 받은 지역 스탬프로 열린다. 남산 왕돈까스는 남산 스탬프로도, 남산의 네 공간을 모두 다녀와도 열린다(2026-12-03 기획자 결정, 남산타워 장식은 뺌).
 * 하트 색만은 여행자가 자유롭게 고른다.
 */

interface Profile {
  outfit: string;
  hat: string | null;
  heart: string;
}

test("처음 온 여행자에게는 흰색 티셔츠만 보이고, 아직 만나지 않은 것은 늘어놓지 않는다", async ({ page }) => {
  await page.goto("/?open=traveler");
  await expect(page.getByRole("heading", { name: "내 여행자 꾸미기" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /흰색/ })).toBeChecked();
  await expect(page.getByRole("radiogroup", { name: "티셔츠 색" }).getByRole("radio")).toHaveCount(1);
  // 열리지 않은 옷과 장식의 이름을 미리 보여 주지 않는다.
  for (const name of ["스카이 블루", "포레스트 그린", "라벤더", "바게트", "왕돈까스"]) await expect(page.getByText(name)).toHaveCount(0);
  // 몇 개가 남았는지는 세어 보이지 않는다(15차).
  await expect(page.getByText("아직 만나지 못한 옷과 장식이 있어요! 더 많은 장소를 둘러보고 스탬프를 모아 하나씩 만나보세요.")).toBeVisible();
  await expect(page.getByText(/옷과 장식이 \d+가지/)).toHaveCount(0);
  await expect(page.getByText("처음엔 살짝 졸린 눈! 스탬프를 모을수록 호기심에 눈이 동그래져요.", { exact: false })).toBeVisible();
  await expect(page.getByText("보는 능력과는 관계가 없습니다.", { exact: false })).toBeVisible();
  // 이름: 17차부터 티셔츠 뒷면에 적히고(앞면은 I ♥ 지역), 고치면 바로 저장된다. 8자까지, 글자 수가 보인다.
  await expect(page.getByRole("heading", { name: "여행자 이름" })).toBeVisible();
  await expect(page.getByText("티셔츠 뒷면에 표시될 이름입니다.")).toBeVisible();
  const nameBox = page.getByRole("textbox", { name: "여행자 이름" });
  await expect(nameBox).toHaveAttribute("placeholder", "이름을 입력하세요");
  await nameBox.fill("뒷면 이름");
  await expect(page.getByLabel(/여행자 미리보기/)).toHaveAttribute("aria-label", /앞에 I 하트 남산, 뒤에 뒷면 이름/);
  await expect(page.locator(".nickname-count")).toHaveText("5/8");
  await nameBox.fill("");
  await nameBox.pressSequentially("가나다라마바사아자차");
  await expect(nameBox).toHaveValue("가나다라마바사아");
  await expect(page.locator(".nickname-count")).toHaveText("8/8");
  await expect(page.getByText("내가 고른 옷과 장식, 하트 색, 이름은 이 기기에만 저장돼요.")).toBeVisible();
  // 티셔츠의 글자는 앞뒤 한 줄이다.
  await expect(page.getByRole("radio", { name: /흰색/ }).locator("..")).toContainText("I ♥ 남산");
});

test("남산 스탬프를 받으면 남산의 옷과 장식이 열리고, 고른 것이 새로 고침 뒤에도 남는다", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("namsan"));
  await page.goto("/?open=traveler");
  await expect(page.getByText("스탬프를 모을수록 호기심에 눈이 동그래져요.", { exact: false })).toBeVisible();
  await expect(page.getByRole("radio", { name: /스카이 블루/ })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /라벤더/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /포레스트 그린/ }).check({ force: true });
  // 남산 스탬프 하나에 머리 장식은 하나: 남산 왕돈까스(남산타워 장식은 없다).
  await expect(page.getByRole("radio", { name: /남산타워/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /남산 왕돈까스/ }).check({ force: true });
  const saved = await readStore<Profile>(page, KEYS.profile);
  expect(saved).toMatchObject({ outfit: "forest", hat: "donkatsu" });
  await page.reload();
  await expect(page.getByRole("radio", { name: /포레스트 그린/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /남산 왕돈까스/ })).toBeChecked();
});

test("두 지역의 스탬프를 모두 받으면 라벤더가 열리고 눈이 동글동글해진다", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("namsan", "huam"));
  await page.goto("/?open=traveler");
  await expect(page.getByText("스탬프를 모을수록 호기심에 눈이 동그래져요.", { exact: false })).toBeVisible();
  for (const name of ["스카이 블루", "포레스트 그린", "라벤더", "바게트", "남산 왕돈까스"]) await expect(page.getByRole("radio", { name: new RegExp(name) })).toBeEnabled();
  await page.getByRole("radio", { name: /라벤더/ }).check({ force: true });
  await expect(page.getByRole("radio", { name: /라벤더/ }).locator("..")).toContainText("I ♥ 서울");
  await page.getByRole("radio", { name: /바게트/ }).check({ force: true });
  await expect(page.getByRole("radio", { name: /바게트/ })).toBeChecked();
});

test("열리지 않은 옷과 장식을 저장해 두었더라도 입혀 주지 않는다", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("huam"));
  await seed(page, KEYS.profile, { nickname: "점검이", outfit: "lavender", hat: "donkatsu" });
  await page.goto("/?open=traveler");
  await expect(page.getByRole("radio", { name: /흰색/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /없음/ })).toBeChecked();
});

test("하트 색은 색 원이나 막대로 자유롭게 고르고, 이 기기에 저장된다 @all", async ({ page }) => {
  await page.goto("/?open=traveler");
  await expect(page.getByRole("heading", { name: "하트 색 고르기" })).toBeVisible();
  const before = (await readStore<Profile>(page, KEYS.profile))?.heart ?? "#E4572E";

  // 막대로 고르기(키보드와 화면 낭독기로도 쓸 수 있는 길).
  await page.getByLabel("색상", { exact: true }).fill("210");
  await page.getByLabel("선명도").fill("100");
  let saved = await readStore<Profile>(page, KEYS.profile);
  expect(saved?.heart).toBe("#0080FF");
  expect(saved?.heart).not.toBe(before);

  // 색 원을 직접 누르기: 원의 맨 위 가장자리는 빨강이다.
  const wheel = page.locator(".heart-wheel");
  const box = await wheel.boundingBox();
  if (!box) throw new Error("색 원이 보이지 않습니다");
  await page.mouse.click(box.x + box.width / 2, box.y + 3);
  saved = await readStore<Profile>(page, KEYS.profile);
  expect(saved?.heart).toMatch(/^#FF0[0-9A-F]0[0-9A-F]$/);

  await page.reload();
  const again = await readStore<Profile>(page, KEYS.profile);
  expect(again?.heart).toBe(saved?.heart);
  // 옷 색은 하트 색을 골라도 바뀌지 않는다.
  await expect(page.getByRole("radio", { name: /흰색/ })).toBeChecked();
});

test("남산 왕돈까스는 남산 스탬프가 없어도 남산의 네 공간을 모두 다녀오면 열린다", async ({ page }) => {
  // 후암동 스탬프만 있고 세 공간만 다녀왔다: 아직 열리지 않는다.
  await seed(page, KEYS.journal, { ...stampedJournal("huam"), visited: ["dullegil", "library", "summit"] });
  await page.goto("/?open=traveler");
  await expect(page.getByRole("radio", { name: /바게트/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /왕돈까스/ })).toHaveCount(0);

  // 마지막 공간에 들어가면 다녀온 곳으로 적힌다.
  await openSpace(page, "cablecar");
  const saved = await readStore<{ visited: string[] }>(page, KEYS.journal);
  expect([...(saved?.visited ?? [])].sort()).toEqual(["cablecar", "dullegil", "library", "summit"]);

  await page.goto("/?open=traveler");
  const donkatsu = page.getByRole("radio", { name: /남산 왕돈까스/ });
  await expect(donkatsu).toBeVisible();
  await expect(donkatsu.locator("..")).toContainText("양배추");
  await donkatsu.check({ force: true });
  expect((await readStore<Profile>(page, KEYS.profile))?.hat).toBe("donkatsu");
});

test("스탬프가 하나도 없어도 네 공간을 모두 다녀왔다면 왕돈까스를 쓸 수 있다", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, records: [], stamps: [], visited: ["dullegil", "library", "summit", "cablecar"] });
  await page.goto("/?open=traveler");
  await expect(page.getByRole("radio", { name: /남산 왕돈까스/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /바게트/ })).toHaveCount(0);
});
