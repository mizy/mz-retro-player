import type { PlatformId } from "../lib/platforms";
import type { PadControl } from "./protocol";

export interface VirtualPadSettings {
  /** UI 按压感（视觉反馈）。 */
  feedback: boolean;
  /** navigator.vibrate 触感震动。 */
  vibrate: boolean;
  /** null = 按设备自动判断（触摸 / 窄屏）；true / false = 用户显式覆盖。 */
  controlsOverride: boolean | null;
}

const STORAGE_KEYS = {
  feedback: "mz-retro-touch-feedback",
  vibrate: "mz-retro-touch-vibrate",
  controls: "mz-retro-touch-controls",
} as const;

const STICK_DEADZONE = 0.15;
const STICK_VIBRATE_MS = 8;
const BUTTON_VIBRATE_MS = 12;

interface PadButtonDef {
  id: string;
  label: string;
  control: PadControl;
  kind: "face" | "shoulder" | "meta";
  /** 菱形 / 网格排布位置。 */
  slot?: "top" | "left" | "right" | "bottom";
}

const PAD_LAYOUTS: Record<PlatformId, PadButtonDef[]> = {
  nes: [
    { id: "b", label: "B", control: "b", kind: "face", slot: "left" },
    { id: "a", label: "A", control: "a", kind: "face", slot: "right" },
    { id: "select", label: "Select", control: "select", kind: "meta" },
    { id: "start", label: "Start", control: "start", kind: "meta" },
  ],
  snes: [
    { id: "l", label: "L", control: "l", kind: "shoulder" },
    { id: "r", label: "R", control: "r", kind: "shoulder" },
    { id: "x", label: "X", control: "x", kind: "face", slot: "top" },
    { id: "y", label: "Y", control: "y", kind: "face", slot: "left" },
    { id: "a", label: "A", control: "a", kind: "face", slot: "right" },
    { id: "b", label: "B", control: "b", kind: "face", slot: "bottom" },
    { id: "select", label: "Select", control: "select", kind: "meta" },
    { id: "start", label: "Start", control: "start", kind: "meta" },
  ],
  gb: [
    { id: "b", label: "B", control: "b", kind: "face", slot: "left" },
    { id: "a", label: "A", control: "a", kind: "face", slot: "right" },
    { id: "select", label: "Select", control: "select", kind: "meta" },
    { id: "start", label: "Start", control: "start", kind: "meta" },
  ],
  gba: [
    { id: "l", label: "L", control: "l", kind: "shoulder" },
    { id: "r", label: "R", control: "r", kind: "shoulder" },
    { id: "b", label: "B", control: "b", kind: "face", slot: "left" },
    { id: "a", label: "A", control: "a", kind: "face", slot: "right" },
    { id: "select", label: "Select", control: "select", kind: "meta" },
    { id: "start", label: "Start", control: "start", kind: "meta" },
  ],
  md: [
    { id: "a", label: "A", control: "y", kind: "face", slot: "left" },
    { id: "b", label: "B", control: "b", kind: "face", slot: "left" },
    { id: "c", label: "C", control: "a", kind: "face", slot: "right" },
    { id: "start", label: "Start", control: "start", kind: "meta" },
  ],
  arcade: [
    { id: "a", label: "A", control: "a", kind: "face", slot: "top" },
    { id: "b", label: "B", control: "b", kind: "face", slot: "right" },
    { id: "c", label: "C", control: "x", kind: "face", slot: "left" },
    { id: "d", label: "D", control: "y", kind: "face", slot: "bottom" },
    { id: "select", label: "Select", control: "select", kind: "meta" },
    { id: "start", label: "Start", control: "start", kind: "meta" },
  ],
};

export interface VirtualGamepadElements {
  pad: HTMLElement;
  stick: HTMLElement;
  knob: HTMLElement;
  actions: HTMLElement;
  settingsPanel: HTMLElement;
  settingsButton: HTMLButtonElement;
  settingsClose: HTMLButtonElement;
  vibrateHint: HTMLElement;
}

export interface VirtualGamepadOptions extends VirtualGamepadElements {
  onInput: (control: PadControl, pressed: boolean) => void;
}

export interface VirtualGamepadController {
  setPlatform(platform: PlatformId): void;
  onPlayerOpen(): void;
  onPlayerClose(): void;
  closeSettings(): boolean;
}

function readBool(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(key);
    if (value === "1") return true;
    if (value === "0") return false;
  } catch {
    // localStorage 不可用时使用默认值
  }
  return fallback;
}

function writeBool(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // ignore
  }
}

function readControlsOverride(): boolean | null {
  try {
    const value = localStorage.getItem(STORAGE_KEYS.controls);
    if (value === "1") return true;
    if (value === "0") return false;
  } catch {
    // ignore
  }
  return null;
}

