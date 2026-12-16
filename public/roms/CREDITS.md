# 内置 ROM 来源与许可（CREDITS）

本目录只收录**公有领域、CC0、开源许可证、作者明确允许再分发，或作者公开发布 ROM 与源码的免费 homebrew ROM**。
不包含任何商业游戏、盗版 ROM、来源不明或授权不清的 fan game；没有正式许可证文件的免费发布作品会在下方逐项注明。

所有文件均为作者发布的原始二进制（未修改游戏内容），仅按平台重命名了扩展名 / 文件名。
`manifest.json` 记录了每个文件的 SHA256 与封面路径；`node scripts/check-builtin-roms.mjs` 会校验大小、哈希、许可证字段与封面文件。

> 商业游戏（NES / SNES / GB / GBA / MD 等）请自行导入你合法拥有或有权使用的 dump。本仓库不提供、也不下载商业 ROM。

## 清单

| 标题 | 平台 | 作者 | 许可证 | 来源 |
| --- | --- | --- | --- | --- |
| Nova the Squirrel | NES | NovaSquirrel | GPL-3.0-or-later（代码）/ CC BY-NC-SA 4.0（素材） | <https://github.com/NovaSquirrel/NovaTheSquirrel> |
| Robot Finds Kitten | NES | Damian Yerrick (PinoBatch) | zlib | <https://github.com/pinobatch/rfk-nes> |
| Tobu Tobu Girl | GB | Tangram Games（Simon Larsen、Lukas Nystrand）；音乐 potato-tan | MIT（代码）/ CC BY 4.0（素材） | <https://github.com/SimonLarsen/tobutobugirl> |
| µCity | GBC | AntonioND / SkyLyrac（Antonio Niño Díaz） | GPL-3.0-or-later（代码）/ CC BY-SA 4.0（媒体） | <https://codeberg.org/SkyLyrac/ucity> |
| Anguna: Warriors of Virtue | GBA | Nathan Tolbert (gauauu)；美术 Chris Hildenbrand；音乐 Electric Keet、Magic Fred | 作者允许自由分发二进制（见 `licenses/anguna.txt`） | <http://www.tolberts.net/anguna> |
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
| Super Uwol | NES | The Mojon Twins（na_th_an、anjuel；音乐 Davidian） | CC BY-NC-SA 3.0 | <https://www.mojontwins.com/juegos_mojonos/super-uwol-nes/> |
| Driar | NES | Stefan Adolfsson & David Eriksson | CC BY-NC 3.0 | <http://driar.se/> |
| Uwol: Quest for Money | SNES | Alekmaul、The Mojon Twins、KungFuFurby | CC BY-NC-SA 3.0 | <https://www.mojontwins.com/juegos_mojonos/uwol-quest-for-money/> |
| Super Boss Gaiden | SNES | Chrono Moogle & Dieter von Laser (snesdev0815) | Freeware（作者公开发布 ROM 与源码，无正式许可证） | <https://github.com/snesdev0815/SNES-SuperBossGaiden> |
| Goodboy Advance | GBA | Jeremy Clarke (exelotl) & hot_pengu | Freeware（作者公开发布 ROM 与源码，无正式许可证） | <https://www.gbadev.org/demos.php?showinfo=1486> |
| Metal Warrior 4: Agents of Metal | GBA | Lasse Öörni / Covert Bitops | BSD-3-Clause | <https://cadaver.github.io/games.html> |

## SHA256 校验值

`manifest.json` 与仓库中的实际文件必须逐字节一致；`node scripts/check-builtin-roms.mjs`
会同时核对文件大小、SHA256、许可证字段，以及本文件是否记录了每款 ROM 的标题与哈希。

