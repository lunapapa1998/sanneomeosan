import { expect, test } from "@playwright/test";
import { openSpace, watchErrors } from "./helpers";

/** 순간 담기: 3D 풍경을 엽서 그림으로 만들어 저장한다. 서버로 보내지 않는다. */

test("순간 담기로 만든 그림은 비어 있지 않고, 저장할 수 있다", async ({ page }) => {
  const errors = watchErrors(page);
  await openSpace(page, "dullegil");
  await page.getByRole("button", { name: "순간 담기" }).click();
  const dialog = page.getByRole("dialog", { name: "순간 담기" });
  await dialog.getByRole("button", { name: "여행자와 함께 담기" }).click();
  const preview = dialog.getByRole("img", { name: "남산둘레길에서 담은 풍경" });
  await expect(preview).toBeVisible();
  // 빈 화면이 찍히지 않았는지: 그림의 가운데와 귀퉁이 색이 서로 다르다(풍경이 있다).
  const info = await preview.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = (x: number, y: number) => Array.from(ctx.getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data.slice(0, 3));
    return { w: c.width, h: c.height, a: px(0.5, 0.2), b: px(0.5, 0.6), frame: px(0.01, 0.01) };
  });
  expect(info.w).toBeGreaterThan(600);
  expect(info.a.join()).not.toBe(info.b.join());
  // 엽서의 테두리는 아이보리.
  expect(info.frame[0]).toBeGreaterThan(230);
  await expect(dialog.getByRole("link", { name: "이미지 저장" })).toHaveAttribute("download", /산넘어산-남산둘레길\.jpg/);

  await dialog.getByRole("button", { name: "다시 담기" }).click();
  await dialog.getByRole("button", { name: "풍경만 담기" }).click();
  await expect(dialog.getByRole("img")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();
  // 풍경만 담은 뒤에도 여행자는 다시 보이고 걸을 수 있다.
  await expect(page.getByRole("button", { name: "순간 담기" })).toBeVisible();
  expect(errors).toEqual([]);
});
