import { downloadBlob } from "../lib/download";
import { formatBytes, safeFileName, stampForFileName } from "../lib/format";
import type { RomMeta } from "../lib/db";
import type { BuiltinRom } from "../lib/builtinRoms";
import { builtinSaveToken, saveTokenForRom } from "../lib/saveIdentity";
import { extensionOf, getPlatform, type PlatformId } from "../lib/platforms";
import { toast } from "../ui/feedback";
import type {
  PadControl,
  PlayerAction,
  PlayerChildMessage,
  PlayerCommand,
  PlayerProgressEvent,
  PlayerResponse,
  PlayerStatus,
} from "./protocol";
import {
  createVirtualGamepad,
  type VirtualGamepadController,
} from "./virtualGamepad";

type SessionCallbacks = {
  onClosed?: () => void;
  onShowKeys?: (meta: PlayerSource) => void;
};

/** 播放器只依赖这些字段；内置 ROM 不会被伪装成 RomMeta 持久化记录。 */
export interface PlayerSource {
  id: string;
  title: string;
  platform: PlatformId;
  ext: string;
  builtin: boolean;
  /** SRAM / .state 的存档令牌；内置精选与卡带架副本共享同一个令牌。 */
  saveToken: string;
}

type ActiveSession = {
  meta: PlayerSource;
  callbacks: SessionCallbacks;
  startedAt: number;
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: number;
};

const BASE_URL = import.meta.env.BASE_URL;
const VOLUME_KEY = "mz-retro-volume";
const FRAME_TIMEOUT_MS = 90_000;

let active: ActiveSession | null = null;
let pending = new Map<string, PendingRequest>();
let requestCounter = 0;
let bootTimer: number | null = null;
let gamepadTimer: number | null = null;
let volume = 0.6;
let lastNonZeroVolume = 0.6;
let muted = false;
let fastForward = false;
let paused = false;
let closing = false;
let childReady = false;
let listenersBound = false;
let buttonsBound = false;
let virtualPad: VirtualGamepadController | null = null;

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

function playerElements() {
  return {
    overlay: byId<HTMLElement>("player"),
    bar: byId<HTMLElement>("player-bar"),
    barToggle: byId<HTMLButtonElement>("player-bar-toggle"),
    barHide: byId<HTMLButtonElement>("player-bar-hide"),
    frame: byId<HTMLIFrameElement>("player-frame"),
    title: byId<HTMLElement>("player-title"),
    platform: byId<HTMLElement>("player-platform"),
    loading: byId<HTMLElement>("player-loading"),
    loadingKicker: byId<HTMLElement>("loading-kicker"),
    loadingTitle: byId<HTMLElement>("loading-title"),
    loadingDetail: byId<HTMLElement>("loading-detail"),
    loadingErrorActions: byId<HTMLElement>("loading-error-actions"),
    loadingProgress: byId<HTMLElement>("loading-progress"),
    loadingProgressBar: byId<HTMLElement>("loading-progress-bar"),
    loadingProgressFill: byId<HTMLElement>("loading-progress-fill"),
    loadingProgressStage: byId<HTMLElement>("loading-progress-stage"),
    loadingProgressPercent: byId<HTMLElement>("loading-progress-percent"),
    loadingProgressBytes: byId<HTMLElement>("loading-progress-bytes"),
    loadingProgressSteps: byId<HTMLElement>("loading-progress-steps"),
    touchSettings: byId<HTMLButtonElement>("player-touch-settings"),
    padSettings: byId<HTMLElement>("pad-settings"),
    padSettingsClose: byId<HTMLButtonElement>("pad-settings-close"),
    playerPad: byId<HTMLElement>("player-pad"),
    padStick: byId<HTMLElement>("pad-stick"),
    padKnob: byId<HTMLElement>("pad-knob"),
    padActions: byId<HTMLElement>("pad-actions"),
    padVibrateHint: byId<HTMLElement>("pad-vibrate-hint"),
    status: byId<HTMLElement>("player-status"),
    back: byId<HTMLButtonElement>("player-back"),
    pause: byId<HTMLButtonElement>("player-pause"),
    pauseGlyph: byId<HTMLElement>("pause-glyph"),
    pauseLabel: byId<HTMLElement>("pause-label"),
    fastForward: byId<HTMLButtonElement>("player-ff"),
    mute: byId<HTMLButtonElement>("player-mute"),
    muteGlyph: byId<HTMLElement>("mute-glyph"),
    volume: byId<HTMLInputElement>("player-volume"),
    screenshot: byId<HTMLButtonElement>("player-screenshot"),
    save: byId<HTMLButtonElement>("player-save"),
    load: byId<HTMLButtonElement>("player-load"),
    keys: byId<HTMLButtonElement>("player-keys"),
    fullscreen: byId<HTMLButtonElement>("player-fullscreen"),
    retry: byId<HTMLButtonElement>("player-retry"),
    errorBack: byId<HTMLButtonElement>("player-error-back"),
    gamepadBadge: byId<HTMLElement>("gamepad-badge"),
    gamepadLabel: byId<HTMLElement>("gamepad-label"),
    stateInput: byId<HTMLInputElement>("state-input"),
  };
}