| 标题 | SHA256 |
| --- | --- |
| Nova the Squirrel | `e4780e90b9d1587489bfb797d2ca395be21371ea9262fa9f87f99324ec6960ab` |
| Robot Finds Kitten | `13abbea91f553780c88c2a85a40b7e86fd5916026c01bfc4f88a8b9b9a9abfe1` |
| Tobu Tobu Girl | `5d3871cae77db2287807e8914fd21f76203e73aa3fec20955489d45cb4571d8f` |
| µCity | `9422ee2ca7b7ea1d46b58b2a429fff3f354dfd3e732dee1e7ae6220f148ce6e0` |
| Anguna: Warriors of Virtue | `cd3b969d5ed6b38b2039c11b894d6db2fc3fad209a7fd046bee241cc66069851` |
| Horizontal Shooter | `7b61cfed57c716f1829319aa28e483ebb540f31123bd1b934ae6c3780a9a84aa` |
| Miniplanets (REMIX) | `e8aee1b9fedca87b638a7624709d7f6e1a2aff8a5222083346d1cd63963acbe7` |
| Dragon's Castle | `c44c1d349ac7835b9a410ef3f58e9800897726c72be646208cf62dc9c8e0b975` |
| Old Towers | `39cd650d9225785e9c93d3beb8ba95334eb16077ab930cbfe5f75d9999991576` |
| openNES Snake | `71792a9b4e4db52fb60df4633400301fac8f244f802b88d336b58e079c75acc7` |
| Libbet and the Magic Floor | `3607412031c8287cf878299ce96e581e85b852dde703806343b95576fa3ff1a9` |
| Flooder | `2b93dd9e623678e1c5c33b942a9a5621529d9073be854b32c9f59af8b70b5292` |
| Solar Guard | `cfd07990e0fa05611fb36b3230d68cea4b65ae11482e822b5b6f97a32a8b88b0` |
| Super Sky Fury | `199481f170a7c291e7313af6b56526382c8941f6f80f3840b7687f61f0c42ecf` |
| Tank Battle | `0cdb580a87c88e6f81248253f8a2a549d41ded5632344c656b8b5ff8e06caff6` |
| Super Uwol | `67eaa300c8abc5eca33f96f8d80df6a6b7ce8a808218a159b38c567e05f5fbdd` |
| Driar | `b45b0e075ac21eb11cff7c0607a23eaf586a318e4d944aaf7af3e1b0d7cbfea1` |
| Uwol: Quest for Money | `29167fd1f77bfb039f33e716c69afbbd6b7db04f77ac7db492318e871fbec107` |
| Super Boss Gaiden | `0596bf1c08c74ca91c7576de28b8cf02a9a6ad86f8c581df2cc2efe557dfd4cc` |
| Goodboy Advance | `d97af7cc03d809c3cc10da26e6a4051242136b8fef73988e3763b0a4977b6d1f` |
| Metal Warrior 4: Agents of Metal | `be6f9df6fb798a8a26310d4f7e1c547f445c04c37a44ebbc4276d7a375a5172c` |

## 逐项说明

### Nova the Squirrel

- 版权：NovaSquirrel。
- 代码：GNU GPL v3 或更高版本；素材：CC BY-NC-SA 4.0。
- 官方发布：<https://github.com/NovaSquirrel/NovaTheSquirrel/releases/tag/v1.0.6a>。
- 本仓库分发的是官方 `nova.nes` 发布二进制，未作修改。

### Robot Finds Kitten (NES)

- 版权：Copyright (c) 2017 Damian Yerrick。
- 许可证：zlib License。允许为任何目的使用、修改和自由再分发，包括商业应用；须保留版权与许可声明，不得歪曲来源。
- 官方发布：<https://github.com/pinobatch/rfk-nes/releases/tag/v0.10>。

### Tobu Tobu Girl

- 版权：Tangram Games。
- 代码：MIT License；美术、文本、声音与音乐：CC BY 4.0。
- 官方源码 / 页面：<https://github.com/SimonLarsen/tobutobugirl>、<https://tangramgames.itch.io/tobutobugirl>。
- ROM 取自 Homebrew Hub 对官方免费发布二进制的镜像：<https://hh.gbdev.io/game/tobutobugirl>。

### µCity

- 版权：Antonio Niño Díaz（AntonioND / SkyLyrac）。
- 代码：GPL-3.0-or-later（仅带 GPL 头的文件）；媒体：CC BY-SA 4.0。
- 官方源码与发布：<https://codeberg.org/SkyLyrac/ucity/releases/tag/v1.3>。
- 分发的是 `ucity.gbc`（v1.3），未修改。

### Anguna: Warriors of Virtue

- 版权：Nathan Tolbert 及署名贡献者。
- 作者在原 README 中明确写道：**“Anguna may be distributed freely in binary form, as long as the text of this file is made available with it.”**
- 为满足该条件，完整原 README 已随 ROM 一起放在 [`licenses/anguna.txt`](./licenses/anguna.txt)。
- 官方页面：<http://www.tolberts.net/anguna>。
- 图形、音乐等资源不得在其它项目中使用；本仓库只分发完整、未修改的游戏二进制。

### Horizontal Shooter

- 版权：Copyright (c) 2016–2019, Marcus Rowe <undisbeliever@gmail.com>。
- 代码：MIT License；图像：CC0。
- 官方发布：<https://github.com/undisbeliever/horizontal-shooter/releases/tag/v1.1>。

