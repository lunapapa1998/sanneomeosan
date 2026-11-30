import { expect, test, type Page } from "@playwright/test";

/**
 * 핵심 흐름 점검: 입장 → 걷기 → 상호작용 → 대체 경로.
 * 점검 항목과 결과는 docs/QA.md 에 정리한다.
 */

const PROFILE_KEY = "sanneomeosan:v1:profile";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

/** 첫 화면에서 기본으로 골라져 있는 남산둘레길로 떠난다. */
async function enter(page: Page, query = "") {
  await page.goto(`/?quality=low${query}`);
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  // 입장 직후 카메라가 캐릭터 뒤로 자리 잡을 시간을 준다.
  await page.waitForTimeout(2200);
}

async function walk(page: Page, ms: number) {
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(ms);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(300);
}

test("입장 화면에서 가입 없이 남산둘레길로 들어간다 @all", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?quality=low");
  await expect(page.getByRole("heading", { name: "일상 너머, 당신만의 남산으로." })).toBeVisible();
  await expect(page.getByText("오늘은 어디에 머물까요?")).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  // 네 공간은 조건 없이 고를 수 있고, 남산둘레길이 처음부터 골라져 있다. 옷 고르기는 없다.
  await expect(page.getByRole("radio", { name: /남산둘레길/ })).toBeChecked();
  for (const name of ["남산도서관", "남산 전망대", "남산케이블카"]) await expect(page.getByRole("radio", { name: new RegExp(name) })).toBeEnabled();
  await expect(page.getByText("티셔츠")).toHaveCount(0);
  // 이름은 자동으로 지어져 있다.
  await expect(page.getByLabel("여행자 이름")).not.toHaveValue("");
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  await expect(page.getByText("오늘은 어디에 머물까요?")).toBeHidden();
  expect(errors).toEqual([]);
});

test("키보드로 걸으면 조작 안내가 사라진다", async ({ page }) => {
  await enter(page);
  await expect(page.getByText("W A S D 또는 방향키로 걷고")).toBeVisible();
  await walk(page, 800);
  await expect(page.getByText("W A S D 또는 방향키로 걷고")).toBeHidden();
});

test("한글 입력 상태와 무관하게 자판 위치로 걷는다(방향키)", async ({ page }) => {
  await enter(page);
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(700);
  await page.keyboard.up("ArrowUp");
  await expect(page.getByText("W A S D 또는 방향키로 걷고")).toBeHidden();
});

