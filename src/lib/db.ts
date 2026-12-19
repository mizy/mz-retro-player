import type { PlatformId } from "./platforms";

export interface RomMeta {
  id: string;
  title: string;
  fileName: string;
  ext: string;
  platform: PlatformId;
  size: number;
  importedAt: number;
  lastPlayedAt: number | null;
  /**
   * 来自内置精选 manifest 的稳定来源键（manifest `id`）。
   * 手工导入同名同大小的内置 ROM 时也会写入，用于去重并共享同一存档令牌。
   */
  builtinId?: string;
  /** 内置 ROM 的 SHA256，用于跨入口的内容级去重。 */
  builtinSha256?: string;
  /**
   * 销量经典目录条目 id：用户为该商业条目导入了自己的合法 ROM 后，
   * 用这个键记住「条目 ↔ 本地 ROM」的映射，之后点条目可直接开玩。
   */
  classicId?: string;
}

interface RomBlobRecord {
  id: string;
  blob: Blob;
}

const DB_NAME = "mz-retro-player";
const DB_VERSION = 1;
const META_STORE = "roms";
const BLOB_STORE = "rom-blobs";

let dbPromise: Promise<IDBDatabase> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function openLibraryDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE, { keyPath: "id" });
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error("Unable to open IndexedDB"));
  });
  return dbPromise;
}

export async function listRoms(): Promise<RomMeta[]> {
  const db = await openLibraryDb();
  const transaction = db.transaction(META_STORE, "readonly");
  const rows = await requestToPromise(
    transaction.objectStore(META_STORE).getAll() as IDBRequest<RomMeta[]>,
  );
  return rows.sort((a, b) => {
    const lastA = a.lastPlayedAt ?? 0;
    const lastB = b.lastPlayedAt ?? 0;
    return lastB - lastA || b.importedAt - a.importedAt;
  });
}

export async function getRomMeta(id: string): Promise<RomMeta | undefined> {
  const db = await openLibraryDb();
  const transaction = db.transaction(META_STORE, "readonly");
  return requestToPromise(
    transaction.objectStore(META_STORE).get(id) as IDBRequest<RomMeta | undefined>,
  );
}

export async function getRomBlob(id: string): Promise<Blob | undefined> {
  const db = await openLibraryDb();
  const transaction = db.transaction(BLOB_STORE, "readonly");
  const record = await requestToPromise(
    transaction.objectStore(BLOB_STORE).get(id) as IDBRequest<RomBlobRecord | undefined>,
  );
  return record?.blob;
}

export async function saveRom(meta: RomMeta, blob: Blob): Promise<void> {
  const db = await openLibraryDb();
  const transaction = db.transaction([META_STORE, BLOB_STORE], "readwrite");
  transaction.objectStore(META_STORE).put(meta);
  transaction.objectStore(BLOB_STORE).put({ id: meta.id, blob } satisfies RomBlobRecord);
  await transactionDone(transaction);
}

export async function deleteRom(id: string): Promise<void> {
  const db = await openLibraryDb();
  const transaction = db.transaction([META_STORE, BLOB_STORE], "readwrite");
  transaction.objectStore(META_STORE).delete(id);
  transaction.objectStore(BLOB_STORE).delete(id);
  await transactionDone(transaction);
}

export async function clearRomLibrary(): Promise<void> {
  const db = await openLibraryDb();
  const transaction = db.transaction([META_STORE, BLOB_STORE], "readwrite");
  transaction.objectStore(META_STORE).clear();
  transaction.objectStore(BLOB_STORE).clear();
  await transactionDone(transaction);
}

export async function updateRomMeta(meta: RomMeta): Promise<void> {
  const db = await openLibraryDb();
  const transaction = db.transaction(META_STORE, "readwrite");
  transaction.objectStore(META_STORE).put(meta);
  await transactionDone(transaction);
}

/** 把已有卡带绑定到销量经典条目（不复制 ROM 字节）。 */
export async function bindClassicRom(
  id: string,
  classicId: string,
): Promise<RomMeta | undefined> {
  const meta = await getRomMeta(id);
  if (!meta) return undefined;
  const updated: RomMeta = { ...meta, classicId };
  await updateRomMeta(updated);
  return updated;
}

export async function markPlayed(id: string, timestamp = Date.now()): Promise<RomMeta | undefined> {
  const meta = await getRomMeta(id);
  if (!meta) return undefined;
  const updated: RomMeta = { ...meta, lastPlayedAt: timestamp };
  const db = await openLibraryDb();
  const transaction = db.transaction(META_STORE, "readwrite");
  transaction.objectStore(META_STORE).put(updated);
  await transactionDone(transaction);
  return updated;
}

export function newRomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `rom-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
