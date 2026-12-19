# MZ Retro Player

本地复古模拟器 PWA。拖入自己的 ROM dump，直接在浏览器里玩：NES、SNES、Game Boy / Color、GBA、Mega Drive / Genesis，以及 FBNeo 街机。

- **纯前端**：Vite + TypeScript，无后端、无账号、无上传。
- **ROM 留在本机**：卡带文件存在 IndexedDB，模拟器核心从 EmulatorJS CDN 加载。
- **精选卡带目录**：首页「免费精选」内置 33 款可再分发的 homebrew（含国产原创《余烬独行 / Emberfall: Lone Survivor》；全部有封面、可搜索、按平台筛选），也可自行导入 ROM 到卡带架。
- **按需流式下载**：免费内置 ROM 在点击「开始玩」时才从同源 `roms/` 流式下载，启动面板显示百分比与已下载/总大小；完成后 SHA-256 校验并写入本机缓存，二次进入秒开。
- **触屏虚拟手柄**：左下摇杆 + 右下按平台动作键，L / R 在左上 / 右上角，Start / Select 在底部正中；直接调用 EmulatorJS `simulateInput`，键盘与实体手柄不受影响。按压反馈与震动可独立开关。横屏时顶部导航栏默认收起为悬浮「菜单」按钮。
- **PWA**：可安装；首次联网加载后，Service Worker 会缓存应用外壳、EmulatorJS 核心和玩过的内置 ROM，断网也能继续玩已缓存的平台。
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

`pnpm build` 会先执行内置 ROM 校验（`check-builtin-roms.mjs`），再跑 `tsc --noEmit`，最后产出 `dist/`（包含 `sw.js`、Web App Manifest 和 `roms/`）。只想快速校验内置 ROM 或类型：

```bash
pnpm check:builtin   # 文件存在、大小、SHA256、许可证字段、封面、总大小
pnpm verify          # check:builtin + tsc --noEmit
```

---

## 内置精选 ROM（免费精选 · 按需下载）

首页「免费精选」按平台分区并支持搜索与平台筛选。每张卡片显示封面、标题、平台标签、「已缓存」角标（命中本机缓存时）和两个按钮：

- **开始玩**：点击后才从同源路径 `roms/<file>` 按需流式下载（`fetch` + `response.body.getReader()`）。启动/加载面板显示进度条、百分比与已下载/总大小（MB）；无 `Content-Length` 时显示已下载字节数与不确定进度动画。下载完成后按 manifest 的 SHA-256 校验，写入 CacheStorage，再启动 EmulatorJS；已缓存条目直接校验缓存并秒开，不重复下载。失败/离线会显示可读错误与「重试」按钮。「开始玩」不写入卡带架，也不占用你的 ROM 库。
- **加入卡带架**：复用同一套流式下载、校验与缓存逻辑，再把 ROM 复制成一条本地卡带（按钮上显示下载/校验进度）。去重使用 manifest 的稳定键（条目 `id` 与 SHA256，和 `file` 一一对应）；重复点击不会产生第二条记录。

启动面板的阶段顺序为：`下载 x%（已下载/总大小）→ 校验 SHA-256 → 启动模拟器`。

作者、许可证与来源不显示在首页，统一记录在 [`public/roms/CREDITS.md`](./public/roms/CREDITS.md) 与 `manifest.json`。内置 ROM 的 SRAM 存档使用统一的 `builtin-<manifest id>` 令牌。因此「开始玩」和「加入卡带架后再启动」看到的是同一份存档；删除内置副本会同时清理这份共享 SRAM，弹窗会明确提示。

### 内置清单

