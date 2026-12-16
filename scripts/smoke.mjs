import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:5173/";
const screenshotDir = resolve(root, process.env.SCREENSHOT_DIR || "screenshots");
const fixtureDir = resolve(root, "tmp/mock-roms");

await mkdir(screenshotDir, { recursive: true });
await mkdir(fixtureDir, { recursive: true });

const nesFixture = resolve(fixtureDir, "Pixel Quest (USA) [!].nes");
const gbaFixture = resolve(fixtureDir, "Tiny Racer Demo (Europe) (En,Fr).gba");
await writeFile(nesFixture, randomBytes(24 * 1024));
await writeFile(gbaFixture, randomBytes(128 * 1024));

const browser = await chromium.launch({
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
});
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(String(error)));

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.locator("#featured-view").waitFor({ state: "visible" });
await page.locator(".featured-card").first().waitFor({ state: "visible" });
const homeShot = resolve(screenshotDir, "01-home.png");
await page.screenshot({ path: homeShot, fullPage: true });

const homeTitle = await page.locator("#home-title").innerText();
const featuredCount = await page.locator("#featured-view .featured-card").count();
if (featuredCount < 1) throw new Error(`expected built-in cards, got ${featuredCount}`);
const filterCount = await page.locator("#platform-filters .filter-chip").count();
if (filterCount !== 6) throw new Error(`expected 6 platform filters, got ${filterCount}`);

await page.setInputFiles("#file-input", [nesFixture, gbaFixture]);
await page.locator(".rom-card").first().waitFor({ state: "visible" });
await page.waitForFunction(
  () => document.querySelectorAll(".rom-card").length === 2,
  undefined,
  { timeout: 15_000 },
);
await page.waitForFunction(
  () => document.querySelector("#storage-usage")?.textContent !== "统计中…",
  undefined,
  { timeout: 15_000 },
).catch(() => {});
await page.waitForTimeout(500);

const cards = await page.locator(".rom-card").evaluateAll((elements) =>
  elements.map((element) => ({
    title: element.querySelector(".rom-card__title")?.textContent?.trim() || "",
    platform: element.querySelector(".platform-chip")?.textContent?.trim() || "",
  })),
);
const countLabel = await page.locator("#rom-count").innerText();
const librarySize = await page.locator("#library-size").innerText();
const usage = await page.locator("#storage-usage").innerText();
const libraryShot = resolve(screenshotDir, "02-library.png");
await page.screenshot({ path: libraryShot, fullPage: true });

if (!cards.some((card) => card.title === "Pixel Quest")) {
  throw new Error(`NES title cleaning failed: ${JSON.stringify(cards)}`);
}
if (!cards.some((card) => card.title === "Tiny Racer Demo")) {
  throw new Error(`GBA title cleaning failed: ${JSON.stringify(cards)}`);
}
if (!cards.some((card) => card.platform === "GBA")) {
  throw new Error(`GBA platform detection failed: ${JSON.stringify(cards)}`);
}

const result = {
  baseUrl,
  homeTitle,
  featuredCount,
  platformFilters: filterCount,
  countLabel,
  librarySize,
  usage,
  cards,
  screenshots: { home: homeShot, library: libraryShot },
  consoleErrors,
};
console.log(JSON.stringify(result, null, 2));

await browser.close();
