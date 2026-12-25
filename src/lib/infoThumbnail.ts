import { getVisualPreset } from "../config/brandVisualPresets";
import type { BrandId } from "../config/brands";
import { wrapKoreanText, withAlpha, type Ctx, type FontOf, type Rect } from "./canvasText";
import { drawPattern } from "./presetThumbnail";
import type { InfoThumbnail, Thumbnail } from "./thumbnail";
import { DEFAULT_ADJUST, THUMBNAIL_SIZE, drawPhoto, type PhotoAdjust, type PhotoSource } from "./thumbnailCanvas";

/** 정보성 글 전용 썸네일 (1080×1080). 현장 글 썸네일은 thumbnailCanvas와 presetThumbnail을 그대로 쓴다. */

const S = THUMBNAIL_SIZE;

export type Target = "main" | "left" | "right";
export type Backgrounds = Partial<Record<Target, PhotoSource | null>>;

const SPLIT_TOP = 706;
export const TARGET_RECTS: Record<Target, Rect> = {
  main: { x: 0, y: 0, w: S, h: S },
  left: { x: 0, y: 0, w: S / 2, h: S },
  right: { x: S / 2, y: 0, w: S / 2, h: S },
};
/** 하단 분리형은 상자에 가리지 않는 위 칸에만 사진을 놓는다. */
export const SPLIT_RECT: Rect = { x: 0, y: 0, w: S, h: SPLIT_TOP };

export const backgroundRect = (info: InfoThumbnail, target: Target): Rect =>
  info.layout === "split" ? SPLIT_RECT : TARGET_RECTS[target];

type SplitStyle = { box: string; badge: string; bar: string; ink: string; name: string; radius: number };

/** 같은 하단 분리형이라도 업체끼리 겹쳐 보이지 않게 상자, 배지, 세로줄을 나눈다. */
const SPLIT_STYLES: Record<BrandId, SplitStyle> = {
  danil: { box: "#FAF7F2", badge: "#2F5D50", bar: "#D98254", ink: "#1F2D27", name: "#2F5D50", radius: 29 },
  chaeum: { box: "#FFFFFF", badge: "#0F6F73", bar: "#F08A24", ink: "#2B2F33", name: "#0F6F73", radius: 16 },
  kevin: { box: "#E6ECE3", badge: "#6B4A32", bar: "#2F6B4F", ink: "#2A211B", name: "#6B4A32", radius: 8 },
  doorlockhero: { box: "#0F2244", badge: "#2B63E6", bar: "#5CC8FF", ink: "#FFFFFF", name: "#A9D8FF", radius: 3 },
};

type OverlayStyle = {
  align: "left" | "center";
  /** 배지와 제목 묶음을 놓는 자리 */
  place: "top" | "middle" | "bottom";
  title: string;
  accent: string;
  outline: string;
  badge: { shape: "pill" | "round" | "bar" | "tag"; fill: string; text: string; edge: string };
  /** 사진 위에 옅게 까는 색과 가장 진한 곳의 불투명도 */
  scrim: string;
  scrimAlpha: number;
};

const OVERLAY_STYLES: Record<BrandId, OverlayStyle> = {
  danil: {
    align: "center", place: "middle", title: "#FFFFFF", accent: "#FFD83D", outline: "#16202E",
    badge: { shape: "pill", fill: "#22334A", text: "#FFFFFF", edge: "#FFFFFF" }, scrim: "#16202E", scrimAlpha: 0.34,
  },
  chaeum: {
    align: "left", place: "top", title: "#2B2F33", accent: "#D9560B", outline: "#FFFFFF",
    badge: { shape: "round", fill: "#FFF6E6", text: "#2B2F33", edge: "#F08A24" }, scrim: "#FFFAF0", scrimAlpha: 0.88,
  },
  kevin: {
    align: "left", place: "bottom", title: "#FFF8E8", accent: "#FFC45C", outline: "#33261C",
    badge: { shape: "bar", fill: "#2F5D43", text: "#FFF8E8", edge: "#C98F4E" }, scrim: "#2A1F17", scrimAlpha: 0.72,
  },
  doorlockhero: {
    align: "left", place: "middle", title: "#FFFFFF", accent: "#74D0FF", outline: "#0A1A3A",
    badge: { shape: "tag", fill: "#1F50DB", text: "#FFFFFF", edge: "#5CC8FF" }, scrim: "#0A1A3A", scrimAlpha: 0.74,
  },
};

