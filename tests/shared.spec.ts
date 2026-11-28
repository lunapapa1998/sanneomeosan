import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/**
 * 여행자들이 함께 남기는 것(공동 콘텐츠)을 실제 서버로 점검한다.
 * 시험용 여행자와 시험용 관리자를 만들고, 끝나면 만든 게시물과 계정을 모두 지운다.
 * 서버 비밀 키가 .env.local 에 없으면 건너뛴다(다른 자동 점검은 서버에 접속하지 않는다).
 */

function env(name: string): string {
  try {
    const line = readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith(`${name}=`));
    return line ? line.slice(name.length + 1).trim() : "";
  } catch {
    return "";
  }
}
const url = env("NEXT_PUBLIC_SUPABASE_URL");
const secret = env("SUPABASE_SECRET_KEY");
const service = url && secret ? createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

test.skip(!service, "서버 비밀 키가 없어 건너뜀");
test.describe.configure({ mode: "serial" });

async function open(browser: Browser, kind: string, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await context.addInitScript((nickname) => {
    const key = "sanneomeosan:v1:profile";
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, JSON.stringify({ nickname, visits: 1 }));
  }, name);
  const page = await context.newPage();
  await page.goto(`/?quality=low&server=on&view=text&open=shared:${kind}`);
  return page;
}

/** 이 브라우저의 익명 여행자 번호. 끝난 뒤 지우는 데 쓴다. */
async function travelerId(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem("sanneomeosan:v1:auth");
    try {
      return raw ? (JSON.parse(raw).user?.id ?? null) : null;
    } catch {
      return null;
    }
  });
}

const users: string[] = [];
test.afterAll(async () => {
  if (!service) return;
  for (const id of users) {
    const posts = await service.from("travel_posts").select("id").eq("author_id", id);
    for (const post of posts.data ?? []) {
      const files = ((await service.storage.from("travel-media").list(post.id)).data ?? []).map((f) => `${post.id}/${f.name}`);
      if (files.length) await service.storage.from("travel-media").remove(files);
      await service.from("travel_posts").delete().eq("id", post.id);
    }
    await service.from("travel_admins").delete().eq("user_id", id);
    await service.auth.admin.deleteUser(id);
  }
});

test("자물쇠: 건네면 확인 대기가 되고, 관리자가 승인하면 다른 여행자에게 보이며, 건넨 사람이 지울 수 있다", async ({ browser }) => {
  test.setTimeout(150_000);
  const message = `점검용 마음 ${randomBytes(3).toString("hex")}`;

  // 1) 여행자 A가 자물쇠를 건넨다.
  const a = await open(browser, "lock", "점검하나");
  await expect(a.getByRole("heading", { name: "우리가 남긴 마음" })).toBeVisible();
  await a.getByRole("button", { name: "자물쇠 걸기" }).first().click();
  await a.getByLabel(/자물쇠에 적을 마음/).fill(message);
  // 동의 표시 없이는 건넬 수 없다.
  await a.getByRole("button", { name: "자물쇠 걸기" }).last().click();
  await expect(a.locator(".shared-error")).toContainText("확인 사항에 표시");
  await a.getByLabel(/공개하는 데 동의/).check();
  await a.getByRole("button", { name: "자물쇠 걸기" }).last().click();
  const mine = a.locator(".shared-card", { hasText: message });
  await expect(mine).toBeVisible();
  await expect(mine).toContainText("확인을 기다리는 중");
  const aId = await travelerId(a);
  if (aId) users.push(aId);

  // 2) 승인 전에는 여행자 B에게 보이지 않는다.
  const b = await open(browser, "lock", "점검둘");
  await expect(b.getByRole("heading", { name: "우리가 남긴 마음" })).toBeVisible();
  await expect(b.getByText("불러오는 중")).toBeHidden();
  await expect(b.locator(".shared-card", { hasText: message })).toHaveCount(0);

  // 3) 시험용 관리자가 관리자 화면에서 승인한다.
  const email = `ui-${randomBytes(5).toString("hex")}@sanneomeosan.invalid`;
  const password = randomBytes(18).toString("base64url");
  const created = await service!.auth.admin.createUser({ email, password, email_confirm: true });
  expect(created.error).toBeNull();
  users.push(created.data.user!.id);
  await service!.from("travel_admins").insert({ user_id: created.data.user!.id });

  const adminContext = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const admin = await adminContext.newPage();
  await admin.goto("/admin");
  await admin.getByLabel("아이디(이메일 형식)").fill(email);
  await admin.getByLabel("비밀번호").fill(password);
  await admin.getByRole("button", { name: "로그인" }).click();
  const item = admin.locator(".admin-item", { hasText: message });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "공개 승인" }).click();
  await expect(item).toHaveCount(0);

  // 4) 승인 뒤에는 B에게 보이고, B는 지울 수 없고 신고만 할 수 있다.
  await b.reload();
  const seen = b.locator(".shared-card", { hasText: message });
  await expect(seen).toBeVisible();
  await expect(seen.getByRole("button", { name: "지우기" })).toHaveCount(0);
  await seen.getByRole("button", { name: "신고하기" }).click();
  await seen.getByRole("button", { name: "남산과 관계없거나 불편한 내용이에요" }).click();
  await expect(seen).toContainText("신고를 받았어요");
  const bId = await travelerId(b);
  if (bId) users.push(bId);

  // 5) 관리자에게 신고가 보이고, 공개를 멈추면 B에게서 사라진다.
  await admin.getByRole("button", { name: "새로 고침" }).click();
  await admin.getByRole("button", { name: /신고된 것/ }).click();
  const reported = admin.locator(".admin-item", { hasText: message });
  await expect(reported).toContainText("남산과 관계없거나 불편한 내용이에요");
  await reported.getByRole("button", { name: "공개 멈추기" }).click();
  await expect(reported).toHaveCount(0);
  await b.reload();
  await expect(b.getByText("불러오는 중")).toBeHidden();
  await expect(b.locator(".shared-card", { hasText: message })).toHaveCount(0);

  // 6) 건넨 사람은 자기 것을 지울 수 있다.
  await a.reload();
  const again = a.locator(".shared-card", { hasText: message });
  await expect(again).toContainText("공개가 멈췄어요");
  await again.getByRole("button", { name: "지우기" }).click();
  await again.getByRole("button", { name: "지울게요" }).click();
  await expect(again).toHaveCount(0);
  const left = await service!.from("travel_posts").select("id").eq("body", message);
  expect(left.data ?? []).toHaveLength(0);

  await a.context().close();
  await b.context().close();
  await adminContext.close();
});