function isTouchOrNarrow(): boolean {
  const coarse =
    typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const touchPoints = typeof navigator !== "undefined" && (navigator.maxTouchPoints ?? 0) > 0;
  const narrow = typeof window !== "undefined" && window.innerWidth <= 900;
  return coarse || touchPoints || narrow;
}

function directionSetFromVector(dx: number, dy: number, deadzone: number): Set<PadControl> {
  const distance = Math.hypot(dx, dy);
  if (distance < deadzone) return new Set();
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const dirs = new Set<PadControl>();
  switch (((sector % 8) + 8) % 8) {
    case 0:
      dirs.add("right");
      break;
    case 1:
      dirs.add("right");
      dirs.add("down");
      break;
    case 2:
      dirs.add("down");
      break;
    case 3:
      dirs.add("down");
      dirs.add("left");
      break;
    case 4:
      dirs.add("left");
      break;
    case 5:
      dirs.add("left");
      dirs.add("up");
      break;
    case 6:
      dirs.add("up");
      break;
    default:
      dirs.add("up");
      dirs.add("right");
      break;
  }
  return dirs;
}

export function createVirtualGamepad(
  options: VirtualGamepadOptions,
): VirtualGamepadController {
  const {
    pad,
    stick,
    knob,
    actions,
    settingsPanel,
    settingsButton,
    settingsClose,
    vibrateHint,
    onInput,
  } = options;

  const vibrateSupported =
    typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

  let settings: VirtualPadSettings = {
    feedback: readBool(STORAGE_KEYS.feedback, true),
    vibrate: readBool(STORAGE_KEYS.vibrate, true),
    controlsOverride: readControlsOverride(),
  };
  if (!vibrateSupported) settings.vibrate = false;

  let platform: PlatformId = "nes";
  let buttonEls = new Map<PadControl, HTMLButtonElement>();
  let activeControls = new Set<PadControl>();
  let activeDirs = new Set<PadControl>();
  let pointerCounts = new Map<PadControl, number>();
  let pointerButtons = new Map<number, { control: PadControl; button: HTMLButtonElement }>();

  let stickPointerId: number | null = null;
  let stickCenter = { x: 0, y: 0 };
  let stickTravel = 40;

  function vibrate(ms: number): void {
    if (!settings.vibrate || !vibrateSupported) return;
    try {
      navigator.vibrate(ms);
    } catch {
      // 某些浏览器在无手势时会拒绝，忽略即可
    }
  }

  function isControlsVisible(): boolean {
    return settings.controlsOverride ?? isTouchOrNarrow();
  }

  function updateSettingsUi(): void {
    const rows = settingsPanel.querySelectorAll<HTMLButtonElement>("[data-pad-setting]");
    for (const row of rows) {
      const key = row.dataset.padSetting;
      const stateEl = row.querySelector<HTMLElement>("[data-state]");
      if (key === "controls") {
        const on = isControlsVisible();
        row.setAttribute("aria-checked", String(on));
        if (stateEl) stateEl.textContent = on ? "开" : "关";
      } else if (key === "feedback") {
        row.setAttribute("aria-checked", String(settings.feedback));
        if (stateEl) stateEl.textContent = settings.feedback ? "开" : "关";
      } else if (key === "vibrate") {
        row.disabled = !vibrateSupported;
        row.classList.toggle("is-unsupported", !vibrateSupported);
        row.setAttribute("aria-checked", String(vibrateSupported && settings.vibrate));
        if (stateEl) stateEl.textContent = !vibrateSupported ? "不支持" : settings.vibrate ? "开" : "关";
        vibrateHint.textContent = vibrateSupported
          ? "按下时短震动（长按不重复）"
          : "此设备不支持 navigator.vibrate，已自动关闭";
      }
    }
  }

  function applyVisibility(): void {
    const visible = isControlsVisible();
    pad.hidden = !visible;
    pad.classList.toggle("no-feedback", !settings.feedback);
    if (!visible || !settings.feedback) {
      for (const button of buttonEls.values()) button.classList.remove("is-pressed");
    }
    if (!settings.feedback) stick.classList.remove("is-active");
  }

  function pressControl(control: PadControl, pressed: boolean): void {
    if (pressed) {
      if (activeControls.has(control)) return;
      activeControls.add(control);
    } else {
      if (!activeControls.has(control)) return;
      activeControls.delete(control);
    }
    onInput(control, pressed);
  }

  function releaseAll(): void {
    for (const control of [...activeControls]) pressControl(control, false);
    activeDirs = new Set();
    pointerCounts = new Map();
    pointerButtons = new Map();
    stickPointerId = null;
    stick.classList.remove("is-active");
    stick.style.setProperty("--stick-x", "0px");
    stick.style.setProperty("--stick-y", "0px");
    stick.dataset.direction = "";
    for (const button of buttonEls.values()) {
      button.classList.remove("is-pressed");
      delete button.dataset.pressed;
    }
  }

  function setStickDirection(next: Set<PadControl>): void {
    let changed = false;
    for (const dir of next) {
      if (!activeDirs.has(dir)) {
        pressControl(dir, true);
        changed = true;
      }
    }
    for (const dir of [...activeDirs]) {
      if (!next.has(dir)) {
        pressControl(dir, false);
        changed = true;
      }
    }
    activeDirs = next;
    if (changed && next.size > 0) vibrate(STICK_VIBRATE_MS);
    const ordered = ["up", "down", "left", "right"].filter((dir) =>
      next.has(dir as PadControl),
    );
    stick.dataset.direction = ordered.join(" ");
  }

  function updateStick(event: PointerEvent): void {
    const dx = event.clientX - stickCenter.x;
    const dy = event.clientY - stickCenter.y;
    const distance = Math.hypot(dx, dy);
    const scale = distance > stickTravel ? stickTravel / distance : 1;
    const knobX = dx * scale;
    const knobY = dy * scale;
    knob.style.setProperty("--knob-x", `${knobX.toFixed(1)}px`);
    knob.style.setProperty("--knob-y", `${knobY.toFixed(1)}px`);
    stick.style.setProperty("--stick-x", `${knobX.toFixed(1)}px`);
    stick.style.setProperty("--stick-y", `${knobY.toFixed(1)}px`);

    const normalizedX = knobX / stickTravel;
    const normalizedY = knobY / stickTravel;
    const deadzone = STICK_DEADZONE;
    setStickDirection(directionSetFromVector(normalizedX, normalizedY, deadzone));
  }

  function endStick(event: PointerEvent): void {
    if (stickPointerId !== event.pointerId) return;
    stickPointerId = null;
    setStickDirection(new Set());
    stick.classList.remove("is-active");
    knob.style.setProperty("--knob-x", "0px");
    knob.style.setProperty("--knob-y", "0px");
    stick.style.setProperty("--stick-x", "0px");
    stick.style.setProperty("--stick-y", "0px");
  }

  stick.addEventListener("pointerdown", (event) => {
    if (stickPointerId !== null) return;
    event.preventDefault();
    event.stopPropagation();
    stickPointerId = event.pointerId;
    try {
      stick.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    const rect = stick.getBoundingClientRect();
    stickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    stickTravel = Math.max(24, rect.width * 0.31);
    if (settings.feedback) stick.classList.add("is-active");
    updateStick(event);
  });

  stick.addEventListener("pointermove", (event) => {
    if (stickPointerId !== event.pointerId) return;
    event.preventDefault();
    updateStick(event);
  });

  const finishStick = (event: PointerEvent): void => {
    if (stickPointerId !== event.pointerId) return;
    endStick(event);
    try {
      if (stick.hasPointerCapture(event.pointerId)) stick.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };
  stick.addEventListener("pointerup", finishStick);
  stick.addEventListener("pointercancel", finishStick);
  stick.addEventListener("lostpointercapture", finishStick);

  function pressButton(
    event: PointerEvent,
    control: PadControl,
    button: HTMLButtonElement,
  ): void {
    event.preventDefault();
    event.stopPropagation();
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    pointerButtons.set(event.pointerId, { control, button });
    const nextCount = (pointerCounts.get(control) ?? 0) + 1;
    pointerCounts.set(control, nextCount);
    if (nextCount === 1) {
      pressControl(control, true);
      vibrate(BUTTON_VIBRATE_MS);
    }
    if (settings.feedback) button.classList.add("is-pressed");
    button.dataset.pressed = "true";
  }

  function releaseButtonPointer(event: PointerEvent): void {
    const entry = pointerButtons.get(event.pointerId);
    if (!entry) return;
    pointerButtons.delete(event.pointerId);
    const { control, button } = entry;
    const nextCount = Math.max(0, (pointerCounts.get(control) ?? 1) - 1);
    if (nextCount === 0) {
      pointerCounts.delete(control);
      pressControl(control, false);
      button.classList.remove("is-pressed");
      delete button.dataset.pressed;
    } else {
      pointerCounts.set(control, nextCount);
    }
    try {
      if (button.hasPointerCapture(event.pointerId)) {
        button.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
  }

  function makeButton(def: PadButtonDef): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `pad-btn pad-btn--${def.kind}`;
    if (def.slot) button.dataset.slot = def.slot;
    button.dataset.control = def.control;
    button.dataset.label = def.label;
    button.dataset.padButton = def.id;
    button.setAttribute("aria-label", def.label);
    button.textContent = def.label;
    button.addEventListener("pointerdown", (event) => pressButton(event, def.control, button));
    button.addEventListener("pointerup", releaseButtonPointer);
    button.addEventListener("pointercancel", releaseButtonPointer);
    button.addEventListener("lostpointercapture", releaseButtonPointer);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    return button;
  }

  function renderButtons(): void {
    releaseAll();
    actions.replaceChildren();
    buttonEls = new Map();

    const defs = PAD_LAYOUTS[platform];
    const shoulders = defs.filter((def) => def.kind === "shoulder");
    const face = defs.filter((def) => def.kind === "face");
    const meta = defs.filter((def) => def.kind === "meta");

    for (const def of shoulders) {
      const wrap = document.createElement("div");
      const side = def.control === "r" || def.id === "r" ? "right" : "left";
      wrap.className = `pad-actions__shoulder pad-actions__shoulder--${side}`;
      const button = makeButton(def);
      buttonEls.set(def.control, button);
      wrap.appendChild(button);
      actions.appendChild(wrap);
    }

    const faceWrap = document.createElement("div");
    faceWrap.className = `pad-actions__face pad-actions__face--${face.length}`;
    for (const def of face) {
      const button = makeButton(def);
      buttonEls.set(def.control, button);
      faceWrap.appendChild(button);
    }
    actions.appendChild(faceWrap);

    const metaWrap = document.createElement("div");
    metaWrap.className = "pad-actions__meta";
    for (const def of meta) {
      const button = makeButton(def);
      buttonEls.set(def.control, button);
      metaWrap.appendChild(button);
    }
    if (meta.length > 0) actions.appendChild(metaWrap);

    actions.dataset.platform = platform;
    actions.dataset.buttons = defs.map((def) => def.label).join(",");
  }

  function setSwitch(key: string, next: boolean): void {
    if (key === "feedback") {
      settings.feedback = next;
      writeBool(STORAGE_KEYS.feedback, next);
      if (!next) {
        for (const button of buttonEls.values()) button.classList.remove("is-pressed");
        stick.classList.remove("is-active");
      } else if (stickPointerId !== null) {
        stick.classList.add("is-active");
      }
    } else if (key === "vibrate") {
      if (!vibrateSupported) return;
      settings.vibrate = next;
      writeBool(STORAGE_KEYS.vibrate, next);
    } else if (key === "controls") {
      settings.controlsOverride = next;
      writeBool(STORAGE_KEYS.controls, next);
      if (!next) releaseAll();
    }
    applyVisibility();
    updateSettingsUi();
  }

  settingsPanel.addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-pad-setting]");
    if (!target || target.disabled) return;
    const key = target.dataset.padSetting;
    if (!key) return;
    if (key === "controls") setSwitch(key, !isControlsVisible());
    else if (key === "feedback") setSwitch(key, !settings.feedback);
    else if (key === "vibrate") setSwitch(key, !settings.vibrate);
  });

  function toggleSettings(force?: boolean): void {
    const open = force ?? settingsPanel.hidden;
    settingsPanel.hidden = !open;
    settingsButton.setAttribute("aria-expanded", String(open));
    settingsButton.classList.toggle("is-active", open);
    updateSettingsUi();
  }

  settingsButton.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleSettings();
  });
  settingsClose.addEventListener("click", () => toggleSettings(false));

  // 阻止触屏手势/双击缩放穿透到页面。
  for (const target of [pad, settingsPanel]) {
    target.addEventListener("contextmenu", (event) => event.preventDefault());
    target.addEventListener("dragstart", (event) => event.preventDefault());
  }

  const onResize = (): void => {
    if (settings.controlsOverride === null) applyVisibility();
  };
  window.addEventListener("resize", onResize);

  function setPlatform(next: PlatformId): void {
    if (platform === next && actions.childElementCount > 0) return;
    platform = next;
    renderButtons();
  }

  function onPlayerOpen(): void {
    settings = {
      feedback: readBool(STORAGE_KEYS.feedback, true),
      vibrate: vibrateSupported && readBool(STORAGE_KEYS.vibrate, true),
      controlsOverride: readControlsOverride(),
    };
    toggleSettings(false);
    applyVisibility();
    updateSettingsUi();
    releaseAll();
  }

  function onPlayerClose(): void {
    releaseAll();
    toggleSettings(false);
  }

  function closeSettings(): boolean {
    if (settingsPanel.hidden) return false;
    toggleSettings(false);
    return true;
  }

  applyVisibility();
  updateSettingsUi();

  return {
    setPlatform,
    onPlayerOpen,
    onPlayerClose,
    closeSettings,
  };
}