| 标题 | 平台 | 作者 | 许可证 | 来源 |
| --- | --- | --- | --- | --- |
| Nova the Squirrel | NES | NovaSquirrel | GPL-3.0-or-later（代码）/ CC BY-NC-SA 4.0（素材） | <https://github.com/NovaSquirrel/NovaTheSquirrel> |
| Robot Finds Kitten | NES | Damian Yerrick (PinoBatch) | zlib | <https://github.com/pinobatch/rfk-nes> |
| Tobu Tobu Girl | GB | Tangram Games（Simon Larsen、Lukas Nystrand）；音乐 potato-tan | MIT（代码）/ CC BY 4.0（素材） | <https://github.com/SimonLarsen/tobutobugirl> |
| µCity | GBC | AntonioND / SkyLyrac（Antonio Niño Díaz） | GPL-3.0-or-later（代码）/ CC BY-SA 4.0（媒体） | <https://codeberg.org/SkyLyrac/ucity> |
| Anguna: Warriors of Virtue | GBA | Nathan Tolbert (gauauu)；美术 Chris Hildenbrand；音乐 Electric Keet、Magic Fred | 作者允许自由分发二进制（见 `roms/licenses/anguna.txt`） | <http://www.tolberts.net/anguna> |
| Horizontal Shooter | SNES | Marcus Rowe (The UnDisbeliever) | MIT（代码）/ CC0（图像） | <https://github.com/undisbeliever/horizontal-shooter> |
| Miniplanets (REMIX) | MD | Javier Degirolmo (Sik) | zlib | <https://github.com/sikthehedgehog/miniplanets> |
| Dragon's Castle | MD | Javier Degirolmo (Sik) | zlib | <https://github.com/sikthehedgehog/dragon> |
| Old Towers | MD | RetroSouls（Denis Grachev；音乐 Oleg Nikitin） | CC BY-NC-SA 4.0 | <https://retrosouls.itch.io/old-towers> |
| openNES Snake | NES | Sebastian Dine | zlib | <https://github.com/sebastiandine/openNES-Snake> |
| Libbet and the Magic Floor | GB | Damian Yerrick (PinoBatch)；原作 Martin Korth | zlib | <https://github.com/pinobatch/libbet> |
| Flooder | GBC | Obalfour | MIT | <https://github.com/Obalfour/Flooder> |
| Solar Guard | GBA | Deft Spade | GPL-3.0（含 CC BY / OGA-BY 素材） | <https://github.com/Deft-Spade/Solar-Guard> |
| Super Sky Fury | SNES | Naveed Farbakhsh | MIT | <https://github.com/naveedster/super-sky-fury> |
| Tank Battle | MD | Luis Montes | MIT | <https://github.com/monteslu/retro-homebrew-games> |
| Super Uwol | NES | The Mojon Twins | CC BY-NC-SA 3.0 | <https://www.mojontwins.com/juegos_mojonos/super-uwol-nes/> |
| Driar | NES | Stefan Adolfsson & David Eriksson | CC BY-NC 3.0 | <http://driar.se/> |
| Uwol: Quest for Money | SNES | Alekmaul、The Mojon Twins、KungFuFurby | CC BY-NC-SA 3.0 | <https://www.mojontwins.com/juegos_mojonos/uwol-quest-for-money/> |
| Super Boss Gaiden | SNES | Chrono Moogle & Dieter von Laser | Freeware（公开发布 ROM 与源码） | <https://github.com/snesdev0815/SNES-SuperBossGaiden> |
| Goodboy Advance | GBA | Jeremy Clarke (exelotl) & hot_pengu | Freeware（公开发布 ROM 与源码） | <https://www.gbadev.org/demos.php?showinfo=1486> |
| Metal Warrior 4: Agents of Metal | GBA | Lasse Öörni / Covert Bitops | BSD-3-Clause | <https://cadaver.github.io/games.html> |
| Emberfall: Lone Survivor（余烬独行） | GB（GBC） | SvenKunkka（国产原创） | MIT | <https://github.com/SvenKunkka/emberfall-chromatic> |
| Thwaite | NES | Damian Yerrick (PinoBatch)；额外音乐 Ludwig van Beethoven | GPL-3.0-or-later | <https://github.com/pinobatch/thwaite-nes> |
| RHDE: Furniture Fight | NES | Damian Yerrick (PinoBatch) | FSFAP（GNU All-Permissive License） | <https://github.com/pinobatch/rhde-nes> |
| Runner (nes-runner) | NES | Zorchenhimer | MIT | <https://github.com/zorchenhimer/nes-runner> |
| 2048gb | GB | Sanqui (Sanky)；tile 图形 beware | zlib | <https://github.com/Sanqui/2048-gb> |
| Astro Attack | GB | Lars Weide (Fisch03) | MIT | <https://github.com/Fisch03/Astro-Attack> |
| Rhythm Land | GB | martendo 与 eat_butt_loser_butt（Sinusoid Studios） | MIT | <https://github.com/sinusoid-studios/rhythm-land> |
| Pirate's Folly | GB | Spencer Churchill (splch) | MIT | <https://github.com/splch/pirates-folly> |
| Castle Platformer | SNES | The UnDisbeliever (Marcus Rowe)；美术 Jetrel (CC0) | MIT | <https://github.com/undisbeliever/castle_platformer> |
| Gothicvania | SNES | Tom D (donth77)；美术改编自 ansimuz (CC0) | MIT | <https://github.com/donth77/snes-homebrew> |
| Minesweeper MD | MD | Nightwolf-47 | MIT | <https://github.com/Nightwolf-47/Minesweeper-MD> |
| Symbol ★ Merged | GBA | Guyeon Yu (copyrat90) | MIT（代码）/ CC BY-NC 4.0（图形）/ 素材逐项声明 | <https://github.com/copyrat90/sym_merged> |

