import "./styles.css";
import {
  clearRomLibrary,
  deleteRom,
  listRoms,
  markPlayed,
  newRomId,
  saveRom,
  type RomMeta,
} from "./lib/db";
import {
  extensionOf,
  detectPlatform,
  PLATFORM_ORDER,
  PLATFORMS,
  cleanTitle,
  type PlatformId,
} from "./lib/platforms";
import {
  fetchBuiltinRomBlob,
  loadBuiltinRoms,
  romCoverUrl,
  romFileName,
  romLicenseUrl,
  type BuiltinRom,
} from "./lib/builtinRoms";
import { formatBytes, formatRelativeTime } from "./lib/format";
import { getStorageSnapshot, requestPersistentStorage } from "./lib/storage";
import { saveTokenForRom } from "./lib/saveIdentity";
import {
  clearEmulatorStorage,
  clearLibraryStorage,
  deleteSavesForGame,
} from "./lib/emulatorCache";
import { openPlayer, isPlayerOpen } from "./player/session";
import { APP_SHORTCUTS, GAMEPLAY_KEYS } from "./player/keymap";
import { confirmDialog, toast } from "./ui/feedback";

const MAX_ROM_SIZE = 512 * 1024 * 1024;
const BASE_URL = import.meta.env.BASE_URL;

let roms: RomMeta[] = [];
let builtinRoms: BuiltinRom[] = [];
let storageRequestToken = 0;
let dragDepth = 0;
const addingBuiltinIds = new Set<string>();

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function platformPill(platform: PlatformId): HTMLElement {
  const info = PLATFORMS[platform];
  const pill = make("span", "platform-pill");
  pill.style.setProperty("--pill-a", info.colors.from);
  pill.style.setProperty("--pill-b", info.colors.to);
  const mark = make("span", "platform-pill__mark", info.mark);
  mark.style.setProperty("--pill-ink", info.colors.ink);
  const copy = make("span", "platform-pill__copy");
  const label = make("strong", undefined, info.short);
  const note = make("small", undefined, info.note);
  copy.append(label, note);
  pill.append(mark, copy);
  return pill;
}

function renderPlatformStrip(): void {
  const strip = byId("platform-strip");
  strip.replaceChildren();
  for (const platform of PLATFORM_ORDER) strip.appendChild(platformPill(platform));
}

function appendCover(art: HTMLElement, rom: BuiltinRom, className: string): void {
  if (!rom.cover) return;
  const cover = make("img", className) as HTMLImageElement;
  cover.src = romCoverUrl(rom);
  cover.alt = `${rom.title} 游戏画面`;
  cover.loading = "lazy";
  cover.decoding = "async";
  cover.addEventListener("error", () => {
    cover.remove();
    art.classList.remove("has-cover");
  });
  art.classList.add("has-cover");
  art.prepend(cover);
}

function builtinForCard(rom: RomMeta): BuiltinRom | undefined {
  return builtinRoms.find(
    (item) => item.id === rom.builtinId || item.sha256 === rom.builtinSha256,
  );
}

