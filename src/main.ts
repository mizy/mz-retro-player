import "./styles.css";
import {
  bindClassicRom,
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
  downloadBuiltinRom,
  isBuiltinRomCached,
  loadBuiltinRoms,
  romCoverUrl,
  romFileName,
  type BuiltinRom,
} from "./lib/builtinRoms";
import {
  loadClassics,
  type ClassicEntry,
  type ClassicPlatformCatalog,
  type ClassicsCatalog,
} from "./lib/classics";
import { buildClassicCover } from "./ui/classicCover";
import { formatBytes } from "./lib/format";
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
let classics: ClassicsCatalog | null = null;
let storageRequestToken = 0;
let dragDepth = 0;
let featuredQuery = "";
let featuredPlatform: PlatformId | "all" = "all";
let featuredTab: "free" | "classics" = "free";
let pendingClassic: ClassicEntry | null = null;
const addingBuiltinIds = new Set<string>();
const cachedBuiltinIds = new Set<string>();

const PLATFORM_TITLES: Record<PlatformId, string> = {
  nes: "NES",
  snes: "SNES",
  gb: "Game Boy / GBC",
  gba: "GBA",
  md: "Mega Drive",
  arcade: "街机",
};

const PLATFORM_FILTER_LABELS: Record<PlatformId, string> = {
  nes: "NES",
  snes: "SNES",
  gb: "GB / GBC",
  gba: "GBA",
  md: "MD",
  arcade: "街机",
};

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
  const shine = make("span", "rom-card__shine");
  art.append(scan, shine, mark);

  const body = make("div", "rom-card__body");
  const titleRow = make("div", "rom-card__title-row");
  const title = make("h3", "rom-card__title", rom.title);
  const platformChip = make("span", `platform-chip platform-chip--${rom.platform}`, info.short);
  titleRow.append(title, platformChip);

  const playCue = make("span", "rom-card__play");
  const playGlyph = make("span", "rom-card__play-glyph", "▶");
  const playLabel = make("span", undefined, "开始玩");
  playCue.append(playGlyph, playLabel);

  body.append(titleRow, playCue);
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
  article.dataset.builtinId = rom.id;
  article.style.setProperty("--card-a", info.colors.from);
  article.style.setProperty("--card-b", info.colors.to);
  article.style.setProperty("--card-ink", info.colors.ink);

  const art = make("button", "featured-card__art") as HTMLButtonElement;
  art.type = "button";
  art.setAttribute("aria-label", `开始玩 ${rom.title}`);
  art.addEventListener("click", () => launchBuiltin(rom));
  if (rom.cover) appendCover(art, rom, "featured-card__cover");
  const scan = make("span", "featured-card__scanlines");
  const mark = make("span", "featured-card__mark", info.mark);
  const cached = make("span", "featured-card__cached", "已缓存");
  cached.hidden = !cachedBuiltinIds.has(rom.id);
  cached.setAttribute("data-cached-badge", "");
  art.append(scan, mark, cached);

  const body = make("div", "featured-card__body");
  const titleRow = make("div", "featured-card__title-row");
  const title = make("h3", "featured-card__title", rom.title);
  const chip = make("span", `platform-chip platform-chip--${rom.platform}`, info.short);
  titleRow.append(title, chip);

  const actions = make("div", "featured-card__actions");
  const play = make("button", "btn btn--primary btn--sm", "开始玩") as HTMLButtonElement;
  play.type = "button";
  play.setAttribute("aria-label", `开始玩 ${rom.title}`);
  play.addEventListener("click", () => launchBuiltin(rom));

  const added = isBuiltinInLibrary(rom);
  const add = make(
    "button",
    "btn btn--ghost btn--sm",
    added ? "已在卡带架" : "加入卡带架",
  ) as HTMLButtonElement;
  add.type = "button";
  add.disabled = added;
  add.setAttribute("aria-label", `把 ${rom.title} 加入卡带架`);
  add.addEventListener("click", () => void addBuiltinToLibrary(rom, add));
  actions.append(play, add);

  body.append(titleRow, actions);
  article.append(art, body);
  return article;
}

function findRomForClassic(entry: ClassicEntry): RomMeta | undefined {
  return roms.find((rom) => rom.classicId === entry.id);
}