当前内置 33 款：NES×8、SNES×6、GB×9（含 GBC）、GBA×5、MD×5。其中《Emberfall: Lone Survivor（余烬独行）》为 2026-12-19 扩充时优先检索到的国产原创 GBC homebrew（中文标题与中文项目文档，首版游戏内界面为英文，MIT 许可）；未附明确再分发许可的国产项目（如 Croco Cafe、Pocket Arcade、Moon Relay、TetrisMD）未收录。街机（Arcade）暂未内置 ROM：FBNeo 可运行用户自行导入的合法 `.zip` ROM set；评估过的免费街机 ROM 多数限定只能在原站分发，因此没有收录。

逐款作者、官方发布链接、许可证说明与 SHA256 见 [`public/roms/CREDITS.md`](./public/roms/CREDITS.md)；机器可读清单位于 [`public/roms/manifest.json`](./public/roms/manifest.json)。

每款内置 ROM 在 manifest 中都有 `cover` 字段，指向 `public/roms/covers/<id>.webp`。这些封面由本地 preview + EmulatorJS 实际运行对应 ROM 后捕获标题页或游戏画面（GB/GBA/MD 等手持平台按下 Start 后截取游戏画面），统一组合为 640×400 WebP；图片加载失败时，精选卡片和卡带架会回退到原来的程序化平台图。

### 授权说明

- 仓库只分发**公有领域、CC0、开源许可证或作者明确允许再分发**的免费 homebrew ROM，并保留原作者署名与许可证说明。
- 不包含商业游戏、盗版 ROM、来源不明或授权不清的 fan game。无法核对来源或许可证的条目会直接从 manifest 与 CREDITS 中移除。
- `pnpm check:builtin` 会逐款校验文件存在、大小、SHA256、作者 / 许可证 / 来源 URL / 许可证链接，以及 `covers/<id>.webp` 是否存在、路径合法且体积不超过 180 KiB；任一缺失或哈希不一致都会非零退出，`pnpm build` 因此失败。
- **仓库只分发明确授权的免费 ROM，商业游戏请自行导入合法 dump。** 本仓库不提供、也不下载商业 ROM 或 BIOS。

### 离线策略

