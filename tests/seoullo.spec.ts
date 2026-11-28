import { expect, test } from "@playwright/test";
import { BUSAN, finishedRecord, KEYS, readStore, seed, SEOUL_CITY_HALL, writeRecord } from "./helpers";

/**
 * 서울路: 현실 참여 → 초대장 → 지역 콘텐츠 해금.
 * 위치와 카메라는 브라우저의 가짜 장치로 흉내 낸다. 실제 신고 채널에는 접속하지 않는다(가로채서 빈 화면을 돌려준다).
 * 실제 민원을 테스트 목적으로 접수하지 않는다.
 */

test.beforeEach(async ({ context }) => {
  for (const pattern of ["**://pf.kakao.com/**", "**://smartreport.seoul.go.kr/**", "**://play.google.com/**", "**://apps.apple.com/**", "**://*.120dasan.or.kr/**", "**://news.seoul.go.kr/**"]) {
    await context.route(pattern, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>가로챈 외부 화면</title>" }));
  }
});

test("필수 정보가 빠지면 다음 단계로 갈 수 없다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: "서울路의 시선 시작하기" }).click();
  await expect(page.getByRole("button", { name: "이 길 기록하기" })).toBeDisabled();
  await page.getByText("끊어진 길", { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  const next = page.getByRole("button", { name: "다음: 위치 확인" });
  await expect(next).toBeDisabled();
  await page.getByLabel("무엇을 발견했나요?").fill("점자블록이 막혀 돌아가야 했다");
  await expect(next).toBeDisabled(); // 사진도 대체 기록도 없다
  await page.getByLabel(/현장의 모습을 글로 남기기/).fill("횡단보도 앞 점자블록 위에 킥보드 두 대");
  await expect(next).toBeEnabled();
});

test("카메라 권한을 거부해도 안내를 받고 글로 기록할 수 있다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: "서울路의 시선 시작하기" }).click();
  await page.getByText("끊어진 길", { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  await page.getByRole("button", { name: "카메라로 찍기" }).click();
  await expect(page.locator(".notice")).toContainText("카메라");
  await expect(page.locator(".notice")).toContainText("글로 남");
  await expect(page.getByLabel(/현장의 모습을 글로 남기기/)).toBeVisible();
});

test("카메라를 허용하면 찍은 사진이 기기에 저장되고, 지울 수 있다", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: "서울路의 시선 시작하기" }).click();
  await page.getByText("함께 걷는 길", { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  await page.getByRole("button", { name: "카메라로 찍기" }).click();
  await page.getByRole("button", { name: "지금 화면 찍기" }).click({ timeout: 20_000 });
  await expect(page.getByAltText("내가 남긴 현장 사진")).toBeVisible();
  const saved = await readStore<{ records: { hasPhoto: boolean }[] }>(page, KEYS.journal);
  expect(saved?.records[0].hasPhoto).toBe(true);
  await page.getByRole("button", { name: "사진 지우기" }).click();
  await expect(page.getByAltText("내가 남긴 현장 사진")).toBeHidden();
});

test("위치 권한을 거부하면 이유와 방법을 안내한다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "현재 위치 확인하기" }).click();
  await expect(page.getByText("위치 사용이 허용되지 않았습니다.")).toBeVisible();
});

test("서울 밖에서 남긴 기록은 저장되지만 초대장으로 바꿀 수 없다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(BUSAN);
  await page.goto("/?open=seoullo");
  await writeRecord(page, "함께 걷는 길");
  await page.getByRole("button", { name: "현재 위치 확인하기" }).click();
  await expect(page.getByText("서울 밖으로 확인했습니다.")).toBeVisible();
  await page.getByRole("button", { name: /다음: 서울路의 걸음/ }).click();
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await expect(page.getByText("초대장으로 바꿀 수는 없습니다")).toBeVisible();
  await page.getByLabel(/직접 확인한 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치기" }).click();
  await expect(page.getByRole("heading", { name: "기록을 저장했습니다" })).toBeVisible();
  const saved = await readStore<{ invitations: unknown[]; records: { done: boolean }[] }>(page, KEYS.journal);
  expect(saved?.invitations).toHaveLength(0);
  expect(saved?.records[0].done).toBe(true);
});

test("위치 오차가 크면 서울 안이어도 미확인으로 처리한다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ ...SEOUL_CITY_HALL, accuracy: 5000 });
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "현재 위치 확인하기" }).click();
  await expect(page.getByText("서울 안인지 확인하지 못했습니다.")).toBeVisible();
});

