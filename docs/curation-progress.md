# 精选卡带 / 按需下载 / 触屏摇杆 — 实施进度

> 依据 `docs/curation-spec.md`（2026-12-19）。不提交 git；不动 `public/icons/*`、`scripts/generate-icons.mjs`、`public/icons/icon.svg`；不引入新依赖。

## 任务拆解

1. **目录数据 + 程序化封面**
   - [x] `public/roms/classics.json`：6 个平台各 10 款（标题 / 年份 / 销量或营收估算 / 排名；商业条目只有目录信息，无 ROM/下载链接/官方封面）
   - [x] `src/lib/classics.ts` 加载与校验；`src/ui/classicCover.ts` 程序化 SVG/CSS 封面卡
   - [x] 首页「免费精选 / 销量经典」切换 + 平台筛选 + 搜索；卡片显示封面、标题、平台、No.1…No.10
   - [x] README 记录口径与版权说明

2. **商业条目一键开玩 + 导入映射**
   - [x] 轻量导入面板（说明「需要你自己的合法 ROM 文件」、选择/拖入、扩展名/平台校验、可读失败原因）
   - [x] 映射写入 IndexedDB（`RomMeta.classicId`）；再次点击同一游戏直接启动；按钮显示「已就绪 · 开玩」
   - [x] 删除卡带后映射同步失效（随 `RomMeta` 记录删除）
   - [x] 真实浏览器端到端验证

3. **免费内置 ROM 按需流式下载 + 进度**
   - [x] 首页首屏不请求任何 ROM；只请求元数据/封面
   - [x] `fetch + response.body.getReader()` 流式下载：Content-Length → 进度条 + 百分比 + 已下载/总大小；无 Content-Length → 已下载字节 + 不确定进度
   - [x] SHA-256 校验；失败可重试并清除坏缓存；缓存命中直接秒开并标记「已缓存」
   - [x] 玩家进入/启动面板展示 下载 x% → 校验 → 启动模拟器；失败/离线可读错误 + 重试
   - [x] SW precache 不包含 ROM 二进制，仍保持 manifest / check-builtin 校验通过
   - [x] 真实浏览器端到端验证（含可控分块服务器）

4. **触屏虚拟手柄重做**
   - [x] 隐藏 EmulatorJS 自带触屏面板（无十字键、无双触发）
   - [x] 左摇杆（15% 死区、8 向、松手回中）+ 右动作键（按平台显示正确键位）
   - [x] 指针事件多指同时操作；真正调用 EmulatorJS `simulateInput`，与键盘映射一致（尊重 EmulatorJS 改键）
   - [x] 「按压反馈」「震动」两个独立开关（localStorage 持久化）；不支持 vibrate 时禁用/隐藏并降级
   - [x] 仅触摸/窄屏默认显示；桌面提供「屏幕手柄」调试开关；工具栏设置面板文字与状态清晰
   - [x] 竖屏 390×844 与横屏 844×390 不溢出、不挡主要画面、可玩（移除旧的全屏旋转提示遮挡）

5. **验收与证据**
   - [x] Playwright 真实浏览器验证（首屏无 ROM 请求、目录 60 款与封面、导入映射二次直开、流式进度/校验/缓存、摇杆/按键/多指/按压/震动/开关/平台布局、竖横屏截图）
   - [x] `pnpm verify`、`pnpm build`、`pnpm smoke`、`node scripts/feature-check.mjs` 全绿
   - [x] 仓库合规检查（无商业 ROM / BIOS / 盗版链接 / 官方封面）
   - [x] 每块完成更新本文件：做了什么、怎么验证、证据、剩余

## 进度记录

### 2026-12-19 · 第 1 块：目录数据 + 程序化封面（已落盘）

- **做了什么**
  - 新增 `public/roms/classics.json`：NES / SNES / GB-GBC / GBA / MD / Arcade 各 10 条，字段含标题、发行年、公开销量/营收估算、排名；每个平台有独立 `methodology` 与 `metricLabel`；商业条目零 ROM、零下载链接、零图片 URL。
  - 新增 `src/lib/classics.ts`（懒加载 + 校验 + 失败重试）与 `src/ui/classicCover.ts`（平台专属 SVG 几何纹样 + 标题/年份/排名/销量排版，每款按 id 稳定种子生成不同色相与纹样）。
  - 首页改为「免费精选 21 / 销量经典 60」双 tab + 平台筛选（默认免费 tab 6 个筛选 chip，销量经典 7 个）+ 搜索；经典卡片显示程序化封面、标题、平台标签、No.1…No.10、年份/销量与「一键开玩 / 需自备合法 ROM」。
  - `vite.config.ts` 将 `roms/classics.json` 加入 SW 预缓存元数据（仍排除 ROM 二进制）。