function renderCard(rom: RomMeta): HTMLElement {
  const info = PLATFORMS[rom.platform];
  const article = make("article", `rom-card rom-card--${rom.platform}`);
  article.setAttribute("role", "listitem");
  article.style.setProperty("--card-a", info.colors.from);
  article.style.setProperty("--card-b", info.colors.to);
  article.style.setProperty("--card-ink", info.colors.ink);

  const main = make("button", "rom-card__main") as HTMLButtonElement;
  main.type = "button";
  main.setAttribute("aria-label", `启动 ${rom.title}（${info.label}）`);
  main.addEventListener("click", () => launchRom(rom));

  const art = make("div", "rom-card__art");
  const builtin = builtinForCard(rom);
  if (builtin?.cover) appendCover(art, builtin, "rom-card__cover");
  const scan = make("span", "rom-card__scanlines");
  const mark = make("span", "rom-card__mark", info.mark);
  const badge = make("span", "rom-card__badge", info.short);
  const core = make("span", "rom-card__core", info.note);
  const shine = make("span", "rom-card__shine");
  art.append(scan, shine, mark, badge, core);

  const body = make("div", "rom-card__body");
  const titleRow = make("div", "rom-card__title-row");
  const title = make("h3", "rom-card__title", rom.title);
  const platformChip = make("span", `platform-chip platform-chip--${rom.platform}`, info.short);
  titleRow.append(title, platformChip);

  const file = make("p", "rom-card__file", rom.fileName);
  const meta = make("div", "rom-card__meta");
  const size = make("span", undefined, formatBytes(rom.size));
  const dot = make("span", "rom-card__dot", "·");
  const lastPlayed = make(
    "span",
    undefined,
    rom.lastPlayedAt ? `上次 ${formatRelativeTime(rom.lastPlayedAt)}` : "未玩过",
  );
  meta.append(size, dot, lastPlayed);

  const playCue = make("span", "rom-card__play");
  const playGlyph = make("span", "rom-card__play-glyph", "▶");
  const playLabel = make("span", undefined, "开玩");
  playCue.append(playGlyph, playLabel);

  body.append(titleRow, file, meta, playCue);
  main.append(art, body);

  const remove = make("button", "rom-card__delete") as HTMLButtonElement;
  remove.type = "button";
  remove.title = `删除 ${rom.title}`;
  remove.setAttribute("aria-label", `删除 ${rom.title}`);
  remove.textContent = "×";
  remove.addEventListener("click", (event) => {
    event.stopPropagation();
    void removeRom(rom);
  });

  article.append(main, remove);
  return article;
}

function isBuiltinInLibrary(rom: BuiltinRom): boolean {
  const fileName = romFileName(rom);
  return roms.some(
    (item) =>
      item.builtinId === rom.id ||
      item.builtinSha256 === rom.sha256 ||
      (item.fileName === fileName && item.size === rom.size) ||
      (item.title === rom.title && item.size === rom.size),
  );
}

/** 手工导入的文件与内置 ROM 同名同大小时，认领内置 manifest 的稳定键。 */
function matchBuiltinRom(fileName: string, size: number): BuiltinRom | undefined {
  return builtinRoms.find((rom) => romFileName(rom) === fileName && rom.size === size);
}

function renderFeaturedCard(rom: BuiltinRom): HTMLElement {
  const info = PLATFORMS[rom.platform];
  const article = make("article", "featured-card");
  article.setAttribute("role", "listitem");
  article.style.setProperty("--card-a", info.colors.from);
  article.style.setProperty("--card-b", info.colors.to);
  article.style.setProperty("--card-ink", info.colors.ink);

  const art = make("div", "featured-card__art");
  if (rom.cover) appendCover(art, rom, "featured-card__cover");
  const scan = make("span", "featured-card__scanlines");
  const mark = make("span", "featured-card__mark", info.mark);
  const badge = make("span", "featured-card__badge", info.short);
  const core = make("span", "featured-card__core", formatBytes(rom.size));
  art.append(scan, mark, badge, core);

  const body = make("div", "featured-card__body");
  const titleRow = make("div", "featured-card__title-row");
  const title = make("h3", "featured-card__title", rom.title);
  const chip = make("span", `platform-chip platform-chip--${rom.platform}`, info.short);
  titleRow.append(title, chip);

  const byline = make("p", "featured-card__byline");
  const license = make("a", "featured-card__license", rom.license) as HTMLAnchorElement;
  license.href = romLicenseUrl(rom);
  license.target = "_blank";
  license.rel = "noreferrer noopener";
  license.title = "查看许可证";
  byline.append(
    make("span", "featured-card__label", "作者"),
    make("span", undefined, rom.author),
    make("span", "featured-card__sep", "·"),
    make("span", "featured-card__label", "许可"),
    license,
  );

  const description = make("p", "featured-card__desc", rom.description);

  const actions = make("div", "featured-card__actions");
  const play = make("button", "btn btn--primary btn--sm", "开始玩") as HTMLButtonElement;
  play.type = "button";
  play.setAttribute("aria-label", `开始玩 ${rom.title}`);
  play.addEventListener("click", () => launchBuiltin(rom));

  const added = isBuiltinInLibrary(rom);
  const add = make(
    "button",
    "btn btn--ghost btn--sm",
    added ? "已在卡带架" : "加入我的卡带架",
  ) as HTMLButtonElement;
  add.type = "button";
  add.disabled = added;
  add.setAttribute("aria-label", `把 ${rom.title} 加入我的卡带架`);
  add.addEventListener("click", () => void addBuiltinToLibrary(rom, add));
  actions.append(play, add);

  const source = make("a", "featured-card__source", "来源与许可 ↗") as HTMLAnchorElement;
  source.href = rom.sourceUrl;
  source.target = "_blank";
  source.rel = "noreferrer noopener";

  body.append(titleRow, byline, description, actions, source);
  article.append(art, body);
  return article;
}