1. 首次在线打开页面时，Service Worker 缓存应用外壳（含 `roms/manifest.json` 与 `roms/CREDITS.md`，但**不包含 ROM 二进制**）；首次启动核心时缓存对应平台的 EmulatorJS 文件。打开首页不会请求任何 ROM 字节。
2. 内置 ROM 不预装进安装包，而是在第一次「开始玩」时按需流式下载、SHA-256 校验后写入 CacheStorage（命名空间 `mz-retro-roms-*`）；「加入卡带架」也复用同一套下载与校验。玩过一次后，断网仍可重玩。
3. 已缓存条目会显示「已缓存」角标；再次点击时直接读取本地缓存并校验 SHA-256，不发 ROM 网络请求。缓存损坏（哈希不一致）会自动清除并报错，重试时重新下载。
4. 从未在线加载过的内置 ROM / 核心在断网时会显示明确错误和「重试」按钮，联网后重试即可。
5. 内置 ROM 缓存命名空间由 `public/roms/` 内容哈希决定：ROM 不变时跨构建复用，ROM 更新后自动切换并清理旧缓存。更新 ROM 时仍需同步 manifest、CREDITS 与 SHA256。开发模式或 Service Worker 尚未激活时，页面的流式下载逻辑会退回页面级 `mz-retro-roms-dev` 缓存。

---

## 怎么放 ROM

两种方式：

1. 把文件拖到页面任意位置；
2. 点「导入 ROM」/「选择 ROM 文件」，支持多选；
3. 也可以直接拖入/选择 `.zip`：会自动解压出里面的 NES / SNES / GB / GBA / MD 等 ROM 批量导入（忽略目录、`__MACOSX` 与说明文件；单个压缩包解压后上限 512 MB）。如果 ZIP 里没有可识别的控制台 ROM，则按街机 ROM set（FBNeo）作为单个游戏导入。解压只在本机浏览器内完成，不上传任何文件。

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
- 街机请使用 **`.zip` 的 FBNeo ROM set**。Neo Geo 游戏可能还需要对应的 BIOS 文件；本仓库不内置任何 BIOS，只内置明确授权的免费 homebrew ROM。
- 不支持 `.7z` 街机包、`.cue` / 多轨光盘镜像、FDS、SNES MSU-1 等额外文件。
- 单个文件上限 **512 MB**。

> 商业游戏（NES / SNES / GB / GBA / MD 等）请自行导入你合法拥有或有权限使用的 dump。仓库只分发明确授权的免费 ROM，不提供、也不下载商业 ROM。

---

## 操作

启动卡带后播放器会尝试进入全屏并锁定横屏（支持时）；不支持横屏锁定的设备（如 iOS Safari）会在窗口内运行，竖屏同样可玩。工具栏包含：

- **触屏**：打开「触屏与触感」设置面板
- 暂停 / 继续
- 快进（×3）
- 音量 / 静音
- 截图（PNG 下载）
- 存档（导出 `.state`）
- 读档（导入 `.state`）
- 按键说明
- 全屏切换

### 触屏虚拟手柄

- EmulatorJS 自带的触屏面板（含十字键）通过 CSS 彻底隐藏且不接收触摸；输入统一由本应用自绘浮层发送，避免双触发。
- **左下虚拟摇杆**：圆形底座 + 可拖动帽；约 15% 死区，8 向映射到 Up/Down/Left/Right，松手回弹居中；支持与右侧按键同时多指操作。
- **右下动作按键区**（按平台显示对应键位，隐藏多余键）：

  | 平台 | 屏幕按键 |
  | --- | --- |
  | NES / GB·GBC | B、A + Select、Start |
  | SNES | L、R + X、Y、A、B（菱形）+ Select、Start |
  | GBA | L、R + B、A + Select、Start |
  | MD / Genesis | A、B、C + Start |
  | Arcade（FBNeo） | A、B、C、D（按钮 1–4）+ Select、Start |

