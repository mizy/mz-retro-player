import { getRomBlob, getRomMeta } from "../lib/db";
import {
  downloadBuiltinRom,
  loadBuiltinRoms,
  romFileExt,
  type BuiltinDownloadProgress,
  type BuiltinRom,
} from "../lib/builtinRoms";
import { formatBytes } from "../lib/format";
import { builtinSaveToken } from "../lib/saveIdentity";
import { getPlatform, type PlatformId } from "../lib/platforms";
import type {
  PadControl,
  PlayerCommand,
  PlayerInputPayload,
  PlayerResponse,
  PlayerStatus,
} from "./protocol";

const CDN_DATA_PATH = "https://cdn.emulatorjs.org/stable/data/";
const BOOT_TIMEOUT_MS = 90_000;
const AUTOSAVE_INTERVAL_MS = 15_000;

let emulator: EjsEmulator | undefined;
let started = false;
let autosaveTimer: number | null = null;
let bootTimer: number | null = null;
let failedReported = false;
let fallbackNotified = false;

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

function post(message: unknown, transfer?: Transferable[]): void {
  window.parent.postMessage(message, window.location.origin, transfer);
}

function postStatus(status: PlayerStatus, message?: string): void {
  post({ type: "status", status, message });
}

function postProgress(
  phase: BuiltinDownloadProgress["phase"] | "emulator",
  data: { loaded?: number; total?: number | null; percent?: number | null; fromCache?: boolean; message?: string } = {},
): void {
  post({ type: "progress", phase, ...data });
}

function postResponse(id: string, ok: boolean, data?: unknown, error?: string): void {
  const message: PlayerResponse = { type: "response", id, ok, data, error };
  post(message);
}

function setBoot(title: string, detail: string): void {
  byId("boot-title").textContent = title;
  byId("boot-detail").textContent = detail;
}

interface BootProgressState {
  loaded: number;
  total: number | null;
  percent: number | null;
  label: string;
}

/** 更新 iframe 内 boot 面板的进度条；传 null 恢复默认不确定动画。 */
function setBootProgress(progress: BootProgressState | null): void {
  const bar = byId("boot-bar");
  const fill = byId("boot-bar-fill");
  const meta = byId("boot-meta");
  const label = byId("boot-progress-label");
  const percent = byId("boot-percent");
  const bytes = byId("boot-bytes");
  if (!progress) {
    bar.classList.remove("is-determinate");
    bar.classList.add("is-indeterminate");
    fill.style.width = "";
    meta.hidden = true;
    return;
  }
  meta.hidden = false;
  label.textContent = progress.label;
  if (progress.percent === null) {
    bar.classList.remove("is-determinate");
    bar.classList.add("is-indeterminate");
    fill.style.width = "";
    percent.textContent = "";
    bytes.textContent = `已下载 ${formatBytes(progress.loaded)}`;
    return;
  }
  bar.classList.remove("is-indeterminate");
  bar.classList.add("is-determinate");
  fill.style.width = `${Math.max(0, Math.min(100, progress.percent))}%`;
  percent.textContent = `${progress.percent}%`;
  const total = progress.total ?? progress.loaded;
  bytes.textContent =
    progress.total !== null
      ? `${formatBytes(progress.loaded)} / ${formatBytes(total)}`
      : `已下载 ${formatBytes(progress.loaded)}`;
}

function hideBoot(): void {
  byId("boot").hidden = true;
}

function startAutosave(): void {
  if (autosaveTimer) window.clearInterval(autosaveTimer);
  autosaveTimer = window.setInterval(() => {
    void flushSram();
  }, AUTOSAVE_INTERVAL_MS);
}

function stopAutosave(): void {
  if (autosaveTimer) window.clearInterval(autosaveTimer);
  autosaveTimer = null;
}

function currentEmulator(): EjsEmulator | undefined {
  return emulator ?? window.EJS_emulator;
}

