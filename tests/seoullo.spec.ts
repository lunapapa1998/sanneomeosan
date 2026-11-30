import { expect, test } from "@playwright/test";
import { BUSAN, finishedRecord, finishMission, KEYS, readStore, regionCard, seed, SEOUL_CITY_HALL, stampOf, startMission, writeRecord } from "./helpers";

/**
 * 서울로: 지역을 먼저 고른다 → 내가 다니는 길에서 발견하고 기록한다 → 고른 지역의 스탬프를 받는다 → 이야기가 열린다.
 * 위치와 카메라는 브라우저의 가짜 장치로 흉내 낸다. 실제 신고 채널에는 접속하지 않는다(가로채서 빈 화면을 돌려준다).
 * 실제 민원을 테스트 목적으로 접수하지 않는다.
 */

interface Saved {
  schema?: number;
  stamps: { id: string; regionId: string; acquiredAt: string; recordId: string; district: string }[];
  records: { id: string; done: boolean; report: string; step: number; regionId: string | null; stampId: string | null; hasPhoto: boolean; location: { status: string; label?: string } }[];
  invitations?: unknown[];
  footprints: unknown[];
}

test.beforeEach(async ({ context }) => {
  for (const pattern of ["**://pf.kakao.com/**", "**://smartreport.seoul.go.kr/**", "**://play.google.com/**", "**://apps.apple.com/**", "**://*.120dasan.or.kr/**", "**://news.seoul.go.kr/**"]) {
    await context.route(pattern, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>가로챈 외부 화면</title>" }));
  }
});

test("지역을 먼저 고르면 소개와 미션이 나오고, 그 지역에 가지 않아도 된다고 알려 준다 @all", async ({ page }) => {
  // 이야기를 이미 본 여행자(18차: 처음이면 프롤로그가 먼저 시작된다. 그 흐름은 spaces.spec 이 본다).
  await seed(page, KEYS.journal, { schema: 2, escapeSeen: true });
  await page.goto("/?open=seoullo");
  await expect(page.getByRole("heading", { name: "서울로", exact: true })).toBeVisible();
  await expect(page.getByText("한 걸음의 시선으로, 더 넓은 서울을 만나보세요.")).toBeVisible();
  // 미션을 시작하는 버튼은 지역을 고르기 전에는 없다.
  await expect(page.getByRole("button", { name: "미션 시작하기" })).toHaveCount(0);

  await regionCard(page, "후암동").click();
  await expect(page.getByRole("heading", { name: "후암동" })).toBeVisible();
  await expect(page.getByText("예술이 일상이 되는 동네.")).toBeVisible();
  await expect(page.getByText("후암동의 이야기를 만나는 미션")).toBeVisible();
  await expect(page.getByText(/후암동에 가지 않아도 됩니다/)).toBeVisible();

  await page.getByRole("button", { name: "미션 시작하기" }).click();
  await expect(page.getByText("후암동의 이야기를 만나는 미션")).toBeVisible();
  await expect(page.getByRole("heading", { name: "어떤 길을 발견했나요?" })).toBeVisible();
  for (const name of ["끊어진 길", "이어지지 않는 길", "좁아진 길", "함께 걷는 길"]) await expect(page.getByText(name, { exact: true })).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.records[0].regionId).toBe("huam");
});

test("필수 정보가 빠지면 다음 단계로 갈 수 없다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await startMission(page);
  await expect(page.getByRole("button", { name: "이 길 기록하기" })).toBeDisabled();
  await page.getByText("끊어진 길", { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  const next = page.getByRole("button", { name: "다음: 발견한 곳" });
  await expect(next).toBeDisabled();
  await page.getByLabel("발견한 내용").fill("점자블록이 막혀 돌아가야 했다");
  await expect(next).toBeDisabled(); // 사진도 대체 기록도 없다
  await page.getByLabel(/현장의 모습을 글로 남기기/).fill("횡단보도 앞 점자블록 위에 킥보드 두 대");
  await expect(next).toBeEnabled();
});

test("카메라 권한을 거부해도 안내를 받고 글로 기록할 수 있다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await startMission(page);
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
  await startMission(page);
  await page.getByText("함께 걷는 길", { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  await page.getByRole("button", { name: "카메라로 찍기" }).click();
  await page.getByRole("button", { name: "지금 화면 찍기" }).click({ timeout: 20_000 });
  await expect(page.getByAltText("내가 남긴 현장 사진")).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.records[0].hasPhoto).toBe(true);
  await page.getByRole("button", { name: "사진 지우기" }).click();
  await expect(page.getByAltText("내가 남긴 현장 사진")).toBeHidden();
});

test("위치 권한을 거부해도 발견한 곳을 글로 적고 스탬프를 받는다 @all", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "현재 위치로 적기" }).click();
  await expect(page.getByText("위치 사용이 허용되지 않았습니다.")).toBeVisible();
  await expect(page.getByText(/발견한 곳을 글로 적거나, 적지 않고 넘어가도 됩니다/)).toBeVisible();
  await page.getByLabel(/발견한 곳을 글로 적기/).fill("수원 행궁동");
  await finishMission(page);

  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.stamps).toHaveLength(1);
  expect(saved?.stamps[0]).toMatchObject({ regionId: "huam", district: "수원 행궁동" });
});

