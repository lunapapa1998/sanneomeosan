import { defineConfig, devices } from "@playwright/test";
import { SERVER_APP_URL, serverTestEnv } from "./tests/server-env";

/**
 * 자동 점검 설정.
 * 별도 브라우저를 내려받지 않고 PC에 설치된 Chrome을 쓴다.
 * 실행: npm run test:e2e  (로컬 서버가 꺼져 있으면 자동으로 켠다)
 *
 * 18차(운영 서버 보호): 두 가지 방식이 있다.
 * - 기본: 이미 켜져 있는 로컬 서버(3000번)를 쓴다. 서버를 쓰는 점검은 모두 건너뛴다.
 *   자동화 브라우저는 앱의 연결 코드(src/lib/supabase.ts)에서 운영 Supabase 접속이 막혀 있다.
 * - 서버 점검: E2E_SERVER_ENV=<시험용 환경 파일> 을 지정했을 때만. 그 파일의 Supabase 주소가 이 컴퓨터 안(localhost)이어야 하고,
 *   앱을 그 환경 값으로 따로 띄운다(3100번). 켜져 있던 서버는 다시 쓰지 않는다. 검증에 실패하면 아무것도 시작하지 않는다.
 */
const server = serverTestEnv();
if (server.invalid) {
  // 환경 파일을 지정했는데 검증에 실패했다: 브라우저도 앱도 띄우지 않고 여기서 멈춘다.
  throw new Error(`서버 점검을 시작하지 않습니다. ${server.reason}`);
}

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: server.enabled ? SERVER_APP_URL : "http://localhost:3000",
    channel: "chrome",
    // 가짜 카메라 장치: 권한을 준 테스트에서는 시험용 영상이 나오고, 주지 않은 테스트에서는 거부된다.
    launchOptions: {
      args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--use-fake-device-for-media-stream"],
    },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "pc", use: { viewport: { width: 1280, height: 800 } }, grepInvert: /@mobile/ },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], channel: "chrome" },
      grep: /@mobile|@all/,
    },
  ],
  webServer: server.enabled
    ? {
        // 시험용 환경 값으로만 띄운 앱. 프로세스에 직접 넣은 값은 .env.local 의 같은 이름 값보다 앞선다.
        command: "npx next dev -p 3100",
        url: SERVER_APP_URL,
        reuseExistingServer: false,
        env: server.appEnv,
        timeout: 180_000,
      }
    : {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
