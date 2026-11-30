import { expect, test, type Page } from "@playwright/test";
import { KEYS, openSpace, seed, stampedJournal } from "./helpers";

/**
 * 12차 정정본 v3의 11-6: 더보기, 나의 여행자, 야경 감상(C44의 복원 항목).
 * 여기서는 동작(열고 닫아도 자리가 그대로인지, 돌아가기가 어디로 데려가는지, 무엇이 보이는지)만 본다.
 * 배치와 겹침은 자동 점검으로 판정하지 않고 캡처를 눈으로 본다(docs/APPROVED_UI_RECONSTRUCTION.md).
 */

type Spot = { x: number; z: number; heading: number; cameraYaw: number };

/** 여행자가 지금 서 있는 자리(점검용 값). */
async function spot(page: Page): Promise<Spot> {
  return page.evaluate(() => {
    const live = (window as unknown as { __live: { playerX: number; playerZ: number; heading: number; cameraYaw: number } }).__live;
    return { x: live.playerX, z: live.playerZ, heading: live.heading, cameraYaw: live.cameraYaw };
  });
}

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

test("더보기는 걷던 공간 위에 열리고, 바깥을 누르거나 닫기를 눌러 닫아도 자리가 그대로다 @all", async ({ page }) => {
  await openSpace(page, "dullegil", "&squirrel=home");
  const before = await spot(page);
  const bar = page.getByRole("navigation", { name: "공통 메뉴" });

  await bar.getByRole("button", { name: "더보기", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "더보기" });
  await expect(menu).toBeVisible();
  // 주소가 바뀌지 않는다(다른 화면으로 넘어가지 않는다).
  expect(new URL(page.url()).pathname).toBe("/");

  // 들어가는 항목의 이름, 순서, 설명. 18차 후속(18h 20): 공동 콘텐츠가 열린 환경에서는 "나의 여행 사진첩"이 하나 더 붙는다.
  const items = menu.locator(".more-item");
  await expect(items).toHaveCount((await menu.locator(".more-name", { hasText: /^나의 여행 사진첩$/ }).count()) === 1 ? 4 : 3);
  await expect(items.nth(0)).toContainText("나의 여행자");
  await expect(items.nth(0)).toContainText("옷과 하트 색, 머리 장식");
  await expect(items.nth(1)).toContainText("나의 여정");
  await expect(items.nth(1)).toContainText("모은 스탬프와 남긴 기록");
  // 18차 후속(18h 1): 서울로로 들어가는 문의 이름은 "남산 너머", 설명은 "더 넓은 서울 이야기"다(15차의 "서울로"·"남산 너머의 서울 이야기"에서 바뀜).
  // 문 하나가 더 붙어도 흔들리지 않게 순서가 아니라 이름으로 찾는다.
  const beyond = items.filter({ has: page.locator(".more-name", { hasText: /^남산 너머$/ }) });
  await expect(beyond).toHaveCount(1);
  await expect(beyond.locator(".more-note")).toHaveText("더 넓은 서울 이야기");
  await expect(menu.locator(".more-list .more-name", { hasText: /^서울로$/ })).toHaveCount(0);
  // 지역 목록은 메뉴 안에 펼치지 않는다(들어가는 문은 셋뿐이다. "후암동"은 선넘어선 이야기의 원고에만 나온다).
  await expect(menu.locator(".more-list")).not.toContainText("후암동");
  // 접어 둔 세 영역.
  const folds = menu.locator("details.more-fold > summary");
  await expect(folds).toHaveText(["함께 여행하는 사람들", "환경 설정", "선넘어선 이야기"]);

  // 바깥(어두운 바탕)을 눌러 닫는다.
  await page.locator(".scrim").click({ position: { x: 6, y: 6 } });
  await expect(menu).toBeHidden();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  expect(apart(before, await spot(page))).toBeLessThan(0.05);

  // 닫기 버튼으로도 닫는다.
  await bar.getByRole("button", { name: "더보기", exact: true }).click();
  await menu.getByRole("button", { name: "닫기" }).click();
  await expect(menu).toBeHidden();
  expect(apart(before, await spot(page))).toBeLessThan(0.05);
});

