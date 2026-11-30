import { expect, test } from "@playwright/test";
import { KEYS, openSpace, readStore, seed } from "./helpers";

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
  await page.getByRole("button", { name: "돌아가기" }).click();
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

test("정상의 망원경은 N서울타워의 공식 누리집으로만 잇고, 기획자의 야경 사진을 열지 않으며 남산탈출기로 가지 않는다(18차)", async ({ page }) => {
  await openSpace(page, "summit", "&spawn=beyond");
  await page.getByRole("button", { name: "서울 파노라마 바로보기" }).click();
  const pano = page.getByRole("dialog", { name: "서울 파노라마 바로보기" });
  await expect(pano).toBeVisible();
  // 18차 지시 6: 개인 촬영 사진(기획자의 야경)이나 다른 사진을 싣지 않는다.
  await expect(pano.locator("img")).toHaveCount(0);
  const link = pano.getByRole("link", { name: /N서울타워 전망대 안내 열기/ });
  await expect(link).toHaveAttribute("href", "https://www.nseoultower.co.kr/visit/observatory.asp");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(pano).toContainText("실시간 영상도 아니에요.");
  await expect(page.getByRole("heading", { name: "당신은 남산을 얼마나 알고 계신가요?" })).toHaveCount(0);
  await pano.getByRole("button", { name: "돌아가기" }).click();
  await expect(pano).toHaveCount(0);
  await expect(page.locator(".hud-place-name")).toHaveText("남산 전망대");
});

test("야경 창은 실제 사진의 출처만 밝히고, 동작하지 않는 안내와 버튼은 두지 않는다", async ({ page }) => {
  const photo = page.waitForResponse((r) => r.url().includes("/photos/summit-night.webp"));
  await openSpace(page, "summit", "&spawn=view");
  expect((await photo).status()).toBe(200);
  await page.getByRole("button", { name: "야경 바라보기" }).click();
  const panel = page.getByRole("region", { name: "서울의 밤" });
  await expect(panel.getByText("서울의 밤에 머물다.")).toBeVisible();
  await expect(panel.getByText("사진: 서울로 로컬 에디터", { exact: false })).toBeVisible();
  // 지금, 서울: 승인된 공식 링크가 아직 없으므로 아무것도 보여 주지 않는다(동작하지 않는 버튼과 내부 사정 안내를 두지 않는다).
  await expect(panel.getByText("지금, 서울", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /오늘의 서울 바라보기/ })).toHaveCount(0);
  await expect(panel.getByText(/확인하고 있어요/)).toHaveCount(0);
  // 창에는 문구와 출처, 화면 UI 숨기기만 있다.
  await expect(panel.getByRole("button")).toHaveText(["접기", "화면 UI 숨기기"]);
  await page.getByRole("button", { name: "돌아가기" }).click();
  await expect(panel).toBeHidden();
  await expect(page.locator(".hud-place-name")).toHaveText("남산 전망대");
});

test("난간의 공개 자물쇠는 서버의 승인된 목록만 따르고, 목록에서 빠지면 함께 사라진다", async ({ page }) => {
  test.skip(!process.env.E2E_SERVER, "운영 서버에 시험 데이터를 만들지 않는다(18차 10절). 격리된 시험용 서버에 붙은 앱에서만 E2E_SERVER=1 로 돌린다");
  // 서버 응답을 바꿔 끼운다(실제 서버에는 아무것도 보내지 않는다). 함께 걷기는 꺼서 실제 서버에 접속하지 않게 한다.
  const lock = (id: string, lockColor: string) => ({
    id, kind: "lock", nickname: "점검 여행자", body: `점검용 자물쇠 ${id}`, category: null, visitedOn: null, area: null, bookTitle: null, bookAuthor: null, quote: null,
    lockColor, createdOn: "2026-11-28", expiresOn: null, photoUrl: null, thumbUrl: null, audioUrl: null, audioSeconds: null, mine: false,
  });
  let posts = [lock("b", "#5B9BE0"), lock("a", "#E8604F")];
  await page.route("**/api/travel/posts?kind=*", (route) => route.fulfill({ json: { posts: new URL(route.request().url()).searchParams.get("kind") === "lock" ? posts : [] } }));
  await seed(page, KEYS.profile, { nickname: "점검이", together: false });
  await openSpace(page, "summit", "&spawn=locks&server=on");
  await page.getByRole("button", { name: "사랑의 자물쇠 남기러 가기" }).click();

  await page.getByRole("button", { name: "함께 남긴 마음 2" }).click();
  const rows = page.locator(".summit-pick");
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: "점검용 자물쇠 a" }).click();
  await expect(rows.filter({ hasText: "점검용 자물쇠 a" })).toHaveAttribute("aria-pressed", "true");
  // 개인 자물쇠(이 기기의 기록)와 섞이지 않는다.
  expect((await readStore<{ locks?: unknown[] }>(page, KEYS.journal))?.locks ?? []).toHaveLength(0);

  // 관리자가 공개를 멈추거나 지운 것은 다음에 목록을 읽을 때 난간에서도 빠진다(공개 목록 화면을 닫을 때 다시 읽는다).
  posts = [lock("b", "#5B9BE0")];
  await page.getByRole("button", { name: "마음 건네기, 모두 보기" }).click();
  await page.getByRole("button", { name: "돌아가기" }).click();
  await expect(page.getByRole("button", { name: "함께 남긴 마음 1" })).toBeVisible();
  await expect(page.locator(".summit-pick")).toHaveCount(1);
  await expect(page.getByText("점검용 자물쇠 a")).toHaveCount(0);
});