- **怎么验证**
  - `pnpm verify`：通过（check-builtin 21 款全部通过 + `tsc --noEmit` 无错误）。
  - Playwright（Chrome，`tmp/curation-inspect.mjs`）在 `http://localhost:4199/` 检查首屏与销量经典 tab。
- **证据**
  - 首屏请求 28 个，ROM 二进制请求 **0**；元数据/封面请求为 `roms/manifest.json`、`roms/classics.json` 与 `roms/covers/*.webp`；`consoleErrors: []`。
  - 免费 tab：21 张 `.featured-card`，6 个平台筛选 chip；销量经典 tab：**60 张 `.classic-card`**，`nes/snes/gb/gba/md/arcade` 各 **10** 张，7 个筛选 chip。
  - 60 张 `.classic-cover` 全部非零尺寸（约 241×151），每张含 SVG 几何子元素（≥3）；示例 `nes-super-mario-bros` → `No.1 / Super Mario Bros.`，`svgChildren: 12`。
  - 截图：`tmp/curation/home-free-desktop.png`、`tmp/curation/home-classics-desktop.png`（均为临时验收产物，未入库）。
- **剩余**：README 口径说明；后续验收脚本会补充筛选/搜索与移动端检查。

### 2026-12-19 · 第 2 块：商业条目一键开玩 / 导入映射（已实现）

- **做了什么**
  - `RomMeta` 增加可选 `classicId`；`db.ts` 增加 `bindClassicRom()` / `updateRomMeta()`。
  - `index.html` 新增轻量导入面板 `#classic-import-dialog`：说明商业游戏不提供 ROM、只需选择/拖入自己的合法文件（无额外表单）；展示所需平台与扩展名。
  - `main.ts` 新增 `playClassic()` / `openClassicImport()` / `importClassicFile()`：校验扩展名与平台、大小；成功后写入/绑定 IndexedDB 映射并立即启动；再次点击同一经典直接 `launchRom` 零额外点击；绑定后按钮变为「已就绪 · 开玩」。
  - 删除卡带即删除 `RomMeta`（含 `classicId`），重渲染后回到未绑定状态。
- **怎么验证**：待运行 Playwright 端到端脚本（首次点开 → 面板 → 错误平台可读提示 → 选择 NES 测试 ROM → 启动 → 关闭 → 按钮已就绪 → 再次点击无面板直接启动）。

### 2026-12-19 · 第 3 块：免费内置 ROM 流式下载 + 进度（已实现）

- **做了什么**
  - `src/lib/builtinRoms.ts` 重写为 `downloadBuiltinRom()`：先查 CacheStorage（`mz-retro-roms-*` / dev 回退），命中则校验 SHA-256 后秒开，不发网络请求；未命中则 `fetch` + `response.body.getReader()` 流式读取，按 `Content-Length` 上报 `{loaded,total,percent}`，缺失时 `percent: null`；下载后 `crypto.subtle` 校验 SHA-256，失败清除坏缓存并抛可读错误；成功后写入 CacheStorage 并返回 Blob。
  - `player.html` boot 面板增加进度条/百分比/大小；`protocol.ts` 新增 `progress` 事件与 `input` 命令；`player.ts` 在下载/校验/缓存/启动阶段向父页面 postMessage，并在 boot 面板同步展示。
  - `index.html` 玩家加载面板增加进度条、阶段（下载 x% → 校验 → 启动模拟器）、百分比与 MB；`session.ts` 处理 progress 事件并在错误时给出重试按钮。
  - 免费卡片异步读取本地缓存并显示「已缓存」角标；「加入卡带架」复用流式下载并在按钮上显示进度。
