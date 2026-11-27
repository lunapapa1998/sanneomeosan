import { expect, test } from "@playwright/test";
import { finishedRecord, KEYS, readStore, seed } from "./helpers";

/** 작은 여행자의 수집과 꾸미기. 옷과 장식, 눈 모양은 받은 초대장으로만 열린다. */

const invitation = (id: string, regionId: string, recordId: string) => ({ id, regionId, issuedAt: "2026-11-28T06:00:00.000Z", recordId, walk: "blocked", district: "중구" });
const journal = (...regions: string[]) => ({
  records: regions.map((r, i) => ({ ...finishedRecord(`rec-${i}`), invitationId: `inv-${i}` })),
  invitations: regions.map((r, i) => invitation(`inv-${i}`, r, `rec-${i}`)),
});

test("처음 온 여행자에게는 화이트 티셔츠만 열려 있고, 색 옷과 장식은 잠겨 있다", async ({ page }) => {
  await page.goto("/?open=traveler");
  await expect(page.getByRole("heading", { name: "나의 여행자" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /화이트/ })).toBeChecked();
  for (const name of ["스카이 블루", "포레스트 그린", "라벤더", "바게트", "남산타워"]) await expect(page.getByRole("radio", { name: new RegExp(name) })).toBeDisabled();
  await expect(page.getByText("눈은 졸린 듯한 실눈입니다.")).toBeVisible();
  await expect(page.getByText("후암동 VOL.01의 초대장으로 열려요")).toHaveCount(2);
});

test("남산만 먼저 받아도 남산의 보상이 열리고, 고른 옷과 장식이 새로 고침 뒤에도 남는다", async ({ page }) => {
  await seed(page, KEYS.journal, journal("namsan"));
  await page.goto("/?open=traveler");
  await expect(page.getByText("눈은 조금 동그래진 눈입니다.")).toBeVisible();
  await expect(page.getByRole("radio", { name: /스카이 블루/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /라벤더/ })).toBeDisabled();
  await page.getByRole("radio", { name: /포레스트 그린/ }).check({ force: true });
  await page.getByRole("radio", { name: /남산타워/ }).check({ force: true });
  const saved = await readStore<{ outfit: string; hat: string }>(page, KEYS.profile);
  expect(saved).toMatchObject({ outfit: "forest", hat: "tower" });
  await page.reload();
  await expect(page.getByRole("radio", { name: /포레스트 그린/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /남산타워/ })).toBeChecked();
});

test("두 지역을 모두 받으면 라벤더가 열리고 눈이 동글동글해진다", async ({ page }) => {
  await seed(page, KEYS.journal, journal("namsan", "huam"));
  await page.goto("/?open=traveler");
  await expect(page.getByText("눈은 동글동글한 눈입니다.")).toBeVisible();
  for (const name of ["스카이 블루", "포레스트 그린", "라벤더", "바게트", "남산타워"]) await expect(page.getByRole("radio", { name: new RegExp(name) })).toBeEnabled();
  await page.getByRole("radio", { name: /라벤더/ }).check({ force: true });
  await page.getByRole("radio", { name: /바게트/ }).check({ force: true });
  await expect(page.getByRole("radio", { name: /바게트/ })).toBeChecked();
});

test("기록을 모두 지우면 고른 색 옷은 화이트로 돌아간다", async ({ page }) => {
  await seed(page, KEYS.journal, journal("huam"));
  await seed(page, KEYS.profile, { nickname: "점검이", outfit: "lavender", hat: "tower" });
  await page.goto("/?open=traveler");
  // 열리지 않은 라벤더와 남산타워를 저장해 두었더라도 입혀 주지 않는다.
  await expect(page.getByRole("radio", { name: /화이트/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /없음/ })).toBeChecked();
});
