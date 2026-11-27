import { expect, test } from "@playwright/test";
import { KEYS, openSpace, readStore } from "./helpers";

/** 남산 정상(남기다): 야경, 사랑의 자물쇠, 남산 너머의 발견. */

test("정상에서 야경을 바라보고, 화면 UI를 숨겼다가 되돌린다", async ({ page }) => {
  await openSpace(page, "summit", "&spawn=view");
  await expect(page.locator(".hud-place-name")).toHaveText("남산 전망대");
  await page.getByRole("button", { name: "야경 바라보기" }).click();
  const panel = page.getByRole("region", { name: "서울의 밤" });
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "화면 UI 숨기기" }).click();
  await expect(panel).toBeHidden();
  await page.getByRole("button", { name: "화면 UI 다시 보기" }).click();
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "다시 걷기" }).click();
  await expect(panel).toBeHidden();
});

test("자물쇠를 남기면 다시 열어도 남아 있고, 지울 수 있다", async ({ page }) => {
  await page.goto("/?view=text");
  await page.getByRole("button", { name: "자물쇠 남기기", exact: true }).click();
  await expect(page.getByText("이름이나 별칭을 하나 이상 적어 주세요.")).toBeVisible();

  await page.getByText("파랑", { exact: true }).click({ force: true });
  await page.getByLabel("이름이나 별칭").fill("점검이");
  await page.getByLabel("남기고 싶은 말 (선택)").fill("자동 점검이 남긴 자물쇠");
  await page.getByRole("button", { name: "자물쇠 남기기", exact: true }).click();
  await expect(page.getByText("자물쇠를 남겼어요. 아래 목록에서 다시 볼 수 있습니다.")).toBeVisible();
  let saved = await readStore<{ locks: { nameA: string; message: string }[] }>(page, KEYS.journal);
  expect(saved?.locks).toHaveLength(1);
  expect(saved?.locks[0]).toMatchObject({ nameA: "점검이", message: "자동 점검이 남긴 자물쇠" });

  await page.reload();
  await expect(page.locator(".summit-lock")).toHaveCount(1);
  await page.getByRole("button", { name: "점검이 자물쇠 지우기" }).click();
  await page.getByRole("button", { name: "네, 지울게요" }).click();
  await expect(page.locator(".summit-lock")).toHaveCount(0);
  saved = await readStore(page, KEYS.journal);
  expect(saved?.locks).toHaveLength(0);
});

test("정상에서 남긴 자물쇠가 3D 화면의 목록에도 보인다", async ({ page }) => {
  await openSpace(page, "summit", "&spawn=locks");
  await page.getByRole("button", { name: "사랑의 자물쇠 남기러 가기" }).click();
  const panel = page.getByRole("region", { name: "사랑의 자물쇠" });
  await panel.getByLabel("이름이나 별칭").fill("하나");
  await panel.getByRole("button", { name: "자물쇠 남기기", exact: true }).click();
  await expect(page.getByText("자물쇠를 남겼어요. 하트 안에서 찾아보세요.")).toBeVisible();
  await expect(panel.locator(".summit-lock")).toHaveCount(1);
});

test("정상의 망원경에서 남산 너머를 바라보면 남산탈출기가 시작된다", async ({ page }) => {
  await openSpace(page, "summit", "&spawn=beyond");
  await page.getByRole("button", { name: "남산 너머의 서울 바라보기" }).click();
  await expect(page.getByText("누군가에게 남산은")).toBeVisible();
  await expect(page.getByRole("button", { name: "건너뛰기" })).toBeVisible();
});
