import { RATIO_SIZE, type VisualPreset } from "../config/brandVisualPresets";
import { drawText, fitText, withAlpha, type Ctx, type Rect } from "./canvasText";
import type { Thumbnail } from "./thumbnail";
import { drawPhoto, type PhotoAdjust, type PhotoSource } from "./thumbnailCanvas";

export const presetSize = (preset: VisualPreset) => RATIO_SIZE[preset.thumbnail.ratio];

/** 프리셋마다 사진이 놓이는 자리 */
export function presetPhotoRect(preset: VisualPreset): Rect {
  const { w, h } = presetSize(preset);
  switch (preset.thumbnail.layout) {
    case "magazine":
      return { x: 0, y: 0, w, h: Math.round(h * 0.62) };
    case "darkSplit":
      return { x: 120, y: 430, w: w - 120, h: h - 430 };
    default:
      return { x: 0, y: 0, w, h };
  }
}

/** 사진 대신 까는 브랜드 배경. 단색 위에 옅은 도형만 얹는다. */
export function drawPattern(ctx: Ctx, preset: VisualPreset, rect: Rect) {
  const { main, accent, background, soft } = preset.color;
  const { x, y, w, h } = rect;
  const { layout } = preset.thumbnail;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = layout === "creamBand" || layout === "gradient" ? background : soft;
  ctx.fillRect(x, y, w, h);

  if (layout === "creamBand") {
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.arc(x + w * 0.78, y + h * 0.24, 300, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = withAlpha(main, 0.22);
    for (const r of [180, 240, 360]) {
      ctx.beginPath();
      ctx.arc(x + w * 0.78, y + h * 0.24, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = withAlpha(accent, 0.85);
    ctx.beginPath();
    ctx.arc(x + w * 0.22, y + h * 0.42, 44, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const step = layout === "gradient" ? 100 : 90;
    ctx.lineWidth = 2;
    ctx.strokeStyle = layout === "gradient" ? soft : withAlpha(accent, layout === "darkSplit" ? 0.16 : 0.24);
    ctx.beginPath();
    for (let gx = x + step; gx < x + w; gx += step) {
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
    }
    for (let gy = y + step; gy < y + h; gy += step) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
    ctx.stroke();
    // 격자 몇 칸만 채워 단조롭지 않게 한다.
    const cells = [[2, 1, 0.9], [3, 2, 0.35], [6, 1, 0.35], [7, 3, 0.9]];
    for (const [cx, cy, alpha] of cells) {
      ctx.fillStyle = withAlpha(alpha > 0.5 ? accent : main, alpha * 0.5);
      ctx.fillRect(x + cx * step + 1, y + cy * step + 1, step - 2, step - 2);
    }
  }
  ctx.restore();
}

const SYMPTOM = /깨짐|균열|크랙|들뜸|누수|소음|고장|오류|에러|방전|먹통|잠김|안\s?열림|교체|설치|점검|원인/;

/** 제목에서 강조할 단어 하나. 태그나 증상과 겹치는 말을 먼저 고르고, 없으면 첫 단어로 한다. */
function emphasisWord(title: string, tags: string[]): string {
  const words = title.split(/\s+/).filter(Boolean);
  return words.find((w) => tags.some((t) => t.length >= 2 && w.includes(t))) ?? words.find((w) => SYMPTOM.test(w)) ?? words[0] ?? "";
}

type Options = { family: string; showBrand: boolean; adjust: PhotoAdjust; solid: boolean };

export function drawPresetThumbnail(
  canvas: HTMLCanvasElement,
  preset: VisualPreset,
  text: Thumbnail,
  photo: PhotoSource | null,
  { family, showBrand, adjust, solid }: Options
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { w: W, h: H } = presetSize(preset);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const { main, accent, background, soft, ink } = preset.color;
  const weight = (n: number) => (size: number) => `${n} ${size}px ${family}`;
  const rect = presetPhotoRect(preset);
  const tags = text.tags.map((t) => t.trim()).filter(Boolean);
  const given = [text.titleLine1.trim(), text.titleLine2.trim()].filter(Boolean);
  const brandName = showBrand ? preset.name : "";

  ctx.save();
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "high";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  if (solid) drawPattern(ctx, preset, rect);
  else if (photo) drawPhoto(ctx, photo, rect, adjust);
  else {
    ctx.fillStyle = soft;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  /** 두 줄 제목. 두 줄의 크기를 같게 맞춘다. */
  const titleLines = (maxWidth: number, size: number, minSize: number) => {
    let lines = given;
    let current = size;
    for (; ; current -= 1) {
      ctx.font = weight(700)(current);
      lines = given.length === 1 ? fitText(ctx, given[0], weight(700), { w: maxWidth, h: Infinity, size: current, minSize: current }).lines : given;
      if (current <= minSize || (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxWidth))) break;
    }
    return { lines, size: current };
  };
  const oneLine = (value: string, x: number, y: number, n: number, size: number, maxWidth: number, color: string) => {
    let current = size;
    for (; current > 12; current -= 1) {
      ctx.font = weight(n)(current);
      if (ctx.measureText(value).width <= maxWidth) break;
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const brandAt = (x: number, y: number, size: number, color: string) => {
    if (!brandName) return;
    ctx.textAlign = "right";
    oneLine(brandName, x, y, 600, size, 320, color);
    ctx.textAlign = "left";
  };

  switch (preset.thumbnail.layout) {
    case "creamBand": {
      const top = 706;
      const x = 92;
      ctx.fillStyle = withAlpha(background, 0.9);
      ctx.fillRect(0, top, W, H - top);
      ctx.fillStyle = withAlpha(main, 0.25);
      ctx.fillRect(0, top, W, 2);

      const available = W - 56 - x - (brandName ? 230 : 0);
      let size = 27;
      const rowWidth = (s: number) => {
        ctx.font = weight(600)(s);
        return tags.reduce((sum, t) => sum + ctx.measureText(t).width + s * 1.6 + 12, 0);
      };
      while (size > 14 && rowWidth(size) > available) size -= 1;
      let left = x;
      for (const tag of tags) {
        ctx.font = weight(600)(size);
        const width = ctx.measureText(tag).width + size * 1.6;
        ctx.fillStyle = main;
        ctx.beginPath();
        ctx.roundRect(left, top + 44, width, 52, 26);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(tag, left + size * 0.8, top + 71);
        left += width + 12;
      }
      brandAt(W - 56, top + 71, 26, main);

      const title = titleLines(W - x - 56, 76, 34);
      const lineHeight = title.size * 1.28;
      const titleTop = top + 118 + (H - 34 - top - 118 - lineHeight * title.lines.length) / 2;
      title.lines.forEach((l, i) => {
        ctx.font = weight(700)(title.size);
        ctx.fillStyle = ink;
        ctx.fillText(l, x, titleTop + lineHeight * (i + 0.5));
      });
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(56, titleTop + 10, 10, lineHeight * title.lines.length - 20, 5);
      ctx.fill();
      break;
    }

    case "magazine": {
      const x = 64;
      const top = rect.h;
      ctx.fillStyle = background;
      ctx.fillRect(0, top, W, H - top);
      ctx.fillStyle = soft;
      ctx.fillRect(0, top, W, 4);
      oneLine(tags.join("  ·  "), x, top + 66, 600, 30, W - x * 2, accent);
      const title = titleLines(W - x * 2, 74, 34);
      const lineHeight = title.size * 1.3;
      const titleTop = top + 100 + (208 - lineHeight * title.lines.length) / 2;
      title.lines.forEach((l, i) => oneLine(l, x, titleTop + lineHeight * (i + 0.5), 700, title.size, W - x * 2, ink));
      ctx.fillStyle = main;
      ctx.fillRect(x, H - 58, 72, 6);
      brandAt(W - x, H - 55, 28, main);
      break;
    }

    case "gradient": {
      const x = 72;
      if (!solid) {
        const shade = ctx.createLinearGradient(0, H * 0.45, 0, H);
        shade.addColorStop(0, withAlpha(ink, 0));
        shade.addColorStop(0.55, withAlpha(ink, 0.68));
        shade.addColorStop(1, withAlpha(ink, 0.92));
        ctx.fillStyle = shade;
        ctx.fillRect(0, H * 0.45, W, H * 0.55);
      }
      // 한 줄로 먼저 줄여 보고, 너무 작아지면 두 줄로 나눈다.
      const full = given.join(" ");
      const single = fitText(ctx, full, weight(700), { w: W - x * 2, h: 200, size: 76, minSize: 54, maxLines: 1 });
      const title = single.overflow ? fitText(ctx, full, weight(700), { w: W - x * 2, h: 190, size: 66, minSize: 30, maxLines: 2 }) : single;
      const height = title.lines.length * title.lineHeight;
      const bottom = H - 62;
      drawText(ctx, title, weight(700), solid ? ink : "#FFFFFF", x, bottom - height);
      ctx.fillStyle = accent;
      ctx.fillRect(x, bottom - height - 34, 76, 8);
      if (brandName) oneLine(brandName, x + 96, bottom - height - 30, 500, 28, 400, solid ? main : withAlpha("#FFFFFF", 0.9));
      break;
    }

    case "darkSplit": {
      const x = 72;
      ctx.fillStyle = main;
      ctx.fillRect(0, 0, W, rect.y);
      ctx.fillRect(0, 0, rect.x, H);
      ctx.fillStyle = accent;
      ctx.fillRect(0, rect.y, 14, H - rect.y);
      oneLine(tags.join("  ·  "), x, 84, 500, 30, W - x * 2 - (brandName ? 240 : 0), withAlpha("#FFFFFF", 0.78));
      brandAt(W - x, 84, 28, "#FFFFFF");

      const title = titleLines(W - x * 2, 88, 36);
      const lineHeight = title.size * 1.28;
      const titleTop = 128 + (rect.y - 44 - 128 - lineHeight * title.lines.length) / 2;
      const strong = emphasisWord(title.lines.join(" "), tags);
      let isUsed = false;
      ctx.font = weight(700)(title.size);
      title.lines.forEach((l, i) => {
        const y = titleTop + lineHeight * (i + 0.5);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(l, x, y);
        const at = isUsed || !strong ? -1 : ` ${l} `.indexOf(` ${strong} `);
        if (at < 0) return;
        isUsed = true;
        const left = x + ctx.measureText(l.slice(0, at)).width;
        // 흰 글자가 테두리로 비치지 않게 그 자리를 지우고 다시 쓴다.
        ctx.fillStyle = main;
        ctx.fillRect(left - 1, y - lineHeight / 2, ctx.measureText(strong).width + 2, lineHeight);
        ctx.fillStyle = accent;
        ctx.fillText(strong, left, y);
      });
      break;
    }
  }
  ctx.restore();
}
