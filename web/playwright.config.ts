import { defineConfig, devices } from "@playwright/test";

const SERVER = 8147;
const MEDIA = 8148;
const APP = 4174;

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${APP}/` },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Cameras and microphones that are always there, without a prompt.
        launchOptions: {
          args: [
            "--use-fake-device-for-media-stream=device-count=2",
            "--use-fake-ui-for-media-stream",
            "--autoplay-policy=no-user-gesture-required",
          ],
        },
      },
    },
  ],
  webServer: [
    {
      command: "cargo run -q -p blindrtc-server",
      cwd: "../../blindrtc",
      env: {
        BLINDRTC_LISTEN: `127.0.0.1:${SERVER}`,
        BLINDRTC_MEDIA_ADDRESS: `127.0.0.1:${MEDIA}`,
      },
      port: SERVER,
      reuseExistingServer: false,
      timeout: 300_000,
    },
    {
      command: "npm run build && npm run preview",
      env: { VITE_BLINDRTC_SERVER: `ws://127.0.0.1:${SERVER}/` },
      port: APP,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
