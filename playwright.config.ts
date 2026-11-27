import { defineConfig, devices } from "@playwright/test";

/**
 * 자동 점검 설정.
 * 별도 브라우저를 내려받지 않고 PC에 설치된 Chrome을 쓴다.
 * 실행: npm run test:e2e  (로컬 서버가 꺼져 있으면 자동으로 켠다)
 */
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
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
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
