import type { InfoCard } from "./infoCards";

/**
 * 정보성 글 본문의 이미지 위치 태그: [썸네일], [사진N: 설명], [설명 카드 N].
 * 예전 형식인 {썸네일}, {실제 사진 N}, {설명 카드 N}도 알아본다.
 */
export const SLOT_TAG =
  /\[\s*(?:썸네일\s*|(?:사진|설명\s*카드)\s*\d*[^\]\n]*)\]|\{\s*(?:썸네일\s*|(?:실제\s*사진|설명\s*카드)\s*\d*[^{}\n]*)\}/g;

const TAG_LINE = /^[[{]\s*(썸네일|(?:실제\s*)?사진|설명\s*카드)\s*(\d*)\s*:?\s*([^\]}\n]*)[\]}]$/;

export const THUMBNAIL_SLOT = "[썸네일]";
export const cardSlot = (n: number) => `[설명 카드 ${n}]`;

/** 본문 태그와 따로 보여 주던 사진 안내. 지금은 설명이 태그 안에 있어 비워 둔다. */
export type PhotoGuide = { slot: string; guide: string };

export const INFO_PHOTO_COUNT = 5;
/** AI가 사진 자리를 빠뜨렸을 때 쓰는, 어떤 주제에도 맞는 설명 */
const DEFAULT_CAPTIONS = [
  "해당 부위의 전반적인 상태",
  "증상이 생긴 부위와 맞닿은 이음새",
  "줄자로 해당 부위 크기를 재는 모습",
  "교체 여부를 가늠할 가장자리 상태",
  "마른 천과 점검 도구를 올려 둔 모습",
];
/** 사진 1~5가 놓일 본문 위치 (0~1) */
const PHOTO_SPOTS = [0.1, 0.3, 0.5, 0.7, 0.88];

type Tag = { kind: "thumbnail" | "photo" | "card"; n: number; caption: string };

function parseTag(block: string): Tag | null {
  const m = block.match(TAG_LINE);
  if (!m) return null;
  const kind = m[1] === "썸네일" ? "thumbnail" : m[1].startsWith("설명") ? "card" : "photo";
  return { kind, n: Number(m[2] || 0), caption: m[3].trim() };
}

/** 설명을 뺀 태그 이름. 같은 자리인지 비교할 때 쓴다. */
const nameOf = ({ kind, n }: Tag) => (kind === "thumbnail" ? THUMBNAIL_SLOT : kind === "card" ? cardSlot(n) : `[사진${n}]`);
const render = (tag: Tag) => (tag.kind === "photo" && tag.caption ? `[사진${tag.n}: ${tag.caption}]` : nameOf(tag));

/** 문단 단위로 나눈다. 문장 사이에 낀 태그도 따로 떼고, 태그는 지금 형식으로 통일한다. */
const toBlocks = (body: string) =>
  body
    .replace(SLOT_TAG, (tag) => `\n\n${tag}\n\n`)
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const tag = parseTag(b);
      return tag ? render(tag) : b;
    });

