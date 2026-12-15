import { extensionOf, PLATFORMS, type PlatformId } from "./platforms";

/**
 * 内置精选 ROM 的 manifest 条目。
 *
 * 这些 ROM 以同源静态文件分发，不写入 IndexedDB 的 RomMeta 记录；
 * 只有用户点「加入我的卡带架」时，才会复制成一条普通用户卡带。
 */
export interface BuiltinRom {
  id: string;
  title: string;
  platform: PlatformId;
  file: string;
  size: number;
  sha256: string;
  /** 真实游戏画面封面；旧 manifest 或加载失败时由前端程序化图回退。 */
  cover?: string;
  author: string;
  license: string;
  sourceUrl: string;
  licenseUrl: string;
  description: string;
  downloadUrl?: string;
}

export interface BuiltinManifest {
  schemaVersion?: number;
  generatedAt?: string;
  licensePolicy?: string;
  totalSize?: number;
  roms: BuiltinRom[];
}

const BASE_URL = import.meta.env.BASE_URL;
const MANIFEST_URL = `${BASE_URL}roms/manifest.json`;

let manifestPromise: Promise<BuiltinRom[]> | null = null;

function isSafeRelativeFile(file: string): boolean {
  return (
    file.trim() !== "" &&
    !file.startsWith("/") &&
    !file.includes("\0") &&
    !file.replaceAll("\\", "/").split("/").includes("..")
  );
}

function normalizeBuiltinRom(value: unknown): BuiltinRom | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const platform = record.platform;
  if (typeof platform !== "string" || !(platform in PLATFORMS)) return null;

  const required = [
    "id",
    "title",
    "file",
    "author",
    "license",
    "sourceUrl",
    "licenseUrl",
    "description",
  ] as const;
  for (const key of required) {
    if (typeof record[key] !== "string" || record[key].trim() === "") return null;
  }
  if (typeof record.size !== "number" || !Number.isFinite(record.size) || record.size <= 0) {
    return null;
  }
  if (typeof record.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(record.sha256)) {
    return null;
  }
  if (!isSafeRelativeFile(record.file as string)) return null;
  let cover: string | undefined;
  if (typeof record.cover === "string" && record.cover.trim() !== "") {
    const normalizedCover = record.cover.replaceAll("\\", "/");
    if (
      isSafeRelativeFile(normalizedCover) &&
      normalizedCover.startsWith("covers/") &&
      normalizedCover.endsWith(".webp")
    ) {
      cover = normalizedCover;
    }
  }

  return {
    id: record.id as string,
    title: record.title as string,
    platform: platform as PlatformId,
    file: record.file as string,
    size: record.size,
    sha256: record.sha256,
    cover,
    author: record.author as string,
    license: record.license as string,
    sourceUrl: record.sourceUrl as string,
    licenseUrl: record.licenseUrl as string,
    description: record.description as string,
    downloadUrl: typeof record.downloadUrl === "string" ? record.downloadUrl : undefined,
  };
}

async function fetchBuiltinManifest(): Promise<BuiltinRom[]> {
  const response = await fetch(MANIFEST_URL, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`内置 ROM manifest 加载失败（${response.status}）`);
  }

  const data = (await response.json()) as BuiltinManifest | BuiltinRom[];
  const rows = Array.isArray(data) ? data : data.roms;
  if (!Array.isArray(rows)) throw new Error("内置 ROM manifest 格式不正确");

  const roms: BuiltinRom[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const rom = normalizeBuiltinRom(row);
    if (!rom || seen.has(rom.id)) {
      console.warn("[builtin] skipped invalid manifest entry", row);
      continue;
    }
    seen.add(rom.id);
    roms.push(rom);
  }

  if (roms.length === 0) throw new Error("内置 ROM manifest 中没有可用条目");
  return roms;
}

/** 懒加载 `public/roms/manifest.json`；失败后允许下次重试。 */
export function loadBuiltinRoms(): Promise<BuiltinRom[]> {
  if (!manifestPromise) {
    manifestPromise = fetchBuiltinManifest().catch((error) => {
      manifestPromise = null;
      throw error;
    });
  }
  return manifestPromise;
}

export function romFileUrl(rom: BuiltinRom): string {
  return `${BASE_URL}roms/${rom.file.replace(/^\/+/, "")}`;
}

export function romCoverUrl(rom: BuiltinRom): string {
  return rom.cover ? `${BASE_URL}roms/${rom.cover.replace(/^\/+/, "")}` : "";
}

/** 许可证链接可以是外部 URL，也可以是 `public/roms/licenses/` 下的相对路径。 */
export function romLicenseUrl(rom: BuiltinRom): string {
  if (/^https?:\/\//i.test(rom.licenseUrl)) return rom.licenseUrl;
  return `${BASE_URL}roms/${rom.licenseUrl.replace(/^\/+/, "")}`;
}

export function romFileName(rom: BuiltinRom): string {
  return rom.file.split("/").pop() || `${rom.id}.rom`;
}

export function romFileExt(rom: BuiltinRom): string {
  return extensionOf(rom.file) || rom.platform;
}

/**
 * 从同源静态路径读取内置 ROM。
 * Service Worker 会把 `/roms/` 请求按需放进运行时缓存，断网后仍可重玩。
 */
export async function fetchBuiltinRomBlob(rom: BuiltinRom): Promise<Blob> {
  const response = await fetch(romFileUrl(rom), { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`内置 ROM 加载失败（${response.status}）`);
  }
  const blob = await response.blob();
  if (blob.size !== rom.size) {
    console.warn(
      `[builtin] ${rom.id} 大小与 manifest 不一致：${blob.size} != ${rom.size}`,
    );
  }
  return blob;
}
