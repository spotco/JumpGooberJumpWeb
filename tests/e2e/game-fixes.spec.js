const { test, expect } = require("@playwright/test");

// Regression tests for the 2026-12-10 follow-ups in
// plans/2026-12-02-in-game-fixes-and-visual-parity.md:
//   1. World 2 vertical tracks: dashed line alignment/rendering
//   2. Boost fruit: missing alpha (wrong texture)
//   3. World 3 turret: RocketLauncher/Rocket missile had no collision
//
// These drive the existing deterministic harness (test/e2e/harness.html),
// which steps GameEngine.tick() manually and reports DONE|<json> in
// #e2e-results. The harness runs the full TESTS list; this spec asserts
// the four new checks pass (and, as a guard, that no test regressed).

const FIX_NAMES = [
  "track-vertical-dashes-aligned",
  "boostfruit-uses-real-fruit-texture",
  "boostfruit-eat-grants-boost-and-fades",
  "rocketlauncher-fires-and-rocket-hits-player",
  "trackwall-four-corner-bolts",
  "background-from-xml-bg-attribute",
  "background-from-xml-bg-attribute-3",
  "background-usebg-beats-xml-bg",
  "background-defaults-to-bg1",
];

async function runHarness(page) {
  await page.goto("/test/e2e/harness.html");
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const el = document.getElementById("e2e-results");
          return el && el.textContent.startsWith("DONE|") ? el.textContent : "";
        }),
      { timeout: 180000, message: "harness DONE" }
    )
    .not.toBe("");
  const text = await page.evaluate(
    () => document.getElementById("e2e-results").textContent
  );
  return JSON.parse(text.slice("DONE|".length));
}

test.describe("2026-12-10 follow-up fixes", () => {
  test("track dashes, boostfruit alpha, and rocket collision all pass", async ({
    page,
  }) => {
    const data = await runHarness(page);
    const byName = new Map(data.tests.map((t) => [t.name, t]));
    for (const name of FIX_NAMES) {
      const t = byName.get(name);
      expect(t, `harness ran ${name}`).toBeTruthy();
      expect(t.pass, `${name}: ${t.details}`).toBe(true);
    }
  });

  test("no harness test regressed", async ({ page }) => {
    const data = await runHarness(page);
    const failed = data.tests.filter((t) => !t.pass);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
  });
});
