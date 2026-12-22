import type { BrandId } from "../config/brands";
import type { Thumbnail } from "./thumbnail";

export const THUMBNAIL_SIZE = 1080;
const S = THUMBNAIL_SIZE;

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };

/** 캔버스에만 쓰는 글자는 브라우저가 폰트를 알아서 받지 않으므로 직접 요청한 뒤 기다린다. */
export async function loadThumbnailFont(family: string, text: string): Promise<void> {
  try {
    await Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, text || "가")));
    await document.fonts.ready;
  } catch {
    // 폰트를 못 받아도 대체 폰트로 그린다.
  }
}

/** 사진 위에 얹는 반투명 띠의 높이. 약 11%, 14% */
const KEVIN_BAND = 120;
const CHAEUM_BAR = 152;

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

function drawnSize(photo: HTMLImageElement, { w, h }: Rect, zoom: number) {
  const baseScale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
  return { drawW: photo.naturalWidth * baseScale * zoom, drawH: photo.naturalHeight * baseScale * zoom };
}

/** 사진 영역 밖으로 남아 움직일 수 있는 길이(px) */
export function photoSlack(photo: HTMLImageElement, brandId: BrandId, zoom: number): { x: number; y: number } {
  const rect = bleed(PHOTO_RECTS[brandId]);
  const { drawW, drawH } = drawnSize(photo, rect, zoom);
  return { x: drawW - rect.w, y: drawH - rect.h };
}

function drawPhoto(ctx: Ctx, photo: HTMLImageElement | null, rect: Rect, adjust: PhotoAdjust) {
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
    ctx.drawImage(photo, drawX, drawY, drawW, drawH);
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
  photo: HTMLImageElement | null,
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
    const maxWidth = S - x * 2;
    // 위쪽 경계만 부드럽게 옅어지는 흰 띠. 흐림 효과 없이 투명도만으로 읽히게 한다.
    const bar = ctx.createLinearGradient(0, barTop, 0, S);
    bar.addColorStop(0, "rgba(255, 255, 255, 0)");
    bar.addColorStop(18 / CHAEUM_BAR, "rgba(255, 255, 255, 0.78)");
    bar.addColorStop(1, "rgba(255, 255, 255, 0.78)");
    ctx.fillStyle = bar;
    ctx.fillRect(0, barTop, S, CHAEUM_BAR);

    const categoryText = [text.category.trim(), showBrand ? "채움홈픽스" : ""].filter(Boolean).join(" | ");
    const category = fitLine(ctx, categoryText, weight(500), 23, 18, maxWidth);
    const title = fitLine(ctx, text.title.trim(), weight(600), 42, 30, maxWidth);
    line(category.value, x, barTop + 47, weight(500)(category.size), "#62686F");
    line(title.value, x, barTop + 97, weight(600)(title.size), "#2A2E33");
  }

  if (brandId === "kevin") {
    ctx.fillStyle = "rgba(34, 44, 40, 0.55)";
    ctx.fillRect(0, 0, S, KEVIN_BAND);
    const title = text.title.trim();
    const size = fitSize(ctx, [title], weight(700), 46, S - 88);
    ctx.textAlign = "center";
    // 밝은 사진에서도 흰 글자가 묻히지 않게 한다.
    shadow("rgba(0, 0, 0, 0.5)", 8, 1);
    line(title, S / 2, KEVIN_BAND / 2 + 2, weight(700)(size), "#FFFFFF");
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
