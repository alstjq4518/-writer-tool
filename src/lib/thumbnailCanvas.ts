import type { BrandId } from "../config/brands";
import type { Thumbnail } from "./thumbnail";

export const THUMBNAIL_SIZE = 1080;
const S = THUMBNAIL_SIZE;

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };

/** crop은 원본에서 실제로 쓰는 영역이다. */
export type PhotoSource = { image: HTMLImageElement; crop: Rect; trimmed: boolean };

/** 한 변에서 잘라 낼 수 있는 최대 비율. 이만큼 가도 흰색이면 여백이 아니라 흰 벽으로 본다. */
const MAX_TRIM = 0.25;

/** 캡처·편집한 사진의 가장자리에 붙은 균일한 흰색·미색 여백을 찾아 뺀다. */
export function trimPhoto(image: HTMLImageElement): PhotoSource {
  const { naturalWidth: nw, naturalHeight: nh } = image;
  const full: PhotoSource = { image, crop: { x: 0, y: 0, w: nw, h: nh }, trimmed: false };
  const scale = Math.min(1, 1000 / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return full;
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let [left, top, right, bottom] = [0, 0, w, h];
  /** 한 줄이 거의 한 가지 밝은 색인지 본다. 압축 잡티는 2%까지 넘어간다. */
  const isBlank = (vertical: boolean, at: number) => {
    const [from, to] = vertical ? [top, bottom] : [left, right];
    const offset = (i: number) => (vertical ? i * w + at : at * w + i) * 4;
    const base = offset((from + to) >> 1);
    if (Math.min(data[base], data[base + 1], data[base + 2]) < 235) return false;
    let odd = 0;
    for (let i = from; i < to; i++) {
      const p = offset(i);
      if ([0, 1, 2].some((c) => Math.abs(data[p + c] - data[base + c]) > 6)) odd++;
    }
    return odd <= (to - from) * 0.02;
  };
  const blankRun = (vertical: boolean, start: number, step: 1 | -1) => {
    const limit = Math.floor((vertical ? w : h) * MAX_TRIM);
    let n = 0;
    while (n < limit && isBlank(vertical, start + n * step)) n++;
    // 여백과 사진이 섞인 경계 2px까지 함께 뺀다.
    return n === 0 || n === limit ? 0 : n + 2;
  };
  // 위아래와 좌우에 함께 여백이 있으면 한쪽을 뺀 뒤에야 다른 쪽이 보일 수 있어 두 번 본다.
  for (let pass = 0; pass < 2; pass++) {
    if (left === 0) left = blankRun(true, 0, 1);
    if (right === w) right = w - blankRun(true, w - 1, -1);
    if (top === 0) top = blankRun(false, 0, 1);
    if (bottom === h) bottom = h - blankRun(false, h - 1, -1);
  }
  if (left === 0 && top === 0 && right === w && bottom === h) return full;
  const [sx, sy] = [nw / w, nh / h];
  return { image, crop: { x: left * sx, y: top * sy, w: (right - left) * sx, h: (bottom - top) * sy }, trimmed: true };
}

/** 캔버스에만 쓰는 글자는 브라우저가 폰트를 알아서 받지 않으므로 직접 요청한 뒤 기다린다. */
export async function loadThumbnailFont(family: string, text: string): Promise<void> {
  try {
    await Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, text || "가")));
    await document.fonts.ready;
  } catch {
    // 폰트를 못 받아도 대체 폰트로 그린다.
  }
}

/** 사진 위에 얹는 반투명 띠의 높이. 약 21%, 24% */
const KEVIN_BAND = 227;
const CHAEUM_BAR = 259;
/** 띠에서 사진 쪽 경계가 서서히 투명해지는 구간의 비율 */
const BAND_FADE = 0.17;

/** 브랜드별 사진 영역 */
const PHOTO_RECTS: Record<BrandId, Rect> = {
  danil: { x: 0, y: 0, w: 1080, h: 1080 },
  chaeum: { x: 0, y: 0, w: 1080, h: 1080 },
  kevin: { x: 0, y: 0, w: 1080, h: 1080 },
  doorlockhero: { x: 0, y: 0, w: 1080, h: 842 },
};

