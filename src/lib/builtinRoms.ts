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

export type BuiltinDownloadPhase = "download" | "verify" | "cache" | "done";

export interface BuiltinDownloadProgress {
  phase: BuiltinDownloadPhase;
  loaded: number;
  /** Content-Length；缺失时为 null（UI 显示不确定进度）。 */
  total: number | null;
  percent: number | null;
  fromCache: boolean;
}

export type BuiltinProgressHandler = (progress: BuiltinDownloadProgress) => void;

export interface BuiltinDownloadResult {
  blob: Blob;
  fromCache: boolean;
}

const ROM_CACHE_PREFIX = "mz-retro-roms-";
const FALLBACK_ROM_CACHE = "mz-retro-roms-dev";

function absoluteRomUrl(rom: BuiltinRom): string {
  return new URL(romFileUrl(rom), window.location.href).href;
}

function romCacheNames(names: string[]): string[] {
  return names.filter((name) => name.startsWith(ROM_CACHE_PREFIX));
}

function progressPercent(loaded: number, total: number | null): number | null {
  if (total === null || total <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
}

function emitProgress(
  handler: BuiltinProgressHandler | undefined,
  phase: BuiltinDownloadPhase,
  loaded: number,
  total: number | null,
  fromCache: boolean,
): void {
  handler?.({
    phase,
    loaded,
    total,
    percent: progressPercent(loaded, total),
    fromCache,
  });
}

async function readCachedRomResponse(rom: BuiltinRom): Promise<Response | null> {
  if (typeof caches === "undefined") return null;
  try {
    const url = absoluteRomUrl(rom);
    const names = romCacheNames(await caches.keys());
    for (const name of names) {
      const cache = await caches.open(name);
      const hit = await cache.match(url, { ignoreVary: true });
      if (hit) return hit;
    }
  } catch (error) {
    console.warn("[builtin] cache lookup failed", rom.id, error);
  }
  return null;
}

/** 该内置 ROM 是否已落在 CacheStorage 缓存中（只查本地缓存，不发网络请求）。 */
export async function isBuiltinRomCached(rom: BuiltinRom): Promise<boolean> {
  return Boolean(await readCachedRomResponse(rom));
}

async function evictCachedRom(rom: BuiltinRom): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const url = absoluteRomUrl(rom);
    const names = romCacheNames(await caches.keys());
    await Promise.all(
      names.map(async (name) => {
        const cache = await caches.open(name);
        await cache.delete(url, { ignoreVary: true });
      }),
    );
  } catch (error) {
    console.warn("[builtin] cache eviction failed", rom.id, error);
  }
}

async function writeCachedRom(rom: BuiltinRom, blob: Blob): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const names = await caches.keys();
    // 优先复用当前构建的内容哈希缓存；开发模式 / SW 尚未激活时退回页面级缓存。
    const cacheName = romCacheNames(names)[0] ?? FALLBACK_ROM_CACHE;
    const cache = await caches.open(cacheName);
    const headers = new Headers({
      "Content-Type": "application/octet-stream",
      "Content-Length": String(blob.size),
    });
    await cache.put(new Request(absoluteRomUrl(rom)), new Response(blob, { headers }));
  } catch (error) {
    console.warn("[builtin] cache write failed", rom.id, error);
  }
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("当前环境不支持 SHA-256 校验；请通过 HTTPS 或 localhost 访问。");
  }
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function readStreamToBuffer(
  response: Response,
  rom: BuiltinRom,
  onProgress?: BuiltinProgressHandler,
): Promise<{ buffer: ArrayBuffer; loaded: number; total: number | null }> {
  const header = response.headers.get("content-length");
  const parsed = header === null ? NaN : Number(header);
  const total = Number.isFinite(parsed) && parsed > 0 ? parsed : null;

  if (!response.body) {
    const buffer = await response.arrayBuffer();
    const loaded = buffer.byteLength;
    emitProgress(onProgress, "download", loaded, total ?? loaded, false);
    return { buffer, loaded, total: total ?? loaded };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  emitProgress(onProgress, "download", 0, total, false);

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.byteLength === 0) continue;
    chunks.push(value);
    loaded += value.byteLength;
    emitProgress(onProgress, "download", loaded, total, false);
  }

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (loaded === 0) {
    throw new Error(`内置 ROM 下载内容为空（${rom.title}）`);
  }
  return { buffer: bytes.buffer, loaded, total };
}

/**
 * 按需流式下载可再分发的内置 ROM：
 * 1. 先查本地缓存（命中则校验后秒开，不发起网络请求）
 * 2. 否则 fetch + response.body 流式读取并上报进度
 * 3. SHA-256 与 manifest 校验；失败时清除缓存并可重试
 * 4. 校验通过后写入 CacheStorage，供下次离线秒开
 */
export async function downloadBuiltinRom(
  rom: BuiltinRom,
  onProgress?: BuiltinProgressHandler,
): Promise<BuiltinDownloadResult> {
  const cached = await readCachedRomResponse(rom);
  if (cached) {
    try {
      const buffer = await cached.arrayBuffer();
      emitProgress(onProgress, "verify", buffer.byteLength, buffer.byteLength, true);
      const digest = await sha256Hex(buffer);
      if (digest.toLowerCase() === rom.sha256.toLowerCase()) {
        emitProgress(onProgress, "done", buffer.byteLength, buffer.byteLength, true);
        return {
          blob: new Blob([buffer], { type: "application/octet-stream" }),
          fromCache: true,
        };
      }
      console.warn("[builtin] 缓存校验失败，重新下载", rom.id);
      await evictCachedRom(rom);
    } catch (error) {
      console.warn("[builtin] 读取缓存失败，重新下载", rom.id, error);
      await evictCachedRom(rom);
    }
  }

  let response: Response;
  try {
    response = await fetch(romFileUrl(rom), { credentials: "same-origin" });
  } catch (error) {
    console.warn("[builtin] fetch failed", rom.id, error);
    throw new Error(
      navigator.onLine === false
        ? `当前离线，且《${rom.title}》还没有缓存到本机。联网后重试即可。`
        : `下载失败：无法连接服务器（${rom.title}）。请检查网络后重试。`,
    );
  }
  if (!response.ok) {
    throw new Error(`内置 ROM 下载失败（${response.status}）：${rom.title}`);
  }

  const { buffer, loaded, total } = await readStreamToBuffer(response, rom, onProgress);
  emitProgress(onProgress, "verify", loaded, total ?? loaded, false);
  const digest = await sha256Hex(buffer);
  if (digest.toLowerCase() !== rom.sha256.toLowerCase()) {
    await evictCachedRom(rom);
    throw new Error(`SHA-256 校验失败：${rom.title} 文件可能损坏，请重试。`);
  }
  if (loaded !== rom.size) {
    console.warn(
      `[builtin] ${rom.id} 大小与 manifest 不一致：${loaded} != ${rom.size}`,
    );
  }

  emitProgress(onProgress, "cache", loaded, total ?? loaded, false);
  const blob = new Blob([buffer], { type: "application/octet-stream" });
  await writeCachedRom(rom, blob);
  emitProgress(onProgress, "done", loaded, total ?? loaded, false);
  return { blob, fromCache: false };
}

/** 兼容旧调用：读取内置 ROM（走同一套缓存 + 校验 + 流式下载）。 */
export async function fetchBuiltinRomBlob(rom: BuiltinRom): Promise<Blob> {
  const result = await downloadBuiltinRom(rom);
  return result.blob;
}
