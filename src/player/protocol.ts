import type { PlatformId } from "../lib/platforms";

/** 虚拟手柄控制位（与 EmulatorJS 默认键盘映射一致，见 `keymap.ts`）。 */
export type PadControl =
  | "up"
  | "down"
  | "left"
  | "right"
  | "a"
  | "b"
  | "x"
  | "y"
  | "l"
  | "r"
  | "start"
  | "select";

export interface PlayerInputPayload {
  control: PadControl;
  pressed: boolean;
}

export type PlayerAction =
  | "toggle-pause"
  | "toggle-fast-forward"
  | "set-volume"
  | "screenshot"
  | "export-state"
  | "import-state"
  | "flush-sram"
  | "input"
  | "exit";

export interface PlayerCommand {
  type: "command";
  id: string;
  action: PlayerAction;
  payload?: unknown;
}

export interface PlayerResponse {
  type: "response";
  id: string;
  ok: boolean;
  data?: unknown;
  error?: string;
}

export type PlayerStatus = "booting" | "ready" | "started" | "error" | "exited";

export interface PlayerStatusEvent {
  type: "status";
  status: PlayerStatus;
  message?: string;
}

export interface PlayerHotkeyEvent {
  type: "hotkey";
  action: "save-state" | "load-state" | "screenshot";
}

export type PlayerProgressPhase = "download" | "verify" | "cache" | "done" | "emulator";

export interface PlayerProgressEvent {
  type: "progress";
  phase: PlayerProgressPhase;
  loaded?: number;
  total?: number | null;
  percent?: number | null;
  fromCache?: boolean;
  message?: string;
}

export type PlayerChildMessage =
  | PlayerResponse
  | PlayerStatusEvent
  | PlayerHotkeyEvent
  | PlayerProgressEvent;

export interface PlayerSessionContext {
  platform: PlatformId;
  title: string;
}