### Miniplanets (REMIX)

- 版权：©2016, 2022 Javier Degirolmo。
- 许可证：zlib License（允许自由使用、修改、再分发，包括商业应用；须保留声明、不得歪曲来源）。
- 官方源码：<https://github.com/sikthehedgehog/miniplanets>；作者发布页：<https://sik.itch.io/miniplanets>。
- 分发的是仓库内 `Miniplanets REMIX Ver (REV04).bin`，仅重命名为 `.md`。

### Dragon's Castle

- 版权：©2016 Javier Degirolmo。
- 许可证：zlib License。
- 官方源码：<https://github.com/sikthehedgehog/dragon>。
- 分发的是作者提供的预编译 `witch.bin`，仅重命名为 `.md`。

### Old Towers

- 版权：RetroSouls（游戏 Denis Grachev；音乐 Oleg Nikitin）。
- 许可证：Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International。
- 作者发布页：<https://retrosouls.itch.io/old-towers>。
- 本仓库仅作非商业分发；如再分发请保留署名并以相同许可证共享。

### openNES Snake

- 版权：Copyright (c) 2016–2017 Sebastian Dine。
- 许可证：zlib License；完整文本见 [`licenses/opennes-snake.txt`](./licenses/opennes-snake.txt)。
- 官方发布：<https://github.com/sebastiandine/openNES-Snake/releases/tag/v1.0.9>。
- 分发的是官方 `openNES-Snake-1.0.9.nes`，仅重命名为 `opennes-snake.nes`，未修改游戏内容。

### Libbet and the Magic Floor

- 版权：Copyright 2002, 2012 Martin Korth；Copyright 2018, 2024 Damian Yerrick。
- 许可证：zlib License；完整文本见 [`licenses/libbet.txt`](./licenses/libbet.txt)。
- 官方发布：<https://github.com/pinobatch/libbet/releases/tag/v0.08>。
- 这是 Martin Korth《Magic Floor》的 Game Boy 开放移植，分发的是作者发布的 `libbet.gb`。

### Flooder

- 版权：Copyright (c) 2022 Obalfour。
- 许可证：MIT License；完整文本见 [`licenses/flooder.txt`](./licenses/flooder.txt)。
- 官方源码与二进制：<https://github.com/Obalfour/Flooder>。
- 分发的是仓库 `rom/flooder.gb`（作者以 GBC 模式构建），未修改。

### Solar Guard

- 版权：Copyright (C) 2021 Deft Spade。
- 许可证：GNU GPL v3.0；完整文本见 [`licenses/solar-guard.txt`](./licenses/solar-guard.txt)。
- 官方发布：<https://github.com/Deft-Spade/Solar-Guard/releases/tag/GBA-JAM-2021>。
- 游戏原创代码与素材按 GPL-3.0 发布；部分 Open Game Art / NASA 素材按 CC BY / CC BY-SA / CC0 / OGA-BY / 公有领域使用。署名与许可证汇总见 [`licenses/solar-guard-notices.txt`](./licenses/solar-guard-notices.txt)，逐项原文见上游仓库的 `Art Acknowledgments` 目录。
- 分发的是官方 GBA Jam 2021 二进制，未修改；对应源码可由 `sourceUrl` 获取。

### Super Sky Fury

- 版权：Copyright (c) 2026 Naveed Farbakhsh。
- 许可证：MIT License；完整文本见 [`licenses/super-sky-fury.txt`](./licenses/super-sky-fury.txt)。
- 官方发布：<https://github.com/naveedster/super-sky-fury/releases/tag/v2.0>。
- 图形、音乐与代码均由仓库内生成脚本和源文件产出，按 MIT 发布；分发的是官方 v2.0 `.sfc`，未修改。

### Tank Battle

- 版权：Copyright (c) 2026 Luis Montes。
- 许可证：MIT License；该游戏的目录 README 明确标注 MIT；完整文本见 [`licenses/tank-battle.txt`](./licenses/tank-battle.txt)。
- 官方源码与发布：<https://github.com/monteslu/retro-homebrew-games/releases/tag/build-26>。
- 分发的是官方 `tank-battle.bin`，未修改。

### Super Uwol

- 版权：The Mojon Twins（na_th_an、anjuel；音乐 Davidian；封面 Ferry Hardest）。
- 许可证：Creative Commons Attribution-NonCommercial-ShareAlike 3.0 Unported（CC BY-NC-SA 3.0）；见 <https://www.mojontwins.com/licencia-mt/>。
- 官方页面与下载：<https://www.mojontwins.com/juegos_mojonos/super-uwol-nes/>；源码：<https://github.com/mojontwins/SuperUwol_NES>。
- 分发的是官方 `mojon-twins--super-uwol.nes`，仅重命名为 `super-uwol.nes`，未修改。