function setStatus(text: string): void {
  const { status } = playerElements();
  status.textContent = text;
}

function hideLoadingProgress(): void {
  const { loadingProgress, loadingProgressBar, loadingProgressFill } = playerElements();
  loadingProgress.hidden = true;
  loadingProgressBar.classList.remove("is-determinate");
  loadingProgressBar.classList.add("is-indeterminate");
  loadingProgressFill.style.width = "";
}

function showLoading(title: string, detail: string): void {
  const { loading, loadingKicker, loadingTitle, loadingDetail, loadingErrorActions } =
    playerElements();
  loading.hidden = false;
  loadingKicker.textContent = "加载中";
  loadingTitle.textContent = title;
  loadingDetail.textContent = detail;
  loadingErrorActions.hidden = true;
  hideLoadingProgress();
}

function showError(message: string, title = "核心启动失败"): void {
  const { loading, loadingKicker, loadingTitle, loadingDetail, loadingErrorActions } =
    playerElements();
  const isDownloadError = title === "下载失败";
  loading.hidden = false;
  loadingKicker.textContent = isDownloadError ? "下载 / 校验" : "启动失败";
  loadingTitle.textContent = title;
  loadingDetail.textContent = message;
  loadingErrorActions.hidden = false;
  hideLoadingProgress();
  setStatus(title);
  if (bootTimer) {
    window.clearTimeout(bootTimer);
    bootTimer = null;
  }
}

function hideLoading(): void {
  const { loading } = playerElements();
  loading.hidden = true;
  hideLoadingProgress();
  if (bootTimer) {
    window.clearTimeout(bootTimer);
    bootTimer = null;
  }
}

interface LoadingProgressView {
  mode: "determinate" | "indeterminate";
  percent?: string;
  stage: string;
  bytes?: string;
  steps?: string;
}

function setLoadingProgress(view: LoadingProgressView): void {
  const elements = playerElements();
  const {
    loadingProgress,
    loadingProgressBar,
    loadingProgressFill,
    loadingProgressStage,
    loadingProgressPercent,
    loadingProgressBytes,
    loadingProgressSteps,
  } = elements;
  loadingProgress.hidden = false;
  loadingProgressStage.textContent = view.stage;
  loadingProgressPercent.textContent = view.percent ?? "";
  loadingProgressBytes.textContent = view.bytes ?? "";
  loadingProgressSteps.textContent = view.steps ?? "下载 → 校验 → 启动模拟器";
  loadingProgressBar.classList.toggle("is-determinate", view.mode === "determinate");
  loadingProgressBar.classList.toggle("is-indeterminate", view.mode === "indeterminate");
  const percentValue = Number((view.percent ?? "").replace("%", ""));
  loadingProgressFill.style.width =
    view.mode === "determinate" && Number.isFinite(percentValue)
      ? `${Math.max(0, Math.min(100, percentValue))}%`
      : "";
  loadingProgressBar.setAttribute(
    "aria-valuenow",
    view.mode === "determinate" && Number.isFinite(percentValue)
      ? String(Math.round(percentValue))
      : "",
  );
}

