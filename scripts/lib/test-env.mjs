// 18차(운영 서버 보호): 서버를 쓰는 스크립트가 시작하기 전에 거치는 시험 환경 검증.
//
// - 시험 환경 파일을 꼭 지정해야 한다(--env <파일>). 운영 설정(.env.local)과 관리자 로그인 파일은 저절로 읽지 않는다.
// - 파일 이름만 보지 않는다. 그 안의 Supabase 주소와 시험할 앱의 주소가 모두 이 컴퓨터 안(localhost)이어야 한다.
//   운영 값을 다른 이름의 파일에 옮겨 적어도 주소 검사에서 거절된다.
// - 검증은 Supabase 연결을 만들거나 요청을 보내기 전, 브라우저를 열기 전에 끝난다. 실패하면 아무것도 시작하지 않는다.
// - 비밀 값은 화면에 찍지 않는다.
//
// "이 컴퓨터 안의 주소인지"의 판정은 앱과 같은 것을 쓴다(src/lib/loopback.ts).
import { existsSync, readFileSync } from "node:fs";
import { checkTestTarget, isLoopbackUrl } from "../../src/lib/loopback.ts";

export { isLoopbackUrl };

function parse(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

/** 명령줄에서 --env 다음의 값을 꺼낸다(없으면 null). */
export function envFileArg(argv) {
  const at = argv.indexOf("--env");
  return at >= 0 && argv[at + 1] && !argv[at + 1].startsWith("--") ? argv[at + 1] : null;
}

/**
 * 시험 환경을 읽고 검사한다. 통과하면 값을, 아니면 이유를 돌려준다.
 * @param {{ envFile: string | null, appUrl?: string | null, required?: string[] }} options
 */
export function loadTestEnv({ envFile, appUrl = null, required = [] }) {
  // 파일을 열기 전에 이름부터 본다(.env.local 은 열어 보지도 않는다).
  const named = checkTestTarget({ envFile, supabaseUrl: "http://localhost", appUrl });
  if (!named.ok) return { ok: false, reason: named.reason };
  if (!existsSync(envFile)) return { ok: false, reason: `시험 환경 파일을 찾지 못했습니다: ${envFile}` };
  const values = parse(readFileSync(envFile, "utf8"));
  const need = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", ...required];
  const missing = need.filter((key) => !values[key]);
  if (missing.length) return { ok: false, reason: `시험 환경 파일에 빠진 값이 있습니다: ${missing.join(", ")}` };
  const checked = checkTestTarget({ envFile, supabaseUrl: values.NEXT_PUBLIC_SUPABASE_URL, appUrl });
  if (!checked.ok) return { ok: false, reason: checked.reason };
  return { ok: true, values, url: values.NEXT_PUBLIC_SUPABASE_URL, publishable: values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, secret: values.SUPABASE_SECRET_KEY };
}

/** 검증에 실패하면 이유를 알리고 바로 끝낸다(이 뒤의 코드는 실행되지 않는다). */
export function requireTestEnv(options) {
  const result = loadTestEnv(options);
  if (!result.ok) {
    console.error(`시작하지 않습니다. ${result.reason}`);
    console.error("이 스크립트는 운영과 분리된 시험용 Supabase(이 컴퓨터의 Docker 로컬 Supabase)에서만 돕니다. 순서는 docs/QA.md 의 \"격리 환경 시험\"을 보세요.");
    process.exit(1);
  }
  return result;
}

/** 앱 주소가 이 컴퓨터 안인지만 확인한다(서버를 쓰지 않는 캡처 도구용). 아니면 끝낸다. */
export function requireLocalApp(appUrl) {
  if (!isLoopbackUrl(appUrl)) {
    console.error(`시작하지 않습니다. 앱 주소(${appUrl})가 이 컴퓨터(localhost)가 아닙니다.`);
    process.exit(1);
  }
}