- **怎么验证（初步）**：Playwright（`tmp/curation-stream-test.mjs`，`http://localhost:4199/`）真实启动 Solar Guard（GBA）并二次进入。
- **证据（初步）**
  - 首次点击：`roms/gba/solar-guard.gba` 被请求，加载面板经历「下载中（不确定进度）→ 下载完成/准备启动模拟器 → 启动模拟器」，真实 GBA 核心 `started: true`，总耗时约 8.0s；无 console error。
  - 说明：Vite preview 因浏览器 gzip 请求导致响应无 `Content-Length`，所以该环境走的是规范要求的不确定进度分支（显示已下载字节数）。确定进度分支将用无 gzip 的本地静态测试服务器验证。
  - 第二次点击：CacheStorage `mz-retro-roms-c25b07d9e483` 含 `/roms/gba/solar-guard.gba`，卡片「已缓存」角标可见；二次启动 **0 个 ROM 网络请求**，约 1.9s 进入核心启动（主要是 EmulatorJS 核心初始化）。
- **剩余**：用可控分块服务器验证百分比/总大小、SHA-256 错误与重试、无 Content-Length 分支；触屏虚拟手柄实现与验证。

### 2026-12-19 · 第 4 块：触屏虚拟手柄重做（已完成并验证）

- **做了什么**
  - `player.html` 用 CSS `.ejs_virtualGamepad_parent { display:none!important; pointer-events:none!important }` 隐藏 EmulatorJS 自带触屏面板（含十字键），输入只走自绘浮层，无双触发。
  - 新增 `src/player/virtualGamepad.ts`：Pointer Events + `setPointerCapture`；左摇杆（15% 死区、8 向 sector 映射、帽跟手、松手回中）、右侧按平台按键布局（NES/GB：B A Select Start；SNES：L R X Y A B Select Start 菱形；GBA：L R B A Select Start；MD：A B C Start；Arcade：A B C D Select Start）。
  - 工具栏新增「触屏」按钮 + `#pad-settings` 面板：「屏幕手柄」「按压反馈」「震动」三个开关，role=switch、状态文字开/关、localStorage 持久化（`mz-retro-touch-controls/feedback/vibrate`）。桌面默认隐藏手柄；窄屏/触摸默认显示。
  - 「按压反馈」：按键按下 `is-pressed`（缩放 0.88 + 下沉 + 高亮/阴影）、摇杆 active 光晕/底座环、松手回弹；关闭后不添加按压态，但输入与震动仍工作。
  - 「震动」：`navigator.vibrate(12)`（按键）/ `navigator.vibrate(8)`（摇杆方向变化），仅状态变化时触发，长按不重复；不支持时开关 disabled 显示「不支持」并自动关闭。
  - 协议新增 `input` 命令：`session.ts` 发 `{control, pressed}` → `player.ts` 按 EmulatorJS `controls[0]` 的 keyCode 反查索引（默认映射与 `keymap.ts` 一致，改键后跟随），调用 `gameManager.simulateInput(0, index, 1/0)`。
  - 移除旧竖屏全屏「把设备横过来」遮罩；竖屏直接可玩，手柄落底部安全区；横屏用媒体查询收窄尺寸并保留左右下角。
