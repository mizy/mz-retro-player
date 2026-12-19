interface EjsGameManager {
  getState(): Uint8Array;
  loadState(state: Uint8Array): void;
  saveSaveFiles(): void;
  loadSaveFiles(): void;
  toggleFastForward(enabled: number): void;
  setFastForwardRatio(ratio: number): void;
  simulateInput(player: number, index: number, value: number): void;
  FS: {
    syncfs(populate: boolean, callback: (error?: unknown) => void): void;
    writeFile?(path: string, data: Uint8Array): void;
  };
}

interface EjsEmulator {
  paused: boolean;
  started: boolean;
  failedToStart: boolean;
  isFastForward: boolean;
  volume: number;
  muted: boolean;
  gameManager: EjsGameManager;
  canvas: HTMLCanvasElement;
  on(
    event: "ready" | "start" | "exit" | "saveState" | "loadState" | string,
    callback: (data?: unknown) => void,
  ): void;
  callEvent(event: string, data?: unknown): number;
  pause(dontUpdate?: boolean): void;
  play(dontUpdate?: boolean): void;
  setVolume(volume: number): void;
  screenshot(
    callback: (blob: Blob, format: string) => void,
    source?: string,
    format?: string,
    upscale?: number,
  ): void;
  textElem?: HTMLElement;
  /** EmulatorJS 的键位表：controls[player][retroPadIndex].value 为 keyCode。 */
  controls?: Record<string, Record<string, { value?: unknown; value2?: unknown }>>;
}

interface Window {
  EJS_player?: string;
  EJS_core?: string;
  EJS_gameUrl?: string | Blob | File;
  EJS_gameName?: string;
  EJS_pathtodata?: string;
  EJS_startOnLoaded?: boolean;
  EJS_fullscreenOnLoaded?: boolean;
  EJS_language?: string;
  EJS_volume?: number;
  EJS_color?: string;
  EJS_backgroundColor?: string;
  EJS_threads?: boolean;
  EJS_Buttons?: Record<string, boolean | object>;
  EJS_emulator?: EjsEmulator;
  EJS_ready?: () => void;
  EJS_onGameStart?: () => void;
  EJS_onSaveState?: (data: unknown) => void;
  EJS_onLoadState?: (data: unknown) => void;
}
