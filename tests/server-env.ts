import { existsSync, readFileSync } from "node:fs";
import { checkTestTarget } from "../src/lib/loopback";

/**
 * 18차(운영 서버 보호): 서버를 쓰는 자동 점검의 시험 환경.
 *
 * - 서버 점검은 E2E_SERVER_ENV=<시험용 환경 파일> 을 지정했을 때만 돈다. 지정하지 않으면 모두 건너뛴다.
 * - 파일 이름만 보지 않는다. 그 안의 Supabase 주소가 이 컴퓨터 안(localhost)의 시험용이어야 한다.
 *   운영 값을 다른 이름의 파일에 옮겨 적어도, 주소가 localhost 가 아니므로 거절된다.
 * - .env.local 같은 앱의 설정 파일은 어떤 경우에도 받지 않는다. 이 파일도, 점검 파일들도 .env.local 을 읽지 않는다.
 * - 지정했는데 검증에 실패하면 점검 전체를 시작 전에 멈춘다(playwright.config.ts 가 오류를 낸다).
 * - 시험할 앱은 이 환경 값으로 따로 띄운다(3100번). 이미 켜져 있는 로컬 서버(3000번, 운영 설정)는 다시 쓰지 않는다.
 */

/** 서버 점검용 앱의 주소. 운영 설정으로 켜 둔 3000번과 겹치지 않는다. */
export const SERVER_APP_URL = "http://localhost:3100";

const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "CRON_SECRET"] as const;

export interface ServerTestEnv {
  /** 서버 점검을 돌려도 되는지. */
  enabled: boolean;
  /** 돌리지 않는 까닭(건너뛸 때 보여 준다). */
  reason: string;
  /** 환경 파일을 지정했는데 검증에 실패했는지(그러면 점검 전체를 멈춘다). */
  invalid: boolean;
  supabaseUrl: string;
  publishable: string;
  secret: string;
  /** 시험용 앱에 넘길 환경 값. */
  appEnv: Record<string, string>;
}

function parse(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const OFF: ServerTestEnv = { enabled: false, reason: "", invalid: false, supabaseUrl: "", publishable: "", secret: "", appEnv: {} };

let cached: ServerTestEnv | null = null;

export function serverTestEnv(): ServerTestEnv {
  if (cached) return cached;
  const file = process.env.E2E_SERVER_ENV?.trim() || null;
  if (!file) {
    cached = { ...OFF, reason: "시험용 환경 파일(E2E_SERVER_ENV)을 지정하지 않아 서버 점검을 건너뜁니다. 운영 서버로는 점검하지 않습니다." };
    return cached;
  }
  const fail = (reason: string): ServerTestEnv => ({ ...OFF, invalid: true, reason });
  // 파일을 읽기 전에 이름부터 본다(.env.local 은 열어 보지도 않는다).
  const named = checkTestTarget({ envFile: file, supabaseUrl: "http://localhost" });
  if (!named.ok) return (cached = fail(named.reason));
  if (!existsSync(file)) return (cached = fail(`시험용 환경 파일을 찾지 못했습니다: ${file}`));
  const values = parse(readFileSync(file, "utf8"));
  const missing = REQUIRED.filter((key) => !values[key]);
  if (missing.length) return (cached = fail(`시험용 환경 파일에 빠진 값이 있습니다: ${missing.join(", ")}`));
  const checked = checkTestTarget({ envFile: file, supabaseUrl: values.NEXT_PUBLIC_SUPABASE_URL, appUrl: SERVER_APP_URL });
  if (!checked.ok) return (cached = fail(checked.reason));
  cached = {
    enabled: true,
    reason: "",
    invalid: false,
    supabaseUrl: values.NEXT_PUBLIC_SUPABASE_URL,
    publishable: values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    secret: values.SUPABASE_SECRET_KEY,
    appEnv: {
      NEXT_PUBLIC_SUPABASE_URL: values.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: values.SUPABASE_SECRET_KEY,
      CRON_SECRET: values.CRON_SECRET,
      NEXT_PUBLIC_SHARED_CONTENT: values.NEXT_PUBLIC_SHARED_CONTENT || "on",
      // 운영 설정으로 켜 둔 로컬 서버(.next)와 빌드 폴더가 겹치지 않게 한다(next.config.ts).
      NEXT_DIST_DIR: ".next-e2e",
    },
  };
  return cached;
}