function renderFeatured(): void {
  const section = byId("featured-view");
  const track = byId("featured-track");
  track.replaceChildren();

  byId<HTMLButtonElement>("featured-jump").hidden = builtinRoms.length === 0;
  if (builtinRoms.length === 0) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  for (const rom of builtinRoms) track.appendChild(renderFeaturedCard(rom));
}

function launchBuiltin(rom: BuiltinRom): void {
  if (isPlayerOpen()) return;
  openPlayer(rom, {
    onClosed: () => {
      void reloadLibrary();
    },
    onShowKeys: (meta) => {
      openHelp(meta.platform);
    },
  });
}

async function addBuiltinToLibrary(
  rom: BuiltinRom,
  button: HTMLButtonElement,
): Promise<void> {
  if (isPlayerOpen()) {
    toast("请先退出模拟器再导入 ROM", "warning");
    return;
  }
  if (isBuiltinInLibrary(rom)) {
    toast(`《${rom.title}》已经在卡带架里了`, "info");
    button.disabled = true;
    button.textContent = "已在卡带架";
    return;
  }
  if (addingBuiltinIds.has(rom.id)) return;

  addingBuiltinIds.add(rom.id);
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = "正在加入…";

  try {
    const blob = await fetchBuiltinRomBlob(rom);
    const meta: RomMeta = {
      id: newRomId(),
      title: rom.title,
      fileName: romFileName(rom),
      ext: extensionOf(rom.file) || rom.platform,
      platform: rom.platform,
      size: blob.size,
      importedAt: Date.now(),
      lastPlayedAt: null,
      builtinId: rom.id,
      builtinSha256: rom.sha256,
    };
    await saveRom(meta, blob);
    await requestPersistentStorage();
    await reloadLibrary();
    toast(`《${rom.title}》已加入卡带架`, "success", 4200);
    button.disabled = true;
    button.textContent = "已在卡带架";
  } catch (error) {
    console.error("add builtin rom failed", rom.id, error);
    toast(
      error instanceof Error ? `加入失败：${error.message}` : "加入失败，请重试",
      "error",
      6000,
    );
    button.disabled = false;
    button.textContent = originalLabel ?? "加入我的卡带架";
  } finally {
    addingBuiltinIds.delete(rom.id);
  }
}

function render(): void {
  const empty = byId("empty-state");
  const library = byId("library-view");
  const grid = byId("rom-grid");
  const count = byId("rom-count");

  const hasRoms = roms.length > 0;
  empty.hidden = hasRoms;
  library.hidden = !hasRoms;
  count.textContent = String(roms.length);

  grid.replaceChildren();
  for (const rom of roms) grid.appendChild(renderCard(rom));
  renderFeatured();

  const librarySize = roms.reduce((total, rom) => total + rom.size, 0);
  byId("library-size").textContent = formatBytes(librarySize);
  document.title = hasRoms
    ? `MZ Retro Player · ${roms.length} 盘卡带`
    : "MZ Retro Player · 本地复古模拟器";
  void updateStoragePanel(librarySize);
}

async function updateStoragePanel(libraryBytes: number): Promise<void> {
  const token = ++storageRequestToken;
  const snapshot = await getStorageSnapshot();
  if (token !== storageRequestToken) return;

  const usage = byId("storage-usage");
  const hint = byId("storage-hint");
  const fill = byId("storage-fill");

  if (!snapshot.supported) {
    usage.textContent = "浏览器不支持统计";
    hint.textContent = "ROM 仍在 IndexedDB 中，只是无法显示容量";
    fill.style.width = "0%";
    return;
  }

  usage.textContent = `${formatBytes(snapshot.usage)} / ${formatBytes(snapshot.quota)}`;
  const percent = snapshot.quota > 0 ? (snapshot.usage / snapshot.quota) * 100 : 0;
  fill.style.width = `${Math.min(100, Math.max(1.5, percent))}%`;
  fill.classList.toggle("is-high", percent > 80);

  if (percent > 80) {
    hint.textContent = "存储接近上限：删掉不玩的卡带，或清理模拟器缓存";
  } else if (snapshot.persisted) {
    hint.textContent = "已获得持久存储权限；清理站点数据仍会删除 ROM";
  } else {
    hint.textContent = `网页存储未获持久权限；ROM 库 ${formatBytes(libraryBytes)} 只在本机`;
  }
}