test("서울 밖에서 남긴 기록으로도 고른 지역의 스탬프를 받는다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(BUSAN);
  await page.goto("/?open=seoullo");
  await writeRecord(page, "함께 걷는 길", "남산");
  await page.getByRole("button", { name: "현재 위치로 적기" }).click();
  await expect(page.getByText("서울 밖에서 발견한 것으로 적었습니다.")).toBeVisible();
  // 잘 만들어진 길은 신고 단계 없이 마무리로 간다.
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await page.getByLabel(/제가 직접 보고 적은 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치고 남산 스탬프 받기" }).click();

  await expect(page.getByText("남산 스탬프를 받았습니다.", { exact: false })).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.stamps.map((s) => s.regionId)).toEqual(["namsan"]);
  expect(saved?.records[0]).toMatchObject({ done: true, regionId: "namsan" });
  expect(saved?.records[0].location.status).toBe("outside");
});

test("위치도 사진도 없이 글만으로 미션을 마칠 수 있다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await finishMission(page);
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.records[0]).toMatchObject({ hasPhoto: false, done: true });
  expect(saved?.records[0].location.status).toBe("none");
  expect(saved?.stamps).toHaveLength(1);
});

test("서울 안에서는 자치구를 함께 적고, 위치 오차가 크면 자치구를 적지 않는다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SEOUL_CITY_HALL);
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "현재 위치로 적기" }).click();
  await expect(page.getByText("서울 중구에서 발견한 것으로 적었습니다.")).toBeVisible();
  await context.setGeolocation({ ...SEOUL_CITY_HALL, accuracy: 5000 });
  await page.getByRole("button", { name: "현재 위치 다시 확인하기" }).click();
  await expect(page.getByText("대략의 위치만 적었습니다.")).toBeVisible();
  // 어느 쪽이든 다음으로 갈 수 있다.
  await expect(page.getByRole("button", { name: "다음: 신고" })).toBeEnabled();
});

test("신고는 선택이다. 채널을 열어도 신고한 것으로 적지 않고, 다녀와도 기록이 이어진다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "다음: 신고" }).click();
  await expect(page.locator(".report-text")).toContainText("끊어진 길");
  await expect(page.getByText(/신고는 하지 않아도 됩니다/)).toBeVisible();

  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("link", { name: "서울톡 채팅 열기" }).click();
  const popup = await popupPromise;
  await popup.close();

  // 링크를 열었다고 신고한 것으로 적지 않는다.
  const mid = await readStore<Saved>(page, KEYS.journal);
  expect(mid?.records[0]).toMatchObject({ report: "pending", step: 3, done: false });
  await expect(page.getByLabel("직접 신고했다고 확인함")).not.toBeChecked();

  // 창을 닫았다가 다시 열어도 쓰던 화면으로 돌아온다.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "알리고 싶다면, 공식 채널에 직접" })).toBeVisible();
  await expect(page.locator(".report-text")).toContainText("점자블록이 막혀 돌아가야 했다");

  // 신고를 고르지 않고도 미션을 마칠 수 있고, "진행하지 않음"으로 남는다.
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await expect(page.getByText("신고를 진행하지 않음 (스스로 표시)")).toBeVisible();
  await page.getByLabel(/제가 직접 보고 적은 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치고 후암동 스탬프 받기" }).click();
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.records[0].report).toBe("skipped");
  // 어디에서도 접수되었다고 말하지 않는다.
  await expect(page.getByText(/접수 완료|접수되었습니다/)).toHaveCount(0);
});

