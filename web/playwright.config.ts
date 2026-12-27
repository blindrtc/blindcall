import { defineConfig, devices } from "@playwright/test";

const SERVER = 8147;
const MEDIA = 8148;
const APP = 4174;
const FILES = 8150;
/** A server that lets only who knows its password open a room. */
export const closed = { port: 8149, password: "long enough to be one" };

/** Cameras and microphones that are always there, without a prompt. */
const launchOptions = {
  args: [
    "--use-fake-device-for-media-stream=device-count=2",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
};

function server(port: number, media: string, password = "") {
  const settings = {
    BLINDRTC_LISTEN: `127.0.0.1:${port}`,
    BLINDRTC_MEDIA_ADDRESS: media,
    ...(password && { BLINDRTC_CREATE_PASSWORD: password }),
  };
  return {
    command: `docker run --rm --init --network host ${Object.keys(settings).map((name) => `-e ${name}`).join(" ")} ghcr.io/blindrtc/blindrtc-server:0.1.1`,
    env: settings,
    port,
    reuseExistingServer: false,
    timeout: 120_000,
    // Killed outright, docker would leave the container running.
    gracefulShutdown: { signal: "SIGTERM" as const, timeout: 5_000 },
  };
}

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${APP}/` },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions } },
    // The one people have, which is ahead of Playwright's own.
    { name: "chrome", use: { ...devices["Desktop Chrome"], launchOptions, channel: "chrome" } },
  ],
  webServer: [
    server(SERVER, `127.0.0.1:${MEDIA}`),
    server(closed.port, "127.0.0.1:0", closed.password),
    {
      command: `docker build -q --network host -t blindcall-files:test ../files && docker run --rm --init --network host -e FILES_LISTEN=127.0.0.1:${FILES} -e FILES_SERVER=127.0.0.1:${SERVER} -e FILES_MAX_MB=1 blindcall-files:test`,
      port: FILES,
      reuseExistingServer: false,
      timeout: 600_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
    {
      command: "npm run build && npm run preview",
      env: {
        VITE_BLINDRTC_SERVER: `ws://127.0.0.1:${SERVER}/`,
        FILES_SERVICE: `http://127.0.0.1:${FILES}`,
      },
      port: APP,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