- **怎么验证**：Playwright Chrome 移动模拟 390×844（`isMobile + hasTouch`），用 CDP `Input.dispatchTouchEvent` 发真实单指/多指触摸；`navigator.vibrate` 用 `addInitScript` 打桩计数；iframe 内 `gameManager.simulateInput` 打桩记录真实输入；脚本 `tmp/curation-e2e-mobile.mjs`，结果 `tmp/curation/mobile-e2e.json`。
- **证据（全部断言通过，`ok: true`，`errors: []`）**
  - EJS 自带触屏面板：`ejsPadDisplay: "none"`；EJS 十字键 `ejsDpadVisible: false`；自绘浮层无 dpad。
  - 摇杆：移动 3px（死区内）`dir: ""`、无输入、无震动；拖到右侧 `dir: "right"`、`knobX: "34.0px"`、震动 +1（8ms）、`simulateInput k=7 v=1`；右上 `dir: "up right"` → `k=4 v=1`；左下 `dir: "down left"` → `k=5 v=1` + `k=6 v=1`；松手 `dir: ""`、`knob 0px`、`is-active` 移除、`k=7/4 v=0`。
  - 按键 A：按下 `class="pad-btn pad-btn--face is-pressed"`、`transform: matrix(0.88329…)`、`simulateInput k=8 v=1`、震动 +1；长按 320ms 后震动仍只 +1；松手 class 移除、`k=8 v=0`。
  - 多指：同时按住摇杆 + B，摇杆右移时 `k=7 v=1` 与 `k=0 v=1` 并存、B 保持 `is-pressed`；摇杆改左移仍保持 `k=0 v=1` 且 `k=6 v=1`；同时松手全部归 0。
  - 键盘回归：iframe 内真实键盘 `z` / `ArrowRight` 产生 `k=8 v=1/0`、`k=7 v=1/0`，与虚拟按键/摇杆索引一致。
  - 开关独立：关按压反馈 → `aria-checked:false`、`localStorage="0"`、`.no-feedback`；按 A 无 `is-pressed`、`transform: none`，但输入仍到 `k=8`、震动仍 +1。关震动 → `aria-checked:false`、`localStorage="0"`、按压态仍开，按 A 震动增量 0。刷新重开页面后 `feedback=false / vibrate=false / noFeedback=true` 保留（`storedFeedback="0"`, `storedVibrate="0"`）。
  - 不支持 vibrate：删除 `Navigator.prototype.vibrate` 后，行 `disabled:true`、`aria-checked:"false"`、状态「不支持」、提示「此设备不支持 navigator.vibrate，已自动关闭」，按 A 无报错。
  - 桌面：`#player-pad` 默认 `hidden:true`；「屏幕手柄」开关打开后 `hidden:false` + `localStorage="1"`，再关恢复；`#gamepad-label` 仍为「手柄未连接」。
  - 平台布局（按钮 label:control）：NES `B:b,A:a,Select:select,Start:start`；SNES `L:l,R:r,X:x,Y:y,A:a,B:b,Select:select,Start:start`；GB `B:b,A:a,Select:select,Start:start`；GBA `L:l,R:r,B:b,A:a,Select:select,Start:start`；MD `A:y,B:b,C:a,Start:start`；Arcade `A:a,B:b,C:x,D:y,Select:select,Start:start`。全部无多余键。
  - 布局：390×844 `scrollWidth=390`、手柄在底部、`touchSettingsVisible:true`、无旋转遮罩；844×390 `scrollWidth=844`、摇杆 104×104 @ (12,248)、按键区 115×91 @ (717,261)、画面中心 `centerCovered:false`。
  - 截图：`tmp/curation/player-portrait.png`、`tmp/curation/player-portrait-pressed.png`、`tmp/curation/player-landscape.png`、`tmp/curation/home-classics-mobile.png`。

### 2026-12-19 · 第 5 块：验收证据与全量校验（全部通过）

