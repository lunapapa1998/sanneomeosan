/**
 * 18차(운영 서버 보호): "이 컴퓨터 안의 주소인지"를 판정하는 단 하나의 곳.
 * 앱의 연결 코드(src/lib/supabase.ts), 자동 점검(tests/server-env.ts), 스크립트(scripts/lib/test-env.mjs)가 모두 이 판정을 쓴다.
 * 자동화 브라우저와 시험 스크립트는 이 판정을 통과한 Supabase(로컬 시험용)에만 연결할 수 있다.
 *
 * 이 파일은 Node 가 그대로 읽을 수 있게 타입만 쓴다(다른 파일을 가져오지 않는다).
 */

/**
 * 주소가 이 컴퓨터 자신을 가리키는지(루프백). localhost, 127.x.x.x, ::1 만 인정한다.
 * 주소를 읽지 못하거나, http·https 가 아니거나, 그 밖의 호스트면 모두 거절한다
 * (예: localhost.example.com, 127.0.0.1.nip.io, 사설망 192.168.x.x, 이름만 비슷한 주소).
 */
export function isLoopbackUrl(value: string | null | undefined): boolean {
  if (typeof value !== "string" || value.trim() === "") return false;
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host === "[::1]" || host === "::1") return true;
  const v4 = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  return !!v4 && v4.slice(1).every((part) => Number(part) <= 255);
}

/** Next.js 가 저절로 읽는 설정 파일의 이름. 운영 값이 들어 있으므로 시험 환경 파일로는 어떤 경우에도 받지 않는다. */
const APP_ENV_FILES = [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local"];

export interface TestTarget {
  /** 시험 환경 파일의 경로(지정하지 않았으면 null). */
  envFile: string | null;
  /** 그 파일에 적힌 Supabase 주소. */
  supabaseUrl: string;
  /** 시험할 앱의 주소(있을 때만 검사한다). */
  appUrl?: string | null;
}

/**
 * 서버를 쓰는 점검·스크립트가 시작하기 전에 시험 대상을 검사한다.
 * 통과하지 못하면 이유를 돌려준다. 통과 전에는 Supabase 연결도, 익명 로그인도, 브라우저 열기도 하지 않는다.
 */
export function checkTestTarget(target: TestTarget): { ok: true } | { ok: false; reason: string } {
  if (!target.envFile) return { ok: false, reason: "시험용 환경 파일을 지정하지 않았습니다." };
  const name = target.envFile.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
  if (APP_ENV_FILES.includes(name)) return { ok: false, reason: `${name} 은 앱의 설정 파일(운영 값)이라 시험 환경 파일로 쓸 수 없습니다.` };
  if (!target.supabaseUrl) return { ok: false, reason: "시험 환경 파일에 Supabase 주소(NEXT_PUBLIC_SUPABASE_URL)가 없습니다." };
  if (!isLoopbackUrl(target.supabaseUrl)) return { ok: false, reason: "시험 환경 파일의 Supabase 주소가 이 컴퓨터(localhost)가 아닙니다. 운영이나 바깥의 Supabase 로는 시험하지 않습니다." };
  if (target.appUrl !== undefined && target.appUrl !== null && !isLoopbackUrl(target.appUrl)) {
    return { ok: false, reason: "시험할 앱의 주소가 이 컴퓨터(localhost)가 아닙니다. 운영 주소로는 시험하지 않습니다." };
  }
  return { ok: true };
}