test("미션을 마치면 고른 지역의 스탬프가 바로 찍히고, 같은 지역으로 다시 참여해도 스탬프는 늘지 않는다", async ({ page }) => {
  await page.goto("/?open=seoullo");
  await writeRecord(page);
  await page.getByRole("button", { name: "다음: 신고" }).click();
  await page.getByLabel("직접 신고했다고 확인함").check();
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await page.getByLabel(/제가 직접 보고 적은 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치고 후암동 스탬프 받기" }).click();

  // 지역을 다시 고르는 화면 없이 바로 스탬프 화면이다.
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByText("당신이 넓힌 길만큼, 당신의 서울도 넓어집니다.")).toBeVisible();
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();
  await expect(page.getByText(/이 지역에 다녀왔다는 인증은 아닙니다/)).toBeVisible();

  // 같은 지역으로 한 번 더.
  await page.getByRole("button", { name: "서울로 처음으로" }).first().click();
  await expect(regionCard(page, "후암동")).toHaveClass(/is-stamped/);
  await regionCard(page, "후암동").click();
  await page.getByRole("button", { name: /바위위/ }).click();
  // 열린 지역에는 미션 안내 대신 에디터의 이야기가 있다.
  await expect(page.getByRole("heading", { name: "EDITOR’S PICK" })).toBeVisible();
  await expect(page.getByRole("button", { name: "미션 시작하기" })).toHaveCount(0);

  const first = await readStore<Saved>(page, KEYS.journal);
  // 이미 받은 지역으로 새 기록을 남겨도(저장소에 직접 한 건을 더해 다시 열어 본다) 스탬프는 하나다.
  await page.evaluate(
    ([key, record]) => {
      const data = JSON.parse(window.localStorage.getItem(key as string) ?? "{}");
      data.records.unshift(record);
      window.localStorage.setItem(key as string, JSON.stringify(data));
    },
    [KEYS.journal, { ...finishedRecord("rec-again"), done: false, step: 4, confirmed: false, regionId: "huam" }] as const,
  );
  await page.goto("/?open=seoullo");
  await page.getByRole("button", { name: "이어서 하기" }).click();
  await expect(page.getByText(/스탬프는 이미 받았어요/)).toBeVisible();
  await page.getByLabel(/제가 직접 보고 적은 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치기" }).click();
  await expect(page.getByText(/후암동 스탬프는 이미 가지고 있어요/)).toBeVisible();
  const saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.stamps).toHaveLength(1);
  expect(saved?.stamps[0].id).toBe(first?.stamps[0].id);
  expect(saved?.records.filter((r) => r.done)).toHaveLength(2);
});

test("받은 스탬프는 다시 열어도 유지되고, 두 지역을 모두 모으면 기획전이 자동으로 열린다", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, records: [{ ...finishedRecord("rec-a"), regionId: "huam", stampId: "st-1" }], stamps: [stampOf("st-1", "huam", "rec-a")], visited: [] });
  await page.goto("/?open=seoullo");
  await expect(regionCard(page, "후암동")).toHaveClass(/is-stamped/);
  // 18차 후속(18h 3): 서울로 처음 화면의 독립 매거진 항목(기획전 카드)은 내렸다. 잠긴 기획전 화면은 점검용 주소로 연다.
  await expect(page.getByRole("button", { name: /남산 아래의 낭만/ })).toHaveCount(0);
  await page.goto("/?open=seoullo:exhibition:romance-under-namsan");

  // 잠긴 기획전에서 남은 지역의 미션으로 갈 수 있다. 기획전만을 위한 미션은 없다.
  await expect(page.getByText("후암동: 스탬프 받음")).toBeVisible();
  await expect(page.getByText("남산: 아직 받지 않음")).toBeVisible();
  await page.getByRole("button", { name: "남산 미션 보기" }).click();
  await page.getByRole("button", { name: "미션 시작하기" }).click();
  await page.getByText("함께 걷는 길", { exact: true }).click();
  await page.getByRole("button", { name: "이 길 기록하기" }).click();
  await page.getByLabel(/현장의 모습을 글로 남기기/).fill("횡단보도 앞까지 점자블록이 끊기지 않고 이어짐");
  await page.getByLabel("발견한 내용").fill("턱이 낮춰져 있어 걷기 편했다");
  await page.getByRole("button", { name: "다음: 발견한 곳" }).click();
  await page.getByRole("button", { name: "다음: 마무리" }).click();
  await page.getByLabel(/제가 직접 보고 적은 내용입니다/).check();
  await page.getByRole("button", { name: "기록 마치고 남산 스탬프 받기" }).click();
  await expect(page.getByText(/에디터 특별 기획도 함께 열렸습니다/)).toBeVisible();

  await page.reload();
  // 열린 기획전은 나의 여정의 스탬프 티켓 아래에서 들어간다(서울로 처음 화면에는 독립 항목이 없다).
  await page.goto("/?open=journey");
  await page.getByRole("button", { name: "남산 아래의 낭만 기획전 입장하기" }).click();
  await expect(page.getByText("10:00")).toBeVisible();
  await expect(page.getByText("기획 및 큐레이션: 선넘어선")).toBeVisible();
  await expect(page.getByText(/실제 영업시간이나 예약 가능 시간을 보장하지 않습니다/)).toBeVisible();
  await expect(page.getByText("우리, 이렇게 하루를 보내볼까?")).toBeVisible();
  await page.getByRole("button", { name: /바위위/ }).click();
  await expect(page.getByRole("heading", { name: "바위위" })).toBeVisible();
});