function handleProgress(message: PlayerProgressEvent): void {
  if (!active) return;
  const { loading, loadingKicker, loadingTitle, loadingDetail } = playerElements();
  if (message.phase === "download") {
    const loaded = message.loaded ?? 0;
    const total = message.total ?? null;
    const percent = message.percent ?? null;
    loading.hidden = false;
    loadingKicker.textContent = "下载 ROM";
    loadingTitle.textContent = "正在下载游戏…";
    loadingDetail.textContent =
      total !== null
        ? `${formatBytes(loaded)} / ${formatBytes(total)}`
        : `已下载 ${formatBytes(loaded)}（正在接收数据）`;
    setLoadingProgress({
      mode: percent === null ? "indeterminate" : "determinate",
      percent: percent === null ? undefined : `${percent}%`,
      stage: percent === null ? "下载中（不确定进度）" : `下载 ${percent}%`,
      bytes:
        total !== null
          ? `${formatBytes(loaded)} / ${formatBytes(total)}`
          : `已下载 ${formatBytes(loaded)}`,
      steps: "下载 → 校验 → 启动模拟器",
    });
    setStatus(percent === null ? "下载中" : `下载 ${percent}%`);
    return;
  }
  if (message.phase === "verify") {
    const loaded = message.loaded ?? 0;
    const total = message.total ?? loaded;
    const fromCache = Boolean(message.fromCache);
    loading.hidden = false;
    loadingKicker.textContent = fromCache ? "已缓存" : "校验";
    loadingTitle.textContent = fromCache ? "已缓存 · 秒开" : "正在校验 ROM…";
    loadingDetail.textContent = fromCache
      ? "本机已有缓存，正在校验 SHA-256"
      : "下载完成，正在校验 SHA-256";
    setLoadingProgress({
      mode: "determinate",
      percent: "100%",
      stage: fromCache ? "已缓存 · 校验 SHA-256" : "校验 SHA-256",
      bytes: `${formatBytes(loaded)} / ${formatBytes(total)}`,
      steps: "下载 → 校验 → 启动模拟器",
    });
    setStatus(fromCache ? "校验缓存" : "校验中");
    return;
  }
  if (message.phase === "cache") {
    loading.hidden = false;
    loadingKicker.textContent = "缓存";
    loadingTitle.textContent = "正在写入缓存…";
    loadingDetail.textContent = "保存到本机，下次可秒开";
    setLoadingProgress({
      mode: "determinate",
      percent: "100%",
      stage: "写入本机缓存",
      steps: "下载 → 校验 → 启动模拟器",
    });
    setStatus("写入缓存");
    return;
  }
  if (message.phase === "done") {
    loading.hidden = false;
    loadingKicker.textContent = "下载完成";
    loadingTitle.textContent = "准备启动模拟器…";
    loadingDetail.textContent = message.fromCache ? "缓存就绪，马上开玩" : "校验通过，马上开玩";
    setLoadingProgress({
      mode: "determinate",
      percent: "100%",
      stage: "准备启动模拟器",
      steps: "下载 → 校验 → 启动模拟器",
    });
    setStatus("准备启动");
    return;
  }
  // phase === "emulator"
  loading.hidden = false;
  loadingKicker.textContent = "启动模拟器";
  loadingTitle.textContent = "正在启动模拟器…";
  loadingDetail.textContent = "首次运行需要联网加载核心，之后可离线使用";
  setLoadingProgress({
    mode: "indeterminate",
    stage: "启动模拟器",
    steps: "下载 → 校验 → 启动模拟器",
  });
  setStatus("启动模拟器");
}

function updatePauseUi(): void {
  const { pauseGlyph, pauseLabel, pause } = playerElements();
  pauseGlyph.textContent = paused ? "▶" : "⏸";
  pauseLabel.textContent = paused ? "继续" : "暂停";
  pause.classList.toggle("is-active", paused);
}

function updateFastForwardUi(): void {
  const { fastForward: button } = playerElements();
  button.classList.toggle("is-active", fastForward);
  button.setAttribute("aria-pressed", String(fastForward));
}

function updateMuteUi(): void {
  const { muteGlyph, volume: slider } = playerElements();
  muteGlyph.textContent = muted || volume <= 0.001 ? "🔇" : "🔊";
  slider.value = String(Math.round((muted ? 0 : volume) * 100));
}

