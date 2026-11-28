import { expect, test } from "@playwright/test";
import { finishedRecord, KEYS, readStore, seed } from "./helpers";

/** 나의 서울路의 티켓 컬렉션, 서울路 건네기, 건네받은 링크의 화면. */

const invitation = (id: string, regionId: string, recordId: string) => ({ id, regionId, issuedAt: "2026-11-28T06:00:00.000Z", recordId, walk: "blocked", district: "중구" });
const HUAM_ONLY = { records: [{ ...finishedRecord("rec-1"), invitationId: "inv-1" }], invitations: [invitation("inv-1", "huam", "rec-1")] };
const BOTH = {
  records: [{ ...finishedRecord("rec-1"), invitationId: "inv-1" }, { ...finishedRecord("rec-2", "용산구"), invitationId: "inv-2" }],
  invitations: [invitation("inv-1", "huam", "rec-1"), invitation("inv-2", "namsan", "rec-2")],
};

test("나의 서울路에는 받은 티켓만 보이고, 입장하기로 그 지역의 매거진에 들어간다", async ({ page }) => {
  await seed(page, KEYS.journal, HUAM_ONLY);
  await page.goto("/?open=journey");
  await expect(page.locator(".ticket")).toHaveCount(1);
  await expect(page.locator(".ticket")).toContainText("후암동");
  // 한 지역만 열었을 때는 기획전으로 가는 문이 없다.
  await expect(page.locator(".journey-entry")).toHaveCount(0);
  await page.getByRole("button", { name: "후암동 입장하기" }).click();
  await expect(page.getByRole("heading", { name: "후암동" })).toBeVisible();
  await expect(page.getByRole("button", { name: /바위위/ })).toBeVisible();
});

test("두 지역의 티켓을 모두 가지면 나의 서울路에서 에디터 기획전에 들어갈 수 있다", async ({ page }) => {
  await seed(page, KEYS.journal, BOTH);
  await page.goto("/?open=journey");
  await expect(page.locator(".ticket")).toHaveCount(2);
  await page.getByRole("button", { name: "남산 아래의 낭만 기획전 입장하기" }).click();
  await expect(page.getByText("EDITOR'S JOURNEY 001")).toBeVisible();
  await expect(page.getByText("19:00")).toBeVisible();
  await expect(page.getByText("우리, 이렇게 하루를 보내볼까?")).toBeVisible();
});

test("서울路 건네기: 기기의 공유 창이 있으면 확정 문구와 미리보기 주소를 넘긴다", async ({ page }) => {
  await seed(page, KEYS.journal, HUAM_ONLY);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (data: ShareData) => {
        (window as unknown as { shared: ShareData }).shared = data;
        return Promise.resolve();
      },
    });
  });
  await page.goto("/?open=journey");
  await page.getByRole("button", { name: "서울路 건네기" }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared);
  expect(shared.title).toBe("우리, 후암동 갈래?");
  expect(shared.text).toBe("내가 발견한 서울의 한 조각을 너에게.");
  expect(shared.url).toMatch(/\/share\/huam$/);
});

test("서울路 건네기: 공유 창이 없으면 링크를 복사한다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed(page, KEYS.journal, BOTH);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { configurable: true, value: undefined }));
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: /EDITOR'S JOURNEY 001.*열림/ }).click();
  await page.getByRole("button", { name: "서울路 건네기" }).click();
  await expect(page.getByText("링크를 복사했습니다.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/share\/journey$/);
});

test("건네받은 링크는 미리보기만 보여 주고, 초대장이나 지역을 열어 주지 않는다 @all", async ({ page }) => {
  await page.goto("/share/huam");
  await expect(page.getByRole("heading", { name: "누군가 당신에게 서울을 건넸습니다." })).toBeVisible();
  await expect(page.getByText("우리, 후암동 갈래?")).toBeVisible();
  await expect(page.locator(".ticket")).toContainText("후암동");
  await expect(page.getByText("바위위")).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "우리, 후암동 갈래?");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/og\/namsan\.jpg/);

  await page.getByRole("link", { name: "서울路 알아보기" }).click();
  await expect(page.getByRole("heading", { name: "서울路", exact: true })).toBeVisible();
  // 링크를 열었다고 초대장이 생기거나 지역이 열리지 않는다.
  await expect(page.getByRole("button", { name: /후암동.*초대장이 있으면 이야기가 열립니다/ })).toBeVisible();
  const saved = await readStore<{ invitations?: unknown[] }>(page, KEYS.journal);
  expect(saved?.invitations ?? []).toHaveLength(0);
});

test("기획전을 건네받은 화면은 시간표의 제목만 보여 주고 장소는 싣지 않는다 @all", async ({ page }) => {
  await page.goto("/share/journey");
  await expect(page.getByRole("heading", { name: "누군가 당신에게 서울을 건넸습니다." })).toBeVisible();
  await expect(page.getByText("우리, 이렇게 하루를 보내볼까?")).toBeVisible();
  await expect(page.getByText("빵으로 시작하는 아침", { exact: true })).toBeVisible();
  await expect(page.getByText("바위위")).toHaveCount(0);
  await expect(page.getByText("꿈앤펀")).toHaveCount(0);
});
