const KNOWN_EMULATOR_DATABASES = {
  core: ["EmulatorJS-core", "EmulatorJS-bios"],
  rom: ["EmulatorJS-roms"],
  saves: ["EmulatorJS-states", "/data/saves"],
};

function openExistingDatabase(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };
    const request = indexedDB.open(name);
    request.onsuccess = () => finish(request.result);
    request.onerror = () => finish(null);
    request.onblocked = () => finish(null);
    // 已存在数据库不会触发 upgrade；若不存在会创建一个空库，空库不影响功能。
    request.onupgradeneeded = () => {};
  });
}

async function listDatabaseNames(): Promise<string[]> {
  if (!indexedDB.databases) return [];
  try {
    const rows = await indexedDB.databases();
    return rows.map((row) => row.name).filter((name): name is string => Boolean(name));
  } catch {
    return [];
  }
}

async function deleteDatabase(name: string): Promise<void> {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

/**
 * 删除 EmulatorJS 的 Emscripten IDBFS 存档库。
 * 存档库名通常包含挂载点 /data/saves；这里按名字模糊匹配，避免绑定内部实现。
 */
async function deleteSaveDatabases(): Promise<void> {
  const names = await listDatabaseNames();
  const saveDbs = new Set([
    ...KNOWN_EMULATOR_DATABASES.saves,
    ...names.filter((name) => name.includes("data/saves") || name.startsWith("/data")),
  ]);
  for (const name of saveDbs) {
    await deleteDatabase(name);
  }
}

/**
 * 删除某个 ROM 的 SRAM 文件（尽力而为；依赖 Emscripten IDBFS 的 key 约定）。
 * `saveToken` 用于内置精选副本：它和精选入口共享 `builtin-<id>` 存档名。
 */
export async function deleteSavesForGame(id: string, saveToken?: string): Promise<void> {
  const names = await listDatabaseNames();
  const needles = new Set<string>();
  if (id) {
    needles.add(id);
    if (id.length > 8) needles.add(id.slice(0, 8));
  }
  if (saveToken) {
    needles.add(saveToken);
    if (!saveToken.startsWith("builtin-") && saveToken.length > 8) {
      needles.add(saveToken.slice(0, 8));
    }
  }
  const saveDbs = new Set([
    ...names.filter((name) => name.includes("data/saves") || name.startsWith("/data")),
    "/data/saves",
  ]);
  for (const name of saveDbs) {
    const db = await openExistingDatabase(name);
    if (!db) continue;
    try {
      const storeNames = Array.from(db.objectStoreNames);
      for (const storeName of storeNames) {
        await new Promise<void>((resolve) => {
          const transaction = db.transaction(storeName, "readwrite");
          const store = transaction.objectStore(storeName);
          const cursorRequest = store.openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const key = String(cursor.key);
            if ([...needles].some((needle) => needle && key.includes(needle))) {
              cursor.delete();
            }
            cursor.continue();
          };
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => resolve();
          transaction.onabort = () => resolve();
        });
      }
    } finally {
      db.close();
    }
  }
}

export interface ClearEmulatorOptions {
  includeCore?: boolean;
  includeSaves?: boolean;
  includeRomCache?: boolean;
  includeRuntimeCache?: boolean;
}

export async function clearEmulatorStorage(options: ClearEmulatorOptions = {}): Promise<void> {
  const {
    includeCore = true,
    includeSaves = true,
    includeRomCache = true,
    includeRuntimeCache = false,
  } = options;

  const names = await listDatabaseNames();
  const targets = new Set<string>();
  if (includeCore) for (const name of KNOWN_EMULATOR_DATABASES.core) targets.add(name);
  if (includeRomCache) for (const name of KNOWN_EMULATOR_DATABASES.rom) targets.add(name);
  if (includeSaves) for (const name of KNOWN_EMULATOR_DATABASES.saves) targets.add(name);
  for (const name of names) {
    if (includeSaves && name.includes("data/saves")) targets.add(name);
  }
  for (const name of targets) await deleteDatabase(name);
  if (includeSaves) await deleteSaveDatabases();

  if (includeRuntimeCache && "caches" in window) {
    // shell 缓存要保留（离线启动应用外壳）；这里只清 CDN 核心、内置 ROM 和旧版混合缓存。
    const runtimePrefixes = ["mz-retro-core-", "mz-retro-roms-", "mz-retro-runtime-"];
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => runtimePrefixes.some((prefix) => name.startsWith(prefix)))
        .map((name) => caches.delete(name)),
    );
  }
}

/** 只清掉当前库的 ROM 缓存和全部 SRAM，保留核心缓存，避免下次重新下载 10MB 核心。 */
export async function clearLibraryStorage(): Promise<void> {
  await clearEmulatorStorage({
    includeCore: false,
    includeSaves: true,
    includeRomCache: true,
    includeRuntimeCache: false,
  });
}