test("외부 신고 채널에 다녀와도 기록이 남고, 링크를 연 것만으로는 완료되지 않는다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SEOUL_CITY_HALL);
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "현재 위치 확인하기" }).click();
  await expect(page.getByText(/서울 중구 안으로 확인했습니다/)).toBeVisible();
  await page.getByRole("button", { name: /다음: 서울路의 걸음/ }).click();
  await expect(page.locator(".report-text")).toContainText("끊어진 길");

  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("link", { name: "서울톡 채팅 열기" }).click();
  const popup = await popupPromise;
  await popup.close();

  // 링크를 열었다고 신고한 것으로 치지 않는다.
  await expect(page.getByRole("button", { name: "다음: 마무리" })).toBeDisabled();
  const mid = await readStore<{ records: { report: string; step: number; done: boolean }[] }>(page, KEYS.journal);
  expect(mid?.records[0]).toMatchObject({ report: "pending", step: 3, done: false });

  // 창을 닫았다가 다시 열어도 쓰던 화면으로 돌아온다.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "서울路의 걸음" })).toBeVisible();
  await expect(page.locator(".report-text")).toContainText("점자블록이 막혀 돌아가야 했다");
});

test("서울 안의 기록 한 건으로 초대장 한 장을 받고, 같은 기록을 다시 쓸 수 없다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SEOUL_CITY_HALL);
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "현재 위치 확인하기" }).click();
  await page.getByRole("button", { name: /다음: 서울路의 걸음/ }).click();
  await page.getByLabel("공식 채널에 직접 신고했습니다").check();
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await page.getByLabel(/직접 확인한 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치기" }).click();

  await page.getByText("후암동", { exact: true }).click();
  await page.getByRole("button", { name: "서울路의 초대장 받기" }).click();
  await expect(page.getByRole("article", { name: "서울路의 초대장: 후암동" })).toBeVisible();
  await expect(page.getByText("당신이 넓힌 길만큼, 당신의 서울도 넓어집니다.")).toBeVisible();
  await expect(page.getByText(/행정기관의 인증서나 길이 고쳐졌다는 증명이 아닙니다/)).toBeVisible();

  await page.getByRole("button", { name: "서울路 처음으로" }).first().click();
  await expect(page.getByText(/초대장으로 바꿀 수 있는 기록/)).toBeHidden();
  const saved = await readStore<{ invitations: { regionId: string }[]; records: { invitationId: string | null }[] }>(page, KEYS.journal);
  expect(saved?.invitations).toHaveLength(1);
  expect(saved?.invitations[0].regionId).toBe("huam");
  expect(saved?.records[0].invitationId).not.toBeNull();
});