function renderClassicCard(entry: ClassicEntry): HTMLElement {
  const info = PLATFORMS[entry.platform];
  const bound = findRomForClassic(entry);
  const article = make("article", `classic-card classic-card--${entry.platform}`);
  article.setAttribute("role", "listitem");
  article.dataset.classicId = entry.id;
  article.dataset.platform = entry.platform;
  article.dataset.rank = String(entry.rank);
  article.style.setProperty("--card-a", info.colors.from);
  article.style.setProperty("--card-b", info.colors.to);
  article.style.setProperty("--card-ink", info.colors.ink);

  const main = make("button", "classic-card__main") as HTMLButtonElement;
  main.type = "button";
  main.setAttribute(
    "aria-label",
    `${bound ? "开玩" : "一键开玩"} ${entry.title}（${info.label}，No.${entry.rank}）`,
  );
  main.addEventListener("click", () => void playClassic(entry));

  const cover = buildClassicCover(entry);

  const body = make("div", "classic-card__body");
  const titleRow = make("div", "classic-card__title-row");
  const title = make("h3", "classic-card__title", entry.title);
  const chip = make("span", `platform-chip platform-chip--${entry.platform}`, info.short);
  titleRow.append(title, chip);
  const meta = make(
    "p",
    "classic-card__meta",
    `No.${entry.rank} · ${entry.year} · ${entry.metricLabel} ${entry.sales}`,
  );
  body.append(titleRow, meta);
  main.append(cover, body);

  const actions = make("div", "classic-card__actions");
  const play = make(
    "button",
    `btn btn--primary btn--sm classic-card__play${bound ? " is-ready" : ""}`,
    bound ? "已就绪 · 开玩" : "一键开玩",
  ) as HTMLButtonElement;
  play.type = "button";
  play.setAttribute("aria-label", `${bound ? "已就绪，开玩" : "一键开玩"} ${entry.title}`);
  play.addEventListener("click", () => void playClassic(entry));
  const status = make(
    "span",
    `classic-card__status${bound ? " is-ready" : ""}`,
    bound ? "已绑定本地 ROM" : "需自备合法 ROM",
  );
  actions.append(play, status);

  article.append(main, actions);
  return article;
}

function renderPlatformFilters(freeAvailable: PlatformId[], classicAvailable: PlatformId[]): void {
  const wrap = byId("platform-filters");
  wrap.replaceChildren();
  const available = featuredTab === "free" ? freeAvailable : classicAvailable;
  if (available.length === 0) return;

  const addChip = (id: PlatformId | "all", label: string, count: number): void => {
    const active = featuredPlatform === id;
    const button = make("button", `filter-chip${active ? " is-active" : ""}`) as HTMLButtonElement;
    button.type = "button";
    button.dataset.platform = id;
    button.setAttribute("aria-pressed", String(active));
    button.append(make("span", undefined, label), make("small", undefined, String(count)));
    wrap.appendChild(button);
  };

  const countFor = (platform: PlatformId): number =>
    featuredTab === "free"
      ? builtinRoms.filter((rom) => rom.platform === platform).length
      : (classics?.entries.filter((entry) => entry.platform === platform).length ?? 0);

  addChip(
    "all",
    "全部",
    featuredTab === "free" ? builtinRoms.length : (classics?.entries.length ?? 0),
  );
  for (const id of available) {
    addChip(id, PLATFORM_FILTER_LABELS[id], countFor(id));
  }
}