async function reloadLibrary(): Promise<void> {
  roms = await listRoms();
  render();
}

async function importFiles(files: File[]): Promise<void> {
  if (files.length === 0) return;
  if (isPlayerOpen()) {
    toast("请先退出模拟器再导入 ROM", "warning");
    return;
  }

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;
  let savedBytes = 0;
  const rejectedNames: string[] = [];

  for (const file of files) {
    const platform = detectPlatform(file.name);
    if (!platform) {
      rejected += 1;
      rejectedNames.push(file.name);
      continue;
    }
    if (file.size <= 0 || file.size > MAX_ROM_SIZE) {
      rejected += 1;
      rejectedNames.push(`${file.name}（空文件或超过 512MB）`);
      continue;
    }
    const exists = roms.some((rom) => rom.fileName === file.name && rom.size === file.size);
    if (exists) {
      duplicate += 1;
      continue;
    }

    const ext = extensionOf(file.name) || platform.extensions[0];
    const builtinMatch = matchBuiltinRom(file.name, file.size);
    const meta: RomMeta = {
      id: newRomId(),
      title: cleanTitle(file.name),
      fileName: file.name,
      ext,
      platform: platform.id,
      size: file.size,
      importedAt: Date.now(),
      lastPlayedAt: null,
      builtinId: builtinMatch?.id,
      builtinSha256: builtinMatch?.sha256,
    };

    try {
      await saveRom(meta, file);
      roms.unshift(meta);
      imported += 1;
      savedBytes += file.size;
    } catch (error) {
      console.error("import failed", file.name, error);
      rejected += 1;
      rejectedNames.push(file.name);
    }
  }

  if (imported > 0) {
    await requestPersistentStorage();
    await reloadLibrary();
    toast(
      `已导入 ${imported} 盘卡带 · ${formatBytes(savedBytes)}`,
      "success",
      4200,
    );
  }
  if (duplicate > 0) toast(`${duplicate} 个重复文件已跳过`, "info");
  if (rejected > 0) {
    const names = rejectedNames.slice(0, 3).join("、");
    toast(
      `${rejected} 个文件未导入：${names}${rejectedNames.length > 3 ? "…" : ""}（仅支持 .nes/.snes/.gb/.gba/.md/.zip 等）`,
      "warning",
      6000,
    );
  }
  if (imported === 0 && duplicate === 0 && rejected === 0) {
    toast("没有可导入的文件", "info");
  }
}

async function launchRom(rom: RomMeta): Promise<void> {
  if (isPlayerOpen()) return;
  openPlayer(rom, {
    onClosed: () => {
      void reloadLibrary();
    },
    onShowKeys: (meta) => {
      openHelp(meta.platform);
    },
  });
  try {
    const updated = await markPlayed(rom.id);
    if (updated) {
      roms = roms.map((item) => (item.id === updated.id ? updated : item));
    }
  } catch (error) {
    console.warn("markPlayed failed", error);
  }
}

async function removeRom(rom: RomMeta): Promise<void> {
  const sharedSaveNote = rom.builtinId
    ? "这是内置精选的副本，会同时清理与精选入口共享的 SRAM。"
    : "";
  const confirmed = await confirmDialog({
    kicker: "EJECT CARTRIDGE",
    title: `删除《${rom.title}》？`,
    body: `会从本机删除 ${formatBytes(rom.size)} 的 ROM 文件，并尽量清理对应 SRAM。${sharedSaveNote}此操作不可恢复。`,
    confirmLabel: "删除卡带",
  });
  if (!confirmed) return;
  try {
    await deleteRom(rom.id);
    await deleteSavesForGame(rom.id, saveTokenForRom(rom)).catch(() => {});
    await reloadLibrary();
    toast("卡带已删除", "success");
  } catch (error) {
    console.error(error);
    toast("删除失败，请重试", "error");
  }
}