- **可控测试服务器**：`tmp/curation-test-server.mjs`（仅临时验收用，未入库）静态服务 `dist/`，支持 `/__control` 控制 ROM 分块节流、有无 `Content-Length`、损坏字节、HTTP 失败。`tmp/curation-e2e-desktop.mjs` 结果 `tmp/curation/desktop-e2e.json`（`ok: true`, `errors: []`）。
- **首屏无 ROM**：首屏 28 个请求，ROM 二进制 0；仅 `roms/manifest.json`、`roms/classics.json`、21 张 `roms/covers/*.webp` 等。
- **销量经典目录**：60 张 `.classic-card`（6 平台各 10）；各平台 rank 均为 `1..10`；60 张程序化封面全部有效（`invalidCovers: 0`）；搜索 `mario` 17 条且标题全部匹配；NES 筛选 10 条且仅 NES；桌面与移动端首页均无横向溢出（移动 390：销量经典 2 列、封面宽 172px、`scrollWidth=390`）。
- **商业条目一键开玩**：首次点「一键开玩」→ 面板标题《Super Mario Bros.》需要你自己的合法 ROM、`accept=".nes"`；选 GB 文件 → 「平台不匹配：《Super Mario Bros.》需要 NES ROM（.nes），你选择的是 GB 文件（dmg-acid2.gb）。」且未保存；选 `nestest.nes` → 玩家标题 Super Mario Bros.，IndexedDB 1 条 `{fileName:"nestest.nes", platform:"nes", classicId:"nes-super-mario-bros"}`；关闭后卡片「已就绪 · 开玩 / 已绑定本地 ROM」；再次点击 `dialogOpenedAgain:false` 直接开玩（约 2.8s 启动核心）；删除卡带后按钮回到「一键开玩」、IDB 0 条。
- **流式确定进度**：Solar Guard（4,272,776 bytes / 4.1 MB）在 25ms/64KB 分块 + `Content-Length` 下记录 66 个不同百分比（0%→100%），示例 `2% / 64.0 KB / 4.1 MB` … `100% / 4.1 MB / 4.1 MB`；MutationObserver 完整捕获阶段：`下载 ROM / 下载 x%` → `校验 / 校验 SHA-256 / 100% / 4.1 MB / 4.1 MB` → `缓存 / 写入本机缓存` → `下载完成 / 准备启动模拟器` → `启动模拟器 / 启动模拟器`；真实 GBA 核心启动成功；截图 `tmp/curation/stream-progress.png`。
- **缓存秒开**：首次后 CacheStorage `mz-retro-roms-c25b07d9e483` 含 `/roms/gba/solar-guard.gba`，卡片「已缓存」可见；二次点击 0 个 ROM 网络请求（`secondRomRequests: []`），观测到「已缓存 · 秒开 / 已缓存 · 校验 SHA-256」阶段，约 2.1s 完成核心启动。
- **失败 / 无长度分支**（`tmp/curation-error-test.mjs` 实测）：
  - 损坏字节 → 标题「下载失败」、detail「SHA-256 校验失败：openNES Snake 文件可能损坏，请重试。」、重试按钮可见、坏缓存已清除（缓存中无 ROM）；恢复正确响应后点重试 → NES 核心启动成功、缓存写入、卡片「已缓存」。
  - 无 `Content-Length` + 30ms/32KB 分块 → 观测到 `下载中（不确定进度）`、`is-indeterminate`、字节 `已下载 64.0 KB / 128.0 KB / …`，随后进入缓存/启动阶段并成功启动。
  - HTTP 503 → 「下载失败 / 内置 ROM 下载失败（503）：Driar」+ 重试；恢复后重试启动成功。
  - 离线未缓存（openNES Snake）→ 「下载失败 / 当前离线，且《openNES Snake》还没有缓存到本机。联网后重试即可。」+ 重试；恢复联网后重试启动成功。
- **「加入卡带架」回归**：Solar Guard 复用流式下载，按钮实时显示 `下载 0%…99% → 写入缓存… → 已在卡带架`；卡带架出现 Solar Guard，卡片「已缓存」角标可见，`consoleErrors: []`。
- **最终命令链**（测试服务器 `http://127.0.0.1:4299/`，`SCREENSHOT_DIR=tmp/final-smoke` 避免覆盖仓库内历史截图）：
  - `BASE_URL=... pnpm verify`：退出码 0（21 款内置 ROM 校验通过 + `tsc --noEmit` 0 错误）。
  - `BASE_URL=... pnpm build`：退出码 0（Vite 8.4.1 产出 `dist/`，含 `classics.json` 与 16 项 precache）。
  - `BASE_URL=... pnpm smoke`：退出码 0；`featuredCount:21`、`platformFilters:6`、`consoleErrors: []`，截图 `tmp/final-smoke/01-home.png`、`02-library.png`。
  - `BASE_URL=... node scripts/feature-check.mjs`：退出码 0；暂停/继续、快进、音量、截图、`.state` 导出/导入、lastPlayed、删除全部通过；仅有无头浏览器既有的 `Wake Lock permission request denied` 日志。
- **仓库合规审计**：
  - `git status`：新增 `public/roms/classics.json`、`src/lib/classics.ts`、`src/ui/classicCover.ts`、`src/player/virtualGamepad.ts`、`docs/`；修改均为需求相关文件；`public/icons/*`、`scripts/generate-icons.mjs`、`public/icons/icon.svg` 保持进入任务前原状未动。
  - `public/roms/` 下平台 ROM 共 21 个，全部与 `manifest.json` 一一对应；`manifest.json`、`CREDITS.md`、既有 ROM 与封面无改动；无 BIOS/商业 ROM/新增二进制。
  - `classics.json` 条目字段只有 `id,title,year,sales,rank`（平台级另有 heading/methodology/metricLabel）；不含 `http(s)` URL、`.nes/.zip` 等 ROM 文件引用；封面全部前端程序化生成。
  - `dist/sw.js` 预缓存 16 项，其中 `./roms/` 仅 `manifest.json`、`classics.json`、`CREDITS.md`、`licenses/anguna.txt`；ROM 二进制 0 个。
