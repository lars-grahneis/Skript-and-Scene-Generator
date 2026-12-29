import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { starteApp, demoProjekt, browser } from "./acceptance/helfer.mjs";
let app, chrome;
before(async () => {
  chrome = await browser();
  assert.ok(chrome, "Chromium is required");
  app = await starteApp();
});
after(async () => {
  await chrome?.close();
  await app?.stopp();
});
test("A moved scene stays in place on screen and keeps the focus", async () => {
  const p = await demoProjekt(app);
  const page = await chrome.newPage({ viewport: { width: 1280, height: 860 } });
  await page.goto(app.basis + "/#/projekt/" + p.id + "/szenen");
  const [first, second] = p.fassungen.youtube.szenen.map((s) => s.id);
  const card = page.locator('[data-szene-id="' + first + '"]');
  const place = async () => ({
    top: Math.round((await card.boundingBox()).y),
    index: await page
      .getByTestId("szene")
      .evaluateAll(
        (all, id) => all.findIndex((x) => x.dataset.szeneId === id),
        first,
      ),
    focused: await card.evaluate((x) => x.contains(document.activeElement)),
  });
  await card.waitFor();
  const { top } = await place();
  const near = (a) =>
    assert.ok(Math.abs(a - top) <= 2, a + " instead of " + top);
  // Two presses at the same spot move the same scene twice.
  for (const index of [1, 2]) {
    await card.getByTestId("szene-runter").click();
    const now = await place();
    near(now.top);
    assert.equal(now.index, index);
    assert.ok(now.focused);
  }
  // Back to the front: the upward button is now disabled, the focus stays.
  for (const index of [1, 0]) {
    await card.getByTestId("szene-hoch").click();
    const now = await place();
    assert.equal(now.index, index);
    assert.ok(now.focused);
  }
  assert.equal(
    await page.getByTestId("szene").nth(1).getAttribute("data-szene-id"),
    second,
  );
  await page.close();
});