async function clearLibrary(): Promise<void> {
  if (roms.length === 0) return;
  const total = roms.reduce((sum, rom) => sum + rom.size, 0);
  const confirmed = await confirmDialog({
    kicker: "FORMAT CARTRIDGE SHELF",
    title: "清空整个卡带库？",
    body: `将删除本机 ${roms.length} 盘卡带（${formatBytes(total)}）和模拟器 SRAM / ROM 缓存。核心缓存会保留，下次不用重新下载。此操作不可恢复。`,
    confirmLabel: "全部删除",
  });
  if (!confirmed) return;
  try {
    await clearRomLibrary();
    await clearLibraryStorage();
    await reloadLibrary();
    toast("卡带库已清空", "success");
  } catch (error) {
    console.error(error);
    toast("清空失败，请重试", "error");
  }
}

function helpSection(kicker: string, title: string): HTMLElement {
  const section = make("section", "help-section");
  section.append(make("p", "help-section__kicker", kicker), make("h3", undefined, title));
  return section;
}

function keyTable(bindings: Array<{ keys: string; action: string }>): HTMLElement {
  const table = make("div", "key-table");
  for (const binding of bindings) {
    const row = make("div", "key-table__row");
    row.append(make("kbd", undefined, binding.keys), make("span", undefined, binding.action));
    table.appendChild(row);
  }
  return table;
}

function buildHelpContent(focusPlatform?: PlatformId): void {
  const content = byId("help-content");
  content.replaceChildren();

  const quick = helpSection("01 // QUICK START", "放 ROM，开玩");
  const quickList = make("ul", "help-list");
  for (const text of [
    "拖拽 ROM 到页面，或点「导入 ROM」多选文件。",
    "ROM 存进浏览器 IndexedDB，本应用没有后端，不会上传。",
    "点卡带启动；模拟器首次运行会从 EmulatorJS CDN 下载对应核心。",
    "退出播放器后，上次游玩时间会更新。",
  ]) {
    quickList.appendChild(make("li", undefined, text));
  }
  quick.appendChild(quickList);

  const platforms = helpSection("02 // CORES", "平台与核心");
  const detailsList = make("div", "help-platforms");
  for (const id of PLATFORM_ORDER) {
    const info = PLATFORMS[id];
    const details = make("details", "help-platform");
    if (id === focusPlatform) details.open = true;
    const summary = make("summary", "help-platform__summary");
    summary.append(
      make("span", `help-platform__mark help-platform__mark--${id}`, info.mark),
      make("strong", undefined, info.label),
      make("small", undefined, `${info.note} · ${info.extensions.map((ext) => `.${ext}`).join(" ")}`),
    );
    details.appendChild(summary);
    details.appendChild(keyTable(GAMEPLAY_KEYS[id]));
    detailsList.appendChild(details);
  }
  platforms.appendChild(detailsList);

  const saves = helpSection("03 // SAVES", "存档在哪里");
  saves.appendChild(
    make(
      "p",
      "help-copy",
      "SRAM 每 15 秒及退出时自动写入浏览器 IndexedDB（EmulatorJS 的 /data/saves）。手动存档用工具栏的「存档」导出 .state，「读档」导入。存档不出本机，也没有云同步。",
    ),
  );

  const keys = helpSection("04 // CONTROLS", "键盘映射与手柄");
  keys.appendChild(
    make(
      "p",
      "help-copy",
      "下面是大致默认键位。模拟器菜单 → Controls 可以逐键重映射，并按核心保存在本机。Gamepad API 手柄连接后会自动生效，工具栏会显示手柄状态。",
    ),
  );
  keys.appendChild(make("h4", "help-subhead", "应用快捷键"));
  keys.appendChild(keyTable(APP_SHORTCUTS));

  const privacy = helpSection("05 // PRIVACY", "隐私与部署");
  privacy.appendChild(
    make(
      "p",
      "help-copy",
      "只运行你合法拥有的 ROM dump。ROM 不出本机、不上传、不接入任何分析或后端。唯一的外部请求是 EmulatorJS CDN 的核心文件；Service Worker 会缓存它以便再次离线启动。静态站部署注意点见 README。",
    ),
  );

  content.append(quick, platforms, saves, keys, privacy);
}