function flushSram(): Promise<void> {
  return new Promise((resolve) => {
    const emu = currentEmulator();
    if (!emu?.gameManager) {
      resolve();
      return;
    }
    try {
      emu.gameManager.saveSaveFiles();
    } catch (error) {
      console.warn("[player] saveSaveFiles failed", error);
    }
    try {
      const timeout = window.setTimeout(() => resolve(), 1500);
      emu.gameManager.FS.syncfs(false, () => {
        window.clearTimeout(timeout);
        resolve();
      });
    } catch (error) {
      console.warn("[player] syncfs failed", error);
      resolve();
    }
  });
}

function reportFatal(message: string): void {
  if (failedReported) return;
  failedReported = true;
  setBoot("核心启动失败", message);
  postStatus("error", message);
  stopAutosave();
  if (bootTimer) window.clearTimeout(bootTimer);
}

function requireEmulator(): EjsEmulator {
  const emu = currentEmulator();
  if (!emu) throw new Error("模拟器尚未就绪");
  emulator = emu;
  return emu;
}

/** 与 EmulatorJS 默认键盘映射一致（keyCode 见 `keymap.ts`）。 */
const CONTROL_KEY_CODE: Record<PadControl, number> = {
  up: 38,
  down: 40,
  left: 37,
  right: 39,
  b: 88,
  y: 83,
  select: 86,
  start: 13,
  a: 90,
  x: 65,
  l: 81,
  r: 69,
};

/** EmulatorJS / RetroPad 默认索引；用户改键后优先按 controls 表的 keyCode 反查。 */
const CONTROL_FALLBACK_INDEX: Record<PadControl, number> = {
  b: 0,
  y: 1,
  select: 2,
  start: 3,
  up: 4,
  down: 5,
  left: 6,
  right: 7,
  a: 8,
  x: 9,
  l: 10,
  r: 11,
};

type EjsControlEntry = { value?: unknown };

function resolveControlIndex(emu: EjsEmulator, control: PadControl): number {
  const keyCode = CONTROL_KEY_CODE[control];
  const controls = (emu as unknown as { controls?: Record<string, Record<string, EjsControlEntry>> })
    .controls;
  const player = controls?.["0"];
  if (player) {
    for (const [index, entry] of Object.entries(player)) {
      if (entry && Number(entry.value) === keyCode) return Number(index);
    }
  }
  return CONTROL_FALLBACK_INDEX[control];
}

function sendPadInput(emu: EjsEmulator, control: PadControl, pressed: boolean): number {
  const index = resolveControlIndex(emu, control);
  emu.gameManager.simulateInput(0, index, pressed ? 1 : 0);
  return index;
}

async function captureScreenshot(): Promise<{ blob: Blob; format: string }> {
  const emu = requireEmulator();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (blob: Blob, format: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({ blob, format });
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(error);
    };
    const timer = window.setTimeout(() => {
      try {
        emu.canvas.toBlob((blob) => {
          if (blob) finish(blob, "png");
          else fail(new Error("canvas.toBlob 返回空"));
        }, "image/png");
      } catch (error) {
        fail(error instanceof Error ? error : new Error("截图失败"));
      }
    }, 3500);
    try {
      emu.screenshot((blob, format) => finish(blob, format || "png"), "canvas", "png", 1);
    } catch (error) {
      try {
        emu.canvas.toBlob((blob) => {
          if (blob) finish(blob, "png");
          else fail(error instanceof Error ? error : new Error("截图失败"));
        }, "image/png");
      } catch {
        fail(error instanceof Error ? error : new Error("截图失败"));
      }
    }
  });
}