function updateVolume(value: number, persist = true): void {
  volume = Math.min(1, Math.max(0, value));
  if (volume > 0) lastNonZeroVolume = volume;
  muted = volume <= 0.001;
  if (persist) localStorage.setItem(VOLUME_KEY, String(volume));
  updateMuteUi();
}

function updateGamepadBadge(): void {
  const { gamepadBadge, gamepadLabel } = playerElements();
  const pads = navigator.getGamepads?.() ?? [];
  const connected = Array.from(pads).filter((pad): pad is Gamepad => Boolean(pad?.connected));
  if (connected.length > 0) {
    const first = connected[0];
    const shortName = first.id.replace(/\s*\(.*?\)\s*/g, " ").trim().slice(0, 30);
    gamepadLabel.textContent =
      connected.length > 1 ? `${shortName} +${connected.length - 1}` : shortName || "手柄已连接";
    gamepadBadge.classList.add("is-connected");
    gamepadBadge.title = connected.map((pad) => pad.id).join("\n");
  } else {
    gamepadLabel.textContent = "手柄未连接";
    gamepadBadge.classList.remove("is-connected");
    gamepadBadge.title = "Gamepad API：连接手柄后自动生效";
  }
}

function startGamepadWatch(): void {
  if (gamepadTimer) window.clearInterval(gamepadTimer);
  updateGamepadBadge();
  gamepadTimer = window.setInterval(updateGamepadBadge, 1800);
}

function stopGamepadWatch(): void {
  if (gamepadTimer) window.clearInterval(gamepadTimer);
  gamepadTimer = null;
}

function rejectPending(error: Error): void {
  for (const request of pending.values()) {
    window.clearTimeout(request.timer);
    request.reject(error);
  }
  pending.clear();
}

function send(action: PlayerAction, payload?: unknown): void {
  const session = active;
  if (!session) return;
  const { frame } = playerElements();
  const message: PlayerCommand = {
    type: "command",
    id: `cmd-${++requestCounter}`,
    action,
    payload,
  };
  frame.contentWindow?.postMessage(message, window.location.origin);
}

function request<T>(action: PlayerAction, payload?: unknown, timeoutMs = 20_000): Promise<T> {
  const session = active;
  if (!session) return Promise.reject(new Error("模拟器没有启动"));
  const { frame } = playerElements();
  const id = `cmd-${++requestCounter}`;
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(id);
      reject(new Error(`模拟器响应超时（${action}）`));
    }, timeoutMs);
    pending.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
      timer,
    });
    const message: PlayerCommand = { type: "command", id, action, payload };
    frame.contentWindow?.postMessage(message, window.location.origin);
  });
}

function handleResponse(message: PlayerResponse): void {
  const entry = pending.get(message.id);
  if (!entry) return;
  pending.delete(message.id);
  window.clearTimeout(entry.timer);
  if (message.ok) entry.resolve(message.data);
  else entry.reject(new Error(message.error || "模拟器命令失败"));
}

function stamp(): string {
  return stampForFileName();
}

async function saveState(): Promise<void> {
  try {
    const data = await request<{ state: Uint8Array }>("export-state", undefined, 30_000);
    const bytes = data.state instanceof Uint8Array ? data.state : new Uint8Array(data.state);
    const meta = active?.meta;
    if (!meta) return;
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: "application/octet-stream" });
    downloadBlob(blob, `${safeFileName(meta.title)}-${stamp()}.state`);
    toast(`已导出 .state（${formatBytes(blob.size)}）`, "success");
    setStatus("已导出存档");
  } catch (error) {
    toast(error instanceof Error ? error.message : "导出存档失败", "error");
  }
}

async function loadStateFromFile(file: File): Promise<void> {
  if (!active) return;
  if (file.size === 0) {
    toast("存档文件是空的", "warning");
    return;
  }
  try {
    const buffer = await file.arrayBuffer();
    await request("import-state", buffer, 25_000);
    toast("存档已载入（需与当前游戏匹配）", "success");
    setStatus("已载入存档");
  } catch (error) {
    toast(error instanceof Error ? error.message : "读档失败", "error");
  }
}

