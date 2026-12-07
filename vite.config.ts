import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

/**
 * 手写 service worker：构建后把真实产物清单注入 src/sw.js。
 * 这样不需要额外 PWA 依赖，也不会缓存 IndexedDB 里的 ROM。
 */
function serviceWorkerPlugin(): Plugin {
  return {
    name: "mz-retro-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const emitted = Object.keys(bundle).filter(
        (file) => !file.endsWith(".map") && file !== "sw.js",
      );
      const publicAssets = [
        "manifest.webmanifest",
        "favicon.svg",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/icon-maskable-512.png",
      ];
      const precache = [
        "./",
        "./index.html",
        "./player.html",
        ...emitted.map((file) => `./${file}`),
        ...publicAssets.map((file) => `./${file}`),
      ].filter((value, index, list) => list.indexOf(value) === index);

      let sw = readFileSync(resolve(projectRoot, "src/sw.js"), "utf8");
      sw = sw.replace("__PRECACHE_MANIFEST__", JSON.stringify(precache, null, 2));
      sw = sw.replace("__BUILD_VERSION__", Date.now().toString(36));
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH || "/",
  plugins: [serviceWorkerPlugin()],
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        main: resolve(projectRoot, "index.html"),
        player: resolve(projectRoot, "player.html"),
      },
    },
  },
});
