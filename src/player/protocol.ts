import type { PlatformId } from "../lib/platforms";

export type PlayerAction =
  | "toggle-pause"
  | "toggle-fast-forward"
  | "set-volume"
  | "screenshot"
  | "export-state"
  | "import-state"
  | "flush-sram"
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

export type PlayerChildMessage = PlayerResponse | PlayerStatusEvent | PlayerHotkeyEvent;

export interface PlayerSessionContext {
  platform: PlatformId;
  title: string;
}