type FittedTitle = { lines: string[]; size: number; lineHeight: number };

/**
 * 나눈 두 줄을 지키면서 크기를 줄이고, soft보다 작아져야 하면 줄을 더 나눈다.
 * 아주 길게 고쳐도 상자 밖으로 나가지 않는다.
 */
export function fitTitle(
  ctx: Ctx,
  given: string[],
  font: FontOf,
  { w, h, size, soft, leading }: { w: number; h: number; size: number; soft: number; leading: number }
): FittedTitle {
  const at = (current: number, lines: string[]): FittedTitle => ({ lines, size: current, lineHeight: current * leading });
  for (let current = size; current >= soft; current -= 1) {
    ctx.font = font(current);
    if (given.length * current * leading <= h && given.every((l) => ctx.measureText(l).width <= w)) return at(current, given);
  }
  for (let current = soft; ; current -= 1) {
    ctx.font = font(current);
    const lines = given.flatMap((l) => wrapKoreanText(ctx, l, w));
    if (lines.length * current * leading <= h || current <= 16) return at(current, lines);
  }
}

/** 제목 글자마다 강조할지 표시한다. 줄이 바뀌거나 띄어쓰기가 달라도 이어서 찾는다. */
export function emphasisMarks(lines: string[], emphasis: string): boolean[][] {
  const marks = lines.map((l) => Array.from(l).map(() => false));
  const spots = lines.flatMap((l, line) => Array.from(l).flatMap((char, at) => (/\s/.test(char) ? [] : [{ char, line, at }])));
  const wanted = Array.from(emphasis.replace(/\s/g, ""));
  if (!wanted.length) return marks;
  const start = spots.findIndex((_, i) => wanted.every((c, n) => spots[i + n]?.char === c));
  if (start >= 0) for (const { line, at } of spots.slice(start, start + wanted.length)) marks[line][at] = true;
  return marks;
}

/** 한 줄이 들어갈 때까지 줄인 크기 */
function fitOne(ctx: Ctx, text: string, font: FontOf, size: number, maxWidth: number): { size: number; width: number } {
  for (let current = size; ; current -= 1) {
    ctx.font = font(current);
    const { width } = ctx.measureText(text);
    if (width <= maxWidth || current <= 12) return { size: current, width };
  }
}

function drawSplit(ctx: Ctx, brandId: BrandId, text: Thumbnail, brandName: string, weight: (n: number) => FontOf) {
  const { box, badge, bar, ink, name, radius } = SPLIT_STYLES[brandId];
  const [x, right] = [88, S - 48];
  ctx.fillStyle = box;
  ctx.fillRect(0, SPLIT_TOP, S, S - SPLIT_TOP);
  ctx.fillStyle = withAlpha(badge, 0.25);
  ctx.fillRect(0, SPLIT_TOP, S, 2);

  const [rowTop, rowHeight] = [SPLIT_TOP + 32, 58];
  const nameFit = brandName ? fitOne(ctx, brandName, weight(700), 27, 220) : null;
  const available = right - x - (nameFit ? nameFit.width + 24 : 0);
  const tags = text.tags.map((t) => t.trim()).filter(Boolean);
  let size = 32;
  const tagWidth = (tag: string, s: number) => {
    ctx.font = weight(700)(s);
    return ctx.measureText(tag).width + s * 1.4;
  };
  const rowWidth = (s: number) => tags.reduce((sum, t) => sum + tagWidth(t, s), 0) + Math.max(0, tags.length - 1) * 12;
  while (size > 12 && rowWidth(size) > available) size -= 1;
  let left = x;
  for (const tag of tags) {
    const width = tagWidth(tag, size);
    ctx.fillStyle = badge;
    ctx.beginPath();
    ctx.roundRect(left, rowTop, width, rowHeight, radius);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(tag, left + size * 0.7, rowTop + rowHeight / 2 + 1);
    left += width + 12;
  }
  if (nameFit) {
    ctx.textAlign = "right";
    ctx.font = weight(700)(nameFit.size);
    ctx.fillStyle = name;
    ctx.fillText(brandName, right, rowTop + rowHeight / 2 + 1);
    ctx.textAlign = "left";
  }

  const lines = [text.titleLine1, text.titleLine2].map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return;
  const [areaTop, areaBottom] = [tags.length || nameFit ? rowTop + rowHeight + 14 : SPLIT_TOP + 28, S - 26];
  const title = fitTitle(ctx, lines, weight(800), { w: right - x, h: areaBottom - areaTop, size: 98, soft: 58, leading: 1.2 });
  const height = title.lines.length * title.lineHeight;
  const top = areaTop + (areaBottom - areaTop - height) / 2;
  ctx.font = weight(800)(title.size);
  ctx.fillStyle = ink;
  title.lines.forEach((l, i) => ctx.fillText(l, x, top + title.lineHeight * (i + 0.5)));
  ctx.fillStyle = bar;
  ctx.beginPath();
  ctx.roundRect(48, top + title.size * 0.14, 14, height - title.size * 0.28, Math.min(7, radius));
  ctx.fill();
}

