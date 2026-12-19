import { PLATFORM_ORDER, PLATFORMS, type PlatformId } from "./platforms";

/** 商业游戏销量榜条目：只有公开目录信息，不含 ROM / 下载地址 / 官方封面。 */
export interface ClassicEntry {
  id: string;
  title: string;
  year: number;
  /** 公开销量或营收估算（展示用字符串）。 */
  sales: string;
  rank: number;
  platform: PlatformId;
  metricLabel: string;
}

export interface ClassicPlatformCatalog {
  platform: PlatformId;
  heading: string;
  methodology: string;
  metricLabel: string;
  entries: ClassicEntry[];
}

export interface ClassicsCatalog {
  schemaVersion: number;
  notice: string;
  platforms: ClassicPlatformCatalog[];
  entries: ClassicEntry[];
}

const BASE_URL = import.meta.env.BASE_URL;
const CLASSICS_URL = `${BASE_URL}roms/classics.json`;

let catalogPromise: Promise<ClassicsCatalog> | null = null;

function normalizePlatformCatalog(
  platform: PlatformId,
  value: unknown,
): ClassicPlatformCatalog | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.entries)) return null;

  const metricLabel =
    typeof record.metricLabel === "string" && record.metricLabel.trim()
      ? record.metricLabel.trim()
      : "销量（估算）";
  const entries: ClassicEntry[] = [];
  const seen = new Set<string>();

  for (const row of record.entries) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const item = row as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const sales = typeof item.sales === "string" ? item.sales.trim() : "";
    const year = Number(item.year);
    const rank = Number(item.rank);
    if (
      !id ||
      !title ||
      !sales ||
      !Number.isInteger(year) ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      seen.has(id)
    ) {
      console.warn("[classics] skipped invalid entry", platform, row);
      continue;
    }
    seen.add(id);
    entries.push({ id, title, year, sales, rank, platform, metricLabel });
  }

  if (entries.length === 0) return null;
  entries.sort((a, b) => a.rank - b.rank);
  return {
    platform,
    heading:
      typeof record.heading === "string" && record.heading.trim()
        ? record.heading.trim()
        : PLATFORMS[platform].label,
    methodology:
      typeof record.methodology === "string" && record.methodology.trim()
        ? record.methodology.trim()
        : "",
    metricLabel,
    entries,
  };
}

async function fetchClassicsCatalog(): Promise<ClassicsCatalog> {
  const response = await fetch(CLASSICS_URL, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`销量经典目录加载失败（${response.status}）`);
  }
  const data = (await response.json()) as Record<string, unknown>;
  const rawPlatforms = data.platforms;
  if (!rawPlatforms || typeof rawPlatforms !== "object" || Array.isArray(rawPlatforms)) {
    throw new Error("销量经典目录格式不正确");
  }

  const platforms: ClassicPlatformCatalog[] = [];
  for (const platform of PLATFORM_ORDER) {
    const normalized = normalizePlatformCatalog(
      platform,
      (rawPlatforms as Record<string, unknown>)[platform],
    );
    if (normalized) platforms.push(normalized);
  }
  const entries = platforms.flatMap((section) => section.entries);
  if (entries.length === 0) throw new Error("销量经典目录中没有可用条目");

  return {
    schemaVersion: typeof data.schemaVersion === "number" ? data.schemaVersion : 1,
    notice: typeof data.notice === "string" ? data.notice : "",
    platforms,
    entries,
  };
}

/** 懒加载 `public/roms/classics.json`；失败后允许下次重试。 */
export function loadClassics(): Promise<ClassicsCatalog> {
  if (!catalogPromise) {
    catalogPromise = fetchClassicsCatalog().catch((error) => {
      catalogPromise = null;
      throw error;
    });
  }
  return catalogPromise;
}

/** 将销量经典映射到已导入卡带的稳定键。 */
export function classicRomTitle(entry: ClassicEntry): string {
  return entry.title;
}