test("발행 전 지역은 준비 중으로만 보이고 누를 수 없다. 서울역은 보이지 않고, 주소로 직접 열어도 COMING SOON이며 미션이 없다", async ({ page }) => {
  // 18차(지시 2-2): 확장 예정 지역(을지로, 북촌)은 "준비 중"으로만 보인다. 15차에 내린 서울역은 그대로 내보이지 않는다.
  await page.goto("/?open=seoullo");
  await expect(page.getByRole("heading", { name: "어느 동네가 궁금한가요?" })).toBeVisible();
  await expect(page.locator("main.page")).not.toContainText("서울역");
  await expect(page.locator(".region-ticket.is-soon")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /을지로|북촌|서울역/ })).toHaveCount(0);
  for (const name of ["을지로", "북촌"]) await expect(page.locator(".region-ticket.is-soon", { hasText: name })).toContainText("준비 중");
  // 지역 자료는 지우지 않았다. 주소로 직접 열면 예전처럼 미션 없이 준비 중이라고만 알린다.
  await page.goto("/?open=seoullo:region:seoul-station");
  await expect(page.getByText("COMING SOON")).toBeVisible();
  await expect(page.getByText("아직 발행되지 않은 지역입니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "미션 시작하기" })).toHaveCount(0);
});

test("스탬프가 없어도 지역의 미리보기는 누구나 보고, 에디터의 이야기만 잠겨 있다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, escapeSeen: true });
  await page.goto("/?open=seoullo");
  await regionCard(page, "후암동").click();
  // 미리보기: 지역 소개와 장소 이름, 한 줄 소개.
  await expect(page.locator(".issue-intro")).toBeVisible();
  await expect(page.getByRole("button", { name: /바위위/ })).toBeVisible();
  await page.getByRole("button", { name: /바위위/ }).click();
  await expect(page.getByRole("heading", { name: "방문 정보" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "접근성 정보" })).toBeVisible();
  // 잠긴 것: 에디터의 이야기와 EDITOR'S PICK.
  await expect(page.getByText("후암동의 이야기를 만나는 미션")).toBeVisible();
  await expect(page.getByRole("heading", { name: "EDITOR’S PICK" })).toHaveCount(0);
  await expect(page.getByText("LOCAL EDITOR’S NOTE")).toHaveCount(0);
});

test("발자취를 남기고, 고치고, 지운다", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, escapeSeen: true });
  await page.goto("/?open=seoullo");
  await regionCard(page, "후암동").click();
  await page.getByRole("button", { name: /바위위/ }).click();
  await page.getByRole("button", { name: "발자취 남기기" }).click();
  await page.getByLabel("출입구 및 이동환경").fill("입구에 턱이 있어 도움이 필요했다");
  await page.getByRole("button", { name: "발자취 저장하기" }).click();
  await expect(page.getByText("입구에 턱이 있어 도움이 필요했다")).toBeVisible();

  await page.getByRole("button", { name: "고치기" }).click();
  await page.getByLabel("자유 메모").fill("다음에는 미리 전화해 보기");
  await page.getByRole("button", { name: "발자취 저장하기" }).click();
  await expect(page.getByText("다음에는 미리 전화해 보기")).toBeVisible();
  let saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.footprints).toHaveLength(1);

  await page.getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("아직 남긴 발자취가 없습니다.")).toBeVisible();
  saved = await readStore<Saved>(page, KEYS.journal);
  expect(saved?.footprints).toHaveLength(0);
});

