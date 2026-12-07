import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const outDir = resolve(root, "public/icons");
await mkdir(outDir, { recursive: true });

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0b0f14"/>
  <rect x="9" y="20" width="46" height="25" rx="7" fill="#d7f25c"/>
  <rect x="14" y="25" width="15" height="15" rx="3" fill="#10151b"/>
  <rect x="19" y="28" width="5" height="9" fill="#d7f25c"/>
  <rect x="17" y="30" width="9" height="5" fill="#d7f25c"/>
  <circle cx="44" cy="30" r="4" fill="#10151b"/>
  <circle cx="51" cy="37" r="4" fill="#10151b"/>
  <rect x="28" y="45" width="8" height="5" rx="2" fill="#d7f25c"/>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
await page.setContent(
  `<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;background:#0b0f14}svg{display:block;width:100%;height:100%}</style></head><body>${svg}</body></html>`,
);

await page.screenshot({ path: resolve(outDir, "icon-512.png") });
await page.setViewportSize({ width: 192, height: 192 });
await page.screenshot({ path: resolve(outDir, "icon-192.png") });

// maskable：保留安全边距，背景铺满，避免被系统裁成危险区。
await page.setViewportSize({ width: 512, height: 512 });
await page.setContent(
  `<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;background:#0b0f14}svg{display:block;width:100%;height:100%;padding:64px;box-sizing:border-box}</style></head><body>${svg}</body></html>`,
);
await page.screenshot({ path: resolve(outDir, "icon-maskable-512.png") });

await browser.close();
console.log("icons written to", outDir);
