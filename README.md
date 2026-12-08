# MZ Retro Player

本地复古模拟器 PWA。拖入自己的 ROM dump，直接在浏览器里玩：NES、SNES、Game Boy / Color、GBA、Mega Drive / Genesis，以及 FBNeo 街机。

- **纯前端**：Vite + TypeScript，无后端、无账号、无上传。
- **ROM 留在本机**：卡带文件存在 IndexedDB，模拟器核心从 EmulatorJS CDN 加载。
- **PWA**：可安装；首次联网加载后，Service Worker 会缓存应用外壳和 EmulatorJS 核心，断网也能继续玩已缓存的平台。
- **存档**：SRAM 自动写入 IndexedDB；工具栏可导出 / 导入 `.state` 手动存档。

模拟核心直接使用 [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) **4.2.3**，数据路径固定为 `https://cdn.emulatorjs.org/stable/data/`。没有自写 CPU / 图形核心。

在线地址：<https://mizy.github.io/mz-retro-player/>（GitHub Pages，推送 `main` 自动构建部署）

---

## 快速开始

> 需要 Node.js 20.19+（Vite 8 要求）和 pnpm。

```bash
pnpm install
pnpm dev
```

打开终端提示的本地地址（默认 `http://localhost:5173`）。生产构建：

```bash
pnpm build
pnpm preview
```

`pnpm build` 会先执行 `tsc --noEmit`，再产出 `dist/`（包含 `sw.js` 和 Web App Manifest）。

---

## 怎么放 ROM

两种方式：

1. 把文件拖到页面任意位置；
2. 点「导入 ROM」/「选择 ROM 文件」，支持多选。

导入后卡带会出现在「你的卡带架」，标题由文件名清洗而来（去掉扩展名、`(USA)`、`[!]` 等常见标记），并显示平台、大小、上次游玩时间。

### 支持平台与扩展名

| 平台 | 扩展名 | EmulatorJS 核心 |
| --- | --- | --- |
| NES | `.nes` | `nes`（FCEUmm） |
| SNES | `.snes` `.smc` `.sfc` `.fig` `.swc` | `snes`（Snes9x） |
| Game Boy / Color | `.gb` `.gbc` | `gb`（Gambatte） |
| Game Boy Advance | `.gba` | `gba`（mGBA） |
| Mega Drive / Genesis | `.md` `.gen` `.smd` `.bin` | `segaMD`（Genesis Plus GX） |
| Arcade | `.zip` | `arcade`（FBNeo） |

说明：

- 扩展名只决定「默认用哪个核心」。同名 / 同大小文件会被视为重复导入并跳过。
- `.bin` 默认按 Mega Drive 处理；不支持 PSX / Sega CD 等其它 `.bin` 系统。
- 街机请使用 **`.zip` 的 FBNeo ROM set**。Neo Geo 游戏可能还需要对应的 BIOS 文件；本 MVP 不内置任何 BIOS 或 ROM。
- 不支持 `.7z` 街机包、`.cue` / 多轨光盘镜像、FDS、SNES MSU-1 等额外文件。
- 单个文件上限 **512 MB**。

> 本仓库不附带、不下载任何商业 ROM。请只运行你合法拥有 / 有权使用的 dump。

---

## 操作

启动卡带后播放器会尝试进入全屏并锁定横屏（支持时）。工具栏包含：

- 暂停 / 继续
- 快进（×3）
- 音量 / 静音
- 截图（PNG 下载）
- 存档（导出 `.state`）
- 读档（导入 `.state`）
- 按键说明
- 全屏切换

### 默认游戏键位

| 键 | 功能 |
| --- | --- |
| 方向键 | 十字键 |
| `Z` / `X` | A / B |
| `A` / `S` | X / Y（SNES），Y / Z（MD 的对应键） |
| `Q` / `E` | L / R |
| `Enter` | Start |
| `V` | Select（街机的投币 / Select） |

这些是 EmulatorJS 的默认值。**逐键重映射**在模拟器菜单 → **Controls** 里完成，会按核心保存在本机。Gamepad API 手柄连接后自动生效，工具栏左上会显示手柄状态。