async function takeScreenshot(): Promise<void> {
  try {
    const data = await request<{ blob: Blob; format: string }>("screenshot", undefined, 25_000);
    const meta = active?.meta;
    if (!meta) return;
    const extension = data.format || "png";
    downloadBlob(data.blob, `${safeFileName(meta.title)}-${stamp()}.${extension}`);
    toast("截图已保存", "success");
    setStatus("已截图");
  } catch (error) {
    toast(error instanceof Error ? error.message : "截图失败", "error");
  }
}

async function togglePause(): Promise<void> {
  try {
    const result = await request<{ paused: boolean }>("toggle-pause", undefined, 8000);
    paused = Boolean(result.paused);
    updatePauseUi();
    setStatus(paused ? "已暂停" : "运行中");
  } catch (error) {
    toast(error instanceof Error ? error.message : "暂停失败", "error");
  }
}

async function toggleFastForward(): Promise<void> {
  try {
    const result = await request<{ fastForward: boolean }>(
      "toggle-fast-forward",
      undefined,
      8000,
    );
    fastForward = Boolean(result.fastForward);
    updateFastForwardUi();
    setStatus(fastForward ? "快进中 ×3" : "运行中");
  } catch (error) {
    toast(error instanceof Error ? error.message : "快进切换失败", "error");
  }
}

function setVolume(value: number): void {
  updateVolume(value);
  send("set-volume", { volume: muted ? 0 : volume });
}

function toggleMute(): void {
  if (muted || volume <= 0.001) {
    updateVolume(lastNonZeroVolume);
  } else {
    updateVolume(0, false);
  }
  send("set-volume", { volume: muted ? 0 : volume });
}

async function challengeFullscreen(): Promise<void> {
  const { overlay } = playerElements();
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (overlay.requestFullscreen) {
      await overlay.requestFullscreen();
      await lockLandscape();
    }
  } catch (error) {
    console.warn("[player] fullscreen rejected", error);
    toast("浏览器拒绝全屏；播放器仍在窗口内运行", "warning");
  }
}

async function lockLandscape(): Promise<void> {
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: "landscape") => Promise<void>;
      unlock?: () => void;
    };
    await orientation?.lock?.("landscape");
  } catch {
    // Desktop / iOS Safari 不支持屏幕方向锁，忽略。
  }
}

async function unlockOrientation(): Promise<void> {
  try {
    const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
    orientation?.unlock?.();
  } catch {
    // ignore
  }
}

function handleHotkey(action: "save-state" | "load-state" | "screenshot"): void {
  if (!active) return;
  if (action === "save-state") void saveState();
  if (action === "load-state") {
    const { stateInput } = playerElements();
    stateInput.value = "";
    stateInput.click();
  }
  if (action === "screenshot") void takeScreenshot();
}

function handleKeydown(event: KeyboardEvent): void {
  if (!active) return;
  if (document.querySelector("dialog[open]")) return;
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && key === "s") {
    event.preventDefault();
    if (event.shiftKey) void takeScreenshot();
    else void saveState();
    return;
  }
  if (mod && key === "o") {
    event.preventDefault();
    handleHotkey("load-state");
    return;
  }
  if (mod && key === "p") {
    event.preventDefault();
    void togglePause();
    return;
  }
  if (mod && key === "f") {
    event.preventDefault();
    void toggleFastForward();
    return;
  }
  if (mod && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
    event.preventDefault();
    const delta = event.key === "ArrowUp" ? 0.05 : -0.05;
    setVolume(volume + delta);
    return;
  }
  if (event.key === "Escape" && virtualPad?.closeSettings()) {
    event.preventDefault();
    return;
  }
  if (event.key === "Escape" && !document.fullscreenElement) {
    event.preventDefault();
    void closePlayer();
  }
}

function sendPadInput(control: PadControl, pressed: boolean): void {
  if (!active) return;
  send("input", { control, pressed });
}

function ensureVirtualPad(): VirtualGamepadController {
  if (virtualPad) return virtualPad;
  const elements = playerElements();
  virtualPad = createVirtualGamepad({
    pad: elements.playerPad,
    stick: elements.padStick,
    knob: elements.padKnob,
    actions: elements.padActions,
    settingsPanel: elements.padSettings,
    settingsButton: elements.touchSettings,
    settingsClose: elements.padSettingsClose,
    vibrateHint: elements.padVibrateHint,
    onInput: sendPadInput,
  });
  return virtualPad;
}

