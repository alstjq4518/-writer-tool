import type { InfoCard } from "./infoCards";

/** 정보성 글 본문의 이미지 위치 태그: {썸네일}, {설명 카드 n}, {실제 사진 n} */
export const SLOT_TAG = /\{\s*(?:썸네일|설명\s*카드\s*\d+|실제\s*사진\s*\d+)[^{}\n]*\}/g;

export const THUMBNAIL_SLOT = "{썸네일}";
export const cardSlot = (n: number) => `{설명 카드 ${n}}`;
export const photoSlot = (n: number) => `{실제 사진 ${n}}`;

export type PhotoGuide = { slot: string; guide: string };

const PHOTO_SLOT_MAX = 2;
const DEFAULT_GUIDE = "주제와 맞는 부위가 잘 보이는 실제 사진";
const ANY_TAG = /^(?:\{\s*(썸네일|설명\s*카드|실제\s*사진)\s*(\d*)\s*:?\s*([^{}\n]*)\}|\[(사진)\s*(\d+)\s*:?\s*([^\]\n]*)\])$/;

const toBlocks = (body: string) =>
  body
    .replace(SLOT_TAG, (tag) => `\n\n${tag}\n\n`)
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

const isTag = (block: string) => ANY_TAG.test(block);
const isHeading = (block: string) => !block.includes("\n") && block.length <= 30 && !/[.!?…]["”’)]*$/.test(block);
const isListItem = (block: string) => /^\d{1,2}[).]\s/.test(block);

/** ratio(0~1)에 가까우면서 소제목 바로 뒤나 목록 중간이 아닌 자리에 태그를 넣는다. */
function insertAt(blocks: string[], tag: string, ratio: number): string[] {
  const target = ratio * blocks.length;
  const gaps = blocks
    .map((_, i) => i)
    .slice(1)
    .filter((i) => {
      const [prev, next] = [blocks[i - 1], blocks[i]];
      return !isTag(prev) && !isTag(next) && !isHeading(prev) && !(isListItem(prev) && isListItem(next));
    });
  const at = gaps.length ? gaps.reduce((best, i) => (Math.abs(i - target) < Math.abs(best - target) ? i : best)) : blocks.length;
  return [...blocks.slice(0, at), tag, ...blocks.slice(at)];
}

/**
 * AI가 준 본문의 위치 태그를 실제 카드·사진 안내와 정확히 맞춘다.
 * 카드가 없는 태그는 지우고, 태그가 없는 카드는 알맞은 자리에 넣고, 번호는 나온 순서대로 다시 매긴다.
 */
export function normalizeSlots(
  body: string,
  cards: { slot: number; card: InfoCard }[],
  guides: PhotoGuide[]
): { body: string; cards: InfoCard[]; guides: PhotoGuide[] } {
  const guideOf = (n: number, inline: string) =>
    inline.trim() || guides.find((g) => Number(g.slot.match(/\d+/)?.[0]) === n)?.guide || DEFAULT_GUIDE;

  // 번호를 다시 매기는 동안 카드와 사진을 가리키는 임시 표시
  const photos: string[] = [];
  const seen = new Set<number>();
  let blocks = toBlocks(body).flatMap((block) => {
    const m = block.match(ANY_TAG);
    if (!m) return [block];
    if (m[1] === "썸네일") return [];
    const n = Number(m[2] || m[5] || 0);
    if (m[1]?.startsWith("설명")) {
      const index = cards.findIndex((c, i) => c.slot === n && !seen.has(i));
      if (index < 0) return [];
      seen.add(index);
      return [cardSlot(index + 1)];
    }
    if (photos.length >= PHOTO_SLOT_MAX) return [];
    photos.push(guideOf(n, m[3] || m[6] || ""));
    return [photoSlot(photos.length)];
  });

  cards.forEach((_, i) => {
    if (!seen.has(i)) blocks = insertAt(blocks, cardSlot(i + 1), (i + 0.6) / (cards.length + 0.5));
  });
  if (!photos.length) {
    photos.push(guideOf(1, ""));
    blocks = insertAt(blocks, photoSlot(1), 0.5);
  }

  const order: InfoCard[] = [];
  blocks = blocks.map((block) => {
    const m = block.match(ANY_TAG);
    if (!m?.[1]?.startsWith("설명")) return block;
    order.push(cards[Number(m[2]) - 1].card);
    return cardSlot(order.length);
  });
  return {
    body: [THUMBNAIL_SLOT, ...blocks].join("\n\n"),
    cards: order,
    guides: photos.map((guide, i) => ({ slot: photoSlot(i + 1), guide })),
  };
}

/** 검수를 거친 본문의 위치 태그를 검수 전과 똑같은 목록으로 되돌린다. */
export function keepSlots(before: string, after: string): string {
  const source = toBlocks(before);
  const wanted = source.filter(isTag);
  const left = new Set(wanted);
  let blocks = toBlocks(after).filter((b) => !isTag(b) || left.delete(b));
  for (const tag of left) {
    blocks = tag === THUMBNAIL_SLOT ? [tag, ...blocks] : insertAt(blocks, tag, source.indexOf(tag) / source.length);
  }
  return blocks.join("\n\n");
}

export const slotsIn = (body: string) => toBlocks(body).filter((b) => isTag(b) && b.startsWith("{"));

/** 직접 추가한 카드의 태그를 본문에 넣는다. */
export const addCardSlot = (body: string, n: number) =>
  slotsIn(body).includes(cardSlot(n)) ? body : insertAt(toBlocks(body), cardSlot(n), 0.75).join("\n\n");

/** 지운 카드의 태그를 빼고 뒤 카드의 번호를 당긴다. */
export const removeCardSlot = (body: string, n: number) =>
  toBlocks(body)
    .filter((b) => b !== cardSlot(n))
    .map((b) => {
      const at = Number(b.match(/^\{설명 카드 (\d+)\}$/)?.[1] ?? 0);
      return at > n ? cardSlot(at - 1) : b;
    })
    .join("\n\n");

export const stripSlots = (body: string) => toBlocks(body).filter((b) => !(isTag(b) && b.startsWith("{"))).join("\n\n");
