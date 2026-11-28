import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * 서버만 쓰는 연결. 비밀 키는 서버 환경 변수에만 있고 브라우저로 나가지 않는다.
 * 표와 저장소는 브라우저에서 직접 쓸 수 없게 막혀 있으므로, 모든 쓰기는 이 연결을 쓰는 서버 경로를 거친다.
 */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "";

export const BUCKET = "travel-media";

let admin: SupabaseClient | null = null;

export function serverReady(): boolean {
  return !!URL && !!SECRET;
}

export function adminClient(): SupabaseClient {
  if (!serverReady()) throw new Error("server-not-configured");
  admin ??= createClient(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return admin;
}

export function fail(code: string, status: number): Response {
  return Response.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });
}

export function ok(body: unknown): Response {
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

/** 요청에 실린 익명 번호가 진짜인지 서버에 물어 확인한다. 아니면 null. */
export async function userOf(request: Request): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !serverReady()) return null;
  try {
    const { data, error } = await adminClient().auth.getUser(token);
    return error || !data.user ? null : data.user.id;
  } catch {
    return null;
  }
}

/** 관리자 표에 올라 있는 사람인지. 관리자 확인은 언제나 서버에서 한다. */
export async function isAdmin(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await adminClient().from("travel_admins").select("user_id").eq("user_id", userId).maybeSingle();
  return !error && !!data;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