test("예전 초대장은 스탬프로 옮겨지고, 열린 지역과 기록이 그대로 남으며, 다시 열어도 늘지 않는다 @all", async ({ page }) => {
  // 10차 이전의 저장 형식: 판 번호가 없고 초대장이 있다. 초대장 없이 마친 기록도 한 건 있다.
  await seed(page, KEYS.journal, {
    records: [
      { ...legacyRecord("rec-a"), invitationId: "inv-1", hasPhoto: true },
      { ...legacyRecord("rec-b", "용산구"), invitationId: "inv-2" },
      legacyRecord("rec-c", "마포구"),
    ],
    invitations: [
      { id: "inv-1", regionId: "huam", issuedAt: "2026-11-28T06:00:00.000Z", recordId: "rec-a", walk: "blocked", district: "중구" },
      { id: "inv-2", regionId: "namsan", issuedAt: "2026-11-28T07:00:00.000Z", recordId: "rec-b", walk: "blocked", district: "용산구" },
    ],
    bookmarks: [{ id: "b1", at: "2026-11-28T03:00:00.000Z", title: "책", author: "지은이", sentence: "문장", memo: "" }],
    locks: [{ id: "l1", at: "2026-11-28T04:00:00.000Z", color: "#345443", nameA: "가", nameB: "나", message: "안녕" }],
  });
  await page.goto("/?open=journey");
  await expect(page.getByText("2곳 가운데 2곳의 스탬프를 모았습니다.")).toBeVisible();
  await expect(page.locator(".ticket")).toHaveCount(2);
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toContainText("2026.11.28");
  // 열려 있던 지역과 기획전은 그대로 열려 있다.
  await expect(page.getByRole("button", { name: "남산 아래의 낭만 기획전 입장하기" })).toBeVisible();

  const check = async () => {
    const saved = await readStore<Saved & { bookmarks: unknown[]; locks: unknown[] }>(page, KEYS.journal);
    expect(saved?.schema).toBe(2);
    expect(saved?.invitations).toBeUndefined();
    expect(saved?.stamps.map((s) => [s.id, s.regionId, s.acquiredAt, s.recordId, s.district])).toEqual([
      ["inv-1", "huam", "2026-11-28T06:00:00.000Z", "rec-a", "중구"],
      ["inv-2", "namsan", "2026-11-28T07:00:00.000Z", "rec-b", "용산구"],
    ]);
    // 기록과 사진 표시, 다른 개인 기록이 그대로 있다.
    expect(saved?.records).toHaveLength(3);
    expect(saved?.records.find((r) => r.id === "rec-a")).toMatchObject({ stampId: "inv-1", regionId: "huam", hasPhoto: true });
    // 초대장 없이 마친 예전 기록에는 지역을 지어 붙이지 않는다.
    expect(saved?.records.find((r) => r.id === "rec-c")).toMatchObject({ stampId: null, regionId: null });
    expect(saved?.bookmarks).toHaveLength(1);
    expect(saved?.locks).toHaveLength(1);
  };
  await check();
  // 옮기기 전의 원본이 같은 기기에 한 번 보관된다.
  const backup = await readStore<{ invitations: unknown[] }>(page, `${KEYS.journal}:before-stamps`);
  expect(backup?.invitations).toHaveLength(2);

  // 다시 열어도, 예전 초대장이 저장소에 다시 끼어들어도 스탬프는 지역마다 하나다.
  await page.reload();
  await check();
  await page.evaluate((key) => {
    const data = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    delete data.schema;
    data.invitations = [{ id: "inv-9", regionId: "huam", issuedAt: "2026-11-29T01:00:00.000Z", recordId: "rec-a", walk: "blocked", district: "중구" }];
    window.localStorage.setItem(key, JSON.stringify(data));
  }, KEYS.journal);
  await page.reload();
  await check();
  await expect(page.locator(".ticket")).toHaveCount(2);
});