- 虚拟按键通过 postMessage 发给播放器 iframe，由 `player.ts` 按 EmulatorJS 当前 `controls` 表反查键位索引（与键盘映射一致，尊重游戏内改键），再调用 `gameManager.simulateInput(0, index, 1/0)`；键盘与实体 Gamepad API 逻辑保持不变。
- 虚拟手柄默认只在触摸设备或窄屏（≤900px）显示；桌面可在工具栏「触屏」面板中打开「屏幕手柄」开关调试。
- 工具栏「触屏」→「触屏与触感」提供三个独立开关（记住到 localStorage）：
  - **屏幕手柄**（`mz-retro-touch-controls`）：手动覆盖桌面/移动端默认显示；
  - **按压反馈**（默认开，`mz-retro-touch-feedback`）：按键下沉/缩放/高亮、摇杆帽跟手与拖动光晕/底座环；关闭后仍发送输入但不再显示按压视觉反馈；
  - **震动**（默认开，`mz-retro-touch-vibrate`）：按下时调用 `navigator.vibrate` 约 12ms、摇杆方向变化约 8ms，长按不重复震动；设备不支持 `navigator.vibrate` 时该开关自动禁用并显示「不支持」。
- 虚拟手柄使用 Pointer Events + `setPointerCapture`，`touch-action: none`，不触发页面滚动/缩放；竖屏使用底部安全区，横屏收窄到左右下角，不遮挡画面中心。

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
| 核心 / 运行缓存 | IndexedDB → `EmulatorJS-core` 等；Service Worker Cache → `mz-retro-core-*`（CDN） / `mz-retro-roms-*`（校验后的内置 ROM 与 manifest 元数据） |
| 触屏与触感设置 | 当前 origin 的 `localStorage`：`mz-retro-touch-controls` / `mz-retro-touch-feedback` / `mz-retro-touch-vibrate` |
| 手动存档 | 下载到你选择的本地路径，`.state` 文件 |

