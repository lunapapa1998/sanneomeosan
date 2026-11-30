import { expect, test, type Browser, type Page } from "@playwright/test";
import { assertTestApp, serverTestsOnly, trackTraveler } from "./server-helpers";

/**
 * 18차 후속(prompts/18h_followup_integration.md PART 7~9): 순간 담기 → 나의 여행 사진첩 → 사진 우체통 앞에서 엽서 쓰기 → 우체통에 넣기
 * → 다른 여행자에게 공개 → 공개 취소 → 사진 삭제를 실제 서버(이 컴퓨터 안의 시험용 Supabase)로 한 번에 점검한다.
 * 시험용 환경 파일(E2E_SERVER_ENV)을 지정했을 때만 돈다. 끝나면(실패해도) 만든 계정·사진·파일을 모두 지운다.
 * CAPTURE_DIR 를 주면 흐름의 화면을 그 폴더에 찍는다(기록용).
 */
serverTestsOnly();
test.describe.configure({ mode: "serial" });

const shotDir = process.env.CAPTURE_DIR;
/** CAPTURE_PHONE=1 이면 휴대전화 크기(390×844, 터치)로 같은 흐름을 돈다. */
const asPhone = process.env.CAPTURE_PHONE === "1";
async function capture(page: Page, name: string) {
  if (shotDir) await page.screenshot({ path: `${shotDir}/${name}.png` });
}

async function traveler(browser: Browser, query: string, name: string, phone = asPhone): Promise<Page> {
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  await context.addInitScript((nickname) => {
    const key = "sanneomeosan:v1:profile";
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, JSON.stringify({ nickname, visits: 1 }));
  }, name);
  const page = await context.newPage();
  await page.goto(`/?quality=low&server=on&squirrel=home&${query}`);
  await assertTestApp(page);
  return page;
}

test("사진첩과 우체통: 찍어서 보관하고, 우체통 앞에서 엽서로 넣으면 다른 여행자에게 보이며, 공개 취소와 삭제가 된다", async ({ browser }) => {
  test.setTimeout(240_000);
  // 1. 둘레길에서 순간 담기로 찍어 사진첩에 보관한다.
  const a = await traveler(browser, "space=dullegil", "점검여행자");
  await trackTraveler(a);
  await a.getByRole("button", { name: "순간 담기" }).click();
  const dialog = a.getByRole("dialog", { name: "순간 담기" });
  await dialog.getByRole("button", { name: "여행자와 함께" }).click();
  await a.getByRole("region", { name: "순간 담기 촬영" }).getByRole("button", { name: "촬영하기" }).click();
  await expect(dialog.getByRole("img", { name: "남산둘레길에서 담은 풍경" })).toBeVisible();
  // 우체통에 바로 넣는 버튼은 없다(우체통 앞에서만).
  await expect(dialog.getByRole("button", { name: /우체통/ })).toHaveCount(0);
  await capture(a, "album-1-result");
  await dialog.getByRole("button", { name: "나의 여행 사진첩에 보관하기" }).click();
  await expect(dialog.getByText("나의 여행 사진첩에 보관했어요. (1/10)")).toBeVisible({ timeout: 20_000 });
  await capture(a, "album-2-kept");

  // 2. 더보기 → 나의 여행 사진첩에서 본다(나만 본다).
  await dialog.getByRole("button", { name: "사진첩 보기" }).click();
  await expect(a.getByRole("heading", { name: "나의 여행 사진첩" })).toBeVisible();
  await expect(a.getByText("1/10장")).toBeVisible();
  await capture(a, "album-3-album");
  await a.getByRole("button", { name: "돌아가기" }).click();

  // 3. 케이블카 산 위 승강장의 우체통 앞으로 가서 엽서를 쓴다.
  await a.goto("/?quality=low&server=on&squirrel=home&space=cablecar&spawn=postbox");
  await assertTestApp(a);
  await expect(a.locator(".action-button", { hasText: "사진 우체통 열어 보기" })).toBeVisible({ timeout: 30_000 });
  await a.keyboard.press("KeyE");
  await expect(a.getByRole("heading", { name: "요즘, 남산은" })).toBeVisible();
  await a.getByRole("button", { name: "나의 남산 건네기" }).click();
  const pick = a.getByRole("radiogroup", { name: "사진첩의 사진" }).getByRole("radio");
  await expect(pick).toHaveCount(1);
  await pick.first().click();
  await capture(a, "album-4-pick");
  await a.getByRole("button", { name: "이 사진으로 엽서 쓰기" }).click();
  await a.getByRole("button", { name: "나 왔다 감!" }).click();
  await expect(a.getByLabel(/짧은 메시지/)).toHaveValue("나 왔다 감!");
  await a.getByRole("button", { name: "엽서 미리보기" }).click();
  const preview = a.getByLabel("엽서 미리보기");
  await expect(preview).toContainText("나 왔다 감!");
  await expect(preview).toContainText("점검여행자");
  await expect(preview).toContainText("남산둘레길");
  await capture(a, "album-5-preview");
  await a.getByRole("button", { name: "우체통에 넣기" }).click();
  // 창이 닫히고 여행자가 엽서를 넣는 장면 뒤에, 등록 안내와 함께 우체통의 전시가 다시 열린다.
  await expect(a.getByRole("heading", { name: "요즘, 남산은" })).toBeHidden({ timeout: 5_000 });
  await expect(a.getByText("엽서가 우체통에 들어갔어요. 이제 다른 여행자들도 볼 수 있어요.")).toBeVisible({ timeout: 10_000 });
  await expect(a.locator(".shared-card.is-postcard")).toHaveCount(1);
  await capture(a, "album-6-posted");

  // 4. 다른 여행자에게 바로 보인다(사전 승인 없음).
  const b = await traveler(browser, "view=text&open=shared:postcard", "다른여행자");
  await expect(b.locator(".shared-card.is-postcard").filter({ hasText: "나 왔다 감!" })).toHaveCount(1, { timeout: 20_000 });
  await expect(b.getByRole("button", { name: "신고하기" })).toHaveCount(1);
  await b.close();

  // 5. 공개 취소: 전시에서 내려가고 사진은 사진첩에 남는다.
  await a.locator(".shared-card.is-postcard").getByRole("button", { name: "공개 취소" }).click();
  await a.getByRole("group", { name: "공개를 취소할까요?" }).getByRole("button", { name: "공개 취소" }).click();
  await expect(a.locator(".shared-card.is-postcard")).toHaveCount(0);
  await a.getByRole("button", { name: "돌아가기" }).click();
  await a.getByRole("button", { name: "더보기" }).click();
  await a.getByRole("button", { name: /나의 여행 사진첩/ }).click();
  await expect(a.getByText("1/10장")).toBeVisible();

  // 6. 사진을 지우면 사진첩이 빈다.
  await a.locator(".album-pick").first().click();
  await a.getByRole("button", { name: "삭제하기" }).click();
  await a.getByRole("group", { name: "사진을 삭제할까요?" }).getByRole("button", { name: "삭제" }).click();
  await expect(a.getByText("0/10장")).toBeVisible();
  await a.close();
});
