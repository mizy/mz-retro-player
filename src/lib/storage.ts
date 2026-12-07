export interface StorageSnapshot {
  usage: number;
  quota: number;
  persisted: boolean;
  supported: boolean;
}

export async function getStorageSnapshot(): Promise<StorageSnapshot> {
  if (!navigator.storage?.estimate) {
    return { usage: 0, quota: 0, persisted: false, supported: false };
  }
  const estimate = await navigator.storage.estimate().catch(() => ({ usage: 0, quota: 0 }));
  let persisted = false;
  if (navigator.storage.persisted) {
    persisted = await navigator.storage.persisted().catch(() => false);
  }
  return {
    usage: estimate.usage ?? 0,
    quota: estimate.quota ?? 0,
    persisted,
    supported: true,
  };
}

/** 首次导入时尽量申请 persistent storage，降低被浏览器回收的概率。 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