- SRAM 不做定时自动保存（避免周期卡顿）；退出游戏或页面隐藏 / 切到后台时会写一次 SRAM。需要中途留档可用工具栏「存档」导出 `.state`。
- 「存档」导出的是即时状态（`.state`），不是 SRAM；读档需要与当前 ROM / 核心匹配。
- 删除单个卡带会尽量删除对应 SRAM（按 ROM id / 存档令牌匹配）；内置精选副本使用共享令牌，删除时会一并清理与精选入口共用的 SRAM。
- 同名同大小的文件会被视为重复并跳过；如果先删除再重新导入同一文件，会生成新的 ROM id，旧 SRAM 不会自动迁移。手工导入与内置 ROM 同名同大小的文件会认领 `builtin-<manifest id>` 令牌，从而复用内置存档。
- 帮助弹窗里的「清除模拟器缓存与存档」会删除所有 SRAM、ROM 缓存、核心缓存和 CDN / 内置 ROM 的 CacheStorage 缓存；应用外壳缓存与卡带库不受影响。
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
   - 构建时注入真实产物清单，`sw.js` 缓存 `index.html`、`player.html`、JS/CSS、图标，以及 `roms/manifest.json` / `roms/CREDITS.md`；ROM 二进制被构建脚本明确排除。
   - 三套命名空间：`mz-retro-shell-<build>`（应用外壳，按构建版本轮换）、`mz-retro-core-v3`（EmulatorJS CDN，手工 `CACHE_VERSION`）、`mz-retro-roms-<内容哈希>`（内置 ROM 与元数据）。
   - EmulatorJS CDN 与内置 ROM 请求走 `cache-first`；应用更新不会误删核心缓存，ROM 更新会自动换 `roms` 命名空间。
   - 激活时清理所有不属于当前三套命名空间的 `mz-retro-*` 缓存（含旧版 `mz-retro-runtime-*`）。
   - 子路径部署时 `BASE_URL` 会同时作用于 `roms/*` 请求、`sw.js` 注册和 `player.html`，`public/roms/*` 原样复制到 `dist/roms/*`，不会被内联。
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
│   ├── icons/                 # 192 / 512 / maskable PNG
│   └── roms/                  # 内置免费精选（不含商业 ROM）
│       ├── manifest.json      # 33 款免费 homebrew ROM 元数据
│       ├── CREDITS.md
│       ├── covers/            # 免费精选：实际模拟器画面捕获的 640×400 WebP 封面
│       └── licenses/
├── src/
│   ├── main.ts                # 精选目录、导入、列表、容量、帮助、启动播放器
│   ├── styles.css             # 复古 CRT 风格 UI + 虚拟手柄 / 进度 / 程序化封面
│   ├── sw.js                  # 手写 Service Worker 模板（构建时注入清单）
│   ├── lib/
│   │   ├── db.ts              # IndexedDB 卡带库
│   │   ├── builtinRoms.ts     # 内置 manifest、流式下载 / SHA-256 校验 / 缓存
│   │   ├── saveIdentity.ts    # 内置/普通卡带的存档令牌
│   │   ├── platforms.ts       # 扩展名 → 平台 / 核心映射、标题清洗
│   │   ├── format.ts          # 字节 / 时间格式化
│   │   ├── storage.ts         # StorageManager 容量 / 持久化
│   │   ├── emulatorCache.ts   # 清理 EmulatorJS 缓存 / 单卡存档
│   │   └── download.ts
│   ├── player/
│   │   ├── player.ts          # iframe 内 EmulatorJS 初始化、SRAM、下载进度、输入命令
│   │   ├── session.ts         # 父页面播放器控制层、加载进度 UI
│   │   ├── virtualGamepad.ts  # 虚拟摇杆/按键、按压反馈、震动与持久化设置
│   │   ├── protocol.ts        # postMessage 协议（含 progress / input）
│   │   ├── keymap.ts          # 默认键位说明
│   │   └── emulatorjs.d.ts    # EmulatorJS 全局 API 类型
│   └── ui/
│       └── feedback.ts        # toast / confirm
├── scripts/
│   ├── check-builtin-roms.mjs # 内置 ROM 文件/大小/SHA256/许可证校验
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

## 验证结果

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
- 应用外壳预缓存（`index.html`、`player.html`、JS/CSS、图标、manifest、CREDITS、许可证文本）：通过
- 安装包中不含任何 ROM 二进制；首次播放才写入 `mz-retro-roms-<hash>`：通过
- 断网后重新打开首页：通过
- **首次在线加载 NES 核心后断网，重新启动同一 ROM：核心正常启动，通过**
- **断网后启动另一盘未在线打开过的 NES ROM（同核心、不同 query id）：仍能启动，通过**（SW 对 `player.html?id=...` 的导航回退）
- **内置精选首次在线打开后断网刷新，重新启动同一游戏：核心正常启动，通过**
- **未缓存的内置 ROM 断网启动：显示「还没有缓存到本机」错误，通过**
- 旧 `mz-retro-runtime-*` / 旧 shell / 旧 roms 缓存在激活时清理，shell 与核心/ROM 缓存互不误删：通过
- PWA 可安装性（Chrome CDP `Page.getInstallabilityErrors`）：无错误
- 子路径 `BASE_PATH=/mz-retro-player/` 构建下 `roms/*` 与资源路径可访问；320 / 360 / 390px 移动端无横向溢出，精选卡可横向滚动：通过
- CDN 运行时缓存条目：`loader.js`、`emulator.min.js`、`emulator.min.css`、`zh-CN.json`、`version.json`、核心报告、`fceumm-legacy-wasm.data`、`extract7z.js`

### 6. 内置 ROM 封面与新增清单（2026-12-14）