### Driar

- 版权：Stefan Adolfsson 与 David Eriksson；早期开发 Rickard Nilsson。
- 许可证：Creative Commons Attribution-NonCommercial 3.0 Unported（CC BY-NC 3.0）。
- 官方页面与下载：<http://driar.se/>。
- 分发的是官方 `driar.zip` 内的 `Driar.nes`，仅重命名为 `driar.nes`，未修改。

### Uwol: Quest for Money

- 版权：原作 The Mojon Twins；SNES 移植 Alekmaul（Jean-Michel Sourdeix）；音乐改编 KungFuFurby。
- 许可证：Creative Commons Attribution-NonCommercial-ShareAlike 3.0 Unported（CC BY-NC-SA 3.0）；见 <https://www.mojontwins.com/licencia-mt/>。
- 官方页面与下载：<https://www.mojontwins.com/juegos_mojonos/uwol-quest-for-money/>（SNES v1.3 包）。
- 分发的是官方 `UwolQuestForMoney.sfc`（v1.3），未修改。

### Super Boss Gaiden

- 版权：Chrono Moogle 与 Dieter von Laser（snesdev0815）。
- 许可证：作者通过 GitHub 公开发布 ROM 与 65816 源码，属于免费发布的 homebrew（freeware）；仓库未附正式许可证文件。来源与说明见 [`licenses/super-boss-gaiden.txt`](./licenses/super-boss-gaiden.txt)。
- 官方发布：<https://github.com/snesdev0815/SNES-SuperBossGaiden/releases/tag/v1.2>。
- 分发的是官方 v1.2 发布二进制 `SuperBossGaiden.sfc`，未修改。

### Goodboy Advance

- 版权：Jeremy Clarke（exelotl）与 hot_pengu。
- 许可证：作者在 gbadev.org / itch.io 免费发布 ROM，并公开源码；仓库未附正式许可证文件。来源与说明见 [`licenses/goodboy-advance.txt`](./licenses/goodboy-advance.txt)。
- 官方页面：<https://www.gbadev.org/demos.php?showinfo=1486>、<https://goodboygalaxy.itch.io/goodboyadvance>；源码：<https://github.com/exelotl/goodboy-advance>。
- 分发的是官方 `goodBoyAdv.gba`，仅重命名为 `goodboy-advance.gba`，未修改。

### Metal Warrior 4: Agents of Metal

- 版权：Copyright (C) 2002–2012 Lasse Öörni / Covert Bitops 及署名贡献者。
- 许可证：BSD-3-Clause（三条款 BSD 文本随游戏发布）；完整许可与署名见 [`licenses/metal-warrior-4.txt`](./licenses/metal-warrior-4.txt)。
- 官方页面与下载：<https://cadaver.github.io/games.html>（`mw4gba.zip`，GBA V1.3）。
- 分发的是官方 `mw4gba.gba`，仅重命名为 `metal-warrior-4.gba`，未修改。

### 街机（Arcade）

- 目前没有内置街机 ROM。FBNeo 核心可以运行用户自行导入的、来源合法的 `.zip` ROM set；本仓库不附带任何商业街机 ROM 或 BIOS。
- 评估过的免费街机 ROM（如 MAME 官方托管的 Gridlee / Teeter Torture 等）明确限定「仅允许在 MAME 站点分发」，不符合本仓库直接再分发的要求，因此未收录。

## 封面

每款内置 ROM 的封面位于 `public/roms/covers/<id>.webp`，由本地 preview 中的 EmulatorJS 核心实际运行对应 ROM 后捕获（标题页或开场数秒），统一导出为 640×400 WebP。封面只使用对应 ROM 自身的游戏画面，没有加入商业游戏截图或来源不明的美术；如封面加载失败，前端会回退到原来的程序化平台图。

## 再分发说明

- 本仓库是免费、无广告、无付费墙的非商业项目，符合上述 CC BY-NC / BY-NC-SA 条款的非商业使用要求。
- GPL / zlib / MIT / BSD / CC 组件各自的许可证继续适用于对应 ROM；标注 Freeware 的条目按作者公开免费发布的状态收录，本仓库整体不改变这些许可证。
- 如作者要求下架某个 ROM，请提交 issue，我们会立即移除并更新 `manifest.json` 与哈希。