export type PhotoAdjust = {
  /** 0~100. 50이면 가운데 */
  photoPosX: number;
  photoPosY: number;
  /** 1.0~2.5 */
  photoZoom: number;
  /** 85~115 (%) */
  photoBrightness: number;
  photoContrast: number;
  /** -20~20. 음수는 쿨톤, 양수는 웜톤 */
  photoTemp: number;
};

export const DEFAULT_ADJUST: PhotoAdjust = {
  photoPosX: 50,
  photoPosY: 50,
  photoZoom: 1,
  photoBrightness: 100,
  photoContrast: 100,
  photoTemp: 0,
};

const randomInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

/** 눈에 거슬리지 않는 범위의 무작위 색감. 위치와 확대는 포함하지 않는다. */
export function randomTone(): Pick<PhotoAdjust, "photoBrightness" | "photoContrast" | "photoTemp"> {
  return {
    photoBrightness: randomInt(94, 106),
    photoContrast: randomInt(94, 106),
    photoTemp: randomInt(-8, 8),
  };
}

/** 소수점 좌표 때문에 가장자리가 비치지 않도록 사진은 사방 1px 넓게 깔고 영역 밖은 잘라 낸다. */
const bleed = ({ x, y, w, h }: Rect): Rect => ({ x: x - 1, y: y - 1, w: w + 2, h: h + 2 });

function drawnSize({ crop }: PhotoSource, { w, h }: Rect, zoom: number) {
  const baseScale = Math.max(w / crop.w, h / crop.h);
  return { drawW: crop.w * baseScale * zoom, drawH: crop.h * baseScale * zoom };
}

/** 사진 영역 밖으로 남아 움직일 수 있는 길이(px) */
export function photoSlack(photo: PhotoSource, brandId: BrandId, zoom: number): { x: number; y: number } {
  const rect = bleed(PHOTO_RECTS[brandId]);
  const { drawW, drawH } = drawnSize(photo, rect, zoom);
  return { x: drawW - rect.w, y: drawH - rect.h };
}

function drawPhoto(ctx: Ctx, photo: PhotoSource | null, rect: Rect, adjust: PhotoAdjust) {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (photo) {
    const cover = bleed(rect);
    const { drawW, drawH } = drawnSize(photo, cover, adjust.photoZoom);
    const drawX = cover.x - (drawW - cover.w) * (adjust.photoPosX / 100);
    const drawY = cover.y - (drawH - cover.h) * (adjust.photoPosY / 100);
    ctx.filter = `brightness(${adjust.photoBrightness}%) contrast(${adjust.photoContrast}%)`;
    const { image, crop } = photo;
    ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, drawX, drawY, drawW, drawH);
    ctx.filter = "none";
    if (adjust.photoTemp !== 0) {
      const alpha = (Math.abs(adjust.photoTemp) / 20) * 0.25;
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = adjust.photoTemp > 0 ? `rgba(255, 140, 40, ${alpha})` : `rgba(60, 150, 255, ${alpha})`;
      ctx.fillRect(x, y, w, h);
      ctx.globalCompositeOperation = "source-over";
    }
  } else {
    const bg = ctx.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, "#C9CDD2");
    bg.addColorStop(1, "#AEB4BB");
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function widest(ctx: Ctx, lines: string[], font: (size: number) => string, size: number): number {
  ctx.font = font(size);
  return Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
}

/** 모든 줄이 maxWidth 안에 들어오는 가장 큰 크기(size 이하) */
function fitSize(ctx: Ctx, lines: string[], font: (size: number) => string, size: number, maxWidth: number): number {
  let current = size;
  while (current > 8 && widest(ctx, lines, font, current) > maxWidth) current -= 1;
  return current;
}

/** 한 줄로 맞춘다. minSize까지 줄여도 넘치면 말줄임한다. */
function fitLine(
  ctx: Ctx,
  text: string,
  font: (size: number) => string,
  size: number,
  minSize: number,
  maxWidth: number
): { value: string; size: number } {
  const fitted = Math.max(minSize, fitSize(ctx, [text], font, size, maxWidth));
  const chars = Array.from(text);
  let value = text;
  while (chars.length && widest(ctx, [value], font, fitted) > maxWidth) {
    chars.pop();
    value = `${chars.join("").trimEnd()}…`;
  }
  return { value, size: fitted };
}