async function handleCommand(message: PlayerCommand): Promise<void> {
  const { id, action } = message;
  try {
    if (action === "toggle-pause") {
      const emu = requireEmulator();
      if (emu.paused) emu.play();
      else emu.pause();
      if (emu.paused) await flushSram();
      postResponse(id, true, { paused: emu.paused });
      return;
    }
    if (action === "toggle-fast-forward") {
      const emu = requireEmulator();
      emu.isFastForward = !emu.isFastForward;
      emu.gameManager.setFastForwardRatio(3);
      emu.gameManager.toggleFastForward(emu.isFastForward ? 1 : 0);
      postResponse(id, true, { fastForward: emu.isFastForward });
      return;
    }
    if (action === "set-volume") {
      const emu = requireEmulator();
      const payload = message.payload as { volume?: number } | undefined;
      const next = Math.min(1, Math.max(0, Number(payload?.volume ?? 0)));
      emu.volume = next;
      emu.muted = next <= 0.001;
      emu.setVolume(next);
      postResponse(id, true, { volume: next });
      return;
    }
    if (action === "screenshot") {
      const shot = await captureScreenshot();
      postResponse(id, true, shot);
      return;
    }
    if (action === "export-state") {
      const emu = requireEmulator();
      const state = new Uint8Array(emu.gameManager.getState());
      postResponse(id, true, { state });
      return;
    }
    if (action === "import-state") {
      const emu = requireEmulator();
      const payload = message.payload;
      if (!(payload instanceof ArrayBuffer)) throw new Error("存档数据格式不正确");
      emu.gameManager.loadState(new Uint8Array(payload));
      postResponse(id, true);
      return;
    }
    if (action === "flush-sram") {
      await flushSram();
      postResponse(id, true);
      return;
    }
    if (action === "input") {
      const payload = message.payload as PlayerInputPayload | undefined;
      if (
        !payload ||
        typeof payload.control !== "string" ||
        typeof payload.pressed !== "boolean"
      ) {
        throw new Error("虚拟手柄输入格式不正确");
      }
      if (!started) {
        postResponse(id, true, { ignored: true });
        return;
      }
      const emu = requireEmulator();
      const index = sendPadInput(emu, payload.control, payload.pressed);
      postResponse(id, true, { index, pressed: payload.pressed });
      return;
    }
    if (action === "exit") {
      await flushSram();
      postResponse(id, true);
      postStatus("exited");
      stopAutosave();
      window.setTimeout(() => {
        try {
          emulator?.callEvent("exit");
        } catch {
          // ignore
        }
      }, 60);
      return;
    }
    postResponse(id, false, undefined, `未知命令：${action}`);
  } catch (error) {
    postResponse(id, false, undefined, error instanceof Error ? error.message : String(error));
  }
}

function installKeyboardBridge(): void {
  window.addEventListener(
    "keydown",
    (event) => {
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && key === "s") {
        event.preventDefault();
        post({ type: "hotkey", action: event.shiftKey ? "screenshot" : "save-state" });
      } else if (mod && key === "o") {
        event.preventDefault();
        post({ type: "hotkey", action: "load-state" });
      }
    },
    { capture: true },
  );
}

function installErrorReporting(): void {
  window.addEventListener("error", (event) => {
    if (started) return;
    const message = event.message || "模拟器脚本加载失败";
    if (message.includes("ResizeObserver")) return;
    reportFatal(message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (started) return;
    const reason = event.reason;
    const message =
      reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "未处理的加载错误";
    reportFatal(message);
  });
}

function installBootWatch(): void {
  bootTimer = window.setTimeout(() => {
    if (started) return;
    reportFatal(
      "90 秒内没有启动。请检查网络是否能访问 cdn.emulatorjs.org，或浏览器扩展是否拦截了 CDN。",
    );
  }, BOOT_TIMEOUT_MS);

  const poll = window.setInterval(() => {
    const emu = window.EJS_emulator;
    if (!emu) return;
    if (emu.failedToStart && !started) {
      window.clearInterval(poll);
      const detail = emu.textElem?.innerText?.trim();
      reportFatal(detail || "EmulatorJS 报告核心启动失败（可能是核心下载或格式问题）。");
    }
    if (started) window.clearInterval(poll);
  }, 1600);
}

function describeBuiltinLoadError(error: unknown, title?: string): string {
  const message = error instanceof Error ? error.message : String(error);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    if (message.includes("离线") || message.includes("还没有缓存")) return message;
    return `${title ? `《${title}》` : "内置精选"}还没有缓存到本机。首次打开需要联网；联网玩过一次后，断网也能启动。`;
  }
  if (message.startsWith("内置 ROM") || message.startsWith("SHA-256") || message.startsWith("下载失败")) {
    return message;
  }
  return `内置 ROM 加载失败：${message}`;
}

