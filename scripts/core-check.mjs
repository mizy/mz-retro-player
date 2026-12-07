import { chromium } from "playwright-core";
import { mkdir, access } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:5173/";
const screenshotDir = resolve(root, process.env.SCREENSHOT_DIR || "screenshots");
const romPath = resolve(root, process.env.TEST_ROM || "tmp/test-roms/nestest.nes");

await mkdir(screenshotDir, { recursive: true });
await access(romPath);

const browser = await chromium.launch({
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
});
const page = await context.newPage();
const consoleErrors = [];
const consoleWarnings = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
  if (message.type() === "warning") consoleWarnings.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(String(error)));

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.setInputFiles("#file-input", romPath);
await page.locator(".rom-card").first().waitFor({ state: "visible", timeout: 20_000 });
await page.locator(".rom-card__main").first().click();

const started = await page
  .waitForFunction(
    () => {
      const frame = document.querySelector("#player-frame");
      const win = frame?.contentWindow;
      const emulator = win?.EJS_emulator;
      return Boolean(emulator && emulator.started);
    },
    undefined,
    { timeout: 150_000, polling: 1000 },
  )
  .then(() => true)
  .catch(() => false);

const loadingVisible = await page.locator("#player-loading").isVisible().catch(() => false);
const loadingText = loadingVisible
  ? await page.locator("#loading-detail").innerText().catch(() => "")
  : "";

if (!started) {
  const shot = resolve(screenshotDir, "03-core-failed.png");
  await page.screenshot({ path: shot, fullPage: true });
  console.error(
    JSON.stringify(
      { started, loadingVisible, loadingText, screenshot: shot, consoleErrors, consoleWarnings },
      null,
      2,
    ),
  );
  await browser.close();
  process.exit(1);
}

const info = await page.evaluate(() => {
  const frame = document.querySelector("#player-frame");
  const win = frame?.contentWindow;
  const emulator = win?.EJS_emulator;
  if (!emulator) return null;
  return {
    core: emulator.getCore ? emulator.getCore(true) : null,
    started: emulator.started,
    paused: emulator.paused,
    canvas: { width: emulator.canvas.width, height: emulator.canvas.height },
    video: emulator.gameManager.getVideoDimensions
      ? {
          width: emulator.gameManager.getVideoDimensions("width"),
          height: emulator.gameManager.getVideoDimensions("height"),
        }
      : null,
  };
});

await page.waitForTimeout(3000);
const screenshot = resolve(screenshotDir, "03-core-running.png");
await page.screenshot({ path: screenshot, fullPage: true });

// 触发一次 SRAM flush，确认存档库存在。
const storage = await page.evaluate(async () => {
  const frame = document.querySelector("#player-frame");
  const emulator = frame?.contentWindow?.EJS_emulator;
  try {
    emulator?.gameManager.saveSaveFiles();
  } catch {
    // ignore
  }
  const databases = indexedDB.databases ? await indexedDB.databases() : [];
  const cachesList = "caches" in window ? await caches.keys() : [];
  return {
    databases: databases.map((db) => db.name),
    caches: cachesList,
  };
});

console.log(
  JSON.stringify(
    { baseUrl, romPath, info, loadingVisible, storage, screenshot, consoleErrors, consoleWarnings },
    null,
    2,
  ),
);

await browser.close();
