const { test, expect } = require("@playwright/test");

// Boot / menu smoke tests against the real game (index.html).
// The game boots Phaser, preloads all assets, and lands on MenuScene.

test.describe("boot and menu", () => {
  test("boots to the menu without page errors", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("/");
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const game = window.jumpGooberJumpGame;
            const menu = game && game.scene.getScene("MenuScene");
            return Boolean(game && menu && menu.scene.isActive());
          }),
        { timeout: 120000, message: "MenuScene active" }
      )
      .toBe(true);
    expect(errors).toEqual([]);
  });

  test("menu exposes the main menu options", async ({ page }) => {
    await page.goto("/");
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const main = window.jumpDieCreateMain;
            return Boolean(main && main.curfunction && main.curfunction.menubuttonwrapper);
          }),
        { timeout: 120000, message: "menu options present" }
      )
      .toBe(true);
  });
});