- **遗留 / 边界**：FBNeo 街机核心未做真实启动（无合法公开测试 set；按键布局已 DOM 验证）；实体手柄与触屏手感/震动马达未在真实硬件上验证；iOS Safari 全屏/横屏锁定受限（已降级为窗口内 + 底部虚拟手柄）；`feature-check` 仍有既有无头 Wake Lock 权限日志。


### 2026-12-19 · 第 6 块：返工（移动端换行 / 封面）

- **换行与对齐**：
  - 390px 手机首页的精选卡与销量经典卡改为单列横向卡（封面在左 128px、信息在右），标题统一预留 2 行高度并最多 2 行省略，按钮改为同一行不再竖排；销量经典 meta 缩短为 `No.x · 年份 · 销量` 且单行省略，不再折行。
  - 首屏说明和区块副标题缩短一版，`text-wrap: pretty` 避免孤字；hero 文案不再出现把 ROM 单独折到下一行的情况。
  - 结果（`tmp/final-layout-verify.mjs`，390 / 360 / 1280）：无横向溢出；390 首页 21 张精选卡高度全部 100px、60 张经典卡高度全部 152px（两两对齐），`metaWrap: 0`，卡片标题无溢出裁切异常。
- **封面**：
  - 免费精选的 15 款 GB/GBA/MD/NES/SNES 旧封面重新抓图（通过虚拟手柄 postMessage 发送 Start/方向/A/B，截取进入游戏后的画面），再用「模糊背景 + 居中原画面」统一组合成 640×400 WebP；tank-battle 与 horizontal-shooter 新抓图过暗，保留旧封面。
  - `src/ui/classicCover.ts` 新增 `buildScene()`：按标题关键词生成太空/赛道/格斗/解谜/篮球/冒险/平台/吃豆/青蛙/打鸭/木桶等像素场景，叠在原有平台纹样与文字之上；移动端经典卡封面只保留场景、平台与 No. 角标。
  - 验证：390/360/1280 下 `classic-cover__scene` 60/60 渲染；21 张免费封面懒加载滚动后全部 `complete && naturalWidth > 0`，无 console error。
- **回归**：`pnpm verify`、`pnpm build`、`BASE_URL=http://127.0.0.1:4321/ SCREENSHOT_DIR=tmp/final-smoke2 pnpm smoke` 均退出码 0；`consoleErrors: []`。


### 2026-12-19 · 第 7 块：播放器横屏悬浮导航栏 / 按键重排 / 移除销量经典

- **按键布局**：`virtualGamepad.ts` 把 L/R 拆成两个独立 wrapper，定位到左上/右上角；Start/Select 移到屏幕底部正中；摇杆仍在左下、动作键仍在右下。竖屏 390/360 与横屏 844 实测无重叠（`overlaps` 全 false），无横向溢出。
- **横屏顶部导航栏**：`(orientation: landscape) and (max-height: 560px)` 下 `.player-bar` 改成绝对定位并默认 `translateY(-112%)` 收起；顶部正中悬浮「☰ 菜单」按钮（`#player-bar-toggle`）可唤起，栏内新增「▴」收起按钮（`#player-bar-hide`）；打开游戏时重置为收起并继续调用 `requestFullscreen()`。
- **移除销量经典**：按主人要求删除「销量经典」入口：移除 `public/roms/classics.json`、`src/lib/classics.ts`、`src/ui/classicCover.ts`、`RomMeta.classicId` / `bindClassicRom`、经典卡片与商业 ROM 导入弹窗、tab/notice、SW 预缓存条目与相关 CSS；首页只保留「免费精选」。`vite.config.ts`、`README.md` 与帮助文案同步更新。
- **验证**：`pnpm verify`、`pnpm build` 退出码 0；`pnpm smoke`（`BASE_URL=http://127.0.0.1:4321/`）通过、`consoleErrors: []`；首页 390/360/1280 无溢出、`.featured-card` 21 张、`.classic-card` 0 张；播放器布局脚本 `tmp/pad-layout-check2.mjs` 通过：横屏 L/R 在左上/右上、Start/Select 居中、导航栏 y=-57 → 点击菜单 y=0 → 收起 y=-57。