function renderFreeSections(sections: HTMLElement, empty: HTMLElement): void {
  const visible = builtinRoms.filter((rom) => {
    const platformMatch = featuredPlatform === "all" || rom.platform === featuredPlatform;
    const queryMatch =
      featuredQuery === "" || rom.title.toLowerCase().includes(featuredQuery);
    return platformMatch && queryMatch;
  });

  if (visible.length === 0) {
    empty.textContent =
      builtinRoms.length === 0
        ? "内置游戏暂时不可用，可以先导入自己的 ROM。"
        : "没有找到符合条件的免费精选。";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  for (const platform of PLATFORM_ORDER) {
    const items = visible.filter((rom) => rom.platform === platform);
    if (items.length === 0) continue;

    const block = make("section", "builtin-section");
    block.dataset.platform = platform;
    const head = make("div", "builtin-section__head");
    head.append(
      make("h3", undefined, PLATFORM_TITLES[platform]),
      make("span", "builtin-section__count", `${items.length} 款免费 · 点开下载`),
    );
    const grid = make("div", "builtin-grid");
    grid.setAttribute("role", "list");
    for (const rom of items) grid.appendChild(renderFeaturedCard(rom));
    block.append(head, grid);
    sections.appendChild(block);
  }
}

function renderClassicSections(sections: HTMLElement, empty: HTMLElement): void {
  if (!classics) {
    empty.textContent = "销量经典目录暂时不可用。";
    empty.hidden = false;
    return;
  }

  let rendered = 0;
  for (const platform of PLATFORM_ORDER) {
    const catalog: ClassicPlatformCatalog | undefined = classics.platforms.find(
      (section) => section.platform === platform,
    );
    if (!catalog) continue;
    if (featuredPlatform !== "all" && featuredPlatform !== platform) continue;
    const items = catalog.entries.filter(
      (entry) =>
        featuredQuery === "" || entry.title.toLowerCase().includes(featuredQuery),
    );
    if (items.length === 0) continue;
    rendered += items.length;

    const block = make("section", "builtin-section classic-section");
    block.dataset.platform = platform;
    const head = make("div", "builtin-section__head");
    head.append(
      make("h3", undefined, catalog.heading),
      make("span", "builtin-section__count", `${items.length} 款 · ${catalog.metricLabel}`),
    );
    const method = make("p", "classic-section__methodology", catalog.methodology);
    const grid = make("div", "classic-grid");
    grid.setAttribute("role", "list");
    for (const entry of items) grid.appendChild(renderClassicCard(entry));
    block.append(head, method, grid);
    sections.appendChild(block);
  }

  if (rendered === 0) {
    empty.textContent = "没有找到符合条件的销量经典。";
    empty.hidden = false;
  } else {
    empty.hidden = true;
  }
}

function renderFeatured(): void {
  byId("builtin-count").textContent = String(builtinRoms.length);
  byId("classics-count").textContent = String(classics?.entries.length ?? 0);

  for (const tab of document.querySelectorAll<HTMLButtonElement>("#featured-tabs [data-tab]")) {
    const active = tab.dataset.tab === featuredTab;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  }

  const freeAvailable = PLATFORM_ORDER.filter((id) =>
    builtinRoms.some((rom) => rom.platform === id),
  );
  const classicAvailable = PLATFORM_ORDER.filter((id) =>
    classics?.platforms.some((section) => section.platform === id && section.entries.length > 0),
  );
  renderPlatformFilters(freeAvailable, classicAvailable);

  const notice = byId("classics-notice");
  if (featuredTab === "classics") {
    notice.hidden = false;
    notice.textContent =
      (classics?.notice ?? "销量经典只提供目录信息，不含 ROM 或官方封面。") +
      " 首次点「一键开玩」时选择你自己的合法 ROM，导入后会记住映射，下次直接开玩。";
  } else {
    notice.hidden = true;
    notice.textContent = "";
  }

  const sections = byId("featured-sections");
  sections.replaceChildren();
  const empty = byId("builtin-empty");
  if (featuredTab === "free") renderFreeSections(sections, empty);
  else renderClassicSections(sections, empty);
  if (featuredTab === "free") void refreshCachedBadges();
}

async function refreshCachedBadges(): Promise<void> {
  if (typeof caches === "undefined") return;
  const checks = await Promise.all(
    builtinRoms.map(async (rom) => [rom.id, await isBuiltinRomCached(rom)] as const),
  );
  for (const [id, cached] of checks) {
    if (cached) cachedBuiltinIds.add(id);
    else cachedBuiltinIds.delete(id);
    const card = document.querySelector<HTMLElement>(
      `.featured-card[data-builtin-id="${id}"]`,
    );
    const badge = card?.querySelector<HTMLElement>("[data-cached-badge]");
    if (badge) badge.hidden = !cached;
    card?.classList.toggle("is-cached", cached);
  }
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

function setClassicError(message: string): void {
  const error = byId("classic-import-error");
  error.textContent = message;
  error.hidden = message === "";
}

function openClassicImport(entry: ClassicEntry): void {
  if (isPlayerOpen()) return;
  const info = PLATFORMS[entry.platform];
  pendingClassic = entry;
  const dialog = byId<HTMLDialogElement>("classic-import-dialog");
  const input = byId<HTMLInputElement>("classic-import-input");
  const exts = info.extensions.map((ext) => `.${ext}`).join(" ");
  byId("classic-import-kicker").textContent = `销量经典 · No.${entry.rank} · ${info.short}`;
  byId("classic-import-title").textContent = `《${entry.title}》需要你自己的合法 ROM`;
  byId("classic-import-body").textContent =
    `《${entry.title}》（${entry.year}）是商业游戏。本应用不提供、不托管、也不会自动下载它的 ROM；` +
    `请选择你自己合法拥有或有权使用的 ${info.short} ROM 文件。导入后会记住这条映射，` +
    `下次点开直接启动。`;
  byId("classic-import-accept").textContent = `支持 ${exts} 文件`;
  byId("classic-import-drop-title").textContent = `选择或拖入 ${info.short} ROM 文件`;
  input.accept = info.extensions.map((ext) => `.${ext}`).join(",");
  input.value = "";
  setClassicError("");
  if (!dialog.open) dialog.showModal();
  input.focus();
}

function closeClassicImport(): void {
  const dialog = byId<HTMLDialogElement>("classic-import-dialog");
  if (dialog.open) dialog.close();
  pendingClassic = null;
  setClassicError("");
}

function validateClassicFile(
  entry: ClassicEntry,
  file: File,
): { ok: true; platform: PlatformId; ext: string } | { ok: false; message: string } {
  const info = PLATFORMS[entry.platform];
  const exts = info.extensions.map((ext) => `.${ext}`).join(" ");
  const platform = detectPlatform(file.name);
  if (!platform) {
    return {
      ok: false,
      message: `文件类型不支持：请选择 ${info.short} ROM 文件（${exts}）。`,
    };
  }
  if (platform.id !== entry.platform) {
    return {
      ok: false,
      message: `平台不匹配：《${entry.title}》需要 ${info.short} ROM（${exts}），你选择的是 ${platform.short} 文件（${file.name}）。`,
    };
  }
  if (file.size <= 0) {
    return { ok: false, message: "文件是空的，请重新选择有效的 ROM 文件。" };
  }
  if (file.size > MAX_ROM_SIZE) {
    return { ok: false, message: "文件超过 512 MB 上限，无法导入。" };
  }
  return { ok: true, platform: entry.platform, ext: extensionOf(file.name) || info.extensions[0] };
}

async function importClassicFile(entry: ClassicEntry, file: File): Promise<void> {
  if (isPlayerOpen()) return;
  const validation = validateClassicFile(entry, file);
  if (!validation.ok) {
    setClassicError(validation.message);
    return;
  }
  setClassicError("");
  const dropTitle = byId("classic-import-drop-title");
  const originalDropTitle = dropTitle.textContent ?? "选择或拖入 ROM 文件";
  dropTitle.textContent = "正在写入本机…";
  const input = byId<HTMLInputElement>("classic-import-input");
  input.disabled = true;

  try {
    const existing = roms.find(
      (rom) =>
        rom.fileName === file.name &&
        rom.size === file.size &&
        (!rom.classicId || rom.classicId === entry.id),
    );
    let meta: RomMeta | undefined;
    if (existing) {
      meta = await bindClassicRom(existing.id, entry.id);
    } else {
      const next: RomMeta = {
        id: newRomId(),
        title: entry.title,
        fileName: file.name,
        ext: validation.ext,
        platform: entry.platform,
        size: file.size,
        importedAt: Date.now(),
        lastPlayedAt: null,
        classicId: entry.id,
      };
      await saveRom(next, file);
      meta = next;
    }
    if (!meta) throw new Error("无法保存 ROM 映射，请重试。");
    await requestPersistentStorage();
    await reloadLibrary();
    closeClassicImport();
    toast(`《${entry.title}》已绑定本地 ROM，下次点开即玩`, "success", 4200);
    await launchRom(meta);
  } catch (error) {
    console.error("classic import failed", entry.id, error);
    setClassicError(
      error instanceof Error ? `导入失败：${error.message}` : "导入失败，请重试。",
    );
  } finally {
    input.disabled = false;
    dropTitle.textContent = originalDropTitle;
  }
}

async function playClassic(entry: ClassicEntry): Promise<void> {
  if (isPlayerOpen()) return;
  const bound = findRomForClassic(entry);
  if (bound) {
    await launchRom(bound);
    return;
  }
  openClassicImport(entry);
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
    const { blob } = await downloadBuiltinRom(rom, (progress) => {
      if (progress.phase === "download") {
        button.textContent =
          progress.percent !== null
            ? `下载 ${progress.percent}%`
            : `已下载 ${formatBytes(progress.loaded)}`;
      } else if (progress.phase === "verify") {
        button.textContent = progress.fromCache ? "校验缓存…" : "校验中…";
      } else if (progress.phase === "cache") {
        button.textContent = "写入缓存…";
      } else {
        button.textContent = "正在加入…";
      }
    });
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
    cachedBuiltinIds.add(rom.id);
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
    button.textContent = originalLabel ?? "加入卡带架";
  } finally {
    addingBuiltinIds.delete(rom.id);
  }
}

function render(): void {
  const grid = byId("rom-grid");
  const hasRoms = roms.length > 0;
  byId("shelf-empty").hidden = hasRoms;
  byId("shelf-content").hidden = !hasRoms;
  byId("rom-count").textContent = String(roms.length);
  byId("header-rom-count").textContent = String(roms.length);

  grid.replaceChildren();
  for (const rom of roms) grid.appendChild(renderCard(rom));
  renderFeatured();

  const librarySize = roms.reduce((total, rom) => total + rom.size, 0);
  byId("library-size").textContent = formatBytes(librarySize);
  document.title = hasRoms
    ? `MZ Retro Player · ${roms.length} 盘卡带`
    : "MZ Retro Player · 复古游戏";
  if (hasRoms) void updateStoragePanel();
}

async function updateStoragePanel(): Promise<void> {
  const token = ++storageRequestToken;
  const snapshot = await getStorageSnapshot();
  if (token !== storageRequestToken) return;

  const usage = byId("storage-usage");
  const hint = byId("storage-hint");
  const fill = byId("storage-fill");

  if (!snapshot.supported) {
    usage.textContent = "不支持统计";
    hint.textContent = "卡带仍保存在本机，只是无法显示容量。";
    fill.style.width = "0%";
    return;
  }

  usage.textContent = `${formatBytes(snapshot.usage)} / ${formatBytes(snapshot.quota)}`;
  const percent = snapshot.quota > 0 ? (snapshot.usage / snapshot.quota) * 100 : 0;
  fill.style.width = `${Math.min(100, Math.max(1.5, percent))}%`;
  fill.classList.toggle("is-high", percent > 80);

  if (percent > 80) {
    hint.textContent = "存储空间快满了，删掉不玩的卡带吧。";
  } else if (snapshot.persisted) {
    hint.textContent = "已开启持久存储；清理站点数据仍会删除卡带。";
  } else {
    hint.textContent = "清理站点数据会删除卡带。";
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
      `${rejected} 个文件未导入：${names}${rejectedNames.length > 3 ? "…" : ""}（仅支持常见 ROM 格式）`,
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
  const sharedSaveNote = rom.builtinId ? "内置副本的共享存档也会一并清理。" : "";
  const confirmed = await confirmDialog({
    kicker: "删除卡带",
    title: `删除《${rom.title}》？`,
    body: `会从本机删除这盘卡带并清理对应存档。${sharedSaveNote}此操作不可恢复。`,
    confirmLabel: "删除",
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
    kicker: "清空卡带架",
    title: "清空整个卡带架？",
    body: `会删除本机 ${roms.length} 盘卡带（${formatBytes(total)}）和对应存档，不可恢复。`,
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

function helpSection(title: string): HTMLElement {
  const section = make("section", "help-section");
  section.append(make("h3", undefined, title));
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

  const quick = helpSection("放 ROM，开玩");
  const quickList = make("ul", "help-list");
  for (const text of [
    "免费精选点「开始玩」会按需下载并缓存，已缓存后秒开。",
    "销量经典只提供目录，首次点「一键开玩」选择你自己的合法 ROM，之后会记住映射直接开玩。",
    "也可以拖入或「导入 ROM」多选自己的卡带；首次启动需要联网加载模拟器。",
  ]) {
    quickList.appendChild(make("li", undefined, text));
  }
  quick.appendChild(quickList);

  const platforms = helpSection("按键");
  const detailsList = make("div", "help-platforms");
  for (const id of PLATFORM_ORDER) {
    const info = PLATFORMS[id];
    const details = make("details", "help-platform");
    if (id === focusPlatform) details.open = true;
    const summary = make("summary", "help-platform__summary");
    summary.append(
      make("span", `help-platform__mark help-platform__mark--${id}`, info.mark),
      make("strong", undefined, info.label),
      make("small", undefined, info.extensions.map((ext) => `.${ext}`).join(" ")),
    );
    details.appendChild(summary);
    details.appendChild(keyTable(GAMEPLAY_KEYS[id]));
    detailsList.appendChild(details);
  }
  platforms.appendChild(detailsList);

  const saves = helpSection("存档");
  saves.appendChild(
    make(
      "p",
      "help-copy",
      "存档自动保存在本机；工具栏可以导出或导入 .state，没有云同步。",
    ),
  );

  const keys = helpSection("快捷键与手柄");
  keys.appendChild(
    make(
      "p",
      "help-copy",
      "默认键位如下，游戏内可以改键；实体手柄连上就能用。触屏设备会在左下显示虚拟摇杆、右下显示对应平台按键；工具栏「触屏」里可分别开关屏幕手柄、按压反馈和震动。",
    ),
  );
  keys.appendChild(keyTable(APP_SHORTCUTS));

  const privacy = helpSection("隐私");
  privacy.appendChild(
    make(
      "p",
      "help-copy",
      "ROM 和存档只留在这台设备上，不上传。首次启动需要联网加载模拟器文件。",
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
    kicker: "清理缓存",
    title: "清除缓存与存档？",
    body: "会删除本机存档和模拟器缓存，卡带架里的 ROM 不受影响。下次启动会重新加载。",
    confirmLabel: "清除",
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

  for (const id of ["empty-help-btn", "library-help-btn"]) {
    byId(id).addEventListener("click", () => openHelp());
  }

  byId("shelf-jump").addEventListener("click", () => {
    byId("library-view").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  byId<HTMLInputElement>("builtin-search").addEventListener("input", (event) => {
    featuredQuery = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase();
    renderFeatured();
  });

  byId("platform-filters").addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-platform]");
    if (!target) return;
    const platform = target.dataset.platform;
    featuredPlatform =
      platform && platform in PLATFORMS ? (platform as PlatformId) : "all";
    renderFeatured();
  });

  byId("featured-tabs").addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-tab]");
    if (!target) return;
    const tab = target.dataset.tab === "classics" ? "classics" : "free";
    if (tab === featuredTab) return;
    featuredTab = tab;
    featuredPlatform = "all";
    renderFeatured();
  });

  byId("hero-free-btn").addEventListener("click", () => {
    featuredTab = "free";
    renderFeatured();
    byId("featured-view").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  const classicDialog = byId<HTMLDialogElement>("classic-import-dialog");
  const classicInput = byId<HTMLInputElement>("classic-import-input");
  const classicDrop = byId("classic-import-drop");
  byId("classic-import-close").addEventListener("click", closeClassicImport);
  byId("classic-import-cancel").addEventListener("click", closeClassicImport);
  classicDialog.addEventListener("close", () => {
    pendingClassic = null;
    setClassicError("");
    classicDrop.classList.remove("is-dragging");
  });
  classicInput.addEventListener("change", () => {
    const entry = pendingClassic;
    const file = classicInput.files?.[0];
    classicInput.value = "";
    if (!entry || !file) return;
    void importClassicFile(entry, file);
  });
  classicDrop.addEventListener("dragenter", (event) => {
    event.preventDefault();
    event.stopPropagation();
    classicDrop.classList.add("is-dragging");
  });
  classicDrop.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.stopPropagation();
    classicDrop.classList.add("is-dragging");
  });
  classicDrop.addEventListener("dragleave", () => {
    classicDrop.classList.remove("is-dragging");
  });
  classicDrop.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    classicDrop.classList.remove("is-dragging");
    const entry = pendingClassic;
    const file = event.dataTransfer?.files?.[0];
    if (!entry || !file) return;
    void importClassicFile(entry, file);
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
  bindUi();
  registerServiceWorker();

  const [libraryResult, builtinResult, classicsResult] = await Promise.allSettled([
    listRoms(),
    loadBuiltinRoms(),
    loadClassics(),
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

  if (classicsResult.status === "fulfilled") {
    classics = classicsResult.value;
  } else {
    console.warn("[classics] catalog unavailable", classicsResult.reason);
    classics = null;
  }

  render();
}

void boot();
