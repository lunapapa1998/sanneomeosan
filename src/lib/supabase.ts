/**
 * 공통 서버(Supabase)와의 연결. 함께 걷기와 여행자들이 남긴 공동 콘텐츠에만 쓴다.
 *
 * - 로그인 화면은 없다. 이 기기에 익명 번호 하나를 받아 글쓴이를 구분한다(이름·연락처를 받지 않는다).
 * - 서울로의 사진과 위치, 개인 기록은 여기로 보내지 않는다. 그것들은 계속 기기 안에만 있다.
 * - 연결 정보가 없거나 연결에 실패해도 온라인 남산은 혼자서 그대로 쓸 수 있어야 한다.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isLoopbackUrl } from "./loopback";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let client: SupabaseClient | null = null;
let signing: Promise<Session | null> | null = null;

export interface Session {
  userId: string;
  accessToken: string;
}

/**
 * 이 브라우저가 서버를 어떻게 쓰는지.
 * - live: 실제로 Supabase 에 연결한다(익명 번호, 함께 걷기, 공동 콘텐츠).
 * - mock: 서버에 연결하지 않고 화면만 본다. 서버 경로의 응답은 캡처·점검 도구가 대신 끼워 준다(자동화 브라우저 전용).
 * - off: 서버 없이 혼자 쓴다.
 *
 * 18차(운영 서버 보호): 자동화 브라우저(navigator.webdriver)는 운영 Supabase 에 연결할 수 없다.
 * 주소에 ?server=on 을 붙여도, Supabase 주소가 이 컴퓨터 안(localhost, 127.0.0.1, ::1)의 시험용일 때만 연결한다.
 * 주소를 읽지 못하거나 모르는 호스트면 거절한다. 일반 이용자의 브라우저는 예전 그대로 운영 서비스에 연결한다.
 * (예전에는 ?server=on 만 붙이면 자동화 브라우저도 운영에 익명 계정을 만들 수 있었다. docs/AI_WORKLOG.md 162~167)
 */
export type ServerMode = "live" | "mock" | "off";

export function serverMode(): ServerMode {
  if (typeof window === "undefined") return "off";
  if (navigator.webdriver) {
    let flag: string | null = null;
    try {
      flag = new URLSearchParams(window.location.search).get("server");
    } catch {
      flag = null;
    }
    if (flag === "mock") return "mock";
    return flag === "on" && !!URL && !!KEY && isLoopbackUrl(URL) ? "live" : "off";
  }
  return URL && KEY ? "live" : "off";
}

/** 공동 콘텐츠의 화면이 서버 경로를 불러도 되는지(실제 연결이거나, 도구가 응답을 끼워 주는 모의 방식). */
export function serverAvailable(): boolean {
  return serverMode() !== "off";
}

/**
 * 서버 경로의 주소. 모의 방식에서는 실제로 없는 주소(/__mock/…)로 보낸다.
 * 도구가 응답을 끼워 주지 않으면 404 로 끝나므로, 모의 방식의 요청이 우리 서버를 거쳐 Supabase 에 닿는 일이 없다.
 */
export function apiPath(path: string): string {
  return serverMode() === "mock" ? `/__mock${path}` : path;
}

/** 모의 방식에서 쓰는 가짜 증표. 실제 서버에는 보내지지 않는다(모의 방식의 요청은 /__mock/… 으로만 간다). */
export const MOCK_TOKEN = "mock-token";

export function getSupabase(): SupabaseClient | null {
  if (serverMode() !== "live") return null;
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
 * 18차: 여행자의 연결과 같은 보호를 받는다(자동화 브라우저는 로컬 시험용 Supabase 에만 로그인할 수 있다).
 */
export function getAdminAuth(): SupabaseClient | null {
  if (serverMode() !== "live") return null;
  adminAuth ??= createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "sanneomeosan:v1:admin-auth" },
  });
  return adminAuth;
}

// 자동 점검이 "이 앱이 지금 어느 방식인지"를 계정을 만들기 전에 확인할 수 있게 내어 둔다(화면에는 영향이 없다).
if (typeof window !== "undefined" && navigator.webdriver) {
  (window as unknown as { __serverMode?: typeof serverMode }).__serverMode = serverMode;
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