### 2026-12-19 · 第 8 块：免费精选扩充（国产/中文优先，33 款）

- **检索过程（约 15 分钟）**：用 GitHub 仓库 / 代码检索与 README 批量扫描（GB Studio、GBC、NES/FC、GBA、SNES/SFC、MD/SGDK、自制 ROM、开源/原创、中文等关键词，含 `topic:gbstudio`、`topic:gb-studio`、`topic:gameboy-homebrew` 等主题）、Homebrew Hub 数据库（`gbdev/database`、`gbadev-org/games`、`nesdev-org/homebrew-db`）及 itch.io 搜索页（经 Jina reader）核对官方发布、源码与许可证。未重下前一轮候选，直接复用 `tmp/new-rom-candidates/` 与 `tmp/licenses-fetched/`。
- **国产/中文条目**：
  - 收录《Emberfall: Lone Survivor（余烬独行）》（GBC，128 KiB，SvenKunkka，`SvenKunkka/emberfall-chromatic`，MIT）：原创像素动作生存，v1.0.0 官方发布 `Emberfall.gbc`（SHA256 `cebfa440…`）；中文标题与中文项目文档，首版游戏内界面为英文；仓库 LICENSE 文本与上游 GB Studio / 工作坊模板说明见 `licenses/emberfall.txt`。
  - 找到但**未收录**的国产项目（均缺明确允许第三方再分发的许可证 / 声明）：Croco Cafe（LiangYuYU29，GBC 4 MiB 中文版，无 LICENSE）、Pocket Arcade / `fxp/pocket-arcade`（12 款中文自制 GB/FC/SFC/MD/GBA/PCE 游戏，仓库无游戏许可证）、Moon Relay / `zhuzhe1983/retroOne`（GBA，仓库无独立许可证）、TetrisMD / `NeroJin/TetrisMD`（MD，无许可证且无发布二进制）。未使用任何商业游戏汉化、ROM hack 或来源不明 fan game。
- **其余 11 款（前一轮已验证候选 + 许可证补查）**：Thwaite（NES，GPL-3.0-or-later，v0.04 官方 `thwaite.nes`）、RHDE: Furniture Fight（NES，FSFAP，Homebrew Hub `rhde.nes`）、Runner (nes-runner)（NES，MIT，v1 官方 `runner.nes`）、2048gb（GB，zlib，Homebrew Hub `2048.gb`）、Astro Attack（GB，MIT，仓库 `astroattack.gb`）、Rhythm Land（GB，MIT，v1.0.1）、Pirate's Folly（GB，MIT，`latest` 滚动发布）、Castle Platformer（SNES，MIT，v1.04 zip）、Gothicvania（SNES，MIT，由 `donth77/snes-homebrew` 源码构建，仓库无预编译包）、Minesweeper MD（MD，MIT，v1.1.1）、Symbol ★ Merged（GBA，MIT 代码 + CC BY-NC 4.0 图形等，Homebrew Hub 官方 `sym_merged.gba`）。`2048gb`、`rhde`、`sym-merged` 等使用 Homebrew Hub 收录文件；SHA256 与候选 / 官方发布逐一核对。
- **落盘**：12 个 ROM 写入 `public/roms/{nes,gb,snes,md,gba}/`；12 份许可证说明写入 `public/roms/licenses/`；`manifest.json` 追加 12 条并重算 `totalSize=19027384`（33 款：NES×8、GB×9、GBA×5、SNES×6、MD×5），`generatedAt=2026-12-19`；`CREDITS.md` 增补清单、SHA256 表与逐项说明；既有 21 款条目与文件未改动。
- **封面与 EmulatorJS 实测**：本地 Vite dev（`127.0.0.1:4321`）逐款用 `tmp/capture-via-pad.mjs` 上传最终 ROM、等待真实核心 `started`、发送 Start/方向/A/B 后截图，12/12 返回 `ok:true`；`tmp/compose-covers.mjs` 生成 12 张 640×400 WebP（8,854–46,206 bytes，均 ≤180 KiB）。捕捉统计：除 Gothicvania 首抓（sd=6、2 色，偏暗）外均正常；Gothicvania 用 `tmp/recapture-one.mjs` 重新以标题→Start→等待→方向分阶段抓取，选中 `1-start`（mean 17.5、nonBlack 18.0%、50 色，血月墓园骑士与骷髅画面）。封面联系表 `tmp/new-covers-contact.png` 目视确认 12 张均为对应游戏画面，无黑屏 / 纯色。
- **验证命令**：
  - `pnpm verify`：退出码 0；33 款全部通过（平台覆盖 NES×8、GB×9、GBA×5、SNES×6、MD×5；总大小 18.15 MiB），`tsc --noEmit` 无错误。
  - `pnpm build`：退出码 0；`dist/roms/manifest.json` 为 33 款，新增 ROM / 封面 / 许可证均在 `dist/roms/`；`dist/sw.js` 不含 ROM 二进制预缓存（仅 `roms/licenses/anguna.txt` 等元数据）。
  - 静态服务：`vite preview --host 127.0.0.1 --port 4321`（`dist/`）。注：`python3 -m http.server` 在 33 张封面并发请求下会重置部分连接（控制台 `ERR_CONNECTION_RESET`），改用 Vite preview 后复测正常。
  - `BASE_URL=http://127.0.0.1:4321/ SCREENSHOT_DIR=tmp/final-smoke6 pnpm smoke`：退出码 0；`featuredCount: 33`、`platformFilters: 6`、`consoleErrors: []`；截图 `tmp/final-smoke6/01-home.png`、`tmp/final-smoke6/02-library.png`。
  - 生产构建额外交互检查（`tmp/prod-launch-check.mjs`）：首页 33 张卡片、33 张封面全部加载为 640×400；点击《余烬独行》后 `/roms/gb/emberfall.gbc` 返回 200，EmulatorJS `gambatte` 核心 `started: true`，ROM 写入 `mz-retro-roms-181e5d0e6cab` 缓存；`errors: []`、`failed: []`。
