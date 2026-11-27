import { expect, test } from "@playwright/test";
import { KEYS, openSpace, readStore } from "./helpers";

/** 남산도서관(채우다): 창가 자리, 공부 타이머, 문장 북마크. */

test("도서관에 들어가 창가 자리에 앉으면 공부 패널이 뜬다", async ({ page }) => {
  await openSpace(page, "library", "&spawn=window");
  await expect(page.locator(".hud-place-name")).toHaveText("남산도서관");
  await page.getByRole("button", { name: "창가 자리에 앉기" }).click();
  const panel = page.getByRole("region", { name: "창가 자리" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "25분", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "일어나기" }).click();
  await expect(panel).toBeHidden();
});

test("공부 타이머를 시작하고, 멈췄다 잇고, 마치면 기록이 남는다", async ({ page }) => {
  await page.goto("/?view=text");
  const panel = page.getByRole("region", { name: "창가 자리" });
  await panel.getByRole("button", { name: "자유", exact: true }).click();
  await panel.getByRole("button", { name: "시작하기" }).click();
  await expect(panel.getByRole("timer")).toBeVisible();
  await page.waitForTimeout(3200);
  await panel.getByRole("button", { name: "잠시 멈추기" }).click();
  await panel.getByRole("button", { name: "이어서 하기" }).click();
  await page.waitForTimeout(3200);
  await panel.getByRole("button", { name: "마치기" }).click();
  await expect(panel.getByText(/공부를 기록했어요/)).toBeVisible();
  const saved = await readStore<{ studies: { seconds: number }[] }>(page, KEYS.journal);
  expect(saved?.studies).toHaveLength(1);
  expect(saved?.studies[0].seconds).toBeGreaterThanOrEqual(5);
});

test("문장을 저장하면 다시 열어도 남아 있고, 지울 수 있다", async ({ page }) => {
  await page.goto("/?view=text");
  const panel = page.getByRole("region", { name: "창가 자리" });
  await panel.getByRole("button", { name: "문장 남기기" }).click();
  await panel.getByRole("button", { name: "문장 저장하기" }).click();
  await expect(panel.getByRole("alert").first()).toBeVisible(); // 빈 칸으로는 저장되지 않는다

  await panel.getByLabel("책 제목").fill("테스트용 책");
  await panel.getByLabel("저자").fill("테스트 저자");
  await panel.getByLabel("문장", { exact: true }).fill("자동 점검이 남긴 문장입니다.");
  await panel.getByRole("button", { name: "문장 저장하기" }).click();
  await expect(panel.getByText(/문장을 저장했어요/)).toBeVisible();

  await page.reload();
  const again = page.getByRole("region", { name: "창가 자리" });
  await again.getByRole("button", { name: "내 기록" }).click();
  await expect(again.getByText("자동 점검이 남긴 문장입니다.")).toBeVisible();
  let saved = await readStore<{ bookmarks: { title: string }[] }>(page, KEYS.journal);
  expect(saved?.bookmarks[0].title).toBe("테스트용 책");

  await again.getByRole("button", { name: /테스트용 책.*문장 지우기/ }).click();
  await again.getByRole("button", { name: "정말 지우기" }).click();
  saved = await readStore(page, KEYS.journal);
  expect(saved?.bookmarks).toHaveLength(0);
});