function onWindowMessage(event: MessageEvent): void {
  const session = active;
  if (!session) return;
  const { frame } = playerElements();
  if (event.source !== frame.contentWindow) return;
  if (event.origin !== window.location.origin) return;
  const message = event.data as PlayerChildMessage;
  if (!message || typeof message !== "object") return;

  if (message.type === "response") {
    handleResponse(message);
    return;
  }
  if (message.type === "hotkey") {
    handleHotkey(message.action);
    return;
  }
  if (message.type === "progress") {
    handleProgress(message);
    return;
  }
  if (message.type === "status") {
    handleStatus(message.status, message.message);
  }
}

function handleStatus(status: PlayerStatus, message?: string): void {
  if (!active) return;
  if (status === "booting" || status === "ready") {
    childReady = true;
    setStatus(status === "ready" ? "核心已就绪" : "启动中");
    return;
  }
  if (status === "started") {
    childReady = true;
    active.startedAt = Date.now();
    hideLoading();
    setStatus("运行中");
    return;
  }
  if (status === "error") {
    childReady = false;
    const detail = message || "EmulatorJS 未能启动。检查网络 / CDN / 核心文件。";
    const downloadFailure = /下载失败|离线|SHA-256|内置 ROM/.test(detail);
    showError(detail, downloadFailure ? "下载失败" : "核心启动失败");
    return;
  }
  if (status === "exited") {
    setStatus("已退出");
  }
}

function bindOnce(): void {
  if (listenersBound) return;
  listenersBound = true;
  const { stateInput } = playerElements();
  window.addEventListener("message", onWindowMessage);
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("gamepadconnected", updateGamepadBadge);
  window.addEventListener("gamepaddisconnected", updateGamepadBadge);
  document.addEventListener("fullscreenchange", () => {
    if (!active) return;
    const isFullscreen = Boolean(document.fullscreenElement);
    playerElements().fullscreen.setAttribute("aria-pressed", String(isFullscreen));
    if (!isFullscreen) void unlockOrientation();
  });
  stateInput.addEventListener("change", () => {
    const file = stateInput.files?.[0];
    if (file) void loadStateFromFile(file);
    stateInput.value = "";
  });
}

function bindButtons(): void {
  if (buttonsBound) return;
  buttonsBound = true;
  const elements = playerElements();
  const setBarOpen = (open: boolean): void => {
    elements.bar.classList.toggle("is-open", open);
    elements.barToggle.setAttribute("aria-expanded", String(open));
    if (!open) virtualPad?.closeSettings();
  };
  elements.barToggle.addEventListener("click", () => {
    setBarOpen(!elements.bar.classList.contains("is-open"));
  });
  elements.barHide.addEventListener("click", () => setBarOpen(false));
  elements.back.addEventListener("click", () => void closePlayer());
  elements.errorBack.addEventListener("click", () => void closePlayer());
  elements.pause.addEventListener("click", () => void togglePause());
  elements.fastForward.addEventListener("click", () => void toggleFastForward());
  elements.screenshot.addEventListener("click", () => void takeScreenshot());
  elements.save.addEventListener("click", () => void saveState());
  elements.load.addEventListener("click", () => {
    elements.stateInput.value = "";
    elements.stateInput.click();
  });
  elements.mute.addEventListener("click", toggleMute);
  elements.volume.addEventListener("input", () => {
    const value = Number(elements.volume.value) / 100;
    setVolume(value);
  });
  elements.fullscreen.addEventListener("click", () => void challengeFullscreen());
  elements.keys.addEventListener("click", () => {
    const session = active;
    if (!session?.callbacks.onShowKeys) return;
    void (async () => {
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      session.callbacks.onShowKeys?.(session.meta);
    })();
  });
  elements.retry.addEventListener("click", () => {
    const session = active;
    if (!session) return;
    childReady = false;
    ensureVirtualPad().onPlayerOpen();
    showLoading("正在重试…", "重新下载 / 加载模拟器");
    elements.frame.src = playerFrameUrl(session.meta, true);
    armBootTimer();
  });
}