test("해금한 지역은 다시 열어도 유지되고, 두 지역을 모두 열면 기획전이 자동으로 열린다", async ({ page }) => {
  await seed(page, KEYS.journal, { records: [finishedRecord("rec-a"), finishedRecord("rec-b", "용산구")], invitations: [] });
  await page.goto("/?open=seoullo");
  await expect(page.getByText("초대장으로 바꿀 수 있는 기록이 2건 있습니다.")).toBeVisible();

  await page.getByRole("button", { name: "서울路의 초대장 받기" }).click();
  await page.getByText("후암동", { exact: true }).click();
  await page.getByRole("button", { name: "서울路의 초대장 받기" }).click();
  await page.getByRole("button", { name: "서울路 처음으로" }).first().click();

  await page.reload();
  await expect(page.getByRole("button", { name: /후암동.*초대장으로 열림/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /남산 아래의 낭만.*모두 받으면 열립니다/ })).toBeVisible();

  await page.getByRole("button", { name: "서울路의 초대장 받기" }).click();
  // 이미 연 지역은 선택지에 나오지 않는다.
  await expect(page.getByRole("radio")).toHaveCount(1);
  await page.getByText("남산", { exact: true }).click();
  await page.getByRole("button", { name: "서울路의 초대장 받기" }).click();
  await page.getByRole("button", { name: "서울路 처음으로" }).first().click();

  await page.getByRole("button", { name: /EDITOR'S JOURNEY 001.*열림/ }).click();
  await expect(page.getByText("10:00")).toBeVisible();
  await expect(page.getByText("기획 및 큐레이션: 선넘어선")).toBeVisible();
  await expect(page.getByText(/실제 영업시간이나 예약 가능 시간을 보장하지 않습니다/)).toBeVisible();
  await expect(page.getByText("우리, 이렇게 하루를 보내볼까?")).toBeVisible();
  await page.getByRole("button", { name: /바위위/ }).click();
  await expect(page.getByRole("heading", { name: "바위위" })).toBeVisible();
});

test("발행 전 지역은 COMING SOON이며 참여로 열 수 없다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: /서울역.*COMING SOON/ }).click();
  await expect(page.getByText("아직 발행되지 않은 지역입니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: /시선 시작하기/ })).toHaveCount(0);
});

test("초대장이 없으면 장소의 방문 정보만 보이고 에디터의 이야기는 잠겨 있다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: /후암동/ }).first().click();
  await page.getByRole("button", { name: /바위위/ }).click();
  await expect(page.getByText("서울路의 초대장이 있으면 열립니다.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "방문 정보" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "EDITOR’S PICK" })).toHaveCount(0);
});

test("발자취를 남기고, 고치고, 지운다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: /후암동/ }).first().click();
  await page.getByRole("button", { name: /바위위/ }).click();
  await page.getByRole("button", { name: "발자취 남기기" }).click();
  await page.getByLabel("출입구 및 이동환경").fill("입구에 턱이 있어 도움이 필요했다");
  await page.getByRole("button", { name: "발자취 저장하기" }).click();
  await expect(page.getByText("입구에 턱이 있어 도움이 필요했다")).toBeVisible();

  await page.getByRole("button", { name: "고치기" }).click();
  await page.getByLabel("자유 메모").fill("다음에는 미리 전화해 보기");
  await page.getByRole("button", { name: "발자취 저장하기" }).click();
  await expect(page.getByText("다음에는 미리 전화해 보기")).toBeVisible();
  let saved = await readStore<{ footprints: unknown[] }>(page, KEYS.journal);
  expect(saved?.footprints).toHaveLength(1);

  await page.getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("아직 남긴 발자취가 없습니다.")).toBeVisible();
  saved = await readStore<{ footprints: unknown[] }>(page, KEYS.journal);
  expect(saved?.footprints).toHaveLength(0);
});

test("나의 서울路에서 이 기기의 기록을 모두 지울 수 있다", async ({ page }) => {
  await seed(page, KEYS.journal, {
    records: [{ ...finishedRecord("rec-a"), invitationId: "inv-1" }],
    invitations: [{ id: "inv-1", regionId: "huam", issuedAt: "2026-11-28T06:00:00.000Z", recordId: "rec-a", walk: "blocked", district: "중구" }],
  });
  await page.goto("/?open=journey");
  await expect(page.getByRole("article", { name: "서울路의 초대장: 후암동" })).toBeVisible();
  await page.getByRole("button", { name: "이 기기의 기록 모두 지우기" }).click();
  await page.getByRole("button", { name: "모두 지우기" }).click();
  await expect(page.getByText("아직 받은 초대장이 없습니다.")).toBeVisible();
  expect(await readStore(page, KEYS.journal)).toBeNull();
});

test("시연용 초대장은 실제 기록과 따로 저장되고, 시연용임을 표시한다", async ({ page }) => {
  await page.goto("/?demo=1&open=seoullo");
  await expect(page.getByText(/시연용 화면입니다/).first()).toBeVisible();
  await page.getByRole("button", { name: "시연용 초대장 받기" }).click();
  await page.getByText("후암동", { exact: true }).click();
  await page.getByRole("button", { name: "서울路의 초대장 받기" }).click();
  await expect(page.getByRole("article", { name: "서울路의 초대장: 후암동" })).toBeVisible();

  const demo = await readStore<{ invitations: unknown[] }>(page, KEYS.demo);
  expect(demo?.invitations).toHaveLength(1);
  expect(await readStore(page, KEYS.journal)).toBeNull();

  // 시연 표시 없이 열면 여전히 잠겨 있고, 시연용 지름길도 보이지 않는다.
  await page.goto("/?open=seoullo");
  await expect(page.getByRole("button", { name: /후암동.*초대장이 있으면/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "시연용 초대장 받기" })).toHaveCount(0);
});

test("서울路 오리지널 화보는 초대장 없이 열리고, 사진의 출처와 성격을 밝힌다 @all", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await expect(page.getByText("일상에서 만나는 예술")).toBeVisible();
  await page.getByRole("button", { name: /PHOTO ESSAY 001/ }).click();
  await expect(page.getByRole("heading", { name: "서울의 오늘을 마주하는 곳, 남산" })).toBeVisible();
  await expect(page.locator(".essay-figure img")).toHaveCount(8);
  await expect(page.getByText("사진과 글 서울路 로컬 에디터")).toBeVisible();
  // 실시간이나 최근 사진이라고 하지 않고, 여행자가 건넨 사진과 다르다는 것을 밝힌다.
  await expect(page.getByText("지금 이 순간의 모습을 뜻하지 않습니다", { exact: false })).toBeVisible();
  const first = page.locator(".essay-figure img").first();
  await expect(first).toHaveJSProperty("complete", true);
  expect(await first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});
