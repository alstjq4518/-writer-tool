import { RATIO_SIZE, type VisualPreset, type VisualRatio } from "../config/brandVisualPresets";
import { drawText, fitText, withAlpha, type Ctx, type FontOf, type Rect } from "./canvasText";
import { itemCount, type CardIcon, type CardTemplate, type InfoCard } from "./infoCards";

const TEMPLATE_RATIO: Record<CardTemplate, VisualRatio> = { causeGrid: "1:1", compareTable: "4:5", checkSteps: "16:9" };
export const cardSize = (template: CardTemplate) => RATIO_SIZE[TEMPLATE_RATIO[template]];

/** 24×24 칸에 그린 선 아이콘 */
const ICON_PATHS: Record<CardIcon, string> = {
  crack: "M3 3h18v18H3z M13 3l-3 5 4 3-4 4 3 6",
  water: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z M9 15a3 3 0 0 0 3 3",
  heat: "M12 21a6 6 0 0 1-6-6c0-4 4-5 4-10 4 2 4 5 4 6 1 0 2-1 2-2 1 2 2 4 2 6a6 6 0 0 1-6 6z",
  layer: "M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  weight: "M7 9h10l3 12H4z M12 9a3 3 0 1 0-3-3 3 3 0 0 0 3 3z",
  dust: "M4 7h.01 M9 4h.01 M15 6h.01 M20 9h.01 M6 12h.01 M12 10h.01 M17 13h.01 M3 17h18 M5 21h14",
  check: "M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9z M8 12l3 3 5-6",
  warning: "M12 3l10 18H2z M12 10v5 M12 18h.01",
  tool: "M14 7a4 4 0 0 1 5-4l-2.500 2.500 2 2L21 5a4 4 0 0 1-5 5L7 19a2 2 0 0 1-3-3z",
  clock: "M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9z M12 7v5l3 3",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2",
  bolt: "M13 2L5 14h6l-1 8 9-13h-6z",
  shield: "M12 3l8 3v6c0 5-3 8-8 9-5-1-8-4-8-9V6z M9 12l2 2 4-4",
  flow: "M3 5h6v5H3z M15 14h6v5h-6z M9 7h6a3 3 0 0 1 3 3v4 M16 12l2 2 2-2",
};

function drawIcon(ctx: Ctx, icon: CardIcon, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D(ICON_PATHS[icon]));
  ctx.restore();
}

/** 업체 톤에 맞는 칸 하나의 바탕 */
function drawPanel(ctx: Ctx, preset: VisualPreset, { x, y, w, h }: Rect) {
  const { main, soft } = preset.color;
  const radius = { rounded: 30, grid: 0, line: 6, contrast: 0 }[preset.cardTone];
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = preset.cardTone === "contrast" ? soft : "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = preset.cardTone === "line" ? 2 : 3;
  ctx.strokeStyle = { rounded: soft, grid: soft, line: withAlpha(main, 0.35), contrast: soft }[preset.cardTone];
  ctx.stroke();
  if (preset.cardTone === "contrast") {
    ctx.fillStyle = main;
    ctx.fillRect(x, y, w, 8);
  }
}