test("더보기의 환경 설정에는 소리, 걷는 법, 글로 둘러보기, 화면 UI 숨기기가 있고, 함께 걷기는 켜고 끌 수 있다", async ({ page }) => {
  await openSpace(page, "library", "&squirrel=home");
  await page.getByRole("navigation", { name: "공통 메뉴" }).getByRole("button", { name: "더보기", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "더보기" });

  await menu.getByText("환경 설정", { exact: true }).click();
  await expect(menu.getByRole("heading", { name: "소리" })).toBeVisible();
  await expect(menu.getByRole("heading", { name: "걷는 법" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "글로 둘러보기" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "화면 UI 숨기기" })).toBeVisible();
  // 만든 소리를 현장음이라고 하지 않는다.
  await expect(menu).toContainText("실제 남산에서 녹음한 소리가 아닙니다.");

  await menu.getByText("함께 여행하는 사람들", { exact: true }).click();
  // 자동 점검은 서버에 닿지 않으므로 접속자 수를 지어내지 않고, 연결되어 있지 않다고 말한다.
  await expect(menu).toContainText("꾸며 낸 숫자는 보여 드리지 않습니다.");
  const toggle = menu.getByRole("button", { name: "혼자 걷기" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(menu.getByRole("button", { name: "함께 걷기" })).toHaveAttribute("aria-pressed", "false");

  // 14차: "산넘어산 이야기"는 "선넘어선 이야기"가 되었고, 기획자가 준 원고만 싣는다.
  await menu.getByText("선넘어선 이야기", { exact: true }).click();
  for (const line of ["일상에서 발견한 이야기를 콘텐츠로 만드는 창작집단", "기획자 이필의 시선이 담겨 있습니다.", "제가 사랑하는 남산이 모두에게 조금 더 가까워지면 좋겠습니다."]) {
    await expect(menu).toContainText(line);
  }
});

test("남산 너머의 서울과 나의 서울로는 창으로 뜨고, 닫으면 걷던 자리로 돌아온다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, { ...stampedJournal("huam"), escapeSeen: true });
  await openSpace(page, "summit", "&squirrel=home");
  const before = await spot(page);
  const bar = page.getByRole("navigation", { name: "공통 메뉴" });

  await bar.getByRole("button", { name: "더보기", exact: true }).click();
  // 18차 후속: "남산 너머"를 누르면 예전처럼 서울로의 지역 고르기가 열린다(안의 이름은 그대로 서울로).
  await page.getByRole("dialog", { name: "더보기" }).getByRole("button", { name: /^남산 너머/ }).click();
  await expect(page.getByRole("heading", { name: "서울로", exact: true })).toBeVisible();
  // 지역은 더보기가 아니라 따로 뜨는 창에서 고른다.
  await expect(page.getByText("어느 동네가 궁금한가요?")).toBeVisible();
  await page.getByRole("button", { name: "남산으로 돌아가기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산 전망대");
  expect(apart(before, await spot(page))).toBeLessThan(0.05);

  await bar.getByRole("button", { name: "더보기", exact: true }).click();
  await page.getByRole("dialog", { name: "더보기" }).locator(".more-item").nth(1).click();
  await expect(page.getByRole("heading", { name: "나의 스탬프북" })).toBeVisible();
  await page.getByRole("button", { name: "돌아가기" }).first().click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산 전망대");
  expect(apart(before, await spot(page))).toBeLessThan(0.05);
});

test("나의 여행자: 열린 것만 고를 수 있고, 없음을 고를 수 있으며, 닫으면 걷던 자리로 돌아온다", async ({ page }) => {
  await seed(page, KEYS.journal, { ...stampedJournal("huam"), escapeSeen: true });
  await openSpace(page, "dullegil", "&squirrel=home");
  const before = await spot(page);
  await page.getByRole("navigation", { name: "공통 메뉴" }).getByRole("button", { name: "더보기", exact: true }).click();
  await page.getByRole("dialog", { name: "더보기" }).locator(".more-item").nth(0).click();

  await expect(page.getByRole("heading", { name: "내 여행자 꾸미기" })).toBeVisible();
  await expect(page.getByText("스탬프를 모을수록 옷과 장식이 하나씩 열려요!")).toBeVisible();
  // 후암동 스탬프만 있다: 화이트와 스카이 블루, 바게트만 보인다.
  const outfits = page.getByRole("radiogroup", { name: "티셔츠 색" });
  await expect(outfits.getByRole("radio")).toHaveCount(2);
  await expect(outfits).toContainText("스카이 블루");
  await expect(outfits).not.toContainText("라벤더");
  const hats = page.getByRole("radiogroup", { name: "머리 장식" });
  await expect(hats.getByRole("radio", { name: /없음/ })).toBeVisible();
  await expect(hats).toContainText("바게트");
  await expect(hats).not.toContainText("남산 왕돈까스");
  // 돌려 보기, 걸어 보기, 하트 색의 처음 색으로 되돌리기.
  await expect(page.getByLabel("앞뒤 살펴보기")).toBeVisible();
  await expect(page.getByRole("button", { name: "걸어 보기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "기본 색으로 되돌리기" })).toBeVisible();

  await outfits.getByRole("radio", { name: /스카이 블루/ }).click();
  await hats.getByRole("radio", { name: /바게트/ }).click();
  await page.getByRole("button", { name: "돌아가기" }).first().click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  expect(apart(before, await spot(page))).toBeLessThan(0.05);
  // 고른 것은 이 기기에 저장되어 걷는 여행자에게 입혀진다(3D의 모습은 캡처로 확인한다).
  const profile = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}"), KEYS.profile);
  expect(profile.outfit).toBe("sky");
  expect(profile.hat).toBe("baguette");
});

test("야경 감상: 아래 메뉴로 멀리서 열었다면 돌아가기를 누를 때 누르기 전의 자리로 돌아간다 @all", async ({ page }) => {
  await openSpace(page, "summit", "&squirrel=home");
  const before = await spot(page);
  await page.getByRole("navigation", { name: "행동 메뉴" }).getByRole("button", { name: "야경 감상", exact: true }).click();
  await expect(page.getByText("서울의 밤에 머물다.")).toBeVisible();
  await page.waitForTimeout(800);
  // 난간 앞으로 옮겨 가 있다.
  expect(apart(before, await spot(page))).toBeGreaterThan(3);
  // 창에는 문구 한 줄, 사진의 출처와 실시간이 아니라는 안내, 화면 UI 숨기기, 돌아가기만 있다.
  await expect(page.getByText("사진: 서울로 로컬 에디터. 지금 이 순간의 서울을 비추는 화면은 아니에요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "화면 UI 숨기기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 걷기" })).toHaveCount(0);
  // 자물쇠를 적는 칸은 야경 창에 없다(따로 있는 활동이다).
  await expect(page.getByLabel("이름이나 별칭")).toHaveCount(0);

  await page.getByRole("button", { name: "돌아가기" }).click();
  await page.waitForTimeout(800);
  await expect(page.locator(".hud-place-name")).toHaveText("남산 전망대");
  const after = await spot(page);
  expect(apart(before, after)).toBeLessThan(0.3);
  expect(Math.abs(after.heading - before.heading)).toBeLessThan(0.05);
  // 카메라도 누르기 전에 보던 방향이다(한 바퀴 차이는 같은 방향으로 친다).
  const turn = Math.abs(Math.atan2(Math.sin(after.cameraYaw - before.cameraYaw), Math.cos(after.cameraYaw - before.cameraYaw)));
  expect(turn).toBeLessThan(0.08);
});

test("야경 감상: 난간까지 걸어와서 시작했다면 돌아가기를 눌러도 그 자리에 선다(출발 지점으로 보내지 않는다)", async ({ page }) => {
  await openSpace(page, "summit", "&spawn=view&squirrel=home");
  const before = await spot(page);
  await page.getByRole("button", { name: "야경 바라보기" }).click();
  await expect(page.getByText("서울의 밤에 머물다.")).toBeVisible();
  await page.getByRole("button", { name: "돌아가기" }).click();
  await page.waitForTimeout(800);
  // 야경을 보던 난간 앞 그대로다(시작하려고 다가선 거리 안).
  expect(apart(before, await spot(page))).toBeLessThan(2.5);
});
