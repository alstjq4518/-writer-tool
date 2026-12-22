import { BRANDS, FACT_FIELDS, getBrand, type FieldInput, type GenerateInput } from "../config/brands";
import { splitSentences, unwrapMobile } from "./mobileFormat";

/** 사진 1장 아래에 쓸 수 있는 최대 문장 수. 2문단 × 2문장 */
export const PHOTO_SENTENCE_MAX = 4;
/** 긴 문장은 모바일 줄바꿈에서 따로 떨어지므로 2문단보다 1개 여유를 둔다. */
const PHOTO_PARAGRAPH_MAX = 3;

export type Phase = { heading: string; from: number; to: number };

/** 소제목별 사진 구간. 10장이면 1~2 / 3~6 / 7~10 */
export function photoPhases(input: FieldInput): Phase[] {
  const isRepair = input.itemId === "doorlock-repair" || input.itemId === "doorlock-open";
  const processEnd = Math.ceil(input.photoCount * 0.6);
  return [
    { heading: "원인 진단", from: 1, to: 2 },
    { heading: isRepair ? "작업 과정" : "교체 과정", from: 3, to: processEnd },
    { heading: "마감 확인", from: processEnd + 1, to: input.photoCount },
  ];
}

/** 현장 글의 끝인사. AI가 쓰지 않고 복사할 때 붙인다. */
export function farewell(input: GenerateInput): string {
  const name = input.mode === "field" ? getBrand(input.brandId)?.name : undefined;
  if (!name) return "";
  const hasFinal = (name.charCodeAt(name.length - 1) - 0xac00) % 28 !== 0;
  return `이상 ${name}${hasFinal ? "이었" : "였"}습니다. 감사합니다.`;
}

const FAREWELL = new RegExp(
  `이상,?\\s*(?:${BRANDS.map((b) => b.name).join("|")})(?:이었|였)습니다[.!]?(?:\\s*감사합니다[.!]?)?`,
  "g"
);