- **未改动**：播放器 / 虚拟手柄 / 经典移除相关源码与既有 21 款 ROM 未改动；未引入依赖。
- **提交与部署**：本轮仅提交 `public/roms/`（12 ROM、12 封面、12 许可证、`manifest.json`、`CREDITS.md`）、`README.md` 与 `docs/curation-progress.md`；推送 `origin main` 后等待 GitHub Pages 部署，再用 `curl` 校验线上 `manifest.json` 含新增曲目与 ROM 文件。


### 2026-12-19 · 第 8 块：ZIP 批量导入

- `src/lib/zip.ts`：纯前端 ZIP 解析（EOCD / 中央目录 / 本地头，支持 store 与 deflate，`DecompressionStream("deflate-raw")`；UTF-8 与 GBK 文件名回退），只提取可识别扩展名的控制台 ROM，跳过目录、隐藏文件、`__MACOSX`、加密条目与嵌套 zip；单个 ZIP 与解压总量上限 512 MB。
- `main.ts`：文件选择与拖拽统一走 `importFilesWithZips()`；ZIP 内找到 ROM 就批量导入并提示数量，找不到（或无效）则回落为普通 `.zip`（街机 ROM set）导入。帮助弹窗补充说明。
- 验证：Node 生成含 `NES/nestest.nes`、`GB/dmg-acid2.gb`、`readme.txt` 的 `bundle.zip`，浏览器导入后卡带架出现 2 条（nestest / NES、dmg-acid2 / GB），无 console error；仅含 `sf2.23` 的 `arcade.zip` 回落导入为 1 条 ARC 卡带。`pnpm verify`、`pnpm build`、`pnpm smoke` 通过。
- 说明：不给任何盗版 ROM 站点或合集提供下载/抓取；ZIP 导入只处理用户自己已有且有权使用的文件。

### 2026-12-19 · 第 9 块：去掉定时自动存档

- 按主人要求移除播放器内每 15 秒一次的 SRAM 自动保存（`startAutosave` / `autosaveTimer`），避免周期卡顿；保留退出游戏、暂停菜单与页面切到后台 / pagehide 时的保存。工具栏「存档」仍可随时导出 `.state`。
- 底部状态栏文案改为「退出 / 切后台时保存存档」，帮助弹窗与 README 同步。`pnpm verify`、`pnpm build`、`pnpm smoke` 通过。
