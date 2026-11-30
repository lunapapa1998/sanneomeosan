import { expect, test } from "@playwright/test";
import { openSpace, watchErrors } from "./helpers";

/** 순간 담기: 3D 풍경을 엽서 그림으로 만들어 저장한다. 서버로 보내지 않는다. */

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
  await expect(dialog.getByRole("link", { name: "사진 저장" })).toHaveAttribute("download", /산넘어산-남산둘레길\.jpg/);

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