const isTag = (block: string) => parseTag(block) !== null;
const isHeading = (block: string) => !block.includes("\n") && block.length <= 30 && !/[.!…]["”’)]*$/.test(block);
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

/** 이미 있는 사진과 가장 멀리 떨어진 자리에 빠진 사진 태그를 채운다. */
function fillPhotos(blocks: string[]): string[] {
  let filled = blocks;
  for (;;) {
    const spots = filled.flatMap((b, i) => (parseTag(b)?.kind === "photo" ? [i / filled.length] : []));
    if (spots.length >= INFO_PHOTO_COUNT) return filled;
    const gap = (spot: number) => Math.min(1, ...spots.map((s) => Math.abs(s - spot)));
    const spot = PHOTO_SPOTS.reduce((best, s) => (gap(s) > gap(best) ? s : best));
    filled = insertAt(filled, "[사진0]", spot);
  }
}

/**
 * AI가 준 본문의 위치 태그를 썸네일 1개, 사진 5개, 실제 카드 수와 정확히 맞춘다.
 * photoOrder는 새 사진 번호 순서대로 적은 원래 번호다. 새로 채운 자리는 0이다.
 * 남는 태그는 지우고, 빠진 태그는 알맞은 자리에 넣고, 번호는 나온 순서대로 다시 매긴다.
 */
export function normalizeSlots(body: string, cards: { slot: number; card: InfoCard }[]): { body: string; cards: InfoCard[]; photoOrder: number[] } {
  const seen = new Set<number>();
  let photoCount = 0;
  let blocks = toBlocks(body).flatMap((block) => {
    const tag = parseTag(block);
    if (!tag) return [block];
    if (tag.kind === "thumbnail") return [];
    if (tag.kind === "photo") return ++photoCount > INFO_PHOTO_COUNT ? [] : [block];
    const index = cards.findIndex((c, i) => c.slot === tag.n && !seen.has(i));
    if (index < 0) return [];
    seen.add(index);
    return [cardSlot(index + 1)];
  });
  blocks = fillPhotos(blocks);
  cards.forEach((_, i) => {
    if (!seen.has(i)) blocks = insertAt(blocks, cardSlot(i + 1), (i + 0.6) / (cards.length + 0.5));
  });

  const order: InfoCard[] = [];
  const photoOrder: number[] = [];
  const used = new Set(blocks.map((b) => parseTag(b)?.caption));
  let photo = 0;
  blocks = blocks.map((block) => {
    const tag = parseTag(block);
    if (tag?.kind === "photo") {
      photo += 1;
      photoOrder.push(tag.n);
      // 자리에 맞는 기본 설명이 이미 있으면 쓰지 않은 다른 설명으로 채운다.
      const choices = [DEFAULT_CAPTIONS[photo - 1], ...DEFAULT_CAPTIONS];
      const caption = tag.caption || choices.find((c) => !used.has(c)) || choices[0];
      used.add(caption);
      return render({ ...tag, n: photo, caption });
    }
    if (tag?.kind !== "card") return block;
    order.push(cards[tag.n - 1].card);
    return cardSlot(order.length);
  });
  return { body: [THUMBNAIL_SLOT, ...blocks].join("\n\n"), cards: order, photoOrder };
}

/** 검수를 거친 본문의 위치 태그를 검수 전과 같은 목록으로 되돌린다. 다듬은 사진 설명은 받아들인다. */
export function keepSlots(before: string, after: string): string {
  const source = toBlocks(before);
  const left = new Map(source.flatMap((block) => {
    const tag = parseTag(block);
    return tag ? [[nameOf(tag), block] as const] : [];
  }));
  let blocks = toBlocks(after).flatMap((block) => {
    const tag = parseTag(block);
    if (!tag) return [block];
    const original = left.get(nameOf(tag));
    if (!original) return [];
    left.delete(nameOf(tag));
    return [tag.kind === "photo" && !tag.caption ? original : block];
  });
  for (const tag of left.values()) {
    blocks = tag === THUMBNAIL_SLOT ? [tag, ...blocks] : insertAt(blocks, tag, source.indexOf(tag) / source.length);
  }
  return blocks.join("\n\n");
}

/** 본문에 있는 태그 이름. 사진 설명은 뺀다. */
export const slotsIn = (body: string) =>
  toBlocks(body).flatMap((b) => {
    const tag = parseTag(b);
    return tag ? [nameOf(tag)] : [];
  });

export type PhotoSlot = { n: number; caption: string };

/** 본문의 [사진N: 설명] 태그를 번호와 설명으로 뽑는다. 같은 번호가 두 번 나오면 처음 것만 쓴다. */
export const photoSlots = (body: string): PhotoSlot[] =>
  toBlocks(body)
    .flatMap((b) => {
      const tag = parseTag(b);
      return tag?.kind === "photo" ? [{ n: tag.n, caption: tag.caption }] : [];
    })
    .filter((slot, i, all) => slot.n > 0 && all.findIndex((s) => s.n === slot.n) === i);

/** 직접 추가한 카드의 태그를 본문에 넣는다. */
export const addCardSlot = (body: string, n: number) =>
  slotsIn(body).includes(cardSlot(n)) ? body : insertAt(toBlocks(body), cardSlot(n), 0.75).join("\n\n");

/** 지운 카드의 태그를 빼고 뒤 카드의 번호를 당긴다. */
export const removeCardSlot = (body: string, n: number) =>
  toBlocks(body)
    .flatMap((b) => {
      const tag = parseTag(b);
      if (tag?.kind !== "card" || tag.n < n) return [b];
      return tag.n === n ? [] : [cardSlot(tag.n - 1)];
    })
    .join("\n\n");

/** 위치 태그를 빼고, 태그가 있던 자리의 빈 줄도 하나로 줄인다. */
export const stripSlots = (body: string) => toBlocks(body).filter((b) => !isTag(b)).join("\n\n");
