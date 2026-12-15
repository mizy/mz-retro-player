#!/usr/bin/env node
/**
 * 校验内置 ROM 的合法性与完整性。
 *
 * 用法：
 *   node scripts/check-builtin-roms.mjs
 *   node scripts/check-builtin-roms.mjs --manifest public/roms/manifest.json
 *
 * 检查项：
 *   - manifest 存在且可解析
 *   - 必填字段齐全且非空（含作者、许可证、来源 URL、许可证链接、SHA256）
 *   - platform / file 路径合法且文件存在，扩展名与平台一致
 *   - cover 位于 covers/ 下、为 WebP 且文件存在、体积合理
 *   - size 与 sha256 和实际文件一致
 *   - id / file / sha256 / licenseUrl 不重复且合法
 *   - CREDITS.md 记录每款 ROM 的标题与 SHA256
 *   - 总大小不超过 20MB，并打印总大小
 */
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const manifestArgIndex = args.indexOf("--manifest");
const manifestPath = resolve(
  root,
  manifestArgIndex >= 0 && args[manifestArgIndex + 1]
    ? args[manifestArgIndex + 1]
    : "public/roms/manifest.json",
);
const romRoot = dirname(manifestPath);
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const MAX_COVER_BYTES = 180 * 1024;
const REQUIRED_FIELDS = [
  "id",
  "title",
  "platform",
  "file",
  "cover",
  "size",
  "sha256",
  "author",
  "license",
  "sourceUrl",
  "licenseUrl",
  "description",
];
const PLATFORMS = new Set(["nes", "snes", "gb", "gba", "md", "arcade"]);
const PLATFORM_EXTENSIONS = {
  nes: new Set(["nes"]),
  snes: new Set(["sfc", "smc", "snes", "fig", "swc"]),
  gb: new Set(["gb", "gbc"]),
  gba: new Set(["gba"]),
  md: new Set(["md", "gen", "smd", "bin"]),
  arcade: new Set(["zip"]),
};

const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "?";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

async function sha256File(path) {
  const buffer = await readFile(path);
  return createHash("sha256").update(buffer).digest("hex");
}