/** 넘치면 두 줄로 나눈다. 띄어쓰기가 없으면 글자 단위로 나눈다. */
function wrapTwo(ctx: Ctx, text: string, font: (size: number) => string, size: number, maxWidth: number): string[] {
  if (widest(ctx, [text], font, size) <= maxWidth) return [text];
  const chars = Array.from(text);
  const spaces = chars.flatMap((c, i) => (c === " " ? [i] : []));
  const breaks = spaces.length ? spaces : chars.map((_, i) => i).slice(1);
  let best = [text];
  let bestWidth = Infinity;
  for (const at of breaks) {
    const lines = [chars.slice(0, at).join("").trim(), chars.slice(at).join("").trim()];
    const width = widest(ctx, lines, font, size);
    if (width < bestWidth) [best, bestWidth] = [lines, width];
  }
  return best;
}

export function drawThumbnail(
  canvas: HTMLCanvasElement,
  brandId: BrandId,
  text: Thumbnail,
  photo: PhotoSource | null,
  family: string,
  showBrand: boolean,
  adjust: PhotoAdjust
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const weight = (w: number) => (size: number) => `${w} ${size}px ${family}`;

  ctx.save();
  ctx.clearRect(0, 0, S, S);
  ctx.imageSmoothingQuality = "high";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  drawPhoto(ctx, photo, PHOTO_RECTS[brandId], adjust);

  /** y는 글자 줄의 세로 중심 */
  const line = (value: string, x: number, y: number, font: string, color: string) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const shadow = (color: string, blur: number, offsetY = 0) => {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetY = offsetY;
  };

  if (brandId === "danil") {
    const x = 48;
    const maxWidth = S - x * 2;

    const top = S * 0.65;
    const gradient = ctx.createLinearGradient(0, top, 0, S);
    gradient.addColorStop(0, "rgba(22, 38, 59, 0)");
    gradient.addColorStop(1, "rgba(22, 38, 59, 0.9)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, top, S, S - top);

    shadow("rgba(0, 0, 0, 0.45)", 10, 2);
    if (showBrand) {
      ctx.textBaseline = "top";
      line("단일홈솔루션", x, 56, weight(600)(30), "#FFFFFF");
      ctx.textBaseline = "middle";
    }

    const titleFont = weight(700);
    const given = [text.titleLine1.trim(), text.titleLine2.trim()].filter(Boolean);
    const lines = given.length === 1 ? wrapTwo(ctx, given[0], titleFont, 68, maxWidth) : given;
    const size = fitSize(ctx, lines, titleFont, 68, maxWidth);
    const lineHeight = size * 1.24;
    const titleTop = S - 48 - lineHeight * lines.length;
    lines.forEach((l, i) => line(l, x, titleTop + lineHeight * (i + 0.5), titleFont(size), "#FFFFFF"));
    shadow("transparent", 0);

    const tags = text.tags.map((t) => t.trim()).filter(Boolean);
    const tagFont = weight(700);
    const rowWidth = (s: number) => {
      ctx.font = tagFont(s);
      return tags.reduce((sum, t) => sum + ctx.measureText(t).width + s * 1.8, 0) + Math.max(0, tags.length - 1) * 14;
    };
    let tagSize = 28;
    while (tagSize > 8 && rowWidth(tagSize) > maxWidth) tagSize -= 1;
    const pillHeight = tagSize * 2;
    const pillTop = titleTop - 20 - pillHeight;
    let pillX = x;
    for (const tag of tags) {
      ctx.font = tagFont(tagSize);
      const width = ctx.measureText(tag).width + tagSize * 1.8;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(pillX, pillTop, width, pillHeight, pillHeight / 2);
      ctx.fill();
      line(tag, pillX + tagSize * 0.9, pillTop + pillHeight / 2 + 1, tagFont(tagSize), "#16263B");
      pillX += width + 14;
    }
  }

  if (brandId === "chaeum") {
    const barTop = S - CHAEUM_BAR;
    const x = 52;
    const maxWidth = S * 0.9;
    // 위쪽 경계만 부드럽게 옅어지는 흰 띠. 흐림 효과 없이 투명도만으로 읽히게 한다.
    const bar = ctx.createLinearGradient(0, barTop, 0, S);
    bar.addColorStop(0, "rgba(255, 255, 255, 0)");
    bar.addColorStop(BAND_FADE, "rgba(255, 255, 255, 0.82)");
    bar.addColorStop(1, "rgba(255, 255, 255, 0.82)");
    ctx.fillStyle = bar;
    ctx.fillRect(0, barTop, S, CHAEUM_BAR);

    const categoryText = [text.category.trim(), showBrand ? "채움홈픽스" : ""].filter(Boolean).join(" | ");
    const category = fitLine(ctx, categoryText, weight(500), 30, 22, maxWidth);
    const title = fitLine(ctx, text.title.trim(), weight(700), 55, 30, maxWidth);
    line(category.value, x, barTop + 112, weight(500)(category.size), "#555A60");
    line(title.value, x, barTop + 177, weight(700)(title.size), "#1F2428");
  }

  if (brandId === "kevin") {
    const band = ctx.createLinearGradient(0, 0, 0, KEVIN_BAND);
    band.addColorStop(0, "rgba(34, 44, 40, 0.6)");
    band.addColorStop(1 - BAND_FADE, "rgba(34, 44, 40, 0.6)");
    band.addColorStop(1, "rgba(34, 44, 40, 0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, S, KEVIN_BAND);

    // 입력칸의 '제목 | 케빈홈픽스'를 두 줄로 나눈다. 업체명을 지웠거나 숨기는 글이면 제목만 그린다.
    const [, title, name = ""] = text.title.trim().match(/^(.*?)\s*\|?\s*(케빈홈픽스)?$/) ?? ["", text.title.trim()];
    const size = fitSize(ctx, [title], weight(700), 60, S - 120);
    const nameSize = showBrand && name ? Math.round(size * 0.65) : 0;
    const gap = nameSize ? 18 : 0;
    const top = 101 - (size + gap + nameSize) / 2;
    ctx.textAlign = "center";
    // 밝은 사진에서도 흰 글자가 묻히지 않게 한다.
    shadow("rgba(0, 0, 0, 0.5)", 8, 1);
    line(title, S / 2, top + size / 2, weight(700)(size), "#FFFFFF");
    if (nameSize) line(name, S / 2, top + size + gap + nameSize / 2, weight(500)(nameSize), "rgba(255, 255, 255, 0.88)");
    shadow("transparent", 0);
  }

  if (brandId === "doorlockhero") {
    const barTop = 842;
    const x = 52;
    const maxWidth = S - x * 2;
    ctx.fillStyle = "#2A3441";
    ctx.fillRect(0, barTop, S, S - barTop);
    ctx.fillStyle = "#4B5B6D";
    ctx.fillRect(0, barTop, S, 1);

    const subtitle = text.subtitle.trim();
    const title = text.title.trim();
    line(subtitle, x, 902, weight(500)(fitSize(ctx, [subtitle], weight(500), 28, maxWidth)), "#9EC0E0");
    line(title, x, 962, weight(600)(fitSize(ctx, [title], weight(600), 46, maxWidth)), "#F2F5F8");
    if (showBrand) {
      ctx.textAlign = "right";
      line("도어락히어로", S - x, 1034, weight(600)(26), "#9EC0E0");
    }
  }

  ctx.restore();
}

/** `${업체명}_${제목 10자 이내 또는 YYYYMMDD-HHmm}_썸네일.jpg` */
export function thumbnailFileName(brandName: string, text: Thumbnail, now: Date = new Date()): string {
  const title = (text.title || `${text.titleLine1}${text.titleLine2}`).split("|")[0];
  const summary = Array.from(title.replace(/[^\p{L}\p{N}]/gu, "")).slice(0, 10).join("");
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `${brandName}_${summary || stamp}_썸네일.jpg`;
}