function reportBuiltinProgress(rom: BuiltinRom, progress: BuiltinDownloadProgress): void {
  if (progress.phase === "download") {
    const label =
      progress.percent !== null ? `下载 ${progress.percent}%` : "下载中（不确定进度）";
    const sizes =
      progress.total !== null
        ? `${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}`
        : `已下载 ${formatBytes(progress.loaded)}`;
    setBoot("正在下载游戏", `${rom.title}\n${label} · ${sizes}`);
    setBootProgress({
      loaded: progress.loaded,
      total: progress.total,
      percent: progress.percent,
      label,
    });
  } else if (progress.phase === "verify") {
    const label = progress.fromCache ? "已缓存 · 校验" : "校验 SHA-256";
    setBoot("正在校验", `${rom.title}\n${label}…`);
    setBootProgress({
      loaded: progress.loaded,
      total: progress.total,
      percent: progress.fromCache ? 100 : progress.percent,
      label,
    });
  } else if (progress.phase === "cache") {
    setBoot("正在写入缓存", `${rom.title}\n保存到本机，下次秒开…`);
    setBootProgress({
      loaded: progress.loaded,
      total: progress.total,
      percent: 100,
      label: "写入缓存",
    });
  } else {
    setBoot("下载完成", `${rom.title}\n准备启动模拟器…`);
    setBootProgress({
      loaded: progress.loaded,
      total: progress.total,
      percent: 100,
      label: "启动模拟器",
    });
  }
  postProgress(progress.phase, {
    loaded: progress.loaded,
    total: progress.total,
    percent: progress.percent,
    fromCache: progress.fromCache,
  });
}

function sanitizeSaveToken(token: string): string {
  const safe = token
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  // 普通卡带沿用 ROM id 前 8 位，保持已有 SRAM 文件名不变；
  // 内置精选需要保留完整的 builtin-<manifest id>，避免所有精选共用同一个存档名。
  return (safe.startsWith("builtin-") ? safe.slice(0, 64) : safe.slice(0, 8)) || "rom";
}

