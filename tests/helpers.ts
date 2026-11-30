import { expect, type Page } from "@playwright/test";

/** 테스트가 함께 쓰는 도우미. */

export const KEYS = {
  profile: "sanneomeosan:v1:profile",
  journal: "sanneomeosan:v1:journal",
  demo: "sanneomeosan:v1:demo-journal",
  resume: "sanneomeosan:v1:resume",
};

export const SEOUL_CITY_HALL = { latitude: 37.5663, longitude: 126.9779, accuracy: 20 };
export const BUSAN = { latitude: 35.1796, longitude: 129.0756, accuracy: 20 };

export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

/** 입장 화면을 건너뛰고 공간으로 바로 들어간다(점검용 주소 옵션). */
export async function openSpace(page: Page, space: string, query = "") {
  await page.goto(`/?space=${space}&quality=low${query}`);
  await expect(page.locator(".hud-place-name")).toBeVisible();
  // 카메라가 캐릭터 뒤로 자리 잡을 시간을 준다.
  await page.waitForTimeout(2200);
}

export async function hold(page: Page, code: string, ms: number) {
  await page.keyboard.down(code);
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
  await page.waitForTimeout(300);
}

export async function readStore<T = Record<string, unknown>>(page: Page, key: string): Promise<T | null> {
  return page.evaluate((k) => {
    const text = window.localStorage.getItem(k);
    return text ? JSON.parse(text) : null;
  }, key);
}

/** 페이지가 열리기 전에 기기 저장소에 값을 심어 둔다. */
export async function seed(page: Page, key: string, value: unknown) {
  await page.addInitScript(
    ([k, v]) => {
      // 새로 고침 때 다시 덮어쓰지 않도록 한 번만 심는다.
      if (!window.sessionStorage.getItem(`seeded:${k}`)) {
        window.localStorage.setItem(k as string, v as string);
        window.sessionStorage.setItem(`seeded:${k}`, "1");
      }
    },
    [key, JSON.stringify(value)],
  );
}

/** 작성을 마친 참여 기록 하나. 지역과 스탬프는 쓰는 쪽에서 덧붙인다. */
export function finishedRecord(id: string, district = "중구") {
  return {
    id,
    createdAt: "2026-11-28T05:00:00.000Z",
    walk: "blocked",
    note: "점자블록 위에 킥보드가 놓여 있어 돌아가야 했다",
    hasPhoto: false,
    altText: "횡단보도 앞 점자블록 위에 전동 킥보드 두 대",
    location: { status: "inside", district, lat: 37.566, lng: 126.978, accuracy: 20, checkedAt: "2026-11-28T05:00:10.000Z" },
    report: "reported",
    confirmed: true,
    regionId: null as string | null,
    stampId: null as string | null,
    step: 4,
    done: true,
  };
}

/** 받은 지역 스탬프 하나. */
export function stampOf(id: string, regionId: string, recordId: string) {
  return { id, regionId, acquiredAt: "2026-11-28T06:00:00.000Z", recordId, walk: "blocked", district: "서울 중구" };
}

/** 스탬프를 가진 기기의 기록(새 저장 형식). */
export function stampedJournal(...regions: string[]) {
  return {
    schema: 2,
    records: regions.map((region, i) => ({ ...finishedRecord(`rec-${i}`), regionId: region, stampId: `st-${i}` })),
    stamps: regions.map((region, i) => stampOf(`st-${i}`, region, `rec-${i}`)),
    visited: [] as string[],
  };
}

/** 서울로 처음 화면의 지역 카드(18차: 입장권 모양). 소개 글에 다른 지역 이름이 나오기도 하므로 카드의 지역 이름으로만 찾는다. */
export function regionCard(page: Page, regionName: string) {
  return page.locator(".region-ticket", { has: page.locator(".region-name", { hasText: new RegExp("^" + regionName + "$") }) });
}

/**
 * 서울로 처음 화면에서 지역을 고르고 그 지역의 미션을 시작한다.
 * 18차: 이야기를 아직 보지 않은 기기에서 잠긴 동네를 처음 열면 프롤로그가 먼저 시작된다. 그때는 실제 흐름대로
 * 프롤로그를 넘기고(18차 후속: 화면을 두 번 눌러 ③까지, 메인 버튼으로 이야기에 들어감) 이야기를 건너뛰고,
 * 동반자를 고른 뒤 "바로 (동네) 미션 시작하기"로 간다(고른 동네를 다시 고르지 않는다).
 */
export async function startMission(page: Page, regionName = "후암동") {
  await regionCard(page, regionName).click();
  const mission = page.getByRole("button", { name: "미션 시작하기", exact: true });
  const prologue = page.locator("main.prologue");
  await expect(mission.or(prologue).first()).toBeVisible({ timeout: 8000 });
  if (await prologue.isVisible()) {
    await prologue.click({ position: { x: 40, y: 40 } });
    await prologue.click({ position: { x: 40, y: 40 } });
    await prologue.getByRole("button", { name: "보행장애물 기록하고 다른 동네로 떠나기" }).click();
    await page.getByRole("button", { name: "건너뛰기" }).click();
    await page.getByRole("button", { name: "함께 걸을 동반자 고르기" }).click();
    await page.getByRole("button", { name: "흰지팡이와 함께 걷기" }).click();
    await page.getByRole("button", { name: `바로 ${regionName} 미션 시작하기` }).click();
  } else {
    await mission.click();
  }
}

/** 지역을 고르고, 발견 유형을 고르고, 글로 현장 기록을 남겨 '발견한 곳' 단계까지 간다. */
export async function writeRecord(page: Page, walkName = "끊어진 길", regionName = "후암동") {
  await startMission(page, regionName);
  await page.getByText(walkName, { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  await page.getByLabel(/현장의 모습을 글로 남기기/).fill("횡단보도 앞 점자블록 위에 전동 킥보드 두 대가 서 있음");
  await page.getByLabel("발견한 내용").fill("점자블록이 막혀 돌아가야 했다");
  await page.getByRole("button", { name: "다음: 발견한 곳" }).click();
}

/** '발견한 곳' 단계에서 신고를 고르지 않고 끝까지 가서 스탬프를 받는다(신고할 만한 유형일 때). */
export async function finishMission(page: Page, regionName = "후암동") {
  await page.getByRole("button", { name: "다음: 신고" }).click();
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await page.getByLabel(/제가 직접 보고 적은 내용입니다/).check();
  await page.getByRole("button", { name: `기록 마치고 ${regionName} 스탬프 받기` }).click();
}
