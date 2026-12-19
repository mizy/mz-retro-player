import type { ClassicEntry } from "../lib/classics";
import { PLATFORMS } from "../lib/platforms";

const SVG_NS = "http://www.w3.org/2000/svg";

/** 每款封面一个稳定种子：同一标题每次渲染形状/色相一致，不同条目有辨识度。 */
function seedOf(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

function monogramOf(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * 平台专属的程序化几何纹样。
 * 纯 SVG 几何图形，不使用任何官方封面 / 截图 / 版权素材。
 */
function buildPattern(entry: ClassicEntry, seed: number): SVGSVGElement {
  const svg = svgEl("svg", {
    viewBox: "0 0 320 200",
    preserveAspectRatio: "xMidYMid slice",
    class: "classic-cover__svg",
    "aria-hidden": "true",
    focusable: "false",
  });
  const variant = (entry.rank + (seed % 3)) % 3;
  const shift = 24 + (seed % 60);
  const flip = seed % 2 === 1;

  const accent = svgEl("g", {
    class: "classic-cover__shapes",
    opacity: 0.5,
    transform: flip ? "translate(320 0) scale(-1 1)" : "translate(0 0)",
  });

  if (entry.platform === "nes") {
    // 8-bit 阶梯方块 + 像素网格
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        if ((row + col + variant) % 2 === 0) {
          accent.appendChild(
            svgEl("rect", {
              x: 186 + col * 26 + (flip ? 0 : 0),
              y: 18 + row * 26,
              width: 18,
              height: 18,
              rx: 2,
              fill: "currentColor",
              opacity: 0.25 + ((row * 5 + col + variant) % 4) * 0.16,
            }),
          );
        }
      }
    }
    accent.appendChild(
      svgEl("path", {
        d: `M0 ${150 - shift * 0.4} H${70 + shift} V${130 - shift * 0.2} H${120 + shift} V118 H320 V200 H0 Z`,
        fill: "currentColor",
        opacity: 0.22,
      }),
    );
  } else if (entry.platform === "snes") {
    // 菱形叠层 + 对角波带
    for (let index = 0; index < 4; index += 1) {
      const size = 36 + index * 26 + variant * 8;
      accent.appendChild(
        svgEl("rect", {
          x: 226 - size / 2 + (index % 2 ? 18 : -12),
          y: 74 - size / 2,
          width: size,
          height: size,
          rx: 6,
          fill: "none",
          stroke: "currentColor",
          "stroke-width": 3,
          opacity: 0.5 - index * 0.09,
          transform: `rotate(45 226 74)`,
        }),
      );
    }
    accent.appendChild(
      svgEl("path", {
        d: `M0 ${108 + variant * 8} C 80 ${64 - shift * 0.2}, 150 ${150 - shift * 0.3}, 320 ${72 + variant * 10} L320 200 L0 200 Z`,
        fill: "currentColor",
        opacity: 0.18,
      }),
    );
  } else if (entry.platform === "gb") {
    // 点阵屏
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 9; col += 1) {
        const on = (row * 3 + col + variant) % 4 !== 0;
        accent.appendChild(
          svgEl("circle", {
            cx: 134 + col * 20,
            cy: 22 + row * 20,
            r: on ? 4.2 : 1.8,
            fill: "currentColor",
            opacity: on ? 0.4 : 0.28,
          }),
        );
      }
    }
    accent.appendChild(
      svgEl("rect", {
        x: 148,
        y: 102,
        width: 128,
        height: 74,
        rx: 12,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 3,
        opacity: 0.32,
      }),
    );
  } else if (entry.platform === "gba") {
    // 横向速度线条 + 圆角胶囊
    for (let index = 0; index < 5; index += 1) {
      accent.appendChild(
        svgEl("rect", {
          x: 120 + (index % 2) * 36,
          y: 14 + index * 26,
          width: 170 - index * 18 + variant * 8,
          height: 10,
          rx: 5,
          fill: "currentColor",
          opacity: 0.17 + index * 0.05,
        }),
      );
    }
    accent.appendChild(
      svgEl("circle", {
        cx: 222 + variant * 18,
        cy: 146,
        r: 58,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 4,
        opacity: 0.36,
      }),
    );
  } else if (entry.platform === "md") {
    // 高速斜切条纹 + 六边形
    for (let index = 0; index < 4; index += 1) {
      accent.appendChild(
        svgEl("path", {
          d: `M${126 + index * 42} 0 L${98 + index * 42} 200`,
          stroke: "currentColor",
          "stroke-width": 12,
          opacity: 0.14 + index * 0.05,
        }),
      );
    }
    const cx = 232;
    const cy = 86 + (variant - 1) * 13;
    const points = Array.from({ length: 6 }, (_, index) => {
      const angle = (Math.PI / 3) * index - Math.PI / 6;
      return `${(cx + Math.cos(angle) * 44).toFixed(1)},${(cy + Math.sin(angle) * 44).toFixed(1)}`;
    }).join(" ");
    accent.appendChild(
      svgEl("polygon", {
        points,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 4,
        opacity: 0.4,
      }),
    );
  } else {
    // Arcade：霓虹透视网格 + 星芒
    for (let index = 0; index < 5; index += 1) {
      const y = 96 + index * 24;
      accent.appendChild(
        svgEl("line", {
          x1: 0,
          y1: y,
          x2: 320,
          y2: y,
          stroke: "currentColor",
          "stroke-width": 2,
          opacity: 0.28,
        }),
      );
    }
    for (let index = 0; index < 6; index += 1) {
      const x = 118 + index * 36;
      accent.appendChild(
        svgEl("line", {
          x1: 160,
          y1: 150,
          x2: (x - 160) * 2.2 + 160,
          y2: 200,
          stroke: "currentColor",
          "stroke-width": 2,
          opacity: 0.22,
        }),
      );
    }
    for (let index = 0; index < 8; index += 1) {
      const angle = (Math.PI / 4) * index;
      accent.appendChild(
        svgEl("line", {
          x1: 244,
          y1: 72,
          x2: 244 + Math.cos(angle) * (34 + variant * 10),
          y2: 72 + Math.sin(angle) * (34 + variant * 10),
          stroke: "currentColor",
          "stroke-width": 4,
          "stroke-linecap": "round",
          opacity: 0.34,
        }),
      );
    }
  }

  svg.appendChild(accent);
  return svg;
}