/** 카드 1장을 그린다. 글자가 칸을 넘치면 true를 돌려준다. */
export function drawInfoCard(canvas: HTMLCanvasElement, card: InfoCard, preset: VisualPreset, family: string): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const { w: W, h: H } = cardSize(card.template);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const { main, accent, soft, ink } = preset.color;
  const bold: FontOf = (s) => `700 ${s}px ${family}`;
  const medium: FontOf = (s) => `500 ${s}px ${family}`;
  const M = 56;
  let overflow = false;
  const put = (
    text: string,
    font: FontOf,
    color: string,
    { x, y, w, h }: Rect,
    size: number,
    minSize: number,
    opt: { maxLines?: number; middle?: boolean; center?: boolean } = {}
  ) => {
    if (!text.trim()) return 0;
    const fitted = fitText(ctx, text, font, { w, h, size, minSize, maxLines: opt.maxLines });
    overflow ||= fitted.overflow;
    ctx.textAlign = opt.center ? "center" : "left";
    const height = fitted.lines.length * fitted.lineHeight;
    drawText(ctx, fitted, font, color, opt.center ? x + w / 2 : x, opt.middle ? y + (h - height) / 2 : y);
    ctx.textAlign = "left";
    return height;
  };

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  // 바탕. 2단계에서 글자 없는 그림을 얹는다면 이 바로 다음에 그리면 된다.
  ctx.fillStyle = preset.color.background;
  ctx.fillRect(0, 0, W, H);

  // 제목
  const isWide = card.template === "checkSteps";
  const headerHeight = isWide ? 186 : 236;
  const isDark = preset.cardTone === "contrast";
  if (isDark) {
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, W, headerHeight);
  }
  ctx.fillStyle = accent;
  if (preset.cardTone === "rounded") {
    ctx.beginPath();
    ctx.roundRect(M, isWide ? 34 : 44, 64, 10, 5);
    ctx.fill();
  } else ctx.fillRect(M, isWide ? 34 : 44, isDark ? 96 : 64, preset.cardTone === "line" ? 4 : 8);
  const hasSubtitle = card.subtitle.trim() !== "";
  const titleBox = { x: M, y: isWide ? 54 : 68, w: W - M * 2, h: headerHeight - (isWide ? 54 : 68) - (hasSubtitle ? 56 : 14) };
  const titleHeight = put(card.title, bold, isDark ? "#FFFFFF" : ink, titleBox, isWide ? 54 : 60, 34, { maxLines: 2 });
  put(card.subtitle, medium, isDark ? withAlpha("#FFFFFF", 0.78) : withAlpha(ink, 0.72), { x: M, y: titleBox.y + titleHeight + 4, w: W - M * 2, h: 48 }, isWide ? 28 : 31, 20, { maxLines: 1 });

  // 하단 요약
  const noteHeight = card.note.trim() ? 84 : 0;
  const body: Rect = { x: M, y: headerHeight + 24, w: W - M * 2, h: H - headerHeight - 24 - 44 - (noteHeight ? noteHeight + 20 : 0) };
  if (noteHeight) {
    const y = H - 40 - noteHeight;
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.roundRect(M, y, W - M * 2, noteHeight, preset.cardTone === "rounded" ? 24 : 0);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(M + 24, y + 26, 6, noteHeight - 52);
    put(card.note, bold, ink, { x: M + 48, y: y + 6, w: W - M * 2 - 72, h: noteHeight - 12 }, 30, 20, { maxLines: 2, middle: true });
  }

  const items = card.items.slice(0, itemCount(card.template)).filter((i) => i.label.trim() || i.desc.trim());
  const number = (i: number) => String(i + 1).padStart(2, "0");

  if (card.template === "causeGrid" && items.length) {
    const gap = preset.cardTone === "grid" ? 0 : 24;
    const rows = Math.ceil(items.length / 2);
    const cellH = (body.h - gap * (rows - 1)) / rows;
    items.forEach((item, i) => {
      // 홀수로 남은 마지막 칸은 한 줄을 다 쓴다.
      const isLast = i === items.length - 1 && i % 2 === 0;
      const cell: Rect = {
        x: body.x + (i % 2) * ((body.w - gap) / 2 + gap),
        y: body.y + Math.floor(i / 2) * (cellH + gap),
        w: isLast ? body.w : (body.w - gap) / 2,
        h: cellH,
      };
      drawPanel(ctx, preset, cell);
      const inner = cell.w - 72;
      put(number(i), bold, accent, { x: cell.x + 36, y: cell.y + 34, w: 90, h: 60 }, 42, 42);
      drawIcon(ctx, item.icon, cell.x + cell.w - 36 - 76, cell.y + 32, 76, main);
      const top = cell.y + 116;
      const labelHeight = put(item.label, bold, ink, { x: cell.x + 36, y: top, w: inner, h: 84 }, 44, 28, { maxLines: 2 });
      put(item.desc, medium, withAlpha(ink, 0.82), { x: cell.x + 36, y: top + labelHeight + 8, w: inner, h: cell.y + cellH - 20 - top - labelHeight - 8 }, 34, 22);
    });
  }

  if (card.template === "checkSteps" && items.length) {
    const gap = 60;
    const cellW = (body.w - gap * (items.length - 1)) / items.length;
    items.forEach((item, i) => {
      const cell: Rect = { x: body.x + i * (cellW + gap), y: body.y, w: cellW, h: body.h };
      drawPanel(ctx, preset, cell);
      put(number(i), bold, accent, { x: cell.x + 28, y: cell.y + 28, w: 90, h: 56 }, 40, 40);
      drawIcon(ctx, item.icon, cell.x + cell.w - 28 - 66, cell.y + 26, 66, main);
      const top = cell.y + 108;
      const labelHeight = put(item.label, bold, ink, { x: cell.x + 28, y: top, w: cellW - 56, h: 92 }, 35, 25, { maxLines: 2 });
      put(item.desc, medium, withAlpha(ink, 0.82), { x: cell.x + 28, y: top + labelHeight + 6, w: cellW - 56, h: cell.y + cell.h - 14 - top - labelHeight - 6 }, 30, 20);
      if (i === items.length - 1) return;
      const [ax, ay] = [cell.x + cellW + 14, cell.y + cell.h / 2];
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + 32, ay);
      ctx.moveTo(ax + 20, ay - 12);
      ctx.lineTo(ax + 32, ay);
      ctx.lineTo(ax + 20, ay + 12);
      ctx.stroke();
    });
  }

  if (card.template === "compareTable") {
    const rows = card.rows.filter((r) => r.topic.trim() || r.left.trim() || r.right.trim());
    const columns = [0, 0.22, 0.61, 1].map((r) => body.x + body.w * r);
    const headH = 92;
    const rowH = rows.length ? Math.min(190, (body.h - headH) / rows.length) : 0;
    const tableH = headH + rowH * rows.length;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(body.x, body.y, body.w, tableH, preset.cardTone === "rounded" ? 26 : 0);
    ctx.clip();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(body.x, body.y, body.w, tableH);
    ctx.fillStyle = main;
    ctx.fillRect(body.x, body.y, body.w, headH);
    ctx.fillStyle = accent;
    ctx.fillRect(body.x, body.y + headH - 6, body.w, 6);
    const cellBox = (c: number, y: number, h: number): Rect => ({ x: columns[c] + 20, y: y + 8, w: columns[c + 1] - columns[c] - 40, h: h - 16 });
    ["구분", card.leftHeader, card.rightHeader].forEach((t, c) =>
      put(t, bold, "#FFFFFF", cellBox(c, body.y, headH - 6), 33, 22, { maxLines: 2, middle: true, center: true })
    );
    rows.forEach((row, i) => {
      const y = body.y + headH + rowH * i;
      ctx.fillStyle = soft;
      ctx.fillRect(columns[0], y, columns[1] - columns[0], rowH);
      put(row.topic, bold, ink, cellBox(0, y, rowH), 31, 22, { middle: true, center: true });
      put(row.left, medium, ink, cellBox(1, y, rowH), 33, 21, { middle: true });
      put(row.right, medium, ink, cellBox(2, y, rowH), 33, 21, { middle: true });
    });
    ctx.fillStyle = withAlpha(main, 0.2);
    for (let i = 1; i <= rows.length; i++) ctx.fillRect(body.x, body.y + headH + rowH * i - 1, body.w, 2);
    ctx.fillRect(columns[2] - 1, body.y + headH, 2, tableH - headH);
    ctx.restore();
  }

  ctx.restore();
  return overflow;
}

/** `{브랜드}_{제목}_card{번호}.png` */
export function cardFileName(brandName: string, card: InfoCard, number: number): string {
  const slug = card.title.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  return `${brandName}_${slug || "설명카드"}_card${number}.png`;
}
