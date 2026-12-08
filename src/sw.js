/* MZ Retro Player service worker（构建时注入产物清单） */
const PRECACHE = __PRECACHE_MANIFEST__;
const BUILD_VERSION = "__BUILD_VERSION__";
/** 内容哈希：public/roms 不变就复用缓存，ROM 更新后自动换命名空间。 */
const ROMS_VERSION = "__ROMS_VERSION__";
/** EmulatorJS CDN 文件的手工缓存版本；与 shell / roms 分开，避免应用更新把大核心删掉。 */
const CACHE_VERSION = "v3";
const CACHE_PREFIX = "mz-retro-";
const SHELL_CACHE = `mz-retro-shell-${BUILD_VERSION}`;
const CORE_CACHE = `mz-retro-core-${CACHE_VERSION}`;
const ROMS_CACHE = `mz-retro-roms-${ROMS_VERSION}`;
const ACTIVE_CACHES = new Set([SHELL_CACHE, CORE_CACHE, ROMS_CACHE]);
const CDN_HOST = "cdn.emulatorjs.org";
const BUILTIN_ROM_PATH = "/roms/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const romsCache = await caches.open(ROMS_CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const response = await fetch(url, { cache: "reload" });
            if (!response.ok) return;
            // 元数据（manifest / CREDITS）与 ROM 共用一个按内容哈希轮换的命名空间。
            const cache = url.includes(BUILTIN_ROM_PATH) ? romsCache : shellCache;
            await cache.put(url, response);
          } catch (error) {
            console.warn("[sw] precache skipped", url, error);
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && !ACTIVE_CACHES.has(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  // 忽略 Vary：静态托管（Vite preview / GitHub Pages / CDN）常带 Vary: Origin|Accept-Encoding，
  // 预缓存请求与模块脚本请求的头部不同会导致明明缓存过却匹配不上，离线打开播放器时脚本 ERR_FAILED。
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) return cached;
    const url = new URL(request.url);
    const target = url.pathname.endsWith("/player.html") ? "./player.html" : "./index.html";
    const fallback = await cache.match(target, { ignoreVary: true });
    if (fallback) return fallback;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // EmulatorJS 的 loader / 核心 / wasm 从 CDN 拉取；第一次联网后缓存，后续离线可复用。
  if (url.hostname === CDN_HOST) {
    event.respondWith(cacheFirst(request, CORE_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  // 内置 ROM / manifest / 许可证不进安装包，首次访问时按需写入按内容哈希命名的缓存。
  if (url.pathname.includes(BUILTIN_ROM_PATH)) {
    event.respondWith(cacheFirst(request, ROMS_CACHE));
    return;
  }

  event.respondWith(cacheFirst(request, SHELL_CACHE));
});