/** 生成每款销量经典的程序化封面卡（CSS + SVG，无官方图片）。 */
export function buildClassicCover(entry: ClassicEntry): HTMLElement {
  const info = PLATFORMS[entry.platform];
  const seed = seedOf(entry.id);
  const hue = (seed % 360 + 360) % 360;

  const cover = document.createElement("span");
  cover.className = `classic-cover classic-cover--${entry.platform}`;
  cover.dataset.coverId = entry.id;
  cover.dataset.pattern = String(seed % 3);
  cover.style.setProperty("--card-a", info.colors.from);
  cover.style.setProperty("--card-b", info.colors.to);
  cover.style.setProperty("--card-ink", info.colors.ink);
  cover.style.setProperty("--cover-hue", String(hue));

  cover.appendChild(buildPattern(entry, seed));

  const scan = document.createElement("span");
  scan.className = "classic-cover__scanlines";
  scan.setAttribute("aria-hidden", "true");
  cover.appendChild(scan);

  const top = document.createElement("span");
  top.className = "classic-cover__top";
  const platformMark = document.createElement("span");
  platformMark.className = "classic-cover__platform";
  platformMark.textContent = info.short;
  const rank = document.createElement("span");
  rank.className = "classic-cover__rank";
  rank.textContent = `No.${entry.rank}`;
  top.append(platformMark, rank);

  const monogram = document.createElement("span");
  monogram.className = "classic-cover__monogram";
  monogram.setAttribute("aria-hidden", "true");
  monogram.textContent = monogramOf(entry.title);

  const body = document.createElement("span");
  body.className = "classic-cover__body";
  const year = document.createElement("span");
  year.className = "classic-cover__year";
  year.textContent = String(entry.year);
  const title = document.createElement("span");
  title.className = "classic-cover__title";
  title.textContent = entry.title;
  const sales = document.createElement("span");
  sales.className = "classic-cover__sales";
  sales.textContent = `${entry.metricLabel} · ${entry.sales}`;
  body.append(year, title, sales);

  cover.append(top, monogram, body);
  return cover;
}