- `pnpm check:builtin`：15 款 ROM 全部通过；平台覆盖 NES×3、GB×4（含 GBC）、GBA×2、SNES×2、MD×4；总大小 10.12 MiB，低于 20 MiB 上限。
- `pnpm verify`：通过（内置 ROM 校验 + `tsc --noEmit`）。
- `pnpm build`：通过，`dist/roms/covers/` 与所有新增 ROM / 许可证均进入构建产物。
- `BASE_URL=http://127.0.0.1:4180/ pnpm smoke`：通过，控制台无错误。
- `BASE_URL=http://127.0.0.1:4180/ pnpm feature-check`：暂停 / 继续、快进、音量、截图、`.state` 导出导入、删除均通过；仅有无头浏览器 Wake Lock 权限拒绝日志。
- 构建产物浏览器检查：15 张精选卡全部显示 640×400 真实封面，`has-cover` 生效且保留程序化 fallback DOM；加入卡带架后普通卡片同样显示封面；无 console error。封面截图位于 `tmp/accept/builtin-covers-home.png` 与 `tmp/accept/builtin-covers-player.png`（临时验收产物，未纳入版本库）。
- 通过在构建产物点击「开始玩」启动新增的 openNES Snake，NES 核心正常启动，无 console error；6 款新增 ROM 也已在本地 EmulatorJS 核心中逐款完成首次启动与画面捕获。

### 7. 免费精选 / 按需下载 / 触屏摇杆（2026-12-19）

实现与逐项验收证据见 [`docs/curation-progress.md`](./docs/curation-progress.md)。要点：

- **目录**：首页只保留「免费精选」（21 款，搜索 + 平台筛选）；销量经典目录与商业 ROM 导入面板已按主人要求整块移除。
- **首屏网络**：首屏不请求任何 ROM 二进制；只请求 `roms/manifest.json` 与 21 张 `roms/covers/*.webp`。
- **按需流式下载**：点击「开始玩」后按 `Content-Length` 显示百分比与已下载/总大小，完成后 SHA-256 校验并写入 CacheStorage；二次进入 0 个 ROM 网络请求。无 `Content-Length`、哈希不一致、HTTP 503 与离线均有可读提示与重试。
- **触屏虚拟手柄**：左摇杆（15% 死区、8 向、松手回中）、右下按平台动作键、L/R 位于左上/右上、Start/Select 位于底部正中；按压反馈与震动可独立开关并持久化；多指同时操作正常。
- **横屏沉浸**：横屏（高度 ≤560px）顶部导航栏默认收起，顶部正中悬浮「菜单」按钮可唤起，栏内「▴」收起；打开游戏时仍默认请求全屏。
- **移动端布局**：390 / 360 宽首页与播放器无横向溢出、按键不重叠；首页精选卡单列横向排布，标题统一 2 行高度。
- **命令结果**：`pnpm verify`、`pnpm build`、`pnpm smoke` 全部退出码 0；`check-builtin-roms.mjs` 21 款全部通过（14.19 MiB）。
- **合规**：`public/roms/` 内 21 个 ROM 二进制均与 manifest 一一对应且为免费 homebrew；无商业 ROM、无盗版链接；`dist/sw.js` 预缓存 0 个 ROM 二进制。

### 8. 免费精选扩充：国产/中文优先（2026-12-19）