function sanitizeSaveName(title: string, saveToken: string, ext: string): string {
  const base = title
    .replace(/[\\/:*?"<>|#<$+%>!`&*'{}]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 72);
  return `${base || "rom"}-${sanitizeSaveToken(saveToken)}.${ext}`;
}

async function boot(): Promise<void> {
  installErrorReporting();
  installKeyboardBridge();
  installBootWatch();

  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  const builtinId = params.get("builtin");
  const saveTokenParam = params.get("save")?.trim();
  if (!id && !builtinId) {
    reportFatal("缺少 ROM id");
    return;
  }

  type PlayerRomMeta = {
    id: string;
    title: string;
    ext: string;
    platform: PlatformId;
  };

  let meta: PlayerRomMeta | null = null;
  let blob: Blob | null = null;

  if (builtinId) {
    let roms: BuiltinRom[];
    try {
      roms = await loadBuiltinRoms();
    } catch (error) {
      reportFatal(describeBuiltinLoadError(error));
      return;
    }
    const rom = roms.find((item) => item.id === builtinId);
    if (!rom) {
      reportFatal("在 roms/manifest.json 里找不到这个内置 ROM。");
      return;
    }
    meta = {
      id: rom.id,
      title: rom.title,
      ext: romFileExt(rom),
      platform: rom.platform,
    };
    const platformInfo = getPlatform(rom.platform);
    setBoot("正在准备下载", `${rom.title}\n${platformInfo.label}`);
    setBootProgress(null);
    try {
      const result = await downloadBuiltinRom(rom, (progress) => {
        reportBuiltinProgress(rom, progress);
      });
      blob = result.blob;
    } catch (error) {
      reportFatal(describeBuiltinLoadError(error, rom.title));
      return;
    }
  } else if (id) {
    const [storedMeta, storedBlob] = await Promise.all([getRomMeta(id), getRomBlob(id)]);
    if (!storedMeta || !storedBlob) {
      reportFatal("在 IndexedDB 里找不到这个 ROM，可能已被删除。");
      return;
    }
    meta = {
      id: storedMeta.id,
      title: storedMeta.title,
      ext: storedMeta.ext,
      platform: storedMeta.platform,
    };
    blob = storedBlob;
  }

  if (!meta || !blob) {
    reportFatal("ROM 数据为空，无法启动。");
    return;
  }

  const platform = getPlatform(meta.platform);
  setBoot("正在加载游戏", `${meta.title}\n${platform.label}`);

  const saveToken =
    saveTokenParam ||
    (builtinId ? builtinSaveToken(builtinId) : id || meta.id);
  const saveName = sanitizeSaveName(meta.title, saveToken, meta.ext);
  const gameUrl = URL.createObjectURL(blob);

  window.EJS_player = "#game";
  window.EJS_core = platform.core;
  window.EJS_gameUrl = gameUrl;
  window.EJS_gameName = saveName;
  window.EJS_pathtodata = CDN_DATA_PATH;
  window.EJS_startOnLoaded = true;
  window.EJS_fullscreenOnLoaded = false;
  window.EJS_language = "zh-CN";
  window.EJS_volume = 0.7;
  window.EJS_color = "#d7f25c";
  window.EJS_backgroundColor = "#000000";
  window.EJS_threads = false;

  const storedVolume = Number(localStorage.getItem("mz-retro-volume") ?? "0.6");
  if (Number.isFinite(storedVolume)) window.EJS_volume = Math.min(1, Math.max(0, storedVolume));

  window.EJS_ready = () => {
    emulator = window.EJS_emulator ?? emulator;
    postStatus("ready");
    setBoot("正在启动模拟器", "首次运行需要联网，之后可离线使用。");
    setBootProgress(null);
    postProgress("emulator", { message: "启动模拟器" });
  };
  window.EJS_onGameStart = () => {
    emulator = window.EJS_emulator ?? emulator;
    started = true;
    if (bootTimer) window.clearTimeout(bootTimer);
    bootTimer = null;
    hideBoot();
    postStatus("started");
    startAutosave();
  };

  const script = document.createElement("script");
  script.src = `${CDN_DATA_PATH}loader.js`;
  script.async = true;
  script.onload = () => {
    emulator = window.EJS_emulator;
    if (emulator) {
      emulator.on("exit", () => {
        stopAutosave();
        postStatus("exited");
      });
    }
  };
  script.onerror = () => {
    reportFatal("无法下载 EmulatorJS loader.js。检查网络、广告拦截器或 CSP。");
  };
  document.head.appendChild(script);

  // 兜底：如果 4 秒后 EJS_emulator 仍未出现，提示 CDN 可能被拦截。
  window.setTimeout(() => {
    if (started || fallbackNotified) return;
    fallbackNotified = true;
    if (!window.EJS_emulator) {
      setBoot("仍在加载模拟器", "网络较慢，请稍等…");
    }
  }, 4000);

  window.addEventListener("pagehide", () => {
    try {
      emulator?.gameManager?.saveSaveFiles();
    } catch {
      // ignore
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushSram();
  });

  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.source !== window.parent) return;
    const message = event.data as PlayerCommand;
    if (!message || message.type !== "command") return;
    void handleCommand(message);
  });
}

boot().catch((error) => {
  reportFatal(error instanceof Error ? error.message : String(error));
});