function openHelp(focusPlatform?: PlatformId): void {
  buildHelpContent(focusPlatform);
  const dialog = byId<HTMLDialogElement>("help-dialog");
  if (!dialog.open) dialog.showModal();
}

async function clearAllEmulatorData(): Promise<void> {
  if (isPlayerOpen()) {
    toast("请先退出模拟器，再清理核心缓存", "warning");
    return;
  }
  const confirmed = await confirmDialog({
    kicker: "CLEAN CORE CACHE",
    title: "清除模拟器缓存与存档？",
    body: "会删除所有 EmulatorJS 存档（SRAM）、ROM 缓存、核心缓存，以及 Service Worker 的 CDN / 内置 ROM 缓存。ROM 卡带库与应用外壳缓存不受影响；下次启动会重新下载核心。",
    confirmLabel: "清除缓存",
  });
  if (!confirmed) return;
  try {
    await clearEmulatorStorage({
      includeCore: true,
      includeSaves: true,
      includeRomCache: true,
      includeRuntimeCache: true,
    });
    toast("模拟器缓存与存档已清除", "success", 4500);
  } catch (error) {
    console.error(error);
    toast("清理失败，请重试", "error");
  }
}

function bindUi(): void {
  const fileInput = byId<HTMLInputElement>("file-input");
  const openPicker = () => {
    fileInput.value = "";
    fileInput.click();
  };

  for (const id of [
    "header-import-btn",
    "empty-import-btn",
    "library-import-btn",
    "dropzone",
  ]) {
    const element = byId(id);
    element.addEventListener("click", openPicker);
    if (id === "dropzone") {
      element.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPicker();
        }
      });
    }
  }

  fileInput.addEventListener("change", () => {
    const files = Array.from(fileInput.files ?? []);
    fileInput.value = "";
    void importFiles(files);
  });

  for (const id of ["empty-help-btn", "library-help-btn", "privacy-btn"]) {
    byId(id).addEventListener("click", () => openHelp());
  }

  byId("featured-jump").addEventListener("click", () => {
    byId("featured-view").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  byId("clear-library-btn").addEventListener("click", () => void clearLibrary());
  byId("clear-cache-btn").addEventListener("click", () => void clearAllEmulatorData());
  byId("help-close").addEventListener("click", () => byId<HTMLDialogElement>("help-dialog").close());
  byId("help-done").addEventListener("click", () => byId<HTMLDialogElement>("help-dialog").close());

  const dragOverlay = byId("drag-overlay");

  const hasFiles = (event: DragEvent): boolean =>
    Boolean(event.dataTransfer && Array.from(event.dataTransfer.types).includes("Files"));

  document.addEventListener("dragenter", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    dragOverlay.hidden = false;
  });
  document.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  });
  document.addEventListener("dragleave", (event) => {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dragOverlay.hidden = true;
  });
  document.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    dragOverlay.hidden = true;
    const files = Array.from(event.dataTransfer?.files ?? []);
    void importFiles(files);
  });

  // 防止在页面其它区域误拖文件导致浏览器直接打开 ROM。
  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("drop", (event) => event.preventDefault());

  byId("help-dialog").addEventListener("close", () => {
    byId("help-content").replaceChildren();
  });
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${BASE_URL}sw.js`, { scope: BASE_URL })
      .catch((error) => console.warn("[pwa] service worker registration failed", error));
  });
}

async function boot(): Promise<void> {
  renderPlatformStrip();
  bindUi();
  registerServiceWorker();

  const [libraryResult, builtinResult] = await Promise.allSettled([
    listRoms(),
    loadBuiltinRoms(),
  ]);

  if (libraryResult.status === "fulfilled") {
    roms = libraryResult.value;
  } else {
    console.error(libraryResult.reason);
    toast("无法读取本机 ROM 库；检查浏览器是否允许 IndexedDB", "error", 7000);
    roms = [];
  }

  if (builtinResult.status === "fulfilled") {
    builtinRoms = builtinResult.value;
  } else {
    console.warn("[builtin] manifest unavailable", builtinResult.reason);
    builtinRoms = [];
  }

  render();
}

void boot();