/** 해시태그와 끝인사는 따로 붙이므로 AI가 본문에 넣었으면 뺀다. */
export function stripTail(text: string): string {
  return text
    .replace(/^[^\S\n]*#[^\s#]+(?:\s+#[^\s#]+)*[^\S\n]*$/gm, "")
    .replace(FAREWELL, "")
    .replace(/(?:^|\n)\s*감사합니다[.!]?\s*$/, "")
    .trim();
}

/** 메모에 없으면 쓰지 않는 도구·장비·공법명과 보수 방식 */
const UNCONFIRMED_TERMS =
  /흡입\s*(?:장비|기)|진공\s*청소기|집진기|샌딩|수평계|레이저\s*(?:레벨|수평)기?|고무\s*(?:헤라|망치)|헤라|스펀지|스크래퍼|그라인더|커팅기|타일\s*커터|전동\s*(?:드릴|드라이버|공구)|해머\s*드릴|함마\s*드릴|실리콘\s*건|(?:접착제?|본드|에폭시|충전재)\s*주입|주입식?\s*(?:보수|공법|시공)/g;

const squash = (text: string) => text.replace(/\s/g, "");

/** 제목 줄을 뺀, 실제 작업 내용으로 적힌 입력 */
function workText(input: FieldInput): string {
  return [input.memo.replace(/^글 제목:.*$/m, ""), ...FACT_FIELDS.map((f) => input.facts[f.key])].join("\n");
}

/** 입력에 없는데 글에 나온 도구·공법명. 정보성 글은 특정 현장이 아니므로 보지 않는다. */
export function unconfirmedTerms(body: string, input: GenerateInput): string[] {
  if (input.mode === "info") return [];
  const source = squash(`${input.title}\n${workText(input)}`);
  const found = Array.from(body.matchAll(UNCONFIRMED_TERMS), (m) => m[0]);
  return Array.from(new Set(found)).filter((t) => !source.includes(squash(t)));
}

/** "완전히 마른 뒤"처럼 건조·경화 상태를 말하는 표현은 과장이 아니다. */
export const EXAGGERATION =
  /확실(?:하게|히)|전혀|완전히(?!\s*(?:마르|마른|말라|말린|굳|건조|경화|양생))|완전하게|절대로?\s*(?:생기|발생|재발|없)|영구적(?:으로)?|100\s*%/g;

/** 뜻이 바뀔 일이 없어 자동으로 바꾸는 오타. AI 출력에 바로 적용하고, 직접 고친 글에서는 경고한다. */
export const TYPOS: { pattern: RegExp; to: string }[] = [
  { pattern: /바닥\s*지문/g, to: "바닥 지면" },
  { pattern: /바닥 면(?=[은이을에의과도\s,.]|$)/gm, to: "바닥면" },
  { pattern: /맞추어(?=집니다|졌|져|지)/g, to: "맞춰" },
  { pattern: /물려두/g, to: "물려 두" },
  { pattern: /깨끗히/g, to: "깨끗이" },
  { pattern: /진행후/g, to: "진행 후" },
];

export const AWKWARD: { pattern: RegExp; fix: string }[] = [
  { pattern: /대충\s*덮지/g, fix: "그 표현을 빼거나 실제로 한 작업으로 바꾸기" },
  { pattern: /깨져\s*나가면서/g, fix: "'깨지면서'로 바꾸기" },
  { pattern: /마음\s*놓이고/g, fix: "그 표현을 빼고 담백하게 쓰기" },
  { pattern: /실\s*때,\s*편하실\s*때/g, fix: "'~실 때'를 한 번만 남기기" },
  { pattern: /,\s*그리고\s[^.!?\n]*입니다/g, fix: "'~에서 ~까지 방문해 시공합니다'처럼 서술형으로 바꾸기" },
  {
    pattern: /줄눈\s*가루(?=[^.!?\n]{0,25}(?:닦|훔|스펀지))|(?<=(?:닦|훔|스펀지)[^.!?\n]{0,25})줄눈\s*가루/g,
    fix: "'줄눈 잔여물'로 바꾸기",
  },
];

/** 현재형으로 적힌 시공 동작 */
export const PRESENT_WORK =
  /(?:바릅니다|붙입니다|채웁니다|갈아냅니다|닦아냅니다|걷어냅니다|떼어냅니다|뜯어냅니다|발라요|붙여요|채워요|갈아내요|닦아내요|걷어내요|떼어내요|뜯어내요)(?=\s*[.!~]|\s*$)/gm;

const REPEATED_IDEAS: { label: string; pattern: RegExp }[] = [
  { label: "바탕을 정리하지 않으면 접착이 약해진다", pattern: /(?:접착|밀착|부착)[^.!?\n]*(?:떨어지|떨어질|약해|안\s|않|못|방해|어렵)/ },
  { label: "줄눈이 물기를 막는다", pattern: /줄눈[^.!?\n]*(?:물기|수분|습기|물이)[^.!?\n]*(?:막|차단|스며|들어가|침투)/ },
  { label: "단차 없이 평평하다", pattern: /단차(?:가|는)?\s*(?:없|생기지|나지)|평평|평탄/ },
];
const IDEA_MAX = 2;

function similarity(a: string, b: string): number {
  const grams = (t: string) => new Set(Array.from({ length: t.length - 1 }, (_, i) => t.slice(i, i + 2)));
  const [x, y] = [grams(a), grams(b)];
  const shared = [...x].filter((g) => y.has(g)).length;
  return (2 * shared) / (x.size + y.size);
}

/** 같은 뜻을 되풀이한 곳의 설명 */
export function findRepeats(plainBody: string): string[] {
  const sentences = plainBody
    .split(/\n+/)
    .flatMap(splitSentences)
    .map((s) => s.trim())
    .filter((s) => squash(s).length >= 14);
  const repeats: string[] = [];
  sentences.forEach((s, i) => {
    const earlier = sentences.slice(0, i).find((e) => similarity(squash(e), squash(s)) >= 0.65);
    if (earlier) repeats.push(`"${s}"`);
  });
  for (const { label, pattern } of REPEATED_IDEAS) {
    const count = sentences.filter((s) => pattern.test(s)).length;
    if (count > IDEA_MAX) repeats.push(`'${label}'는 설명 ${count}번`);
  }
  return repeats;
}

export const isLongSection = (s: PhotoSection) => s.sentences > PHOTO_SENTENCE_MAX || s.paragraphs > PHOTO_PARAGRAPH_MAX;

type PhotoSection = { no: number; heading: string; sentences: number; paragraphs: number };

/** 사진별로 어느 소제목 아래에 있고 설명이 몇 문장인지 센다. */
export function photoSections(body: string, headings: string[] = []): PhotoSection[] {
  const sections: PhotoSection[] = [];
  let heading = "";
  let current: PhotoSection | null = null;
  for (const block of unwrapMobile(body).split("\n\n")) {
    const tag = block.match(/^\[사진\s*(\d+)/);
    if (tag) {
      current = { no: Number(tag[1]), heading, sentences: 0, paragraphs: 0 };
      sections.push(current);
      continue;
    }
    const text = block.replace(/^(?:[QA]\d*\s*[.:]|\d{1,2}[).])\s*/, "");
    const isHeading = text === block && !/[.!?…]["'”’)]*$/.test(text) && text.length <= 30;
    if (/^\[전후 비교 사진/.test(block) || isHeading) {
      if (isHeading) heading = headings.find((h) => block.includes(h)) ?? heading;
      current = null;
      continue;
    }
    if (current) {
      current.sentences += splitSentences(text).length;
      current.paragraphs += 1;
    }
  }
  return sections;
}

const SPACES = ["거실", "주방|부엌", "욕실|화장실", "베란다|발코니", "현관", "안방|침실", "다용도실|세탁실"];

/** 제목에 공간이 둘 이상 있을 때, 작업 내용에 적힌 것과 적히지 않은 것으로 나눈다. */
export function titleSpaces(input: GenerateInput): { worked: RegExp[]; unknown: string[] } {
  if (input.mode === "info") return { worked: [], unknown: [] };
  const work = workText(input);
  const inTitle = SPACES.map((s) => new RegExp(s)).filter((p) => p.test(input.title));
  if (inTitle.length < 2) return { worked: [], unknown: [] };
  return {
    worked: inTitle.filter((p) => p.test(work)),
    unknown: inTitle.filter((p) => !p.test(work)).map((p) => input.title.match(p)?.[0] ?? ""),
  };
}