test("나의 여정에서 이 기기의 기록을 모두 지울 수 있다", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, records: [{ ...finishedRecord("rec-a"), regionId: "huam", stampId: "st-1" }], stamps: [stampOf("st-1", "huam", "rec-a")], visited: [] });
  await page.goto("/?open=journey");
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();
  // 기록을 지워도 스탬프는 남는다.
  await page.getByRole("button", { name: "이 기록과 사진 지우기" }).click();
  await expect(page.getByText("아직 완료한 미션이 없어요. 일상에서 첫 발견을 시작해 보세요.")).toBeVisible();
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();

  await page.getByRole("button", { name: "이 기기에 저장된 기록 모두 삭제하기" }).click();
  await page.getByRole("button", { name: "모두 지우기" }).click();
  await expect(page.getByText("2곳 가운데 0곳의 스탬프를 모았습니다.", { exact: false })).toBeVisible();
  expect(await readStore(page, KEYS.journal)).toBeNull();
});

test("시연용 스탬프는 실제 기록과 따로 저장되고, 시연용임을 표시한다", async ({ page }) => {
  await page.goto("/?demo=1&open=seoullo");
  await expect(page.getByText(/시연용 화면입니다/).first()).toBeVisible();
  await page.getByRole("button", { name: "시연용 후암동 스탬프 받기" }).click();
  await expect(page.getByRole("article", { name: "후암동 스탬프 티켓" })).toBeVisible();
  await expect(page.getByText("시연용 스탬프입니다.", { exact: false })).toBeVisible();

  const demo = await readStore<Saved>(page, KEYS.demo);
  expect(demo?.stamps).toHaveLength(1);
  expect(await readStore(page, KEYS.journal)).toBeNull();

  // 시연 표시 없이 열면 스탬프가 없고, 시연용 지름길도 보이지 않는다.
  await page.goto("/?open=seoullo");
  await expect(regionCard(page, "후암동")).toContainText("지역 이야기와 미션 보기");
  await expect(regionCard(page, "후암동")).not.toHaveClass(/is-stamped/);
  await expect(page.getByRole("button", { name: /시연용/ })).toHaveCount(0);
});

test("지역 입장권은 작고, 가로 한 줄의 캐러셀로 넘기며 지금 위치를 알린다(18차 후속) @all", async ({ page, isMobile }) => {
  await page.goto("/?open=seoullo");
  const track = page.locator(".region-tickets");
  const tickets = track.locator(".region-ticket");
  await expect(tickets).toHaveCount(4);
  // 한 줄에 놓인다(모든 입장권의 윗변이 같다). 예전(약 19.5rem × 9.7rem)보다 작다(높이 7.6rem 미만, 너비 15rem 이하).
  const tops = await tickets.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  const box = (await tickets.first().boundingBox())!;
  expect(box.height).toBeLessThan(7.6 * 16);
  expect(box.width).toBeLessThanOrEqual(15 * 16);
  // 다음 입장권이 오른쪽에 조금 보인다(동네를 전부 늘어놓지 않는다).
  const trackBox = (await track.boundingBox())!;
  const second = (await tickets.nth(1).boundingBox())!;
  expect(second.x).toBeLessThan(trackBox.x + trackBox.width);
  expect(await track.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await track.evaluate((el) => getComputedStyle(el).scrollSnapType)).toContain("x");
  await expect(page.getByText("4곳 가운데 1번째")).toHaveCount(1);
  const dots = page.locator(".region-dots span");
  await expect(dots).toHaveCount(4);
  await expect(dots.nth(0)).toHaveClass(/is-on/);

  if (isMobile) {
    // 휴대전화: 화살표 대신 밀어서 넘기고, 한 장씩 멈춘다.
    await expect(page.getByRole("button", { name: "다음 동네 보기" })).toBeHidden();
    await track.evaluate((el) => el.scrollBy({ left: el.clientWidth * 0.6, behavior: "instant" }));
    await expect(dots.nth(1)).toHaveClass(/is-on/);
    await expect(page.getByText("4곳 가운데 2번째")).toHaveCount(1);
  } else {
    // PC: 화살표 버튼으로 한 장씩 부드럽게 옮긴다. 처음에는 이전이 비활성이다.
    const prev = page.getByRole("button", { name: "이전 동네 보기" });
    const next = page.getByRole("button", { name: "다음 동네 보기" });
    await expect(prev).toHaveAttribute("aria-disabled", "true");
    await next.click();
    await expect(page.getByText("4곳 가운데 2번째")).toHaveCount(1);
    await expect(dots.nth(1)).toHaveClass(/is-on/);
    await expect(prev).toHaveAttribute("aria-disabled", "false");
    await prev.click();
    await expect(page.getByText("4곳 가운데 1번째")).toHaveCount(1);
    // 키보드: 입장권 위에서 오른쪽 화살표를 누르면 다음 동네로 초점과 화면이 함께 간다.
    await regionCard(page, "후암동").focus();
    await page.keyboard.press("ArrowRight");
    await expect(regionCard(page, "남산")).toBeFocused();
    await expect(page.getByText("4곳 가운데 2번째")).toHaveCount(1);
  }
  // 잠김·준비 중의 조건은 그대로다.
  await expect(regionCard(page, "후암동")).toHaveClass(/is-locked/);
  await expect(page.locator(".region-ticket.is-soon")).toHaveCount(2);
});