function drawScrim(ctx: Ctx, { place, scrim, scrimAlpha }: OverlayStyle, brandId: BrandId, isCompare: boolean) {
  let shade: CanvasGradient | string;
  if (brandId === "danil" || (isCompare && place === "middle")) {
    shade = withAlpha(scrim, Math.min(scrimAlpha, 0.42));
  } else if (place === "middle") {
    // 도어락히어로: 글자가 놓이는 왼쪽만 어둡게 하고 오른쪽 사진은 살린다.
    const g = ctx.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, withAlpha(scrim, scrimAlpha));
    g.addColorStop(0.6, withAlpha(scrim, scrimAlpha * 0.6));
    g.addColorStop(1, withAlpha(scrim, 0));
    shade = g;
  } else {
    const g = place === "top" ? ctx.createLinearGradient(0, 0, 0, 640) : ctx.createLinearGradient(0, S, 0, S - 680);
    g.addColorStop(0, withAlpha(scrim, scrimAlpha));
    g.addColorStop(0.55, withAlpha(scrim, scrimAlpha * 0.75));
    g.addColorStop(1, withAlpha(scrim, 0));
    shade = g;
  }
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, S, S);
}

/** 모양에 맞는 배지 바탕 */
function badgeShape(ctx: Ctx, shape: OverlayStyle["badge"]["shape"], { x, y, w, h }: Rect) {
  ctx.beginPath();
  if (shape === "tag") {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - h * 0.32, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else ctx.roundRect(x, y, w, h, shape === "pill" ? h / 2 : shape === "round" ? 20 : 0);
}

function drawOverlay(ctx: Ctx, brandId: BrandId, text: Thumbnail, info: InfoThumbnail, weight: (n: number) => FontOf) {
  const style = OVERLAY_STYLES[brandId];
  const { badge } = style;
  const x = 60;
  const maxWidth = S - x * 2;
  drawScrim(ctx, style, brandId, info.isCompare);
  if (info.isCompare) {
    ctx.fillStyle = badge.shape === "round" ? badge.edge : "#FFFFFF";
    ctx.fillRect(S / 2 - 4, 0, 8, S);
  }

  const labels = info.isCompare && info.showLabels ? [info.leftLabel.trim(), info.rightLabel.trim()] : [];
  const hasLabels = labels.some(Boolean);
  const LABEL = { h: 76, bottom: 48 };

  const badgeText = info.badge.trim();
  const badgeHeight = badgeText ? 84 : 0;
  const gap = badgeText ? 30 : 0;
  const lines = [text.titleLine1, text.titleLine2].map((l) => l.trim()).filter(Boolean);
  const title = fitTitle(ctx, lines, weight(900), { w: maxWidth - 24, h: 400, size: 136, soft: 72, leading: 1.2 });
  const titleHeight = title.lines.length * title.lineHeight;
  const height = badgeHeight + gap + titleHeight;
  const floor = S - (hasLabels ? LABEL.bottom + LABEL.h + 36 : 64);
  const top = style.place === "top" ? 64 : style.place === "bottom" ? floor - height : Math.min((S - height) / 2, floor - height);

  if (badgeText) {
    const pad = 36;
    const fit = fitOne(ctx, badgeText, weight(800), 46, maxWidth - pad * 2 - 30);
    const w = fit.width + pad * 2 + (badge.shape === "tag" ? 22 : 0);
    // 라벨 바는 왼쪽 끝에 붙여 다른 업체의 떠 있는 배지와 구분한다.
    const rect: Rect =
      badge.shape === "bar"
        ? { x: 0, y: top, w: w + x - pad, h: badgeHeight }
        : { x: style.align === "center" ? (S - w) / 2 : x, y: top, w, h: badgeHeight };
    badgeShape(ctx, badge.shape, rect);
    ctx.fillStyle = badge.fill;
    ctx.fill();
    ctx.fillStyle = badge.edge;
    if (badge.shape === "bar") ctx.fillRect(rect.w, top, 12, badgeHeight);
    else if (badge.shape === "tag") ctx.fillRect(x, top, 12, badgeHeight);
    else {
      ctx.lineWidth = 4;
      ctx.strokeStyle = badge.edge;
      ctx.stroke();
    }
    ctx.font = weight(800)(fit.size);
    ctx.fillStyle = badge.text;
    const textX = badge.shape === "bar" ? x : rect.x + pad + (badge.shape === "tag" ? 6 : 0);
    ctx.fillText(badgeText, textX, top + badgeHeight / 2 + 2);
  }

  const marks = emphasisMarks(title.lines, info.emphasis);
  const titleTop = top + badgeHeight + gap;
  ctx.font = weight(900)(title.size);
  const placed = title.lines.map((l, i) => ({
    line: l,
    marks: marks[i],
    x: style.align === "center" ? (S - ctx.measureText(l).width) / 2 : x + 8,
    y: titleTop + title.lineHeight * (i + 0.5),
  }));
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(8, title.size * 0.17);
  ctx.strokeStyle = style.outline;
  ctx.shadowColor = badge.shape === "round" ? "rgba(60, 45, 25, 0.28)" : "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  for (const p of placed) ctx.strokeText(p.line, p.x, p.y);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  // 외곽선이 옆줄 글자를 덮지 않게 모두 두른 뒤에 채운다.
  for (const p of placed) {
    const chars = Array.from(p.line);
    for (let from = 0; from < chars.length; ) {
      let to = from + 1;
      while (to < chars.length && p.marks[to] === p.marks[from]) to += 1;
      ctx.fillStyle = p.marks[from] ? style.accent : style.title;
      ctx.fillText(chars.slice(from, to).join(""), p.x + ctx.measureText(chars.slice(0, from).join("")).width, p.y);
      from = to;
    }
  }

  labels.forEach((label, i) => {
    if (!label) return;
    const fit = fitOne(ctx, label, weight(800), 40, 380);
    const w = fit.width + 64;
    const center = S * (i ? 0.75 : 0.25);
    const y = S - LABEL.bottom - LABEL.h;
    ctx.beginPath();
    ctx.roundRect(center - w / 2, y, w, LABEL.h, brandId === "doorlockhero" ? 6 : LABEL.h / 2);
    ctx.fillStyle = badge.fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = badge.edge;
    ctx.stroke();
    ctx.font = weight(800)(fit.size);
    ctx.fillStyle = badge.text;
    ctx.fillText(label, center - fit.width / 2, y + LABEL.h / 2 + 2);
  });
}

type Options = {
  family: string;
  showBrand: boolean;
  adjusts: Partial<Record<Target, PhotoAdjust>>;
  /** 사진 대신 브랜드 배경을 깐다. */
  solid: boolean;
};

export function drawInfoThumbnail(
  canvas: HTMLCanvasElement,
  brandId: BrandId,
  text: Thumbnail,
  info: InfoThumbnail,
  backgrounds: Backgrounds,
  { family, showBrand, adjusts, solid }: Options
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const weight = (n: number) => (size: number) => `${n} ${size}px ${family}`;
  const preset = getVisualPreset(brandId);

  ctx.save();
  ctx.clearRect(0, 0, S, S);
  ctx.imageSmoothingQuality = "high";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const targets: Target[] = info.layout === "overlay" && info.isCompare ? ["left", "right"] : ["main"];
  for (const target of targets) {
    const rect = backgroundRect(info, target);
    if (solid) drawPattern(ctx, { ...preset, thumbnail: { ...preset.thumbnail, layout: "creamBand" } }, rect);
    else drawPhoto(ctx, backgrounds[target] ?? null, rect, adjusts[target] ?? DEFAULT_ADJUST);
  }
  if (info.layout === "split") drawSplit(ctx, brandId, text, showBrand ? preset.name : "", weight);
  else drawOverlay(ctx, brandId, text, info, weight);
  ctx.restore();
}

/** 캔버스에 그리기 전에 굵은 한글 글꼴을 받는다. 받지 못했으면 false */
export async function loadInfoFont(family: string, text: string): Promise<boolean> {
  try {
    const faces = await Promise.all([700, 800, 900].map((w) => document.fonts.load(`${w} 40px ${family}`, text || "가")));
    await document.fonts.ready;
    return faces.every((f) => f.length > 0);
  } catch {
    return false;
  }
}
