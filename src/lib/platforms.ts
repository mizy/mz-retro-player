export type PlatformId = "nes" | "snes" | "gb" | "gba" | "md" | "arcade";

export interface PlatformInfo {
  id: PlatformId;
  /** 平台全名，用于详情与读屏 */
  label: string;
  /** 卡带角标短名 */
  short: string;
  /** 卡面大字（像素风） */
  mark: string;
  /** EmulatorJS EJS_core */
  core: string;
  extensions: string[];
  note: string;
  colors: {
    from: string;
    to: string;
    ink: string;
  };
}

export const PLATFORM_ORDER: PlatformId[] = ["nes", "snes", "gb", "gba", "md", "arcade"];

export const PLATFORMS: Record<PlatformId, PlatformInfo> = {
  nes: {
    id: "nes",
    label: "Nintendo Entertainment System",
    short: "NES",
    mark: "NES",
    core: "nes",
    extensions: ["nes"],
    note: "FCEUmm",
    colors: { from: "#ff5c5c", to: "#7a1717", ink: "#fff3e8" },
  },
  snes: {
    id: "snes",
    label: "Super Nintendo",
    short: "SNES",
    mark: "SFC",
    core: "snes",
    extensions: ["snes", "smc", "sfc", "fig", "swc"],
    note: "Snes9x",
    colors: { from: "#8f7bff", to: "#31206d", ink: "#f4f0ff" },
  },
  gb: {
    id: "gb",
    label: "Game Boy / Game Boy Color",
    short: "GB",
    mark: "GB",
    core: "gb",
    extensions: ["gb", "gbc"],
    note: "Gambatte",
    colors: { from: "#b8d96b", to: "#35511e", ink: "#f7ffe8" },
  },
  gba: {
    id: "gba",
    label: "Game Boy Advance",
    short: "GBA",
    mark: "GBA",
    core: "gba",
    extensions: ["gba"],
    note: "mGBA",
    colors: { from: "#6c8cff", to: "#1f2b6e", ink: "#eef2ff" },
  },
  md: {
    id: "md",
    label: "Mega Drive / Genesis",
    short: "MD",
    mark: "MD",
    core: "segaMD",
    extensions: ["md", "gen", "smd", "bin"],
    note: "Genesis Plus GX",
    colors: { from: "#4fd1c5", to: "#0d4f4a", ink: "#eafffb" },
  },
  arcade: {
    id: "arcade",
    label: "Arcade · FBNeo",
    short: "ARC",
    mark: "ARC",
    core: "arcade",
    extensions: ["zip"],
    note: "FBNeo",
    colors: { from: "#ff7ac8", to: "#5e1746", ink: "#fff0fa" },
  },
};

const EXTENSION_TO_PLATFORM = new Map<string, PlatformInfo>();
for (const platform of Object.values(PLATFORMS)) {
  for (const extension of platform.extensions) {
    EXTENSION_TO_PLATFORM.set(extension, platform);
  }
}

export function extensionOf(fileName: string): string {
  const match = /\.([^./\\]+)$/.exec(fileName);
  return match ? match[1].toLowerCase() : "";
}

export function detectPlatform(fileName: string): PlatformInfo | null {
  return EXTENSION_TO_PLATFORM.get(extensionOf(fileName)) ?? null;
}

export function getPlatform(id: PlatformId): PlatformInfo {
  return PLATFORMS[id];
}

export const ACCEPTED_EXTENSIONS = [...EXTENSION_TO_PLATFORM.keys()];

const REGION_TAG =
  /\((?:usa|europe|japan|world|asia|korea|china|taiwan|brazil|australia|canada|france|germany|spain|italy|netherlands|sweden|russia|rev(?:ision)?[^)]*|v\d[^)]*|beta|proto(?:type)?|demo|sample|unl(?:icensed)?|en|ja|zh|fr|de|es|it|pt|nl|sv|ko)[^)]*\)/gi;

/** 文件名 -> 标题：去掉扩展名、常见 region / revision / dump 标记。 */
export function cleanTitle(fileName: string): string {
  const withoutExtension = fileName.replace(/\.[^./\\]+$/, "");
  const cleaned = withoutExtension
    .replace(/[_]+/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(REGION_TAG, " ")
    .replace(/[.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || withoutExtension || fileName;
}
