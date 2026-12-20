import { defineConfig } from "@playwright/test";

const localApp = "http://127.0.0.1:3062";
const localSignal = "http://127.0.0.1:9062";
const testUrl = process.env.UNALIVE_TEST_URL;
const testBrowser = process.env.UNALIVE_TEST_BROWSER;
const browserName = testBrowser === "firefox" || testBrowser === "webkit" ? testBrowser : "chromium";

if (process.env.UNALIVE_TEST_MANAGED_TURN === "1" && !testUrl) {
  throw new Error("Set UNALIVE_TEST_URL to the running production build before testing managed TURN.");
}

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 75_000,
  expect: { timeout: 15_000 },
  workers: 1,
  use: {
    baseURL: testUrl || localApp,
    browserName,
    channel: browserName === "chromium" && testBrowser !== "chromium" ? testBrowser || undefined : undefined,
    trace: process.env.UNALIVE_TEST_TURN_URL || testUrl ? "off" : "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: testUrl ? undefined : [
    { command: "peerjs --host 127.0.0.1 --port 9062 --path /", url: localSignal },
    {
      command: "npm run dev -- --hostname 127.0.0.1 --port 3062",
      url: localApp,
      env: {
        NEXT_PUBLIC_PEER_HOST: "127.0.0.1",
        NEXT_PUBLIC_PEER_PORT: "9062",
        NEXT_PUBLIC_PEER_SECURE: "false",
        NEXT_PUBLIC_PEER_PATH: "/",
        NEXT_PUBLIC_ICE_CONFIG_URL: process.env.UNALIVE_TEST_TURN_URL ? "/__fixtures/ice-config" : "",
      },
    },
  ],
});