test("숲의 발견: 사진과 소리 파일을 담아 건네고, 소리를 미리 듣고, 지운다", async ({ browser }) => {
  test.setTimeout(120_000);
  const story = `점검용 발견 ${randomBytes(3).toString("hex")}`;
  const page = await open(browser, "forest", "점검셋");
  await expect(page.getByRole("heading", { name: "이번 주, 숲에서 만난 것들." })).toBeVisible();
  await page.getByRole("button", { name: "발견 건네기" }).first().click();

  // 브라우저가 실제로 읽을 수 있는 사진 한 장(위치정보가 없는 그림)과 2초짜리 소리를 만든다.
  const png = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1600;
    const ctx = canvas.getContext("2d")!;
    const sky = ctx.createLinearGradient(0, 0, 0, 1600);
    sky.addColorStop(0, "#91C3E7");
    sky.addColorStop(1, "#345443");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 2400, 1600);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const rate = 44100;
  const wav = Buffer.alloc(44 + rate * 2 * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + rate * 2 * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(rate * 2 * 2, 40);
  for (let i = 0; i < rate * 2; i++) wav.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 1200) * 5000), 44 + i * 2);

  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "숲.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByAltText("고른 사진 미리 보기")).toBeVisible();
  await page.locator('input[type="file"][accept="audio/*"]').setInputFiles({ name: "새소리.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.getByRole("button", { name: "담은 소리 듣기" })).toBeVisible();
  await page.getByRole("button", { name: "꽃" }).click();
  await page.getByLabel("남산의 어디쯤이었나요?").selectOption("야외식물원 근처");
  await page.getByLabel("짧은 이야기 (선택)").fill(story);
  await page.getByLabel(/공개하는 데 동의/).check();
  await page.getByRole("button", { name: "발견 건네기" }).last().click();

  const card = page.locator(".shared-card", { hasText: story });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText("꽃, 야외식물원 근처");
  await expect(card).toContainText("확인을 기다리는 중");
  await expect(card).toContainText("까지 보여요");
  const id = await travelerId(page);
  if (id) users.push(id);

  // 서버에 사진·썸네일·소리 세 파일이 저장되었고, 사진은 줄어든 JPEG다.
  const row = (await service!.from("travel_posts").select("id,photo_path,audio_seconds").eq("body", story).single()).data!;
  const files = (await service!.storage.from("travel-media").list(row.id)).data ?? [];
  expect(files.map((f) => f.name).sort()).toEqual(["audio.wav", "photo.jpg", "thumb.jpg"]);
  expect(Number(row.audio_seconds)).toBeCloseTo(2, 1);
  const photo = await service!.storage.from("travel-media").download(row.photo_path);
  const head = new Uint8Array(await photo.data!.arrayBuffer());
  expect([head[0], head[1]]).toEqual([0xff, 0xd8]);
  expect(head.length).toBeLessThan(1_500_000);

  // 사진을 누르면 엽서로 크게 보인다.
  await card.getByRole("button", { name: /사진 크게 보기/ }).click();
  await expect(page.getByRole("dialog", { name: /의 엽서/ })).toBeVisible();
  await page.keyboard.press("Escape");

  // 지우면 줄과 파일이 함께 없어진다.
  await card.getByRole("button", { name: "지우기" }).click();
  await card.getByRole("button", { name: "지울게요" }).click();
  await expect(card).toHaveCount(0);
  expect(((await service!.storage.from("travel-media").list(row.id)).data ?? []).length).toBe(0);
  expect((await service!.from("travel_posts").select("id").eq("id", row.id)).data ?? []).toHaveLength(0);
  await page.context().close();
});
