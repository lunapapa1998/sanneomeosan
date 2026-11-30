import { expect, test } from "@playwright/test";
import { openSpace, watchErrors } from "./helpers";

/**
 * 순간 담기: 3D 풍경을 엽서 그림으로 만든다. 18차 후속: 보관하기를 누를 때만 사진첩(서버)으로 보내고,
 * 기기에 저장과 공유는 누를 때에만 한다. 서버 없이 도는 이 점검에서는 아무것도 보내지 않는다.
 */

test("순간 담기: 방식을 고르고 촬영 모드에서 구도를 맞춰 찍은 엽서는 비어 있지 않고, 저장할 수 있으며, 끝나면 그 자리 그대로다", async ({ page }) => {
  const errors = watchErrors(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && !/_next|__nextjs/.test(r.url())) sent.push(`${r.method()} ${r.url()}`);
  });
  await openSpace(page, "dullegil", "&squirrel=home");
  const before = await page.evaluate(() => {
    const l = (window as unknown as { __live: { playerX: number; playerZ: number } }).__live;
    return { x: l.playerX, z: l.playerZ };
  });
  await page.getByRole("button", { name: "순간 담기" }).click();
  const dialog = page.getByRole("dialog", { name: "순간 담기" });
  await expect(dialog).toContainText("오늘의 남산을 한 장의 엽서로.");
  await expect(dialog).toContainText("간직하고 싶은 순간을 담아보세요.");
  await dialog.getByRole("button", { name: "여행자와 함께" }).click();

  // 촬영 모드: 창을 닫지 않고 구도를 맞춘다. 위아래 메뉴는 거둬지고 촬영에 필요한 것만 남는다.
  const frame = page.getByRole("region", { name: "순간 담기 촬영" });
  await expect(frame).toContainText("화면을 움직여 구도를 맞춰보세요.");
  await expect(page.getByRole("navigation", { name: "공통 메뉴" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "행동 메뉴" })).toHaveCount(0);
  await frame.getByRole("button", { name: "구도 보조선" }).click();
  await expect(page.locator(".snap-grid")).toBeVisible();
  await frame.getByRole("button", { name: "촬영하기" }).click();

  const preview = dialog.getByRole("img", { name: "남산둘레길에서 담은 풍경" });
  await expect(preview).toBeVisible();
  // 빈 화면이 찍히지 않았는지: 그림의 가운데와 귀퉁이 색이 서로 다르다(풍경이 있다).
  // 보조선(흰 1px 선)은 3D 화면 바깥의 화면 UI라 사진에 담기지 않는다: 3분의 1 지점의 세로줄이 흰색이 아니다.
  const info = await preview.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = (x: number, y: number) => Array.from(ctx.getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data.slice(0, 3));
    return { w: c.width, h: c.height, a: px(0.5, 0.2), b: px(0.5, 0.6), frame: px(0.01, 0.01), third: px(0.3333, 0.15) };
  });
  expect(info.w).toBeGreaterThan(600);
  expect(info.a.join()).not.toBe(info.b.join());
  expect(info.frame[0]).toBeGreaterThan(230);
  expect(info.third.every((v) => v > 245)).toBe(false);
  // 18차 후속: 기기에 저장은 누를 때에만(저절로 내려받지 않는다). 서버가 없는 환경에서는 사진첩 보관 버튼 대신 안내가 보인다.
  await expect(dialog.getByRole("link", { name: "사진 저장" })).toHaveAttribute("download", /산넘어산-남산둘레길\.jpg/);
  await expect(dialog.getByRole("button", { name: "나의 여행 사진첩에 보관하기" })).toHaveCount(0);
  await expect(dialog).toContainText("지금은 사진첩을 쓸 수 없어요.");

  // 다시 담기는 촬영 모드로 돌아간다.
  await dialog.getByRole("button", { name: "다시 담기" }).click();
  await expect(frame).toBeVisible();
  await frame.getByRole("button", { name: "취소" }).click();
  await expect(frame).toBeHidden();
  // 끝나면 위아래 메뉴가 돌아오고, 여행자는 그 자리 그대로다.
  await expect(page.getByRole("navigation", { name: "공통 메뉴" })).toBeVisible();
  const after = await page.evaluate(() => {
    const l = (window as unknown as { __live: { playerX: number; playerZ: number; hideAvatar: boolean } }).__live;
    return { x: l.playerX, z: l.playerZ, hidden: l.hideAvatar };
  });
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
  expect(after.hidden).toBe(false);

  // 풍경만 담기도 찍힌다.
  await page.getByRole("button", { name: "순간 담기" }).click();
  await dialog.getByRole("button", { name: "풍경만 담기" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __live: { hideAvatar: boolean } }).__live.hideAvatar)).toBe(true);
  await frame.getByRole("button", { name: "촬영하기" }).click();
  await expect(dialog.getByRole("img")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __live: { hideAvatar: boolean } }).__live.hideAvatar)).toBe(false);
  // 사진은 서버로 보내지 않는다.
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});


/**
 * 18차 후속(지시 16): 케이블카를 타는 동안 순간 담기를 해도 객차에서 내려지지 않고, 여행자가 객차 안에 보이며,
 * 도착해도 촬영 창이 열린 동안에는 저절로 내리지 않는다. 창을 닫으면 평소대로 내린다.
 */
