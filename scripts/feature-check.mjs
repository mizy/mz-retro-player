import { chromium } from "playwright-core";
import { mkdir, access, stat } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:5173/";
const romPath = resolve(root, process.env.TEST_ROM || "tmp/test-roms/nestest.nes");
const artifactDir = resolve(root, "tmp/artifacts");
await mkdir(artifactDir, { recursive: true });
await access(romPath);

const browser = await chromium.launch({
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  acceptDownloads: true,
});
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(String(error)));

const emulatorState = () =>
  page.evaluate(() => {
    const emulator = document.querySelector("#player-frame")?.contentWindow?.EJS_emulator;
    if (!emulator) return null;
    return {
      paused: emulator.paused,
      fastForward: emulator.isFastForward,
      volume: emulator.volume,
      started: emulator.started,
    };
  });

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.setInputFiles("#file-input", romPath);
await page.locator(".rom-card").first().waitFor({ timeout: 20_000 });
await page.locator(".rom-card__main").first().click();
await page.waitForFunction(
  () => document.querySelector("#player-frame")?.contentWindow?.EJS_emulator?.started,
  undefined,
  { timeout: 150_000, polling: 1000 },
);
await page.locator("#player-loading").waitFor({ state: "hidden", timeout: 15_000 });

const results = { baseUrl, romPath, checks: {} };

await page.locator("#player-pause").click();
await page.waitForTimeout(400);
results.checks.pause = await emulatorState();
if (!results.checks.pause?.paused) throw new Error("pause did not take effect");

await page.locator("#player-pause").click();
await page.waitForTimeout(300);
results.checks.resume = await emulatorState();
if (results.checks.resume?.paused) throw new Error("resume did not take effect");

await page.locator("#player-ff").click();
await page.waitForTimeout(300);
results.checks.fastForwardOn = await emulatorState();
if (!results.checks.fastForwardOn?.fastForward) throw new Error("fast forward did not turn on");
await page.locator("#player-ff").click();
await page.waitForTimeout(300);
results.checks.fastForwardOff = await emulatorState();
if (results.checks.fastForwardOff?.fastForward) throw new Error("fast forward did not turn off");

await page.locator("#player-volume").evaluate((element) => {
  element.value = "20";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(400);
results.checks.volume = await emulatorState();
if (Math.abs((results.checks.volume?.volume ?? 0) - 0.2) > 0.02) {
  throw new Error(`volume did not apply: ${results.checks.volume?.volume}`);
}

const [screenshotDownload] = await Promise.all([
  page.waitForEvent("download", { timeout: 20_000 }),
  page.locator("#player-screenshot").click(),
]);
const screenshotPath = resolve(artifactDir, "manual-screenshot.png");
await screenshotDownload.saveAs(screenshotPath);
results.checks.screenshot = {
  suggestedFilename: screenshotDownload.suggestedFilename(),
  size: (await stat(screenshotPath)).size,
};

const [stateDownload] = await Promise.all([
  page.waitForEvent("download", { timeout: 20_000 }),
  page.locator("#player-save").click(),
]);
const statePath = resolve(artifactDir, "manual-save.state");
await stateDownload.saveAs(statePath);
results.checks.stateExport = {
  suggestedFilename: stateDownload.suggestedFilename(),
  size: (await stat(statePath)).size,
};
if (results.checks.stateExport.size < 100) throw new Error("exported state is too small");

await page.setInputFiles("#state-input", statePath);
await page
  .locator(".toast")
  .filter({ hasText: "存档已载入" })
  .waitFor({ state: "visible", timeout: 20_000 });
results.checks.stateImport = "ok";

await page.locator("#player-back").click();
await page.locator("#player").waitFor({ state: "hidden", timeout: 20_000 });
await page.locator("#library-view").waitFor({ state: "visible", timeout: 15_000 });

const dbRows = await page.evaluate(async () => {
  const db = await new Promise((resolve) => {
    const request = indexedDB.open("mz-retro-player");
    request.onsuccess = () => resolve(request.result);
  });
  const transaction = db.transaction("roms", "readonly");
  return new Promise((resolve) => {
    const request = transaction.objectStore("roms").getAll();
    request.onsuccess = () => resolve(request.result);
  });
});
results.checks.lastPlayed = dbRows.map((row) => ({ title: row.title, lastPlayedAt: row.lastPlayedAt }));
if (!dbRows[0]?.lastPlayedAt) throw new Error("lastPlayedAt was not persisted");

await page.locator(".rom-card__delete").first().click();
await page.locator("#confirm-dialog").waitFor({ state: "visible" });
await page.locator("#confirm-ok").click();
await page.locator("#empty-state").waitFor({ state: "visible", timeout: 15_000 });
results.checks.deleteRom = "ok";

results.consoleErrors = consoleErrors;
console.log(JSON.stringify(results, null, 2));
await browser.close();