test("안내판에 다가가 읽고, Esc로 덮는다", async ({ page }) => {
  await enter(page);
  await walk(page, 1500);
  await expect(page.getByRole("button", { name: "안내판 읽기" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const sheet = page.getByRole("dialog", { name: "남산둘레길" });
  await expect(sheet).toBeVisible();
  // 14차에 확정한 원고(문장과 문단 그대로).
  await expect(sheet).toContainText("숲을 크게 한 바퀴 도는 길입니다.");
  await expect(sheet).toContainText("앞서갈 필요도, 뒤처질 걱정도, 누군가와 경쟁할 이유도 없습니다.");
  await expect(sheet).toContainText("온전히 당신만의 속도로 이 길을 걸어보세요.");
  await expect(sheet).toContainText("※ 길 바깥쪽 울타리 너머는 비탈입니다. 울타리 안쪽으로 걸어 주세요.");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("벤치에 앉았다가 일어난다", async ({ page }) => {
  await enter(page, "&spawn=view");
  await walk(page, 2700);
  await expect(page.getByRole("button", { name: "벤치에 앉기" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.getByRole("button", { name: "일어나기" })).toBeVisible();
  await expect(page.getByText("안개 너머로 서울이 내려다보여요.")).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.getByRole("button", { name: "벤치에 앉기" })).toBeVisible();
});

test("돌탑에 올린 돌은 기기에 저장되어 다시 열어도 남는다", async ({ page }) => {
  await enter(page, "&spawn=cairn");
  // 다가가서 누르는 버튼(E)은 그대로다. 돌탑 곁에서는 돌탑 창에도 같은 버튼이 있다.
  const add = page.locator(".action-button", { hasText: "돌 하나 올리기" });
  await expect(add).toBeVisible();
  await add.click();
  await expect(page.getByRole("region", { name: "나의 돌탑" })).toContainText("마음을 담은 돌 1개");
  // 15차: 돌을 올릴 때마다 가운데에 알림을 띄우지 않는다.
  await expect(page.locator(".toast")).toHaveCount(0);
  const saved = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}"), PROFILE_KEY);
  expect(saved.cairnStones).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await page.waitForTimeout(1500);
  await page.locator(".action-button", { hasText: "돌 하나 올리기" }).click();
  await expect(page.getByRole("region", { name: "나의 돌탑" })).toContainText("마음을 담은 돌 2개");
});


test("이름을 고치면 저장되고, 처음에는 화이트 티셔츠만 입는다", async ({ page }) => {
  await page.goto("/?quality=low");
  await page.getByLabel("여행자 이름").fill("산책자");
  await page.getByRole("button", { name: "남산으로 떠나기" }).click();
  await expect(page.locator(".hud-place-name")).toHaveText("남산둘레길");
  const saved = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}"), PROFILE_KEY);
  expect(saved.nickname).toBe("산책자");
  expect(saved.outfit).toBe("white");
  expect(saved.hat ?? null).toBeNull();
});

test("3D를 쓸 수 없으면 안내 화면이 뜨고 글로 둘러볼 수 있다 @all", async ({ page }) => {
  await page.goto("/?webgl=off");
  await expect(page.getByRole("heading", { name: "이 브라우저에서는 3D 남산을 그릴 수 없습니다" })).toBeVisible();
  await page.getByRole("button", { name: "글로 둘러보기" }).click();
  await expect(page.getByRole("heading", { name: "온라인 남산, 글로 걷기" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /남산둘레길/ })).toBeVisible();
});

test("더보기에서 조작법을 보고, 소리를 끌 수 있다", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", { name: "더보기" }).click();
  const more = page.getByRole("dialog", { name: "더보기" });
  await expect(more).toBeVisible();
  // 18차 후속(지시 1): 더보기의 "서울로" 항목 이름은 "남산 너머"(설명 "더 넓은 서울 이야기")다.
  for (const name of ["나의 여행자", "나의 여정", "남산 너머"]) await expect(more.getByRole("button", { name: new RegExp(name) })).toBeVisible();
  // 지역 목록을 더보기 안에 길게 펼치지 않는다(들어가는 문은 셋뿐이다. "후암동"은 선넘어선 이야기의 원고에만 나온다).
  await expect(more.locator(".more-list")).not.toContainText("후암동");
  // 18차 후속(지시 20): 공동 콘텐츠가 열린 환경에서는 "나의 여행 사진첩"이 하나 더 붙는다(approved-ui.spec 과 같은 셈).
  await expect(more.locator(".more-item")).toHaveCount((await more.locator(".more-name", { hasText: /^나의 여행 사진첩$/ }).count()) === 1 ? 4 : 3);
  await more.getByText("환경 설정").click();
  await expect(more.getByRole("heading", { name: "걷는 법" })).toBeVisible();
  // 접속 인원은 서버에 연결되기 전에는 숫자를 보여 주지 않는다.
  await more.getByText("함께 여행하는 사람들").click();
  await expect(more.getByText(/꾸며 낸 숫자는 보여 드리지 않습니다/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeHidden();
  await page.getByRole("button", { name: "소리 끄기" }).click();
  await expect(page.getByRole("button", { name: "소리 켜기" })).toBeVisible();
});

test("모바일: 조이스틱을 밀면 걷는다 @mobile", async ({ page }) => {
  await enter(page);
  const stick = page.locator(".joystick");
  await expect(stick).toBeVisible();
  await expect(page.getByText("왼쪽 동그라미를 밀면 걷고")).toBeVisible();
  const box = await stick.boundingBox();
  if (!box) throw new Error("조이스틱 위치를 찾지 못했습니다");
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 40, { steps: 4 });
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect(page.getByText("왼쪽 동그라미를 밀면 걷고")).toBeHidden();
});

test("홈 화면 추가(PWA)를 위한 설정 파일이 제공된다", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe("산넘어산");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  for (const icon of manifest.icons) {
    const img = await request.get(icon.src);
    expect(img.ok(), icon.src).toBe(true);
  }
  expect((await request.get("/sw.js")).ok()).toBe(true);
  expect((await request.get("/offline.html")).ok()).toBe(true);
});
