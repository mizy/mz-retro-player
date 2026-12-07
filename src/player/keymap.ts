import type { PlatformId } from "../lib/platforms";

export interface KeyBinding {
  keys: string;
  action: string;
}

export const GAMEPLAY_KEYS: Record<PlatformId, KeyBinding[]> = {
  nes: [
    { keys: "方向键", action: "十字键" },
    { keys: "Z", action: "A" },
    { keys: "X", action: "B" },
    { keys: "Enter", action: "Start" },
    { keys: "V", action: "Select" },
  ],
  snes: [
    { keys: "方向键", action: "十字键" },
    { keys: "Z", action: "A" },
    { keys: "X", action: "B" },
    { keys: "A", action: "X" },
    { keys: "S", action: "Y" },
    { keys: "Q / E", action: "L / R" },
    { keys: "Enter", action: "Start" },
    { keys: "V", action: "Select" },
  ],
  gb: [
    { keys: "方向键", action: "十字键" },
    { keys: "Z", action: "A" },
    { keys: "X", action: "B" },
    { keys: "Enter", action: "Start" },
    { keys: "V", action: "Select" },
  ],
  gba: [
    { keys: "方向键", action: "十字键" },
    { keys: "Z", action: "A" },
    { keys: "X", action: "B" },
    { keys: "Q / E", action: "L / R" },
    { keys: "Enter", action: "Start" },
    { keys: "V", action: "Select" },
  ],
  md: [
    { keys: "方向键", action: "十字键" },
    { keys: "S", action: "A" },
    { keys: "X", action: "B" },
    { keys: "Z", action: "C" },
    { keys: "Q / A / E", action: "X / Y / Z" },
    { keys: "Enter", action: "Start" },
    { keys: "V", action: "Mode" },
  ],
  arcade: [
    { keys: "方向键", action: "摇杆" },
    { keys: "Z / X", action: "按钮 1 / 2" },
    { keys: "A / S", action: "按钮 3 / 4" },
    { keys: "Q / E", action: "L / R 肩键" },
    { keys: "Enter", action: "Start" },
    { keys: "V", action: "Select / 投币" },
  ],
};

export const APP_SHORTCUTS: KeyBinding[] = [
  { keys: "Ctrl / ⌘ + P", action: "暂停 / 继续" },
  { keys: "Ctrl / ⌘ + F", action: "快进开关" },
  { keys: "Ctrl / ⌘ + S", action: "导出 .state 存档" },
  { keys: "Ctrl / ⌘ + O", action: "导入 .state 存档" },
  { keys: "Ctrl / ⌘ + Shift + S", action: "截图" },
  { keys: "Ctrl / ⌘ + ↑ / ↓", action: "音量 ±5%" },
  { keys: "Esc", action: "退出模拟器（全屏时先退出全屏）" },
];
