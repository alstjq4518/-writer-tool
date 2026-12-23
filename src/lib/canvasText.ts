export type Ctx = CanvasRenderingContext2D;
export type Rect = { x: number; y: number; w: number; h: number };
export type FontOf = (size: number) => string;

/** 띄어쓰기에서 먼저 줄을 바꾸고, 한 줄보다 긴 단어는 글자 단위로 나눈다. ctx.font는 미리 정해 둔다. */
export function wrapKoreanText(ctx: Ctx, text: string, maxWidth: number): string[] {
  const fits = (t: string) => ctx.measureText(t).width <= maxWidth;
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of Array.from(word)) {
      if (line && !fits(line + char)) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** 마지막 줄에 짧은 단어만 남으면, 줄 수를 늘리지 않는 선에서 폭을 좁혀 줄 길이를 고르게 한다. */
function wrapBalanced(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines = wrapKoreanText(ctx, text, maxWidth);
  const isShort = (l: string[]) => ctx.measureText(l[l.length - 1]).width < maxWidth * 0.3;
  if (lines.length < 2 || !isShort(lines)) return lines;
  for (let width = maxWidth * 0.95; width > maxWidth * 0.5; width -= maxWidth * 0.05) {
    const next = wrapKoreanText(ctx, text, width);
    if (next.length > lines.length) break;
    if (!isShort(next)) return next;
  }
  return lines;
}

export type FittedText = { lines: string[]; size: number; lineHeight: number; overflow: boolean };

/** 상자 안에 들어올 때까지 글자를 줄인다. minSize에서도 넘치면 overflow로 알린다. */
export function fitText(
  ctx: Ctx,
  text: string,
  font: FontOf,
  box: { w: number; h: number; size: number; minSize: number; maxLines?: number; leading?: number }
): FittedText {
  const { w, h, size, minSize, maxLines = Infinity, leading = 1.36 } = box;
  for (let current = size; ; current -= 1) {
    ctx.font = font(current);
    const lines = wrapBalanced(ctx, text, w);
    const lineHeight = current * leading;
    const overflow = lines.length > maxLines || lines.length * lineHeight > h;
    if (!overflow || current <= minSize) return { lines, size: current, lineHeight, overflow };
  }
}

/** 맞춘 글을 위(top)부터 그리고, 그린 높이를 돌려준다. textBaseline은 middle 기준이다. */
export function drawText(ctx: Ctx, fitted: FittedText, font: FontOf, color: string, x: number, top: number): number {
  ctx.font = font(fitted.size);
  ctx.fillStyle = color;
  fitted.lines.forEach((l, i) => ctx.fillText(l, x, top + fitted.lineHeight * (i + 0.5)));
  return fitted.lines.length * fitted.lineHeight;
}

/** #RRGGBB에 투명도를 붙인다. */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
