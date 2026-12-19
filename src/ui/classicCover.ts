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
    opacity: 0.3,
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
  svg.appendChild(buildScene(entry, seed));
  return svg;
}

/**
 * 按标题关键词生成一幅通用像素小场景（纯几何图形，不是官方封面）。
 * 让每张封面一眼有「画面」，而不是只有渐变色块。
 */
function buildScene(entry: ClassicEntry, seed: number): SVGGElement {
  const g = svgEl("g", {
    class: "classic-cover__scene",
    opacity: 0.92,
    transform: seed % 2 === 1 ? "translate(320 0) scale(-1 1)" : "translate(0 0)",
  });
  const t = entry.title.toLowerCase();
  const rnd = (index: number, mod: number) => (Math.imul(seed + index * 7919, 2654435761) >>> 0) % mod;
  const rect = (x: number, y: number, w: number, h: number, op = 1) => {
    g.appendChild(
      svgEl("rect", { x, y, width: w, height: h, fill: "currentColor", opacity: op }),
    );
  };
  const stars = (count: number) => {
    for (let i = 0; i < count; i += 1) {
      const size = rnd(i, 4) === 0 ? 4 : 2;
      rect(8 + rnd(i, 74) * 4, 8 + rnd(i + 40, 32) * 4, size, size, 0.5 + (i % 3) * 0.18);
    }
  };
  const ground = () => {
    rect(0, 150, 320, 50, 0.34);
    for (let i = 0; i < 14; i += 1) {
      rect(i * 24 + rnd(i, 8) * 2, 146 - (i % 2) * 6, 20, 8, 0.3);
    }
  };

  if (/pac[- ]?man/i.test(t)) {
    // 迷宫 + 豆子 + 吃豆人
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        if ((row + col) % 3 !== 1) rect(14 + col * 24, 20 + row * 26, 14, 4, 0.36);
      }
    }
    for (let col = 0; col < 9; col += 1) rect(26 + col * 26, 116, 5, 5, 0.6);
    g.appendChild(svgEl("circle", { cx: 168, cy: 118, r: 24, fill: "currentColor", opacity: 0.9 }));
    g.appendChild(
      svgEl("path", { d: "M168 118 L212 100 L212 136 Z", fill: "var(--card-b)" }),
    );
    for (let i = 0; i < 3; i += 1) {
      const ghost = svgEl("g", { opacity: 0.75 });
      ghost.appendChild(svgEl("rect", { x: 216 + i * 30, y: 104, width: 22, height: 24, rx: 10, fill: "currentColor" }));
      ghost.appendChild(svgEl("rect", { x: 221 + i * 30, y: 112, width: 5, height: 5, fill: "var(--card-b)" }));
      ghost.appendChild(svgEl("rect", { x: 229 + i * 30, y: 112, width: 5, height: 5, fill: "var(--card-b)" }));
      g.appendChild(ghost);
    }
  } else if (/frogger/i.test(t)) {
    // 马路条带 + 小青蛙
    rect(0, 26, 320, 132, 0.22);
    for (let row = 0; row < 4; row += 1) {
      rect(0, 36 + row * 32, 320, 18, 0.3);
      for (let col = 0; col < 4; col += 1) rect(20 + col * 84, 44 + row * 32, 40, 4, 0.55);
    }
    rect(148, 116, 30, 20, 0.95);
    rect(140, 110, 10, 10, 0.95);
    rect(174, 110, 10, 10, 0.95);
    rect(150, 108, 6, 6, 0.95);
    rect(170, 108, 6, 6, 0.95);
  } else if (/duck hunt/i.test(t)) {
    // 飞鸭 + 准星
    for (let i = 0; i < 3; i += 1) {
      const x = 54 + i * 66;
      const y = 36 + i * 22;
      rect(x, y, 30, 14, 0.85);
      rect(x + 30, y + 4, 12, 6, 0.85);
      rect(x - 10, y - 8, 18, 8, 0.7);
      rect(x + 22, y - 8, 18, 8, 0.7);
      rect(x + 6, y + 16, 6, 10, 0.85);
      rect(x + 20, y + 16, 6, 10, 0.85);
    }
    g.appendChild(svgEl("circle", { cx: 232, cy: 104, r: 30, fill: "none", stroke: "currentColor", "stroke-width": 5, opacity: 0.85 }));
    rect(228, 60, 8, 24, 0.85);
    rect(228, 124, 8, 24, 0.85);
    rect(188, 100, 24, 8, 0.85);
    rect(252, 100, 24, 8, 0.85);
  } else if (/donkey kong/i.test(t)) {
    // 钢梁 + 木桶
    for (let i = 0; i < 4; i += 1) rect(16 + i * 26, 34 + i * 30, 256, 8, 0.5);
    for (let i = 0; i < 5; i += 1) {
      const x = 42 + i * 54;
      g.appendChild(svgEl("circle", { cx: x, cy: 66 + (i % 2) * 30, r: 13, fill: "none", stroke: "currentColor", "stroke-width": 5, opacity: 0.8 }));
    }
    rect(264, 44, 20, 24, 0.9);
    rect(258, 38, 32, 10, 0.9);
  } else if (/kart|excitebike|out run/i.test(t)) {
    // 赛道 + 小车
    rect(120, 14, 80, 92, 0.2);
    g.appendChild(svgEl("path", { d: "M0 150 L122 46 L198 46 L320 150 Z", fill: "currentColor", opacity: 0.22 }));
    for (let i = 0; i < 5; i += 1) {
      const y = 58 + i * 18;
      const half = 8 + i * 7;
      rect(160 - half / 2, y, half, 8, 0.7);
    }
    g.appendChild(svgEl("circle", { cx: 236, cy: 44, r: 26, fill: "currentColor", opacity: 0.45 }));
    rect(214, 116, 64, 20, 0.95);
    rect(228, 104, 34, 14, 0.95);
    rect(218, 136, 16, 12, 0.95);
    rect(256, 136, 16, 12, 0.95);
  } else if (/street fighter|mortal kombat|turtles|streets of rage/i.test(t)) {
    // 对峙剪影 + 撞击星芒
    rect(36, 140, 248, 10, 0.5);
    for (const side of [0, 1]) {
      const bx = side === 0 ? 66 : 208;
      const lean = side === 0 ? 10 : -10;
      rect(bx + lean, 54, 44, 20, 0.92);
      rect(bx, 74, 52, 42, 0.92);
      rect(bx + 10, 116, 14, 30, 0.92);
      rect(bx + 30, 116, 14, 30, 0.92);
      rect(side === 0 ? bx + 44 : bx - 26, 78, 30, 12, 0.92);
      rect(side === 0 ? bx + 42 : bx - 22, 60, 12, 12, 0.92);
    }
    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI / 4) * i;
      g.appendChild(
        svgEl("line", {
          x1: 160 + Math.cos(angle) * 14,
          y1: 92 + Math.sin(angle) * 14,
          x2: 160 + Math.cos(angle) * 34,
          y2: 92 + Math.sin(angle) * 34,
          stroke: "currentColor",
          "stroke-width": 7,
          "stroke-linecap": "round",
          opacity: 0.85,
        }),
      );
    }
  } else if (/tetris|dr\. mario/i.test(t)) {
    // 下落方块
    const shapes: Array<Array<[number, number]>> = [
      [[0, 0], [1, 0], [2, 0], [3, 0]],
      [[0, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 0], [1, 1], [2, 1]],
    ];
    shapes.forEach((shape, index) => {
      const ox = 34 + index * 62;
      const oy = 26 + (index % 2) * 30;
      shape.forEach(([x, y]) => rect(ox + x * 18, oy + y * 18, 15, 15, 0.85));
    });
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        if ((col + row * 2) % 3 !== 1) rect(64 + col * 20, 104 + row * 18, 16, 14, 0.7);
      }
    }
  } else if (/nba/i.test(t)) {
    // 篮球 + 篮筐
    g.appendChild(svgEl("circle", { cx: 108, cy: 92, r: 38, fill: "currentColor", opacity: 0.9 }));
    g.appendChild(svgEl("path", { d: "M70 92 H146 M108 54 V130", stroke: "var(--card-b)", "stroke-width": 4, opacity: 0.6 }));
    g.appendChild(svgEl("path", { d: "M86 62 C 100 84, 100 100, 86 122 M130 62 C 116 84, 116 100, 130 122", stroke: "var(--card-b)", "stroke-width": 4, fill: "none", opacity: 0.6 }));
    rect(236, 44, 6, 70, 0.85);
    rect(206, 44, 70, 6, 0.85);
    rect(212, 72, 58, 8, 0.85);
    rect(210, 90, 8, 30, 0.5);
    rect(224, 94, 8, 26, 0.35);
    rect(238, 98, 8, 22, 0.35);
    rect(252, 94, 8, 26, 0.35);
  } else if (/zelda|final fantasy|pokemon/i.test(t)) {
    // 城堡 + 小勇者 + 心
    rect(204, 72, 84, 78, 0.42);
    for (let i = 0; i < 4; i += 1) rect(204 + i * 24, 58, 16, 16, 0.42);
    rect(232, 104, 16, 46, 0.22);
    rect(54, 126, 18, 24, 0.92);
    rect(48, 112, 30, 16, 0.92);
    rect(56, 104, 14, 10, 0.92);
    rect(74, 116, 22, 6, 0.92);
    rect(40, 70, 8, 24, 0.8);
    rect(52, 74, 8, 24, 0.8);
    rect(34, 84, 8, 24, 0.8);
    rect(44, 92, 8, 18, 0.8);
    rect(150, 42, 6, 6, 0.85);
    rect(166, 42, 6, 6, 0.85);
    rect(146, 50, 28, 8, 0.85);
    rect(154, 58, 6, 6, 0.85);
    rect(160, 64, 6, 6, 0.85);
  } else if (/space|galaga|asteroid|defender|metroid/i.test(t)) {
    // 星空 + 行星 + 飞船
    stars(46);
    g.appendChild(svgEl("circle", { cx: 250, cy: 54, r: 34, fill: "currentColor", opacity: 0.42 }));
    g.appendChild(svgEl("ellipse", { cx: 250, cy: 54, rx: 54, ry: 12, fill: "none", stroke: "currentColor", "stroke-width": 5, opacity: 0.45 }));
    rect(70, 84, 56, 16, 0.95);
    rect(88, 70, 22, 16, 0.95);
    rect(64, 100, 12, 16, 0.95);
    rect(122, 100, 12, 16, 0.95);
    rect(98, 100, 8, 16, 0.6);
    rect(132, 90, 36, 4, 0.6);
    rect(24, 50, 10, 10, 0.7);
    rect(40, 112, 8, 8, 0.55);
  } else {
    // 平台跳跃：山丘、砖块、金币、小英雄
    ground();
    rect(0, 118, 70, 32, 0.32);
    rect(34, 110, 46, 12, 0.32);
    rect(96, 118, 56, 32, 0.24);
    for (let i = 0; i < 3; i += 1) rect(146 + i * 38, 76, 34, 16, 0.6);
    for (let i = 0; i < 4; i += 1) {
      g.appendChild(svgEl("circle", { cx: 144 + i * 38, cy: 58, r: 8, fill: "currentColor", opacity: 0.75 }));
    }
    rect(250, 96, 24, 54, 0.55);
    rect(244, 88, 36, 12, 0.55);
    rect(74, 102, 22, 18, 0.95);
    rect(80, 90, 12, 12, 0.95);
    rect(70, 120, 8, 16, 0.95);
    rect(92, 120, 8, 16, 0.95);
    g.appendChild(svgEl("circle", { cx: 110, cy: 58, r: 16, fill: "currentColor", opacity: 0.3 }));
  }
  return g;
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
