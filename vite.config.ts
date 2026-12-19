import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative, resolve, sep } from "node:path";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

/** 只用于确认安装包没有误收 ROM 二进制；manifest / CREDITS / 许可证文本可以预缓存。 */
const ROM_BINARY_PATTERN =
  /^\.\/roms\/(?:nes|snes|gb|gba|md|arcade)\/.+\.(?:nes|snes|smc|sfc|fig|swc|gb|gbc|gba|md|gen|smd|bin|zip)$/i;

/** 对 `public/roms/` 做内容哈希：ROM 不变时跨构建复用缓存，ROM 更新时整体换命名空间。 */
function hashRomsDirectory(dir: string): string {
  const hash = createHash("sha256");
  const walk = (current: string): void => {
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      if (entry.name === ".DS_Store") continue;
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      hash.update(relative(dir, fullPath).split(sep).join("/"));
      hash.update("\0");
      hash.update(readFileSync(fullPath));
      hash.update("\0");
    }
  };
  walk(dir);
  return hash.digest("hex").slice(0, 12);
}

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
        // 元数据与许可证文本很小，预缓存后首次访问即可离线看到精选区与许可说明。
        "roms/manifest.json",
        "roms/classics.json",
        "roms/CREDITS.md",
        "roms/licenses/anguna.txt",
      ];
      const precacheCandidates = [
        "./",
        "./index.html",
        "./player.html",
        ...emitted.map((file) => `./${file}`),
        ...publicAssets.map((file) => `./${file}`),
      ].filter((value, index, list) => list.indexOf(value) === index);

      const leakedRoms = precacheCandidates.filter((value) => ROM_BINARY_PATTERN.test(value));
      if (leakedRoms.length > 0) {
        this.error(`内置 ROM 被误加入预缓存清单：${leakedRoms.join(", ")}`);
      }

      // ROM 二进制绝不进安装包：首次播放时才写入带内容哈希的 roms 运行时缓存。
      const precache = precacheCandidates.filter((value) => !ROM_BINARY_PATTERN.test(value));

      let sw = readFileSync(resolve(projectRoot, "src/sw.js"), "utf8");
      const romsVersion = hashRomsDirectory(resolve(projectRoot, "public/roms"));
      const replacements: Record<string, string> = {
        __PRECACHE_MANIFEST__: JSON.stringify(precache, null, 2),
        __BUILD_VERSION__: Date.now().toString(36),
        __ROMS_VERSION__: romsVersion,
      };
      for (const [token, value] of Object.entries(replacements)) {
        if (!sw.includes(token)) {
          this.error(`src/sw.js 缺少构建占位符 ${token}`);
          continue;
        }
        sw = sw.replace(token, () => value);
      }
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
