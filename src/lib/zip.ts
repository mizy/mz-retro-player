import { detectPlatform } from "./platforms";

/** 单个 ZIP 条目（仅保留可识别的 ROM 文件）。 */
export interface ZipRomEntry {
  /** 解压出的 ROM 文件（文件名为原始 basename）。 */
  file: File;
  /** ZIP 内的相对路径，用于提示与去重。 */
  path: string;
}

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED = 512 * 1024 * 1024;
const MAX_ENTRIES = 600;

function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  if (utf8Flag) return new TextDecoder("utf-8").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("gbk").decode(bytes);
    } catch {
      return new TextDecoder("latin1").decode(bytes);
    }
  }
}

function baseName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] ?? path;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const copy = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  const stream = new Blob([copy]).stream().pipeThrough(
    new DecompressionStream("deflate-raw"),
  );
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * 从 ZIP 里提取可识别的 ROM（NES / SNES / GB / GBA / MD 等）。
 * 不解压嵌套 zip（街机 ROM set 仍按单个 .zip 导入）；跳过目录、隐藏文件与 `__MACOSX`。
 * 只做本地解压，不发起任何网络请求。
 */
export async function extractRomsFromZip(file: File): Promise<ZipRomEntry[]> {
  if (file.size > MAX_ARCHIVE_BYTES) {
    throw new Error("ZIP 超过 512 MB 上限");
  }
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // 找 End of Central Directory（最后 22~65557 字节）
  const searchStart = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= searchStart; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIG) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0) throw new Error("不是有效的 ZIP 文件");

  const totalEntries = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    throw new Error("暂不支持 ZIP64 压缩包");
  }
  if (cdOffset + cdSize > bytes.length) throw new Error("ZIP 目录损坏");

  const entries: ZipRomEntry[] = [];
  let cursor = cdOffset;
  let totalUncompressed = 0;
  let scanned = 0;

  const entryLimit = Math.min(MAX_ENTRIES, totalEntries || MAX_ENTRIES);
  while (cursor + 46 <= cdOffset + cdSize && scanned < entryLimit) {
    if (view.getUint32(cursor, true) !== CENTRAL_SIG) break;
    scanned += 1;
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const name = decodeName(nameBytes, Boolean(flags & 0x800)).replace(/\\/g, "/");
    cursor += 46 + nameLen + extraLen + commentLen;

    if (flags & 0x1) continue; // 加密条目
    if (!name || name.endsWith("/")) continue;
    if (name.startsWith("__MACOSX/") || name.includes("/__MACOSX/")) continue;
    const base = baseName(name);
    if (!base || base.startsWith("._") || base.startsWith(".")) continue;
    if (!detectPlatform(base) || /\.zip$/i.test(base)) continue;
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) continue;
    if (uncompressedSize <= 0 || uncompressedSize > MAX_TOTAL_UNCOMPRESSED) continue;
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED) {
      throw new Error("ZIP 解压后超过 512 MB 上限");
    }
    if (method !== 0 && method !== 8) continue;
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== LOCAL_SIG) {
      continue;
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) continue;
    const raw = bytes.subarray(dataStart, dataEnd);

    try {
      const data = method === 0 ? raw.slice() : await inflateRaw(raw);
      if (data.length === 0 || data.length > MAX_TOTAL_UNCOMPRESSED) continue;
      const dataCopy = data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength,
      ) as ArrayBuffer;
      entries.push({
        file: new File([dataCopy], base, { type: "application/octet-stream" }),
        path: name,
      });
    } catch {
      // 单个条目损坏不影响其它 ROM。
    }
  }

  return entries;
}