### 应用快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl/⌘ + P` | 暂停 / 继续 |
| `Ctrl/⌘ + F` | 快进开关 |
| `Ctrl/⌘ + S` | 导出 `.state` |
| `Ctrl/⌘ + O` | 导入 `.state` |
| `Ctrl/⌘ + Shift + S` | 截图 |
| `Ctrl/⌘ + ↑ / ↓` | 音量 ±5% |
| `Esc` | 退出模拟器（全屏时先退出全屏） |

---

## 存档与数据位置

所有数据都在当前浏览器、当前站点 origin 下：

| 数据 | 位置 |
| --- | --- |
| ROM 文件 + 卡带元数据 | IndexedDB → `mz-retro-player`（`roms` / `rom-blobs`） |
| SRAM 自动存档 | EmulatorJS / Emscripten IDBFS → IndexedDB → `/data/saves` |
| 核心 / 运行缓存 | IndexedDB → `EmulatorJS-core` 等；Service Worker Cache → `mz-retro-runtime-v1` |
| 手动存档 | 下载到你选择的本地路径，`.state` 文件 |

- SRAM 在游戏运行期间**每 15 秒**写一次，暂停 / 退出 / 页面隐藏时也会触发保存。
- 「存档」导出的是即时状态（`.state`），不是 SRAM；读档需要与当前 ROM / 核心匹配。
- 删除单个卡带会尽量删除对应 SRAM（按 ROM id 匹配存档文件）；「清空库」会清掉 SRAM 与 ROM 缓存，但保留核心缓存。
- 同名同大小的文件会被视为重复并跳过；如果先删除再重新导入同一文件，会生成新的 ROM id，旧 SRAM 不会自动迁移。
- 帮助弹窗里的「清除模拟器缓存与存档」会删除所有 SRAM、ROM 缓存、核心缓存和 CDN 运行时缓存；卡带库不受影响。
- 浏览器清理站点数据 / 无痕模式关闭会丢失 ROM 与存档。首次导入会尝试申请持久存储，但浏览器仍可能回收。

---

## PWA / 静态站部署

```bash
pnpm build
# 将 dist/ 作为静态目录部署
```

注意点：

1. **必须 HTTPS**（`localhost` 例外）才能注册 Service Worker 和使用安装提示。
2. **子路径部署**：默认 base 是 `/`。部署到 `https://example.com/mz-retro-player/` 时：

   ```bash
   BASE_PATH=/mz-retro-player/ pnpm build
   ```

   `manifest.webmanifest` 的 `scope` / `start_url` 使用相对路径，`player.html` 和 `sw.js` 也会跟随 `BASE_PATH`。
3. **Service Worker 缓存**：
   - 构建时注入真实产物清单，`sw.js` 缓存 `index.html`、`player.html`、JS/CSS、图标。
   - EmulatorJS CDN 请求走 `cache-first`，首次联网加载过的核心可在断网后复用。
   - 修改代码后重新构建会生成新版本缓存并清理旧的 shell cache；`mz-retro-runtime-v1` 保留 CDN 缓存。
4. **CSP**：如果站点配置了 Content-Security-Policy，需要允许：
   - `script-src 'self' https://cdn.emulatorjs.org blob:`（EmulatorJS 会动态加载脚本和 blob 核心）
   - `connect-src 'self' https://cdn.emulatorjs.org blob:`
   - `style-src 'self' 'unsafe-inline'`（EmulatorJS 会写内联 style）
   - `worker-src blob:`
   - `media-src blob: 'self' data:`
   - `img-src 'self' data: blob:`
   否则核心可能无法初始化。
5. **MIME**：确保 `.js` 返回 `text/javascript`、`.wasm` 返回 `application/wasm`。Vite 产物默认已处理；CDN 由 EmulatorJS 提供。
6. 不需要 COOP/COEP（本项目使用的核心不强依赖 SharedArrayBuffer）。
7. ROM 在客户端 IndexedDB 中，部署平台不会收到 ROM。若使用第三方统计脚本，请自行确认其不会读取页面内容。
8. 可以把 `https://cdn.emulatorjs.org/stable/data/` 固定到某个版本路径，避免上游 stable 更新造成不可预期变化（本 MVP 按要求使用 stable，实际版本 4.2.3）。