- **新增 12 款**：总数由 21 增至 33（NES×8、SNES×6、GB×9（含 GBC）、GBA×5、MD×5），覆盖 5 个平台，总大小 18.15 MiB（19,027,384 bytes），低于 20 MiB 上限。
- **国产/中文优先**：新增国产原创 GBC 游戏《Emberfall: Lone Survivor（余烬独行）》（SvenKunkka，MIT；中文标题与中文项目文档，首版游戏内界面为英文）。未附明确再分发许可的国产项目未收录（Croco Cafe、Pocket Arcade、Moon Relay、TetrisMD 等）；商业游戏汉化 / ROM hack 一律排除。
- **其余补足**（均来自前一轮已实测候选）：Thwaite（GPL-3.0-or-later，NES）、RHDE: Furniture Fight（FSFAP，NES）、Runner (nes-runner)（MIT，NES）、2048gb（zlib，GB）、Astro Attack（MIT，GB）、Rhythm Land（MIT，GB）、Pirate's Folly（MIT，GB）、Castle Platformer（MIT，SNES）、Gothicvania（MIT，SNES；由 MIT 源码构建）、Minesweeper MD（MIT，MD）、Symbol ★ Merged（MIT + CC BY-NC 4.0 等，GBA）。
- **封面**：12 款均经本地 Vite + EmulatorJS 实际启动，并由 `tmp/capture-via-pad.mjs` 发送 Start / 方向 / A / B 后截图，再用 `tmp/compose-covers.mjs` 生成 640×400 WebP（8.6–46.2 KiB，均低于 180 KiB 上限）。Gothicvania 首次抓图过暗，使用同一 EmulatorJS 流程分阶段重抓，选中的是血月墓园游戏画面。
- **命令结果**：`pnpm verify`（33 款校验 + `tsc --noEmit`）、`pnpm build` 均退出码 0；`dist/roms/manifest.json` 为 33 款，`dist/sw.js` 不预缓存任何 ROM 二进制。以 `vite preview` 静态服务 `dist/`（`http://127.0.0.1:4321/`）后，`BASE_URL=http://127.0.0.1:4321/ SCREENSHOT_DIR=tmp/final-smoke6 pnpm smoke` 退出码 0：`featuredCount: 33`、`platformFilters: 6`、`consoleErrors: []`，截图位于 `tmp/final-smoke6/01-home.png`、`tmp/final-smoke6/02-library.png`。
- **生产按需下载实测**：在构建产物点击《余烬独行》「开始玩」，`/roms/gb/emberfall.gbc` 返回 200，EmulatorJS `gambatte` 核心启动成功并写入 `mz-retro-roms-181e5d0e6cab` 缓存；33 张封面全部加载成功（640×400），无 console error / 请求失败。

### 仍未验证 / 已知边界

- **FBNeo 街机核心没有做端到端启动**：需要一个合法的公开 FBNeo zip；Neo Geo 还需要 BIOS。Arcade 按键布局已做 DOM 验证。
- **实体手柄**：未在真实硬件上测试 Gamepad API；代码依赖 EmulatorJS 自带 GamepadHandler，并额外显示连接状态。
- **触屏虚拟手柄**：已在 Chrome 移动模拟（`hasTouch` + CDP 触摸事件）验证多指、8 向、按压态与 `navigator.vibrate` 调用；未在真实 iOS / Android 硬件上验证手感与震动马达强度。
- **真实电池存档游戏**：测试 ROM 不产生 SRAM；`/data/saves` IDBFS 和自动 flush 路径也已验证，但没有用带电池的游戏生成实际 `.srm` 文件。
- **iOS Safari**：全屏 API / 横屏锁定支持有限；实现会退回窗口内运行，竖屏可直接使用底部虚拟手柄，未在真机验证。
- **音频延迟 / 低端移动设备性能**：未做基准测试。
- EmulatorJS CDN 在测试期间出现过偶发 `ERR_CONNECTION_CLOSED` / QUIC 超时；重试后正常。加载失败时播放器会显示错误和「重试」按钮。

---

## 隐私与合规

- 没有后端、没有账号、没有遥测、没有 ROM 上传。
- 外部网络请求只有两类：同源的 `roms/` 静态文件（内置精选）和 EmulatorJS CDN 的 loader / 核心 / 语言文件。
- 内置精选只包含明确授权的免费 homebrew ROM，来源、作者、许可证与 SHA256 见 `public/roms/CREDITS.md`。
- 用户自己导入的 ROM 只存在于本机 IndexedDB；请只导入你合法拥有或有权限使用的 dump。
- **仓库只分发明确授权的免费 ROM，商业游戏请自行导入合法 dump。** 本项目不提供商业 ROM、BIOS 或游戏下载链接。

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
