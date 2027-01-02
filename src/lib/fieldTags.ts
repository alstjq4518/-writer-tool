import { getBrand, type FieldInput, type GenerateInput } from "../config/brands";
import { photoPhases } from "./bodyRules";
import { ITEM_START, VIDEO_TAG, formatForMobile, unwrapMobile } from "./mobileFormat";

/**
 * 현장 글의 위치 태그. 정보성 글에는 쓰지 않는다.
 * 순서: [썸네일] → 도입 → [전후 비교 사진] → [사진1: 장면]~[사진N: 장면] → [전후 비교 사진] → 마무리 → [문의 링크]
 * 동영상 자리를 켠 글에는 [동영상: 시공 전 - 설명]과 [동영상: 시공 후 - 설명]이 AI가 둔 자리에 하나씩 더 있다.
 */
const THUMBNAIL = "[썸네일]";
const COMPARE = "[전후 비교 사진]";
export const LINK_TAG = "[문의 링크]";

const ANY_THUMBNAIL = /\[\s*썸네일\s*\]/g;
const ANY_COMPARE = /\[\s*전후\s*비교\s*사진[^\]\n]*\]/g;
const ANY_LINK = /\[\s*문의\s*링크[^\]\n]*\]/g;
const ANY_PHOTO = /\[\s*사진\s*(\d+)\s*(?::\s*([^\]\n]*?))?\s*\]/g;

/** 글에 둘 태그. front는 도입 뒤, back은 마지막 사진 뒤의 [전후 비교 사진] */
export type FieldTags = { thumbnail: boolean; front: boolean; back: boolean; link: boolean };

/** 새로 쓴 글에 넣는 태그. 워밍업 글에는 링크를 넣지 않으므로 [문의 링크]도 뺀다. */
export const newFieldTags = (input: FieldInput): FieldTags => ({ thumbnail: true, front: true, back: true, link: !input.warmup });

/** 앞뒤 자리 설명. 초안 지침과 검수 경고에 똑같이 쓴다. */
export const FRONT_POSITION = "도입 두 번째 문단 바로 뒤, 세 번째 문단과 첫 소제목과 [사진1]보다 앞(도입이 한 문단뿐이면 그 문단 바로 뒤)";
export const BACK_POSITION = "마지막 사진의 설명이 끝난 바로 뒤, 체크리스트·관리 팁·방문 안내 같은 마무리보다 앞";

export const VIDEO_BEFORE_POSITION = "도입이 아니라 첫 소제목 아래에서 시공 전 증상을 설명한 문단 바로 뒤, 둘째 소제목보다 앞";
export const VIDEO_AFTER_POSITION = "마지막 소제목 아래에서 작업 완료 테스트나 마감 확인을 설명한 문단 바로 뒤, 마무리보다 앞";

/** 본문에 있는 시공 전·후 동영상 자리의 수 */
export function countVideoTags(body: string): { before: number; after: number } {
  const tags = body.match(VIDEO_TAG) ?? [];
  const count = (stage: RegExp) => tags.filter((t) => stage.test(t)).length;
  return { before: count(/동영상\s*:\s*시공\s*전/), after: count(/동영상\s*:\s*시공\s*후/) };
}

/** 동영상 자리를 끈 글에 AI가 넣은 동영상 태그를 뺀다. */
export const withoutVideoTags = (body: string) => body.replace(VIDEO_TAG, "\n\n").replace(/\n{3,}/g, "\n\n").trim();

/** 태그 안쪽 띄어쓰기를 통일하고 한 줄에 하나씩 떼어 놓는다. */
const tidy = (body: string) =>
  body
    .replace(ANY_PHOTO, (_, n, caption) => (caption ? `[사진${Number(n)}: ${caption}]` : `[사진${Number(n)}]`))
    .replace(ANY_THUMBNAIL, `\n\n${THUMBNAIL}\n\n`)
    .replace(ANY_COMPARE, `\n\n${COMPARE}\n\n`)
    .replace(ANY_LINK, `\n\n${LINK_TAG}\n\n`);

/** 프로그램이 넣고 AI에게는 보내지 않는 [썸네일]과 [문의 링크]를 뺀 본문 */
export const withoutProgramTags = (body: string) =>
  body.replace(ANY_THUMBNAIL, "").replace(ANY_LINK, "").replace(/\n{3,}/g, "\n\n").trim();

export const hasLinkTag = (body: string) => body.search(ANY_LINK) >= 0;

