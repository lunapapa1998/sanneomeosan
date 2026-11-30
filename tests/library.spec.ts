import { expect, test } from "@playwright/test";
import { KEYS, openSpace, readStore } from "./helpers";

/** 남산도서관(채우다): 의자의 책 읽기(책갈피)와 몰입하기(타이머, 16차까지 집중하기). 두 가지는 서로 다른 화면이다. */

test("창가 자리에 그냥 앉으면 책 읽기이고, 타이머는 몰입하기에만 있다", async ({ page }) => {
  await openSpace(page, "library", "&spawn=window");
  await expect(page.locator(".hud-place-name")).toHaveText("남산도서관");
  await page.getByRole("button", { name: "창가 자리에 앉기" }).click();
  const read = page.getByRole("region", { name: "책 읽기" });
  await expect(read).toBeVisible();
  await expect(read.getByRole("button", { name: "문장 남기기" })).toBeVisible();
  // 책 읽기에는 타이머가 없다.
  await expect(read.getByRole("button", { name: "25분", exact: true })).toHaveCount(0);
  await expect(read.getByRole("button", { name: "몰입 시작" })).toHaveCount(0);

  await read.getByRole("button", { name: "몰입하기로 바꾸기" }).click();
  const focus = page.getByRole("region", { name: "몰입하기" });
  await expect(focus.getByRole("button", { name: "25분", exact: true })).toBeVisible();
  // 몰입하기에는 문장 남기기가 없다.
  await expect(focus.getByRole("button", { name: "문장 남기기" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "책 읽기" })).toHaveCount(0);

  await page.getByRole("button", { name: "일어나기" }).click();
  await expect(focus).toBeHidden();
});

test("아래 메뉴의 몰입하기를 누르면 창가 자리에 앉아 바로 타이머가 뜬다", async ({ page }) => {
  await openSpace(page, "library");
  await page.getByRole("navigation", { name: "행동 메뉴" }).getByRole("button", { name: "몰입하기" }).click();
  const focus = page.getByRole("region", { name: "몰입하기" });
  await expect(focus.getByRole("button", { name: "몰입 시작" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "일어나기" }).click();
  await page.getByRole("navigation", { name: "행동 메뉴" }).getByRole("button", { name: "책 읽기" }).click();
  await expect(page.getByRole("region", { name: "책 읽기" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("창밖의 남산 곁에서, 천천히 읽어요.")).toBeVisible();
});

test("몰입 타이머를 시작하고, 멈췄다 잇고, 마치면 날짜와 함께 기록이 남는다", async ({ page }) => {
  await page.goto("/?view=text");
  const panel = page.getByRole("region", { name: "몰입하기" });
  await panel.getByRole("button", { name: "자유", exact: true }).click();
  await panel.getByRole("button", { name: "몰입 시작" }).click();
  await expect(panel.getByRole("timer")).toBeVisible();
  await page.waitForTimeout(3200);
  await panel.getByRole("button", { name: "잠시 멈추기" }).click();
  await panel.getByRole("button", { name: "이어서 하기" }).click();
  await page.waitForTimeout(3200);
  await panel.getByRole("button", { name: "몰입 종료" }).click();
  await expect(panel.getByText(/몰입한 시간을 기록했어요/)).toBeVisible();
  const saved = await readStore<{ studies: { seconds: number }[] }>(page, KEYS.journal);
  expect(saved?.studies).toHaveLength(1);
  expect(saved?.studies[0].seconds).toBeGreaterThanOrEqual(5);
  // 기록에는 날짜가 그대로 보인다.
  await panel.getByText("몰입 기록", { exact: true }).click();
  await expect(panel.locator(".library-log time")).toHaveText(/\d+월 \d+일/);
});

test("책갈피를 남기면 날짜와 함께 다시 열어도 남아 있고, 지울 수 있다", async ({ page }) => {
  await page.goto("/?view=text");
  const panel = page.getByRole("region", { name: "책 읽기" });
  await panel.getByRole("button", { name: "문장 남기기" }).click();
  await panel.getByRole("button", { name: "문장 저장하기" }).click();
  await expect(panel.getByRole("alert").first()).toBeVisible(); // 빈 칸으로는 저장되지 않는다

  await panel.getByLabel("책 제목").fill("테스트용 책");
  await panel.getByLabel("저자").fill("테스트 저자");
  await panel.getByLabel("문장", { exact: true }).fill("자동 점검이 남긴 문장입니다.");
  await panel.getByRole("button", { name: "문장 저장하기" }).click();
  await expect(panel.getByText(/문장을 저장했어요/)).toBeVisible();

  await page.reload();
  const again = page.getByRole("region", { name: "책 읽기" });
  await again.getByRole("button", { name: "내 책갈피" }).click();
  await expect(again.getByText("자동 점검이 남긴 문장입니다.")).toBeVisible();
  await expect(again.locator(".library-bookmark time")).toHaveText(/\d{4}년 \d+월 \d+일/);
  let saved = await readStore<{ bookmarks: { title: string }[] }>(page, KEYS.journal);
  expect(saved?.bookmarks[0].title).toBe("테스트용 책");

  await again.getByRole("button", { name: /테스트용 책.*문장 지우기/ }).click();
  await again.getByRole("button", { name: "정말 지우기" }).click();
  saved = await readStore(page, KEYS.journal);
  expect(saved?.bookmarks).toHaveLength(0);
});
