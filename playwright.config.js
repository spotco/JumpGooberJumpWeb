const path = require("path");
const { defineConfig } = require("@playwright/test");

const port = Number(process.env.PLAYWRIGHT_PORT || "8123");
const repoRoot = __dirname;
// Allow the dispatcher to provide an installed Chrome/Brave executable
// per worker (mirrors ../dropbox_browser/playwright.config.js).
const browserExecutable =
  process.env.JUMPGOOBER_BROWSER_EXECUTABLE ||
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  "";

module.exports = defineConfig({
  testDir: path.join(repoRoot, "tests", "e2e"),
  timeout: 120000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "on-first-retry",
    launchOptions: {
      args: ["--autoplay-policy=no-user-gesture-required"],
      ...(browserExecutable ? { executablePath: browserExecutable } : {}),
    },
  },
  webServer: {
    command: `python3 -m http.server ${port} --bind 127.0.0.1`,
    url: `http://127.0.0.1:${port}/index.html`,
    reuseExistingServer: true,
    timeout: 30000,
  },
  projects: [
    {
      name: "game",
      testMatch: /game-.*\.spec\.js$/,
    },
  ],
});