function toPlayerSource(rom: RomMeta | BuiltinRom): PlayerSource {
  if ("fileName" in rom) {
    return {
      id: rom.id,
      title: rom.title,
      platform: rom.platform,
      ext: rom.ext,
      builtin: false,
      saveToken: saveTokenForRom(rom),
    };
  }
  return {
    id: rom.id,
    title: rom.title,
    platform: rom.platform,
    ext: extensionOf(rom.file) || rom.platform,
    builtin: true,
    saveToken: builtinSaveToken(rom.id),
  };
}

function playerFrameUrl(source: PlayerSource, retry = false): string {
  const key = source.builtin ? "builtin" : "id";
  const save = encodeURIComponent(source.saveToken);
  const retryParam = retry ? `&retry=${Date.now()}` : "";
  return `${BASE_URL}player.html?${key}=${encodeURIComponent(source.id)}&save=${save}${retryParam}`;
}

function armBootTimer(): void {
  if (bootTimer) window.clearTimeout(bootTimer);
  bootTimer = window.setTimeout(() => {
    if (!active) return;
    showError("模拟器加载超时。请检查网络后重试。");
  }, FRAME_TIMEOUT_MS);
}

export function openPlayer(rom: RomMeta | BuiltinRom, callbacks: SessionCallbacks = {}): void {
  if (active) return;
  bindOnce();
  bindButtons();

  const meta = toPlayerSource(rom);
  active = { meta, callbacks, startedAt: 0 };
  closing = false;
  childReady = false;
  pending.clear();
  const pad = ensureVirtualPad();
  pad.setPlatform(meta.platform);
  pad.onPlayerOpen();

  const platform = getPlatform(meta.platform);
  const elements = playerElements();

  const storedVolume = Number(localStorage.getItem(VOLUME_KEY) ?? "0.6");
  volume = Number.isFinite(storedVolume) ? Math.min(1, Math.max(0, storedVolume)) : 0.6;
  lastNonZeroVolume = volume > 0.001 ? volume : 0.6;
  muted = volume <= 0.001;
  fastForward = false;
  paused = false;

  elements.title.textContent = meta.title;
  elements.platform.textContent = platform.short;
  elements.platform.className = `platform-chip platform-chip--${platform.id}`;
  elements.overlay.hidden = false;
  elements.overlay.dataset.platform = platform.id;
  elements.bar.classList.remove("is-open");
  elements.barToggle.setAttribute("aria-expanded", "false");
  document.body.classList.add("player-open");
  updatePauseUi();
  updateFastForwardUi();
  updateMuteUi();
  elements.volume.value = String(Math.round((muted ? 0 : volume) * 100));
  setStatus("正在连接…");
  showLoading("正在加载游戏…", "首次运行需要联网加载模拟器；之后可离线使用");
  armBootTimer();

  // 必须在点击手势内同步请求全屏；失败也不影响窗口内运行。
  void challengeFullscreen();
  startGamepadWatch();

  elements.frame.src = playerFrameUrl(meta);
  elements.frame.addEventListener(
    "load",
    () => {
      if (!active) return;
      setStatus("已载入");
    },
    { once: true },
  );
}

export async function closePlayer(): Promise<void> {
  const session = active;
  if (!session || closing) return;
  closing = true;
  setStatus("正在保存…");
  if (childReady) {
    try {
      await request("flush-sram", undefined, 2500);
    } catch {
      // 关闭时不阻塞；EmulatorJS 自己的 exit 事件仍会尝试保存。
    }
    try {
      await request("exit", undefined, 1200);
    } catch {
      // ignore
    }
  }

  active = null;
  rejectPending(new Error("模拟器已关闭"));
  if (bootTimer) window.clearTimeout(bootTimer);
  bootTimer = null;
  stopGamepadWatch();
  virtualPad?.onPlayerClose();
  void unlockOrientation();

  const elements = playerElements();
  if (document.fullscreenElement === elements.overlay) {
    try {
      await document.exitFullscreen();
    } catch {
      // ignore
    }
  }
  elements.frame.src = "about:blank";
  elements.overlay.hidden = true;
  elements.overlay.dataset.platform = "";
  document.body.classList.remove("player-open");
  closing = false;
  session.callbacks.onClosed?.();
}

export function isPlayerOpen(): boolean {
  return Boolean(active);
}

export function getPlayerMeta(): PlayerSource | null {
  return active?.meta ?? null;
}
