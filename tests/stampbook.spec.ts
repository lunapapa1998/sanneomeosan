import { expect, test } from "@playwright/test";
import { KEYS, readStore, seed, stampedJournal } from "./helpers";

/** 나의 서울로의 스탬프북과 스탬프 티켓. 티켓은 간직하는 것이고, 보내거나 받는 기능은 없다. */

test("나의 서울로에는 스탬프북이 먼저 나오고, 받은 스탬프만 티켓이 된다", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("huam"));
  await page.goto("/?open=journey");
  await expect(page.getByRole("heading", { name: "나의 스탬프북" })).toBeVisible();
  await expect(page.getByText("2곳 가운데 1곳의 스탬프를 모았습니다.")).toBeVisible();
  // 스탬프북에는 발행된 지역마다 자리가 하나씩 있다.
  await expect(page.locator(".stamp-slot")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "후암동 스탬프 받음, 매거진 열기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "남산 스탬프 아직 없음, 미션 보기" })).toBeVisible();
  // 티켓은 받은 것만.
  await expect(page.locator(".ticket")).toHaveCount(1);
  const ticket = page.getByRole("article", { name: "후암동 스탬프 티켓" });
  await expect(ticket).toContainText("서울로");
  await expect(ticket).toContainText("VOL.01");
  await expect(ticket).toContainText("2026.11.28");
  await expect(ticket).toContainText("끊어진 길");
  await expect(ticket).toContainText("해당 지역의 이야기를 만나기 위해 나의 일상에서 발견하고 실천했다는 기록.");
  // 한 지역만 모았을 때는 기획전으로 가는 문이 없다.
  await expect(page.locator(".journey-entry")).toHaveCount(0);

  await page.getByRole("button", { name: "후암동 스탬프 받음, 매거진 열기" }).click();
  await expect(page.getByRole("heading", { name: "후암동" })).toBeVisible();
  await expect(page.getByText(/후암동 스탬프를 받았어요/)).toBeVisible();
});

test("빈 스탬프 자리를 누르면 그 지역의 소개와 미션으로 간다", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("huam"));
  await page.goto("/?open=journey");
  await page.getByRole("button", { name: "남산 스탬프 아직 없음, 미션 보기" }).click();
  await expect(page.getByRole("heading", { name: "남산", exact: true })).toBeVisible();
  await expect(page.getByText("남산의 이야기를 만나는 미션")).toBeVisible();
});

test("두 지역의 스탬프를 모두 모으면 나의 서울로에서 에디터 기획전에 들어갈 수 있다", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("huam", "namsan"));
  await page.goto("/?open=journey");
  await expect(page.locator(".ticket")).toHaveCount(2);
  await page.getByRole("button", { name: "남산 아래의 낭만 기획전 입장하기" }).click();
  await expect(page.getByText("EDITOR'S JOURNEY 001")).toBeVisible();
  await expect(page.getByText("19:00")).toBeVisible();
  await expect(page.getByText("우리, 이렇게 하루를 보내볼까?")).toBeVisible();
});

test("티켓을 보내거나 받는 기능이 없다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, stampedJournal("huam", "namsan"));
  for (const url of ["/?open=journey", "/?open=seoullo:region:huam", "/?open=seoullo:place:bawiwi", "/?open=seoullo:exhibition:romance-under-namsan"]) {
    await page.goto(url);
    await expect(page.locator(".page-inner")).toBeVisible();
    await expect(page.getByRole("button", { name: /건네기|보내기|선물|공유/ }), url).toHaveCount(0);
    await expect(page.getByText(/받은 티켓|티켓함/), url).toHaveCount(0);
  }
});

test("예전에 건네진 링크는 누구나 보는 지역 미리보기로 이어지고, 아무것도 열어 주지 않는다 @all", async ({ page }) => {
  await page.goto("/share/huam");
  await expect(page).toHaveURL(/open=seoullo(:|%3A)region(:|%3A)huam/);
  await expect(page.getByRole("heading", { name: "후암동" })).toBeVisible();
  await expect(page.getByText("후암동의 이야기를 만나는 미션")).toBeVisible();
  const saved = await readStore<{ stamps?: unknown[] }>(page, KEYS.journal);
  expect(saved?.stamps ?? []).toHaveLength(0);

  await page.goto("/share/journey");
  await expect(page.getByText("EDITOR'S JOURNEY 001")).toBeVisible();
  await expect(page.getByText(/스탬프를 모두 받으면 자동으로 열립니다/)).toBeVisible();
});