let manifest;
try {
  manifest = JSON.parse(await readFile(manifestPath, "utf8"));
} catch (error) {
  console.error(`✗ 无法读取或解析 manifest：${manifestPath}`);
  console.error(`  ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const roms = Array.isArray(manifest) ? manifest : manifest.roms;
if (!Array.isArray(roms) || roms.length === 0) {
  console.error("✗ manifest 缺少非空的 roms 数组");
  process.exit(1);
}

const creditsPath = resolve(romRoot, "CREDITS.md");
let creditsText = "";
try {
  creditsText = await readFile(creditsPath, "utf8");
} catch {
  fail("未找到 CREDITS.md，无法核对逐款标题与 SHA256");
}

const ids = new Set();
const files = new Set();
const sha256s = new Map();
const platformCounts = new Map();
let totalBytes = 0;

for (const [index, rom] of roms.entries()) {
  const label = rom?.id || rom?.title || `#${index + 1}`;

  if (!rom || typeof rom !== "object" || Array.isArray(rom)) {
    fail(`${label}: 条目不是对象`);
    continue;
  }

  for (const field of REQUIRED_FIELDS) {
    if (!(field in rom)) {
      fail(`${label}: 缺少字段 ${field}`);
      continue;
    }
    if (field === "size") {
      if (!Number.isInteger(rom.size) || rom.size <= 0) {
        fail(`${label}: size 必须是正整数`);
      }
    } else if (typeof rom[field] !== "string" || rom[field].trim() === "") {
      fail(`${label}: ${field} 不能为空`);
    }
  }

  if (typeof rom.id === "string") {
    if (ids.has(rom.id)) fail(`${label}: id 重复`);
    ids.add(rom.id);
  }

  if (typeof rom.sha256 === "string" && /^[a-f0-9]{64}$/i.test(rom.sha256)) {
    const digest = rom.sha256.toLowerCase();
    const previous = sha256s.get(digest);
    if (previous) fail(`${label}: sha256 与 ${previous} 重复`);
    else sha256s.set(digest, label);
  }

  if (typeof rom.licenseUrl === "string") {
    const value = rom.licenseUrl.trim();
    if (/^https?:\/\//i.test(value)) {
      // 外部许可证链接，构建期不联网校验。
    } else {
      const normalizedLicense = value.replaceAll("\\", "/");
      const licensePath = resolve(romRoot, normalizedLicense);
      if (
        normalizedLicense.startsWith("/") ||
        normalizedLicense.split("/").includes("..") ||
        !licensePath.startsWith(romRoot + sep)
      ) {
        fail(`${label}: licenseUrl 必须是 http(s) URL 或 roms/ 下的相对路径`);
      } else {
        try {
          const licenseInfo = await stat(licensePath);
          if (!licenseInfo.isFile()) fail(`${label}: licenseUrl 指向的不是文件（${value}）`);
        } catch {
          fail(`${label}: licenseUrl 指向的许可证文件不存在（${value}）`);
        }
      }
    }
  }

  if (
    typeof rom.downloadUrl === "string" &&
    rom.downloadUrl.trim() !== "" &&
    !/^https?:\/\//i.test(rom.downloadUrl)
  ) {
    fail(`${label}: downloadUrl 必须是 http(s) URL`);
  }

  if (typeof rom.cover === "string" && rom.cover.trim() !== "") {
    const normalizedCover = rom.cover.replaceAll("\\", "/");
    if (
      normalizedCover.startsWith("/") ||
      normalizedCover.split("/").includes("..") ||
      normalizedCover.includes("\0") ||
      !normalizedCover.startsWith("covers/") ||
      !normalizedCover.toLowerCase().endsWith(".webp")
    ) {
      fail(`${label}: cover 必须是 roms/covers/ 下的 .webp 相对路径`);
    } else {
      const coverPath = resolve(romRoot, normalizedCover);
      if (!coverPath.startsWith(romRoot + sep)) {
        fail(`${label}: cover 解析后逃出了 roms 目录`);
      } else {
        try {
          const coverInfo = await stat(coverPath);
          if (!coverInfo.isFile()) {
            fail(`${label}: cover 不是普通文件（${normalizedCover}）`);
          } else if (coverInfo.size === 0) {
            fail(`${label}: cover 是空文件（${normalizedCover}）`);
          } else if (coverInfo.size > MAX_COVER_BYTES) {
            fail(
              `${label}: cover 体积 ${formatBytes(coverInfo.size)} 超过上限 ${formatBytes(MAX_COVER_BYTES)}`,
            );
          }
        } catch {
          fail(`${label}: cover 文件不存在（${normalizedCover}）`);
        }
      }
    }
  }

  if (typeof rom.platform === "string") {
    if (!PLATFORMS.has(rom.platform)) {
      fail(`${label}: 未知平台 ${rom.platform}`);
    } else {
      platformCounts.set(rom.platform, (platformCounts.get(rom.platform) || 0) + 1);
    }
  }

  if (typeof rom.license === "string") {
    const normalized = rom.license.trim().toLowerCase();
    if (["unknown", "todo", "tbd", "n/a", "none", "?"].includes(normalized)) {
      fail(`${label}: license 不是有效许可证声明：「${rom.license}」`);
    }
  }

  if (typeof rom.sourceUrl === "string" && !/^https?:\/\//i.test(rom.sourceUrl)) {
    fail(`${label}: sourceUrl 必须是 http(s) URL`);
  }

  if (typeof rom.sha256 === "string" && !/^[a-f0-9]{64}$/i.test(rom.sha256)) {
    fail(`${label}: sha256 必须是 64 位十六进制`);
  }

  if (typeof rom.file !== "string" || rom.file.trim() === "") continue;

  const normalizedFile = rom.file.replaceAll("\\", "/");
  if (
    normalizedFile.startsWith("/") ||
    normalizedFile.split("/").includes("..") ||
    normalizedFile.includes("\0")
  ) {
    fail(`${label}: file 必须是 roms/ 下的相对路径`);
    continue;
  }

  const extension = normalizedFile.includes(".")
    ? normalizedFile.split(".").pop().toLowerCase()
    : "";
  const allowedExtensions = PLATFORM_EXTENSIONS[rom.platform];
  if (allowedExtensions && !allowedExtensions.has(extension)) {
    fail(`${label}: 扩展名 .${extension || "?"} 与平台 ${rom.platform} 不一致`);
  }

  if (files.has(normalizedFile)) fail(`${label}: file 重复（${normalizedFile}）`);
  files.add(normalizedFile);

  const absolute = resolve(romRoot, normalizedFile);
  if (!absolute.startsWith(romRoot + sep)) {
    fail(`${label}: file 解析后逃出了 roms 目录`);
    continue;
  }

  let info;
  try {
    info = await stat(absolute);
  } catch {
    fail(`${label}: 文件不存在（${normalizedFile}）`);
    continue;
  }

  if (!info.isFile()) {
    fail(`${label}: 不是普通文件（${normalizedFile}）`);
    continue;
  }

  totalBytes += info.size;
  if (info.size !== rom.size) {
    fail(`${label}: size 不匹配（manifest ${rom.size}，实际 ${info.size}）`);
  }

  const digest = await sha256File(absolute);
  if (digest.toLowerCase() !== String(rom.sha256).toLowerCase()) {
    fail(`${label}: sha256 不匹配（manifest ${rom.sha256}，实际 ${digest}）`);
  }

  if (creditsText) {
    if (!creditsText.includes(rom.title)) {
      fail(`${label}: CREDITS.md 未记录标题「${rom.title}」`);
    }
    if (!creditsText.toLowerCase().includes(String(rom.sha256).toLowerCase())) {
      fail(`${label}: CREDITS.md 未记录 SHA256 ${rom.sha256}`);
    }
  }

  console.log(
    `  ✓ ${String(rom.title).padEnd(28)} ${String(rom.platform).toUpperCase().padEnd(4)} ` +
      `${formatBytes(info.size).padStart(9)}  ${rom.license}`,
  );
}

if (typeof manifest.totalSize === "number" && manifest.totalSize !== totalBytes) {
  warn(
    `manifest.totalSize=${manifest.totalSize} 与实际总大小 ${totalBytes} 不一致；建议更新为实际值`,
  );
}

if (totalBytes > MAX_TOTAL_BYTES) {
  fail(
    `总大小 ${formatBytes(totalBytes)} 超过上限 ${formatBytes(MAX_TOTAL_BYTES)}`,
  );
}

if (platformCounts.size < 4) {
  fail(`平台覆盖不足：只有 ${platformCounts.size} 个平台，至少需要 4 个`);
}

console.log("");
console.log(`ROM 数量：${roms.length}`);
console.log(
  `平台覆盖：${[...platformCounts.entries()]
    .map(([platform, count]) => `${platform.toUpperCase()}×${count}`)
    .join("  ")}`,
);
console.log(`总大小：${formatBytes(totalBytes)}（${totalBytes} bytes）`);

for (const message of warnings) console.warn(`⚠ ${message}`);

if (errors.length > 0) {
  console.error("");
  for (const message of errors) console.error(`✗ ${message}`);
  console.error(`\n内置 ROM 校验失败：${errors.length} 个问题`);
  process.exit(1);
}

console.log("\n✓ 内置 ROM 校验通过");