---

## 目录结构

```text
mz-retro-player/
├── index.html                 # 卡带库 / 空库引导 / 播放器外壳
├── player.html                # iframe 内的 EmulatorJS 宿主页
├── public/
│   ├── manifest.webmanifest   # PWA manifest
│   ├── favicon.svg
│   └── icons/                 # 192 / 512 / maskable PNG
├── src/
│   ├── main.ts                # 导入、列表、容量、帮助、启动播放器
│   ├── styles.css             # 复古 CRT 风格 UI
│   ├── sw.js                  # 手写 Service Worker 模板（构建时注入清单）
│   ├── lib/
│   │   ├── db.ts              # IndexedDB 卡带库
│   │   ├── platforms.ts       # 扩展名 → 平台 / 核心映射、标题清洗
│   │   ├── format.ts          # 字节 / 时间格式化
│   │   ├── storage.ts         # StorageManager 容量 / 持久化
│   │   ├── emulatorCache.ts   # 清理 EmulatorJS 缓存 / 单卡存档
│   │   └── download.ts
│   ├── player/
│   │   ├── player.ts          # iframe 内 EmulatorJS 初始化、SRAM、命令协议
│   │   ├── session.ts         # 父页面播放器控制层
│   │   ├── protocol.ts        # postMessage 协议
│   │   ├── keymap.ts          # 默认键位说明
│   │   └── emulatorjs.d.ts    # EmulatorJS 全局 API 类型
│   └── ui/feedback.ts         # toast / confirm
├── scripts/
│   ├── smoke.mjs              # Playwright：空库 + mock ROM 导入截图
│   ├── core-check.mjs         # Playwright：真实公开测试 ROM 启动核心
│   ├── feature-check.mjs      # Playwright：暂停/快进/音量/截图/存档/删除
│   └── generate-icons.mjs
├── screenshots/
│   ├── 01-empty.png
│   ├── 02-library.png
│   └── 03-core-running.png
└── vite.config.ts             # 多页面 + 构建时生成 sw.js
```

---

## 验证结果（2026-12-07）

> 验证脚本使用 `playwright-core`。如果本机没有可用的 Chromium，先执行 `pnpm exec playwright-core install chromium`。

### 1. 构建

```bash
pnpm build
```

结果：**通过**（`tsc --noEmit` + `vite build`，Vite 8.4.1 / TS 5.9.3）。

### 2. 空库与导入流程（Playwright + dev server）

```bash
pnpm dev
BASE_URL=http://127.0.0.1:5173/ node scripts/smoke.mjs
```

结果：**通过**。空库页、6 个平台条、导入 2 个 mock 文件后卡带数 / 标题清洗 / 平台识别 / 容量均正确。

截图：

- `screenshots/01-empty.png`（空库引导页）
- `screenshots/02-library.png`（导入 mock ROM 后的列表页）

### 3. EmulatorJS 核心启动（真实公开测试 ROM）

从公开测试 ROM 仓库下载到 `tmp/test-roms/`（未纳入仓库、未提交）：

| 平台 | 测试 ROM | 结果 |
| --- | --- | --- |
| NES | `nestest.nes`（christopherpow/nes-test-roms） | **核心启动成功**，视频 256×224 |
| SNES | `HelloWorld.sfc`（PeterLemon/SNES） | **核心启动成功**，视频 256×224 |
| Game Boy | `dmg-acid2.gb`（mattcurrie/dmg-acid2） | **核心启动成功**，视频 160×144 |
| GBA | `arm.gba`（jsmolka/gba-tests） | **核心启动成功**，视频 240×160 |
| Mega Drive | `pongram.md`（retrobrews/md-games） | **核心启动成功**，视频 320×224 |
| 街机 FBNeo | 未找到合适的公开测试 ROM set | **未做端到端启动验证** |

