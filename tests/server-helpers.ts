import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { test, type Page } from "@playwright/test";
import { serverTestEnv } from "./server-env";

/**
 * 18차(운영 서버 보호): 서버를 쓰는 점검이 함께 쓰는 도우미.
 * - 시험 환경 검증(tests/server-env.ts)을 통과했을 때만 시험용 Supabase 에 연결한다. .env.local 을 읽지 않는다.
 * - 점검이 만든 계정은 번호를 확보하는 즉시 정리 목록에 올리고, 점검 하나가 끝날 때마다(실패하거나 예외가 나도) 지운다.
 * - 정리는 이 목록의 번호만 다룬다. 계정 목록을 조회하거나 다른 계정을 건드리지 않는다. 지우지 못하면 통과로 넘기지 않고 오류로 알린다.
 */

export const server = serverTestEnv();

let service: SupabaseClient | null = null;
/** 시험용 Supabase 의 관리 연결. 시험 환경 검증을 통과하지 못했으면 만들지 않는다. */
export function serviceClient(): SupabaseClient {
  if (!server.enabled) throw new Error(server.reason || "시험 환경이 준비되지 않았습니다.");
  service ??= createClient(server.supabaseUrl, server.secret, { auth: { persistSession: false, autoRefreshToken: false } });
  return service;
}

/** 이 점검이 만든 계정의 번호(시험용 Supabase 의 익명 여행자와 임시 관리자). */
const created = new Set<string>();

/** 만든 계정의 번호를 정리 목록에 올린다. 번호를 확보하는 즉시 부른다. */
export function track(id: string): void {
  created.add(id);
}

/** 앱이 시험용 Supabase 에 연결하는 방식인지, 계정을 만들기 전에 확인한다(아니면 여기서 멈춘다). */
export async function assertTestApp(page: Page): Promise<void> {
  // 연결 코드가 화면에 실릴 때까지 기다린다(3D 화면은 늦게 실린다). 그 전에는 판정하지 않는다.
  await page.waitForFunction(() => typeof (window as unknown as { __serverMode?: unknown }).__serverMode === "function", null, { timeout: 60_000 });
  const mode = await page.evaluate(() => (window as unknown as { __serverMode?: () => string }).__serverMode?.() ?? "unknown");
  if (mode !== "live") throw new Error(`앱이 시험용 Supabase 에 연결하는 상태가 아닙니다(지금: ${mode}). 계정을 만들지 않고 멈춥니다.`);
}

/**
 * 익명 로그인이 끝나 번호가 기기에 저장될 때까지 기다렸다가, 그 번호를 바로 정리 목록에 올린다.
 * 예전에는 화면이 뜬 직후 한 번만 읽어, 로그인이 조금 늦으면 번호를 놓쳐 계정이 남았다(docs/AI_WORKLOG.md 165).
 */
export async function trackTraveler(page: Page): Promise<string> {
  const handle = await page.waitForFunction(
    () => {
      try {
        return (JSON.parse(window.localStorage.getItem("sanneomeosan:v1:auth") ?? "{}").user?.id as string | undefined) ?? null;
      } catch {
        return null;
      }
    },
    null,
    { timeout: 30_000 },
  );
  const id = (await handle.jsonValue()) as string;
  created.add(id);
  return id;
}

/** 정리 목록의 계정과 그 계정이 남긴 것(게시물·사진·관리자 표의 줄)을 지운다. 하나라도 지우지 못하면 오류를 낸다. */
export async function cleanupTracked(): Promise<void> {
  if (!server.enabled || created.size === 0) return;
  const db = serviceClient();
  const failed: string[] = [];
  for (const id of [...created]) {
    try {
      const posts = await db.from("travel_posts").select("id").eq("author_id", id);
      for (const post of posts.data ?? []) {
        const files = ((await db.storage.from("travel-media").list(post.id)).data ?? []).map((f) => `${post.id}/${f.name}`);
        if (files.length) await db.storage.from("travel-media").remove(files);
        await db.from("travel_posts").delete().eq("id", post.id);
      }
      await db.from("travel_reports").delete().eq("reporter_id", id);
      // 18차 후속: 나의 여행 사진첩(새 엽서)의 사진·신고도 지운다. 사진첩 표는 계정 삭제를 막으므로(restrict) 먼저 지워야 한다.
      // 사진첩 표가 아직 없는 시험 환경에서는 조용히 넘어간다.
      const album = await db.from("travel_album").select("id").eq("owner_id", id);
      for (const row of album.data ?? []) {
        const folder = row.id;
        const files = ((await db.storage.from("travel-album").list(folder)).data ?? []).map((f) => `${folder}/${f.name}`);
        if (files.length) await db.storage.from("travel-album").remove(files);
        await db.from("travel_album").delete().eq("id", row.id);
      }
      if (!album.error) await db.from("travel_album_reports").delete().eq("reporter_id", id);
      await db.from("travel_admins").delete().eq("user_id", id);
      const { error } = await db.auth.admin.deleteUser(id);
      if (error && !/not.?found/i.test(error.message)) failed.push(error.message);
      else created.delete(id);
    } catch (err) {
      failed.push(err instanceof Error ? err.message : String(err));
    }
  }
  if (failed.length) throw new Error(`시험 계정 ${failed.length}개를 지우지 못했습니다(시험용 Supabase 에 남아 있습니다): ${failed.join(" / ")}`);
}

/**
 * 서버 점검 파일의 맨 위에서 부른다: 시험 환경이 없으면 파일 전체를 건너뛰고,
 * 점검 하나가 끝날 때마다(실패·예외·시간 초과 포함), 그리고 파일이 끝날 때 한 번 더 정리한다.
 */
export function serverTestsOnly(): void {
  test.skip(!server.enabled, server.reason);
  test.afterEach(async () => {
    await cleanupTracked();
  });
  test.afterAll(async () => {
    await cleanupTracked();
  });
}