test("서울로 오리지널 화보는 스탬프 없이 열리고, 사진의 출처와 성격을 밝힌다 @all", async ({ page }) => {
  // 18차 후속(18h 3): 화보 카드는 서울로 처음 화면에서 내렸다(독립 매거진 항목 제거).
  await page.goto("/?open=seoullo");
  await expect(page.getByRole("heading", { name: "어느 동네가 궁금한가요?" })).toBeVisible();
  await expect(page.getByRole("button", { name: /서울의 오늘을 마주하는 곳, 남산/ })).toHaveCount(0);
  // C98: 화보는 남산 지역 페이지의 장소 차례 뒤에서 들어가고(스탬프 없이), 돌아가면 그 지역 페이지로 온다.
  await page.goto("/?open=seoullo:region:namsan");
  const card = page.getByRole("button", { name: /서울의 오늘을 마주하는 곳, 남산/ });
  await expect(card).toContainText("남산의 풍경을 담은 사진 에세이.");
  await expect(card).toContainText("누구나 감상 가능.");
  await card.click();
  await expect(page.getByRole("heading", { name: "서울의 오늘을 마주하는 곳, 남산" })).toBeVisible();
  await page.getByRole("button", { name: "남산 매거진으로" }).click();
  await expect(page.getByRole("heading", { name: "남산", exact: true })).toBeVisible();
  await expect(card).toBeVisible();
  // 다른 지역에는 붙지 않는다.
  await page.goto("/?open=seoullo:region:huam");
  await expect(page.locator(".issue-intro")).toBeVisible();
  await expect(page.getByRole("button", { name: /서울의 오늘을 마주하는 곳, 남산/ })).toHaveCount(0);
  await page.goto("/?open=seoullo:essay:namsan-today");
  await expect(page.getByRole("heading", { name: "서울의 오늘을 마주하는 곳, 남산" })).toBeVisible();
  await expect(page.locator(".essay-figure img")).toHaveCount(8);
  await expect(page.getByText("사진과 글 서울로 로컬 에디터")).toBeVisible();
  // 실시간이나 최근 사진이라고 하지 않고, 여행자가 건넨 사진과 다르다는 것을 밝힌다.
  await expect(page.getByText("지금 이 순간의 모습을 뜻하지 않습니다", { exact: false })).toBeVisible();
  const first = page.locator(".essay-figure img").first();
  await expect(first).toHaveJSProperty("complete", true);
  expect(await first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("이용자 화면에 한자 표기와 초대장, 건네기가 남아 있지 않다 @all", async ({ page }) => {
  await seed(page, KEYS.journal, { schema: 2, records: [{ ...finishedRecord("rec-a"), regionId: "huam", stampId: "st-1" }], stamps: [stampOf("st-1", "huam", "rec-a")], visited: [] });
  for (const url of ["/?open=seoullo", "/?open=seoullo:region:huam", "/?open=seoullo:place:bawiwi", "/?open=seoullo:exhibition:romance-under-namsan", "/?open=journey", "/?open=traveler"]) {
    await page.goto(url);
    await expect(page.locator(".page-inner")).toBeVisible();
    const text = await page.locator("body").innerText();
    expect(text, url).not.toMatch(/路|초대장|건네기|티켓 보내기|받은 티켓/);
  }
});

/** 10차 이전에 저장되던 기록의 모양(지역과 스탬프 칸이 없다). */
function legacyRecord(id: string, district = "중구") {
  const { regionId, stampId, ...rest } = finishedRecord(id, district);
  void regionId;
  void stampId;
  return { ...rest, invitationId: null as string | null };
}