命令示例：

```bash
BASE_URL=http://127.0.0.1:5173/ TEST_ROM=tmp/test-roms/nestest.nes \
  node scripts/core-check.mjs
```

`03-core-running.png` 是 NES `nestest` 启动后的实机截图：

- `screenshots/03-core-running.png`

### 4. 播放器功能

`scripts/feature-check.mjs` 在真实 NES 核心上验证：

- 暂停 / 继续：通过
- 快进开 / 关：通过
- 音量设置：通过
- 截图下载：通过（PNG）
- `.state` 导出 / 导入：通过
- 上次游玩时间写回：通过
- 删除单个卡带：通过
- SRAM 底层持久化：向 IDBFS 写入 `/data/saves/mz-test.sav`，关闭并重新启动核心后仍能读回，**通过**
- 删除单个卡带时清理对应 SRAM key（按 ROM id 前缀匹配）：**通过**

### 5. PWA 离线

用 `pnpm preview`（生产构建）验证：

- Service Worker 注册 / 激活：通过
- 应用外壳预缓存（`index.html`、`player.html`、JS/CSS、图标）：通过
- 断网后重新打开首页：通过
- **首次在线加载 NES 核心后断网，重新启动同一 ROM：核心正常启动，通过**
- **断网后启动另一盘未在线打开过的 NES ROM（同核心、不同 query id）：仍能启动，通过**（SW 对 `player.html?id=...` 的导航回退）
- CDN 运行时缓存条目：`loader.js`、`emulator.min.js`、`emulator.min.css`、`zh-CN.json`、`version.json`、核心报告、`fceumm-legacy-wasm.data`、`extract7z.js`

### 仍未验证 / 已知边界

- **FBNeo 街机核心没有做端到端启动**：需要一个合法的公开 FBNeo zip；Neo Geo 还需要 BIOS。
- **实体手柄**：未在真实硬件上测试 Gamepad API；代码依赖 EmulatorJS 自带 GamepadHandler，并额外显示连接状态。
- **真实电池存档游戏**：测试 ROM 不产生 SRAM；`/data/saves` IDBFS 和自动 flush 路径也已验证，但没有用带电池的游戏生成实际 `.srm` 文件。
- **iOS Safari**：全屏 API / 横屏锁定支持有限；实现会退回窗口内运行并显示横屏提示，未在真机验证。
- **音频延迟 / 低端移动设备性能**：未做基准测试。
- EmulatorJS CDN 在测试期间出现过偶发 `ERR_CONNECTION_CLOSED` / QUIC 超时；重试后正常。加载失败时播放器会显示错误和「重试」按钮。

---

## 隐私与合规

- 没有后端、没有账号、没有遥测、没有 ROM 上传。
- 唯一的外部网络请求是 EmulatorJS CDN 的 loader / 核心 / 语言文件。
- 只应导入你合法拥有的 ROM dump；不要分发商业 ROM。
- 本项目不提供 ROM、BIOS 或游戏下载链接。

---

## 常见问题

**核心一直加载失败？**

检查能否访问 `https://cdn.emulatorjs.org/stable/data/loader.js`。广告拦截器、企业代理、CSP、离线且未缓存过核心都会导致失败。播放器里的「重试」会重新请求。

**导入后没有出现卡带？**

确认扩展名在支持列表内、文件不是空的、大小不超过 512 MB，并且没有同名同大小的重复文件。浏览器控制台会打印具体失败原因。

**存档在哪里？**

SRAM 在 IndexedDB 的 `/data/saves`；手动 `.state` 是你下载到本地的文件。清空浏览器站点数据会连 ROM 一起删掉。

**为什么街机 `.zip` 打不开？**

FBNeo 需要匹配的 ROM set；不同版本的 set 可能不兼容。Neo Geo 还需 BIOS。请确认 zip 内容与 FBNeo 版本匹配。

**能部署到 GitHub Pages 吗？**

可以。用 `BASE_PATH=/<repo>/ pnpm build`，把 `dist/` 发布到 Pages。必须通过 HTTPS 访问以启用 PWA。
