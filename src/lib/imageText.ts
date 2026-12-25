import { BRANDS, type BrandId } from "../config/brands";
import { EXAGGERATION } from "./bodyRules";
import { hasCompanyName, isPromoText } from "./infoRules";
import { cardSlot, slotsIn } from "./slotTags";
import { findThumbnailProblem } from "./thumbnail";
import { REGION_PATTERN, type Severity } from "./validator";

export type ImageIssue = { severity: Severity; message: string };

type Context = {
  brandId: BrandId;
  /** 글 제목이나 주제. 철거가 주제인지, 가스레인지 글인지 판단한다. */
  topic: string;
  /** 워밍업 정보성 글처럼 지역명과 업체명을 숨기는 글 */
  hidesBrand: boolean;
  /** 정보성 글의 썸네일과 카드. 업체명과 홍보 문구가 있으면 저장하지 못하게 한다. */
  isInfo?: boolean;
};

/** 철거 자체를 다루는 주제에서는 "철거"를 그대로 쓴다. */
const DEMOLITION_TOPIC = /(?:상부장|하부장|싱크대|냉장고|가구|붙박이장|신발장|선반|폐기물)[^.!?\n]{0,10}철거|철거[^.!?\n]{0,10}폐기|폐기/;
const HARD_SELL = /무조건|최저가/g;

/** 이미지에 찍힐 글자를 검사한다. ERROR가 있으면 그 이미지를 저장하지 못하게 한다. */
export function checkImageText(texts: string[], ctx: Context): ImageIssue[] {
  const issues: ImageIssue[] = [];
  const add = (severity: Severity, message: string) => {
    if (!issues.some((i) => i.message === message)) issues.push({ severity, message });
  };
  const brand = BRANDS.find((b) => b.id === ctx.brandId);
  const isGas = /가스\s*레인지/.test(`${ctx.topic}\n${texts.join("\n")}`);

  for (const raw of texts) {
    const text = raw.normalize("NFKC");
    // "철거"는 막지 않고 주의만 주므로 나머지 항목과 따로 본다.
    const problem = findThumbnailProblem(text.replace(/철거/g, ""));
    if (problem) add("ERROR", `쓸 수 없는 문구: ${problem}`);
    const other = BRANDS.find((b) => b.id !== ctx.brandId && text.includes(b.name));
    if (other) add("ERROR", `다른 업체명: ${other.name}`);
    if (/철거/.test(text) && !DEMOLITION_TOPIC.test(ctx.topic)) add("WARNING", "'철거' 대신 '분리'나 '제거'를 권장합니다");
    if (isGas && /수리/.test(text)) add("WARNING", "가스레인지 글에서는 '수리' 대신 '교체'를 권장합니다");
    for (const pattern of [EXAGGERATION, HARD_SELL]) {
      for (const [word] of text.matchAll(pattern)) add("WARNING", `과장·단정 표현: ${word}`);
    }
    if (ctx.isInfo) {
      if (hasCompanyName(text)) add("ERROR", "정보성 글에 업체명을 넣을 수 없습니다");
      else if (isPromoText(text)) add("ERROR", `정보성 글에 상담·홍보 문구: ${text.trim().slice(0, 30)}`);
    }
    if (ctx.hidesBrand) {
      for (const [word] of text.matchAll(REGION_PATTERN)) add("WARNING", `워밍업 정보성 글에 지역명: ${word}`);
      if (!ctx.isInfo && brand && text.includes(brand.name)) add("WARNING", `워밍업 정보성 글에 업체명: ${brand.name}`);
    }
  }
  return issues;
}

/** 본문의 [설명 카드 n] 태그와 실제 카드 수가 어긋난 곳 */
export function checkCardSlots(body: string, cardCount: number, requested: number): ImageIssue[] {
  const slots = slotsIn(body);
  const wanted = Array.from({ length: cardCount }, (_, i) => cardSlot(i + 1));
  const missing = wanted.filter((s) => !slots.includes(s));
  const extra = slots.filter((s) => s.startsWith("[설명") && !wanted.includes(s));
  const issues: ImageIssue[] = [];
  if (missing.length) issues.push({ severity: "WARNING", message: `본문에 위치 태그가 없는 카드: ${missing.join(", ")}` });
  if (extra.length) issues.push({ severity: "WARNING", message: `카드가 없는 위치 태그: ${extra.join(", ")}` });
  if (cardCount < requested) issues.push({ severity: "INFO", message: `요청한 ${requested}장 중 ${cardCount}장만 있습니다. 카드를 직접 추가할 수 있습니다` });
  return issues;
}
