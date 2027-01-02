import { SLOT_TAG } from "./slotTags";

/** 네이버 모바일 화면 기준 한 줄 길이 (공백 포함) */
const LINE_MIN = 15;
const LINE_IDEAL = 19;
const LINE_MAX = 22;
const CHUNK_MAX_LINES = 4;
const CHUNK_MAX_SENTENCES = 2;

/** 현장 글의 동영상 자리. 예: [동영상: 시공 전 - 들뜬 타일을 밟는 모습] */
export const VIDEO_TAG = /\[\s*동영상[^\]\n]*\]/g;

const PHOTO_TAG_LINE = /\[(?:사진\s*\d+|전후 비교 사진|\s*동영상)[^\]\n]*\]/g;
export const ITEM_START = /^(?:\d{1,2}[).]\s|[①-⑳✓✔•·-]\s*|[QA]\d*\s*[.:]\s*)/;
const SENTENCE_END = /[.!?…]["'”’)]*$/;

/** fixed: 자르지 않는 줄(소제목, 사진 태그, 해시태그), text: 일반 문단이나 목록 한 항목 */
type Block = { kind: "fixed" | "text"; text: string };

const lengthOf = (text: string) => Array.from(text).length;

/** headings: 이번 글에 확정된 소제목. 본문과 붙어 있어도 소제목으로 본다. */
function parseBlocks(body: string, headings: string[] = []): Block[] {
  const blocks: Block[] = [];
  const paragraphs = body
    .replace(/\r\n?/g, "\n")
    .replace(PHOTO_TAG_LINE, (tag) => `\n\n${tag}\n\n`)
    .replace(SLOT_TAG, (tag) => `\n\n${tag}\n\n`)
    .split(/\n\s*\n/);

  for (const paragraph of paragraphs) {
    const lines = paragraph.split("\n").map((l) => l.trim()).filter(Boolean);
    let text = "";
    const flush = () => {
      if (text) blocks.push({ kind: "text", text });
      text = "";
    };
    lines.forEach((line, i) => {
      const plain = !SENTENCE_END.test(line) && !ITEM_START.test(line) && lengthOf(line) <= 30;
      // 이미 줄바꿈된 문단의 첫 줄을 소제목으로 오해하지 않도록, 혼자 있는 줄이거나
      // 뒤에 줄바꿈되지 않은 긴 문장이 이어질 때만 소제목으로 본다.
      const isHeading =
        i === 0 && plain && (lines.length === 1 || headings.includes(line) || lines.slice(1).some((l) => lengthOf(l) > 30));
      if (isHeading || /^(?:\[(?:사진\s*\d+|설명\s*카드|썸네일|전후 비교 사진|\s*동영상)[^\]]*\]|\{[^{}]*\})$/.test(line) || /^#[^\s#]/.test(line)) {
        flush();
        blocks.push({ kind: "fixed", text: line });
        return;
      }
      if (ITEM_START.test(line)) flush();
      text = text ? `${text} ${line}` : line;
    });
    flush();
  }
  return blocks;
}

function lineCost(words: string[], start: number, end: number, isLast: boolean): number {
  const length = lengthOf(words.slice(start, end).join(" "));
  const last = words[end - 1];
  let cost = 0;
  if (length > LINE_MAX) cost += end - start === 1 ? 0 : 100 + (length - LINE_MAX) ** 2 * 20;
  else if (isLast) cost += length < 8 ? (8 - length) ** 2 : 0;
  else cost += length < LINE_MIN ? (LINE_MIN - length) ** 2 * 2 + 16 : (LINE_IDEAL - length) ** 2;
  // 짧은 어절이 한 줄에 혼자 남는 경우
  if (end - start === 1 && lengthOf(last.replace(/[.!?,…]/g, "")) <= 2) cost += 150;
  if (!isLast) {
    // "이 / 타일", "할 / 수 있습니다"처럼 붙어 읽는 말 사이는 피한다.
    if (lengthOf(last) === 1) cost += 30;
    if (/^(?:수|것|때|등|뿐|줄|데|만)(?:[은는이가을를도에]|입니다|이에요)?[.,]?$/.test(words[end])) cost += 30;
    if (/,$/.test(last)) cost -= 20;
  }
  return cost;
}

/** 어절을 자르지 않고 줄 길이가 고르게 되도록 나눈다. */
export function wrapLine(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= words.length; end++) {
    best[end] = { cost: Infinity, from: end - 1 };
    for (let start = end - 1; start >= 0; start--) {
      const cost = best[start].cost + lineCost(words, start, end, end === words.length);
      if (cost < best[end].cost) best[end] = { cost, from: start };
      if (lengthOf(words.slice(start, end).join(" ")) > LINE_MAX * 2) break;
    }
  }
  const lines: string[] = [];
  for (let end = words.length; end > 0; end = best[end].from) lines.unshift(words.slice(best[end].from, end).join(" "));
  return lines;
}

export const splitSentences = (text: string) => text.split(/(?<=[가-힣)\]"”'’%][.!?…]+["”'’)]*)\s+(?!(?:하고|라고|라는|이라는|하며)\s)/).filter(Boolean);

/** 줄바꿈된 본문을 문단당 한 줄로 되돌린다. 검수와 자동 교정은 이 형태를 기준으로 한다. */
export function unwrapMobile(body: string): string {
  return parseBlocks(body).map((b) => b.text).join("\n\n");
}

/** 네이버 모바일용 짧은 줄바꿈. 여러 번 적용해도 결과가 같다. */
export function formatForMobile(body: string, headings: string[] = []): string {
  const chunks: string[] = [];
  for (const block of parseBlocks(body, headings)) {
    if (block.kind === "fixed") {
      chunks.push(block.text);
      continue;
    }
    let lines: string[] = [];
    let sentences = 0;
    for (const sentence of splitSentences(block.text)) {
      const wrapped = wrapLine(sentence);
      if (lines.length && (sentences >= CHUNK_MAX_SENTENCES || lines.length + wrapped.length > CHUNK_MAX_LINES)) {
        chunks.push(lines.join("\n"));
        lines = [];
        sentences = 0;
      }
      lines.push(...wrapped);
      sentences += 1;
    }
    if (lines.length) chunks.push(lines.join("\n"));
  }
  return chunks.join("\n\n");
}