test("케이블카를 타는 동안 순간 담기: 내려지지 않고, 여행자가 객차 안에 보이며, 촬영 중에는 도착해도 내리지 않는다", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openSpace(page, "cablecar", "&spawn=board&ride=fast&squirrel=home");
  await page.getByRole("button", { name: "케이블카 타기" }).click();
  const status = page.locator(".cablecar-ride-status");
  await expect(status).toBeVisible();
  // 안에서 보기(1인칭)에서는 여행자를 숨긴다. 예전에는 이 상태로 찍혀 빈 객차만 나왔다.
  await page.getByRole("button", { name: "안에서 보기" }).click();
  await expect(page.getByRole("button", { name: "밖에서 보기" })).toBeVisible();
  await page.waitForTimeout(1500);
  const riding = () => page.evaluate(() => (window as unknown as { __game: { getState: () => { activity: string | null } } }).__game.getState().activity);
  const rider = await riding();
  expect(rider).not.toBeNull();

  await page.getByRole("button", { name: "순간 담기" }).click();
  const dialog = page.getByRole("dialog", { name: "순간 담기" });
  await dialog.getByRole("button", { name: "여행자와 함께" }).click();
  const frame = page.getByRole("region", { name: "순간 담기 촬영" });
  await expect(frame).toBeVisible();
  // 여행자가 보이는 객차 안 구도로 바뀌고(숨김 자세가 아님), 탑승은 그대로다.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __live: { pose: string } }).__live.pose), { timeout: 5_000 }).toBe("stand");
  expect(await riding()).toBe(rider);
  await frame.getByRole("button", { name: "촬영하기" }).click();
  await expect(dialog.getByRole("img")).toBeVisible();
  expect(await riding()).toBe(rider);

  // 촬영 창을 연 채로 도착을 기다린다. 도착 뒤 7초가 지나도 내리지 않는다.
  await expect(status).toHaveText("도착했습니다.", { timeout: 60_000 });
  await page.waitForTimeout(9_000);
  expect(await riding()).toBe(rider);
  // 창을 닫으면 잠시 뒤 평소대로 내린다.
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByText("산 위 승강장에 내렸어요.")).toBeVisible({ timeout: 15_000 });
  expect(await riding()).toBeNull();
  expect(errors).toEqual([]);
});

/**
 * 18차 후속(지시 21): 사진첩이 가득 차면(서버가 album_full) 기획자가 정한 안내를 그대로 보이고, 오래된 사진을 저절로 지우지 않는다.
 * 방금 찍은 사진을 잃지 않게 이 창 안에서 한 장을 직접 지운 뒤 다시 보관할 수 있다.
 * 서버 없이(모의 방식) 화면의 흐름만 본다. 응답은 이 점검이 끼워 준다(실제 서버의 10장 검증은 scripts/verify-album.mjs).
 */
test("순간 담기: 사진첩이 가득 차면 정해진 안내가 보이고, 한 장을 지운 뒤 다시 보관할 수 있다", async ({ page }) => {
  const errors = watchErrors(page);
  const pixel = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";
  const photo = (i: number) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, space: "dullegil", place: "남산둘레길", season: "winter", takenOn: "2026-12-01", photoUrl: pixel, thumbUrl: pixel, postcard: null });
  let photos = Array.from({ length: 10 }, (_, i) => photo(i % 10));
  photos = photos.map((p, i) => ({ ...p, id: `00000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}` }));
  const removed: string[] = [];
  let posts = 0;
  await page.route("**/__mock/api/travel/album", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { photos, limit: 10 } });
    posts += 1;
    if (photos.length >= 10) return route.fulfill({ status: 409, json: { error: "album_full" } });
    const added = { ...photo(9), id: "00000000-0000-4000-8000-0000000000aa" };
    photos = [added, ...photos];
    return route.fulfill({ json: { photo: added } });
  });
  await page.route("**/__mock/api/travel/album/*", async (route) => {
    const id = route.request().url().split("/").pop() ?? "";
    removed.push(id);
    photos = photos.filter((p) => p.id !== id);
    return route.fulfill({ json: { deleted: true } });
  });
  await openSpace(page, "dullegil", "&squirrel=home&server=mock");
  await page.getByRole("button", { name: "순간 담기" }).click();
  const dialog = page.getByRole("dialog", { name: "순간 담기" });
  await dialog.getByRole("button", { name: "풍경만 담기" }).click();
  await page.getByRole("region", { name: "순간 담기 촬영" }).getByRole("button", { name: "촬영하기" }).click();
  await dialog.getByRole("button", { name: "나의 여행 사진첩에 보관하기" }).click();
  // 기획자가 정한 세 줄 그대로.
  await expect(dialog.getByText("사진첩이 가득 찼어요!", { exact: true })).toBeVisible();
  await expect(dialog.getByText("나의 여행 사진은 최대 10장까지 보관할 수 있어요.", { exact: true })).toBeVisible();
  await expect(dialog.getByText("새로운 순간을 담으려면 기존 사진 중 하나를 삭제해 주세요.", { exact: true })).toBeVisible();
  expect(removed).toEqual([]);
  // 한 장을 직접 지우면 다시 보관할 수 있다.
  await dialog.getByRole("button", { name: /사진 삭제하기/ }).first().click();
  await dialog.getByRole("button", { name: "삭제", exact: true }).click();
  await expect.poll(() => removed.length).toBe(1);
  await dialog.getByRole("button", { name: "나의 여행 사진첩에 보관하기" }).click();
  await expect(dialog.getByText("나의 여행 사진첩에 보관했어요. (10/10)")).toBeVisible();
  expect(posts).toBe(2);
  // 가득 찼을 때의 409 응답은 브라우저가 콘솔에 남기는 정상적인 알림이다. 그 밖의 오류는 없어야 한다.
  expect(errors.filter((e) => !/status of 409/.test(e))).toEqual([]);
});
