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

/** 작성을 마친, 초대장으로 바꿀 수 있는 참여 기록 하나. */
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
    invitationId: null,
    step: 4,
    done: true,
  };
}

/** 서울路의 시선: 길을 고르고 글로 현장 기록을 남겨 위치 확인 단계까지 간다. */
export async function writeRecord(page: Page, walkName = "끊어진 길") {
  await page.getByRole("button", { name: /시선 시작하기|이어서 하기/ }).first().click();
  await page.getByText(walkName, { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  await page.getByLabel(/현장의 모습을 글로 남기기/).fill("횡단보도 앞 점자블록 위에 전동 킥보드 두 대가 서 있음");
  await page.getByLabel("무엇을 발견했나요?").fill("점자블록이 막혀 돌아가야 했다");
  await page.getByRole("button", { name: "다음: 위치 확인" }).click();
}
