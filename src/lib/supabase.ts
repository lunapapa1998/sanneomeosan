/**
 * 공통 서버(Supabase)와의 연결. 함께 걷기와 여행자들이 남긴 공동 콘텐츠에만 쓴다.
 *
 * - 로그인 화면은 없다. 이 기기에 익명 번호 하나를 받아 글쓴이를 구분한다(이름·연락처를 받지 않는다).
 * - 서울로의 사진과 위치, 개인 기록은 여기로 보내지 않는다. 그것들은 계속 기기 안에만 있다.
 * - 연결 정보가 없거나 연결에 실패해도 온라인 남산은 혼자서 그대로 쓸 수 있어야 한다.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let client: SupabaseClient | null = null;
let signing: Promise<Session | null> | null = null;

export interface Session {
  userId: string;
  accessToken: string;
}

/**
 * 이 브라우저에서 서버를 쓸 수 있는지.
 * 자동 점검 브라우저는 실제 서버에 여행자를 만들지 않는다(주소에 ?server=on 을 붙인 전용 점검만 예외).
 */
export function serverAvailable(): boolean {
  if (!URL || !KEY || typeof window === "undefined") return false;
  if (navigator.webdriver && new URLSearchParams(window.location.search).get("server") !== "on") return false;
  return true;
}

export function getSupabase(): SupabaseClient | null {
  if (!serverAvailable()) return null;
  client ??= createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "sanneomeosan:v1:auth" },
    realtime: { params: { eventsPerSecond: 12 } },
  });
  return client;
}

let adminAuth: SupabaseClient | null = null;

/**
 * 관리자 화면 전용 로그인 연결. 여행자의 익명 번호와 섞이지 않게 따로 보관한다.
 * 여기서 로그인해도 관리자 권한이 생기는 것은 아니다. 권한은 서버가 관리자 표를 보고 판단한다.
 */
export function getAdminAuth(): SupabaseClient | null {
  if (!URL || !KEY || typeof window === "undefined") return null;
  adminAuth ??= createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "sanneomeosan:v1:admin-auth" },
  });
  return adminAuth;
}

async function signIn(supabase: SupabaseClient): Promise<Session | null> {
  try {
    const current = await supabase.auth.getSession();
    let session = current.data.session;
    if (!session) {
      const created = await supabase.auth.signInAnonymously();
      session = created.data.session;
    }
    return session ? { userId: session.user.id, accessToken: session.access_token } : null;
  } catch {
    return null;
  }
}

/** 익명 번호를 받는다(이미 있으면 그대로 쓴다). 실패하면 null. 여러 곳에서 동시에 불러도 한 번만 요청한다. */
export function ensureSession(): Promise<Session | null> {
  const supabase = getSupabase();
  if (!supabase) return Promise.resolve(null);
  signing ??= signIn(supabase).finally(() => {
    signing = null;
  });
  return signing;
}