const isPhoto = (block: string) => /^\[사진\d/.test(block);
const isVideo = (block: string) => block.search(VIDEO_TAG) === 0;
const isMedia = (block: string) => isPhoto(block) || isVideo(block) || block === COMPARE;
/** 정해진 소제목과 다른 소제목을 썼어도 알아본다. */
const isHeading = (b: string, headings: string[]) =>
  headings.includes(b) || (!b.includes("\n") && b.length <= 30 && !ITEM_START.test(b) && !/[.!?…~]["'”’)]*$/.test(b));

/** 사이에 본문 문단 없이 이어진 사진·동영상 태그의 짝. 소제목만 끼어 있는 것도 이어진 것으로 본다. */
export function adjacentMedia(body: string, input: FieldInput): string[] {
  const headings = photoPhases(input).map((p) => p.heading);
  const pairs: string[] = [];
  let last = "";
  for (const block of unwrapMobile(tidy(withoutProgramTags(body))).split("\n\n").filter(Boolean)) {
    if (isMedia(block)) {
      if (last) pairs.push(`${last} → ${block}`);
      last = block;
    } else if (!isHeading(block, headings)) last = "";
  }
  return pairs;
}

/** 본문에 지금 있는 태그. 손으로 지운 태그를 검수에서 다시 넣지 않으려고 쓴다. */
export function fieldTagsIn(body: string): FieldTags {
  const text = tidy(body);
  const compares = Array.from(text.matchAll(ANY_COMPARE), (m) => m.index);
  const lastPhoto = Math.max(-1, ...Array.from(text.matchAll(ANY_PHOTO), (m) => m.index));
  const isAfter = (at: number) => lastPhoto >= 0 && at > lastPhoto;
  return {
    thumbnail: text.includes(THUMBNAIL),
    front: compares.length > 1 || compares.some((at) => !isAfter(at)),
    back: compares.length > 1 || compares.some(isAfter),
    link: text.includes(LINK_TAG),
  };
}

/** 도입 두 번째 문단 바로 뒤. blocks에는 사진과 동영상 말고 다른 태그가 없어야 한다. */
function frontIndex(blocks: string[], input: FieldInput): number {
  const headings = photoPhases(input).map((p) => p.heading);
  const introEnd = blocks.findIndex((b) => isPhoto(b) || isVideo(b) || isHeading(b, headings));
  return Math.min(introEnd < 0 ? blocks.length : introEnd, 2);
}

/**
 * 마지막 사진의 설명 뒤, 마무리 앞. 앞뒤가 모두 본문 문단인 자리만 골라 다른 사진·동영상 태그와 붙지 않게 한다.
 * AI가 알맞은 자리에 두었으면 그대로 두고, 아니면 시공 후 동영상의 설명 뒤, 그다음 첫 설명 문단 뒤를 찾는다.
 */
function backIndex(blocks: string[], placed: number[], input: FieldInput): number {
  const start = blocks.findLastIndex(isPhoto) + 1;
  if (!start) return blocks.length;
  const headings = photoPhases(input).map((p) => p.heading);
  const name = getBrand(input.brandId)?.name ?? "\n";
  const isClosing = (b: string) => ITEM_START.test(b) || b.replace(/\n/g, " ").includes(name);
  const isText = (b: string | undefined) => b !== undefined && !isMedia(b) && !isHeading(b, headings);
  const isItem = (b: string) => ITEM_START.test(b);
  const closingAt = blocks.findIndex((b, i) => i >= start && isClosing(b));
  const end = closingAt < 0 ? blocks.length : closingAt;
  const fits = blocks.map((_, at) => at).filter((at) => at > start && isText(blocks[at - 1]) && isText(blocks[at]) && !(isItem(blocks[at - 1]) && isItem(blocks[at])));
  const before = fits.filter((at) => at <= end);
  const video = blocks.findLastIndex(isVideo);
  const best = placed.find((at) => before.includes(at)) ?? before.find((at) => at > video) ?? before[0] ?? fits[0];
  if (best !== undefined) return best;
  // 사이에 둘 문단이 없으면 예전 자리에 두고, 검수에서 문단을 보태게 한다.
  return start + 1 < blocks.length && !isClosing(blocks[start]) ? start + 1 : start;
}

/**
 * 현장 글을 모바일 줄바꿈으로 정리하고 위치 태그를 정해진 자리에 둔다. 사진 태그는 옮기지 않는다.
 * tags를 주지 않으면 본문에 있는 태그만 제자리로 옮기고 새로 넣지 않는다.
 */
export function placeFieldTags(source: string, input: GenerateInput, tags?: FieldTags): string {
  if (input.mode !== "field") return formatForMobile(source);
  const want = tags ?? fieldTagsIn(source);
  const blocks: string[] = [];
  /** AI가 [전후 비교 사진]을 둔 자리 */
  const placed: number[] = [];
  for (const block of formatForMobile(tidy(source), photoPhases(input).map((p) => p.heading)).split("\n\n")) {
    if (block === COMPARE) placed.push(blocks.length);
    else if (block && block !== THUMBNAIL && block !== LINK_TAG) blocks.push(block);
  }
  const front = frontIndex(blocks, input);
  // 앞자리가 밀리지 않도록 뒤쪽부터 넣는다.
  if (want.back) blocks.splice(Math.max(front, backIndex(blocks, placed, input)), 0, COMPARE);
  if (want.front) blocks.splice(front, 0, COMPARE);
  return [...(want.thumbnail ? [THUMBNAIL] : []), ...blocks, ...(want.link ? [LINK_TAG] : [])].join("\n\n");
}

/** 위치 태그가 정해진 자리와 다른 곳에 있거나 더 많이 들어갔는지. 손으로 지운 태그는 문제 삼지 않는다. */
export function isTagMisplaced(body: string, input: FieldInput): boolean {
  if (!Object.values(fieldTagsIn(body)).some(Boolean)) return false;
  return formatForMobile(tidy(body), photoPhases(input).map((p) => p.heading)) !== placeFieldTags(body, input);
}
