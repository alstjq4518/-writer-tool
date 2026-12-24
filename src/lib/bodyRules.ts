import { BRANDS, FACT_FIELDS, LIMITS, STIFF_PHRASES, getBrand, type FieldInput, type GenerateInput } from "../config/brands";
import { ITEM_START, splitSentences, unwrapMobile, wrapLine } from "./mobileFormat";
import { headingSet } from "./variation";

/** 사진 1장 아래에 쓸 수 있는 최대 문장 수 */
export const PHOTO_SENTENCE_MAX = 3;
/** 긴 문장은 모바일 줄바꿈에서 따로 떨어지므로 2문단보다 1개 여유를 둔다. */
const PHOTO_PARAGRAPH_MAX = 3;

export type Phase = { heading: string; from: number; to: number };

/**
 * 메모에 적힌 사진별 장면. "사진1: 들뜬 타일"이나 "사진 순서" 아래의 "1. 들뜬 타일" 형식을 알아본다.
 * 1번부터 빠짐없이 이어질 때만 쓰고, 아니면 빈 배열이다.
 */
export function memoPhotos(memo: string): string[] {
  const clean = (m: RegExpMatchArray) => ({ no: Number(m[1]), text: m[2].replace(/^[\s:：.)\]\-–]+|[\s,/\]]+$/g, "") });
  const tagged = Array.from(
    memo.matchAll(/사진\s*(\d{1,2})(?!\d|\s*(?:장|매|개))\s*번?\s*([^\n]*?)(?=[\s,/[]*사진\s*\d|\n|$)/g),
    clean
  );
  const listed = memo.match(/사진\s*(?:순서|목록|설명)[^\n]*\n((?:\s*\d{1,2}\s*[.)][^\n]*(?:\n|$))+)/)?.[1] ?? "";
  const photos = tagged.length ? tagged : Array.from(listed.matchAll(/^\s*(\d{1,2})\s*[.)]\s*([^\n]+)$/gm), clean);
  const isOrdered = photos.length >= LIMITS.photoMin && photos.length <= LIMITS.photoMax && photos.every((p, i) => p.no === i + 1 && p.text);
  return isOrdered ? photos.map((p) => p.text) : [];
}

/** 이번 글의 사진 수와 맞는, 메모에 적힌 사진별 장면 */
export function orderedPhotos(input: FieldInput): string[] {
  const photos = memoPhotos(input.memo);
  return photos.length === input.photoCount ? photos : [];
}

const WORK_STEP =
  /분리|제거|걷어|떼어|뜯|갈아|긁어|연삭|접착|본드|몰탈|도포|바르|바른|붙이|붙임|부착|클립|줄눈|실리콘|타공|설치|결선|연결|조립|고정|재단|절단|시공|교체/;
const NOT_STEP = /완료|완성|최종|마친|전체\s*모습|상태|확인|점검|테스트|(?:시공|작업|교체|설치|분리|제거|고정)\s*(?:전|후|뒤)|(?:한|된|인|은|낸)\s*(?:뒤|후|모습)/;
/** 아직 진행 중인 시공 단계를 찍은 장면인지. "줄눈 시공 완료"처럼 끝난 상태는 아니다. */
export const isWorkStep = (caption: string) => WORK_STEP.test(caption) && !NOT_STEP.test(caption);

/**
 * 확정된 소제목별 사진 구간. 메모에 사진 순서가 있으면 시공이 시작되고 끝나는 사진에 경계를 맞춘다.
 * 없으면 앞(확인) 2 : 중간(작업) 6 : 뒤(완료) 2로 나눠, 줄눈 같은 시공 단계가 완료 소제목으로 밀리지 않게 한다.
 */
export function photoPhases(input: FieldInput): Phase[] {
  const [check, work, finish] = headingSet(input);
  const count = input.photoCount;
  const steps = orderedPhotos(input).map(isWorkStep);
  const hasSteps = steps.includes(true);
  const checkEnd = Math.min(count - 2, Math.max(1, hasSteps ? steps.indexOf(true) : Math.round(count * 0.2)));
  const workEnd = Math.min(count - 1, Math.max(checkEnd + 1, hasSteps ? steps.lastIndexOf(true) + 1 : Math.round(count * 0.8)));
  return [
    { heading: check, from: 1, to: checkEnd },
    { heading: work, from: checkEnd + 1, to: workEnd },
    { heading: finish, from: workEnd + 1, to: count },
  ];
}

const captionsOf = (body: string) =>
  Array.from(body.matchAll(/\[사진\s*(\d+)\s*:\s*([^\]]*)\]/g), (m) => ({ no: Number(m[1]), text: m[2].trim() }));

/** 완료 소제목 아래에 들어간 시공 단계 사진 */
export function lateSteps(body: string, input: FieldInput): string[] {
  const { from } = photoPhases(input)[2];
  return captionsOf(body).filter((c) => c.no >= from && isWorkStep(c.text)).map((c) => `사진${c.no}(${c.text})`);
}

/** 메모에 적힌 같은 번호의 장면과 낱말이 하나도 겹치지 않는 사진 */
export function shuffledPhotos(body: string, input: FieldInput): string[] {
  const source = orderedPhotos(input);
  const captions = captionsOf(body);
  return source.flatMap((text, i) => {
    const caption = captions.find((c) => c.no === i + 1)?.text;
    const words = text.split(/[^가-힣A-Za-z0-9]+/).filter((w) => w.length >= 2).map((w) => w.slice(0, 2));
    return caption && words.length && !words.some((w) => squash(caption).includes(w)) ? [`사진${i + 1}(메모: ${text})`] : [];
  });
}

/** 참고용 문구를 거의 그대로 옮긴 부분. 없으면 빈 문자열 */
export function copiedPhrase(body: string, source: string): string {
  const [text, origin] = [squash(body), squash(source)];
  for (let i = 0; i + COPY_LENGTH <= origin.length; i++) {
    const part = origin.slice(i, i + COPY_LENGTH);
    if (text.includes(part)) return part;
  }
  return "";
}
const COPY_LENGTH = 10;

/** 집수리 업체는 교체·시공만 하므로 쓰지 않는 말. "집수리", "유지보수", "보수적"은 뺀다. */
export const REPAIR_WORD = /(?<!집\s?)수리|(?<!유지\s?)보수(?!적)/g;

/** 집수리 업체의 해시태그에서 수리·보수를 교체로 바꾸고, 그 결과 같아진 태그는 하나만 남긴다. */
export const replaceRepairTags = (tags: string[], brandId: string): string[] =>
  brandId === "doorlockhero" ? tags : Array.from(new Set(tags.map((t) => t.replace(/교체\s*(?:수리|보수)/g, "교체").replace(REPAIR_WORD, "교체"))));

/** 입력에 없으면 쓰지 않는 장소·품목 */
export function unlistedWords(text: string, input: FieldInput): string[] {
  const source = `${input.title}\n${input.location}\n${workText(input)}`;
  return Array.from(new Set(text.match(/점포|상가|조명|전등/g) ?? [])).filter((w) => !source.includes(w));
}

/** 규격·치수·수량·단차를 다루는 문단 수 */
export const measureParagraphs = (plainBody: string) =>
  plainBody.split(/\n\s*\n/).filter((p) => /규격|치수|수량|단차|실측|두께|간격|\d\s*(?:각|mm|cm|장|인치)/.test(p)).length;

/** 집수리 업체는 첫 화면에서 보이도록 늘 [사진1]보다 위에 둔다. */
const HOME_COMPARE_POSITIONS = [
  "도입 첫 2~3줄 바로 뒤(남은 도입 문단보다 앞)",
  "도입 요약이 끝난 뒤, 첫 소제목 바로 앞",
  "첫 소제목 바로 아래, 단계 설명과 [사진1]보다 앞",
];
const DOORLOCK_COMPARE_POSITIONS = ["도입부 바로 뒤, 첫 소제목 앞", "마지막 사진 설명 뒤, 마무리 문단 앞"];

export const comparePosition = (input: FieldInput) =>
  (input.brandId === "doorlockhero" ? DOORLOCK_COMPARE_POSITIONS : HOME_COMPARE_POSITIONS)[input.style.compare];

/** [전후 비교 사진]이 정해진 자리와 다른 곳에 있는지. 넣지 않은 글은 문제 삼지 않는다. */
export function isCompareMisplaced(body: string, input: FieldInput): boolean {
  const at = body.indexOf("[전후 비교 사진");
  if (at < 0) return false;
  const photos = Array.from(body.matchAll(/\[사진\s*\d+/g), (m) => m.index);
  if (input.brandId !== "doorlockhero") return photos.length > 0 && at > photos[0];
  if (photos.length < 2) return false;
  return input.style.compare === 0 ? at > photos[1] : at < photos[photos.length - 1];
}

/** 집수리 현장 글의 [전후 비교 사진]을 이번 글에 정해진 자리로 옮긴다. 빠졌으면 넣는다. AI의 배치에 맡기지 않는다. */
export function placeCompare(source: string, input: GenerateInput): string {
  if (input.mode !== "field" || input.brandId === "doorlockhero") return source;
  const isCompare = (block: string) => block.startsWith("[전후 비교 사진");
  const all = unwrapMobile(source).split("\n\n");
  const tag = all.find(isCompare) ?? "[전후 비교 사진]";
  const blocks = all.filter((b) => !isCompare(b));
  const photo = blocks.findIndex((b) => /^\[사진\s*\d/.test(b));
  const heading = blocks.indexOf(photoPhases(input)[0].heading);
  // 첫 사진을 도입부에서 먼저 보여 준 글도 있으므로 소제목과 사진 가운데 앞선 곳까지만 내려간다.
  const introEnd = Math.min(...[heading, photo].filter((i) => i >= 0), blocks.length);
  let at = introEnd;
  if (input.style.compare === 0) {
    at = 0;
    for (let lines = 0; at < introEnd && lines < 2; at++) lines += wrapLine(blocks[at]).length;
  } else if (input.style.compare === 2 && heading === introEnd) {
    at = heading + 1;
  }
  blocks.splice(at, 0, tag);
  return blocks.join("\n\n");
}

/** 이번 글에 뽑힌 끝인사. AI가 쓰지 않고 초안을 받을 때 넣는다. */
export function farewell(input: GenerateInput): string {
  return input.mode === "field" ? getBrand(input.brandId)?.farewells[input.style.farewell] ?? "" : "";
}

/** 끝인사에서 업체명 앞에 오는 문장. AI가 이 부분만 따라 쓴 경우에도 뺀다. 짧은 문장이 긴 문장의 일부를 먼저 지우지 않게 긴 것부터 둔다. */
const FAREWELL_LEADS = BRANDS.flatMap((b) => b.farewells)
  .flatMap(splitSentences)
  .filter((s) => s.length > 10 && !BRANDS.some((b) => s.includes(b.name)))
  .sort((a, b) => b.length - a.length);
const FAREWELL = new RegExp(
  `(?<=^|\\n|[.!?]\\s*)(?:이상,?\\s*|여기까지\\s*|지금까지\\s*)?(?:${BRANDS.map((b) => b.name).join("|")})(?:\\s*작업\\s*기록)?(?:(?:이었|였)(?:습니다|어요)|\\s*드림(?![가-힣]))[.!]?(?:\\s*(?:감사합니다|감사해요|고맙습니다)[.!]?)?`,
  "g"
);

/** 해시태그와 끝인사는 따로 붙이므로 AI가 본문에 넣었으면 뺀다. */
export function stripTail(text: string): string {
  return FAREWELL_LEADS
    .reduce((t, f) => t.replaceAll(f, ""), text)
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

const GRINDING = /연삭|그라인더|갈아\s*(?:내|낸|냈|낼|냄)/g;

/** 입력에 갈아 내는 작업이 적혀 있는지 */
export const hasGrinding = (input: FieldInput) => `${input.title}\n${workText(input)}`.search(GRINDING) >= 0;

/** 입력에 없는데 글에 나온 연삭 표현 */
export const inventedGrinding = (body: string, input: FieldInput): string[] =>
  hasGrinding(input) ? [] : Array.from(new Set(body.match(GRINDING) ?? []));

/** 시공 과정 소제목부터 완료 소제목 앞까지의 본문. 소제목이 빠졌으면 사진 번호로 찾는다. */
export function processText(body: string, input: FieldInput): string {
  const [, work, finish] = photoPhases(input);
  const find = ({ heading, from }: Phase) => {
    const at = body.search(new RegExp(`^${heading}$`, "m"));
    return at >= 0 ? at : body.search(new RegExp(`\\[사진\\s*${from}(?!\\d)`));
  };
  const [start, end] = [find(work), find(finish)];
  return start < 0 ? "" : body.slice(start, end < 0 ? undefined : end);
}

/** 독자에게 지시하거나 권하는 말. 시공 과정에서는 쓰지 않는다. */
export const DIRECTIVE = /[가-힣]+(?:\s*보)?(?:세요|십시오)(?![가-힣])|[가-힣]+시기\s*바랍니다|보시면\s*(?:됩니다|좋)[가-힣]*/g;

/** 한 글에 쓸 수 있는 횟수가 정해진 어미 */
export const ENDING_LIMITS = [
  { label: "~거든요", ending: "거든요", max: 2, pattern: /거든요(?![가-힣])/g },
  { label: "~죠", ending: "죠", max: 3, pattern: /죠(?![가-힣])/g },
];

/** 해라체 어간의 끝 글자를 ~습니다·~ㅂ니다로 바꾼다. 명사인지 어간인지 가릴 수 없으면 빈 문자열 */
function toFormal(before: string): string {
  const last = before.at(-1) ?? "";
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return "";
  const final = code % 28;
  const withB = String.fromCharCode(0xac00 + code - final + 17);
  if (final === 8) return `${withB}니다`;
  if (final) return `${last}습니다`;
  const isStem = /(?<![차사종높깊길넓])이$|하$|되$|거$|아니$|[어아러려워해]지$/.test(before);
  return isStem ? `${withB}니다` : "";
}

/**
 * AI 재작성 뒤에도 남은 위반을 마지막에 직접 고친다. 교정본이 버려지면 경고만 남고 본문은 그대로이기 때문이다.
 * 횟수를 넘긴 ~죠·~거든요는 뒤에서부터 ~습니다로, 메모에 없는 "갈아내"는 "긁어내"로 바꾼다. 인용한 말과 질문은 두고,
 * 안전하게 바꿀 수 없는 문장은 검수 경고로 남긴다.
 */
export function lockBody(source: string, input: GenerateInput): string {
  if (input.mode !== "field") return source;
  let body = unwrapMobile(source);
  if (!hasGrinding(input)) body = body.replace(/갈아(\s*)(?=[내낸냈낼냄])/g, "긁어$1");
  for (const { max, ending } of ENDING_LIMITS) {
    const pattern = new RegExp(`^\\s*Q\\d*\\s*[.:].*$|\\[[^\\]\\n]*\\]|["“][^"”\\n]*["”]|([가-힣]{1,3})${ending}(?![가-힣])`, "gm");
    const hits = Array.from(body.matchAll(pattern)).filter((m) => m[1]);
    let excess = hits.length - max;
    for (const hit of hits.reverse()) {
      if (excess <= 0) break;
      const end = hit.index + hit[0].length;
      const formal = toFormal(hit[1]);
      if (!formal || !/^(?:[.!~…]|\s*$|\s*\n)/.test(body.slice(end))) continue;
      body = body.slice(0, hit.index) + hit[1].slice(0, -1) + formal + body.slice(end);
      excess -= 1;
    }
  }
  return body;
}

/** 현장 위치를 소개하면서 "~거든요"로 끝낸 문장 */
export function locationReasons(narration: string, input: FieldInput): string[] {
  const names = [input.location, ...`${input.region} ${input.area?.base ?? ""}`.split(/\s+/)].map(squash).filter((n) => n.length >= 2);
  return narration
    .split("\n")
    .flatMap(splitSentences)
    .filter((s) => /거든요[\s.!~]*$/.test(s))
    .filter((s) => names.some((n) => squash(s).includes(n)) || /(?:현장|세대|아파트|빌라|주택|단지|곳)(?:이|였|이었)?거든요/.test(s))
    .map((s) => s.trim());
}

/** 채움홈픽스 유도 멘트에 빠진 교체 수량·규격 */
export function missingCtaDetails(ctaLine: string, input: FieldInput): string[] {
  if (input.brandId !== "chaeum") return [];
  return [
    ...(input.itemId === "tile" && !/부분/.test(ctaLine) ? ["부분 교체"] : []),
    ...(/수량|장수|개수|몇\s*(?:장|개)/.test(ctaLine) ? [] : ["수량"]),
    ...(/규격|치수|크기|사이즈/.test(ctaLine) ? [] : ["규격"]),
  ];
}

/** "완전히 마른 뒤"처럼 건조·경화 상태를 말하는 표현은 과장이 아니다. */
export const EXAGGERATION =
  /확실(?:하게|히)|전혀|완전히(?!\s*(?:마르|마른|말라|말린|굳|건조|경화|양생))|완전하게|절대로?\s*(?:생기|발생|재발|없)|영구적(?:으로)?|100\s*%/g;

/** 뜻이 바뀔 일이 없어 자동으로 바꾸는 오타. AI 출력에 바로 적용하고, 직접 고친 글에서는 경고한다. */
export const TYPOS: { pattern: RegExp; to: string }[] = [
  { pattern: /바닥\s*지[문면]/g, to: "바닥면" },
  { pattern: /(?<=\d(?:호|번지)?)\s*위치의(?=\s)|\s+위치의(?=\s+(?:세대|현장)(?:였|이었|입|에서|의|\s))/g, to: "" },
  { pattern: /바닥 면(?=[은이을에의과도\s,.]|$)/gm, to: "바닥면" },
  { pattern: /맞추어(?=집니다|졌|져|지)/g, to: "맞춰" },
  { pattern: /물려두/g, to: "물려 두" },
  { pattern: /줄눈(?:재를|을)\s*주입했/g, to: "줄눈을 채웠" },
  { pattern: /줄눈(?:재를|을)\s*주입하(?=[고는])/g, to: "줄눈을 채우" },
  { pattern: /줄눈재?\s*주입/g, to: "줄눈 시공" },
  { pattern: /깨끗히/g, to: "깨끗이" },
  { pattern: /진행후/g, to: "진행 후" },
  { pattern: /굳힘\s*시간/g, to: "굳는 시간" },
  { pattern: /맑고\s*꽉\s*찬(?=\s*소리)/g, to: "묵직하고 꽉 찬" },
];

export const AWKWARD: { pattern: RegExp; fix: string }[] = [
  ...STIFF_PHRASES,
  { pattern: new RegExp(`(?:${BRANDS.map((b) => b.name).join("|")})(?:이었|였)(?:어요|습니다)`, "g"), fix: "그 문장을 지우기. 끝인사는 프로그램이 붙임" },
  {
    pattern: /서울\s*(?:[·,/]|과|및)?\s*경기|경기\s*(?:[·,/]|와|및)?\s*서울|(?:서울|경기|수도권)\s*전\s*지?역|생활권/g,
    fix: "'용인·수원·성남 지역'으로 바꾸기",
  },
  { pattern: /맑(?:고|은|게)[^.!?\n]{0,12}소리/g, fix: "정상 접착이면 '묵직하고 꽉 찬 소리'로 바꾸기" },
  {
    pattern: /(?:통통|퉁퉁|둥둥|텅텅?\s*빈|속이?\s*빈)\s*(?:듯한\s*|거리는\s*|울리는\s*)?소리/g,
    fix: "들뜬 타일의 소리는 '속이 빈 텅텅 소리'로 통일하기",
  },
  { pattern: /함께[^.!?\n]*함께/g, fix: "한 문장에 '함께'를 한 번만 남기기" },
  { pattern: /대충\s*덮지/g, fix: "그 표현을 빼거나 실제로 한 작업으로 바꾸기" },
  { pattern: /줄눈(?:재)?[를을]\s*주입/g, fix: "'줄눈을 채웠다'는 표현으로 바꾸기" },
  {
    pattern:
      /줄눈[^.!?\n]{0,40}결속|결속[^.!?\n]{0,40}줄눈|줄눈재?(?:로|[을를]\s*(?:채워|채우|넣어|메워)[가-힣]*)[^.!?\n]{0,20}(?:결합력|접착력|고정력|지지력)/g,
    fix: "줄눈은 타일을 붙이는 재료가 아니므로, 오염과 물기가 스며드는 것을 막고 틈새를 마감하는 역할로 고치기",
  },
  { pattern: /취급\s*(?:품목|범위|작업)[은는][^.!?\n]*(?:입니다|이에요|예요)/g, fix: "'~까지 맡고 있습니다'처럼 서술형 문장으로 바꾸기" },
  { pattern: /까지\s*등(?=[\s,.]|$)/gm, fix: "'등'을 빼고 'A, B까지'처럼 쓰기" },
  { pattern: /[가-힣]+니까\s*\?/g, fix: "'~셨나요?', '~없을까요?'처럼 부드러운 질문으로 바꾸기" },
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
  /(?:바릅니다|붙입니다|채웁니다|갈아냅니다|긁어냅니다|닦아냅니다|걷어냅니다|떼어냅니다|뜯어냅니다|발라요|붙여요|채워요|갈아내요|긁어내요|닦아내요|걷어내요|떼어내요|뜯어내요)(?=\s*[.!~]|\s*$)/gm;

const REPEATED_IDEAS: { label: string; pattern: RegExp; max?: number }[] = [
  { label: "바탕을 정리하지 않으면 접착이 약해진다", pattern: /(?:접착|밀착|부착)[^.!?\n]*(?:떨어지|떨어질|약해|안\s|않|못|방해|어렵)/ },
  { label: "줄눈이 물기를 막는다", pattern: /줄눈[^.!?\n]*(?:물기|수분|습기|물이)[^.!?\n]*(?:막|차단|스며|들어가|침투)/ },
  { label: "단차 없이 평평하다", pattern: /단차(?:가|는)?\s*(?:없|생기지|나지)|평평|평탄/ },
  {
    label: "양생·건조 시간을 지켜 달라",
    pattern: /(?:양생|굳|마르|마를|건조)[^.!?\n]*(?:피해|피하|조심|주의|기다|밟지|올리지|삼가|두세요|두시|바랍니다|주세요|주셔야|하셔야|좋)/,
    max: 1,
  },
  {
    label: "밟거나 걷지 말아 달라",
    pattern: /(?:밟지|밟는\s*[것일]|보행|걷지|디디지|딛지)[^.!?\n]*(?:피|조심|주의|말|않|삼가|주세요|주셔야|좋)/,
    max: 1,
  },
  {
    label: "주의·조심해 달라는 당부",
    pattern: /(?:주의|조심|유의|신경)[^.!?\n]*(?:주세요|주시|주셔야|하세요|하셔야|바랍니다|좋습니다|좋아요|필요)/,
    max: 1,
  },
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
  for (const { label, pattern, max = IDEA_MAX } of REPEATED_IDEAS) {
    const count = sentences.filter((s) => pattern.test(s)).length;
    if (count > max) repeats.push(`'${label}'는 설명 ${count}번`);
  }
  return repeats;
}

export const isLongSection = (s: PhotoSection) => s.sentences > PHOTO_SENTENCE_MAX || s.paragraphs > PHOTO_PARAGRAPH_MAX;

/** 사진 설명이 거의 다 같은 문장 수로 채워졌는지. 마지막 사진 뒤에는 마무리가 이어지므로 세지 않는다. */
export function isUniformLayout(sections: PhotoSection[]): boolean {
  const counts = sections.slice(0, -1).map((s) => s.sentences);
  const most = Math.max(0, ...counts.map((c) => counts.filter((n) => n === c).length));
  return counts.length >= 4 && most / counts.length > 0.8;
}

type PhotoSection = { no: number; sentences: number; paragraphs: number };
/** from: 소제목 뒤에 처음 나오는 사진 번호 */
type HeadingStart = { heading: string; from: number };

/** 사진마다 설명이 얼마나 되는지, 사진 묶음 앞의 소제목이 어디서 시작하는지 센다. */
export function photoLayout(body: string): { sections: PhotoSection[]; headings: HeadingStart[] } {
  const sections: PhotoSection[] = [];
  const headings: HeadingStart[] = [];
  let pending = "";
  let current: PhotoSection | null = null;
  for (const block of unwrapMobile(body).split("\n\n")) {
    const tag = block.match(/^\[사진\s*(\d+)/);
    if (tag) {
      const no = Number(tag[1]);
      if (pending) headings.push({ heading: pending, from: no });
      pending = "";
      current = { no, sentences: 0, paragraphs: 0 };
      sections.push(current);
      continue;
    }
    if (/^\[전후 비교 사진/.test(block)) {
      current = null;
      continue;
    }
    const text = block.replace(ITEM_START, "");
    if (text === block && !/[.!?…]["'”’)]*$/.test(text) && text.length <= 30) {
      pending = block;
      current = null;
      continue;
    }
    if (current) {
      current.sentences += splitSentences(text).length;
      current.paragraphs += 1;
    }
  }
  return { sections, headings };
}

/** 문장 끝의 어미 종류. 명사로 끝난 단문처럼 어미가 없으면 빈 문자열 */
function endingOf(sentence: string): string {
  const end = sentence.replace(/[\s.!?…~"'”’)]+$/, "");
  if (/(?:거든|텐데|는데|네)요$/.test(end)) return end.slice(-3);
  if (/요$/.test(end)) return "~요";
  if (/죠$/.test(end)) return "~죠";
  if (/[가-힣]니다$/.test(end)) {
    // 받침 ㅆ + 습니다면 과거형이다. 있습니다·겠습니다는 현재로 본다.
    const stem = end.at(-4) ?? "";
    const isPast = /습니다$/.test(end) && (stem.charCodeAt(0) - 0xac00) % 28 === 20 && !/[있겠]/.test(stem);
    return isPast ? "~했습니다" : /입니다$/.test(end) ? "~입니다" : "~합니다";
  }
  return "";
}

/** 서술문 가운데 ~요로 끝나는 비율. 문장이 적으면 0 */
export function yoShare(narration: string): number {
  const endings = narration.split("\n").flatMap((l) => splitSentences(l.trim())).map(endingOf).filter(Boolean);
  return endings.length < 10 ? 0 : endings.filter((e) => e === "~요").length / endings.length;
}

type EndingRun = { ending: string; count: number; sample: string; sentences: string[] };

/** 같은 어미가 3문장 이상 이어진 곳. 소제목은 문장으로 세지 않고, 명사로 끝난 단문이 끼면 끊긴 것으로 본다. */
export function monotonousEndings(narration: string): EndingRun[] {
  const runs: EndingRun[] = [];
  let run: EndingRun = { ending: "", count: 0, sample: "", sentences: [] };
  const close = () => {
    if (run.ending && run.count >= 3) runs.push(run);
  };
  for (const line of narration.split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (!/[.!?…~]["'”’)]*$/.test(line) && !/(?:다|요|죠)$/.test(line)) continue;
    for (const sentence of splitSentences(line)) {
      const ending = endingOf(sentence);
      if (ending === run.ending) {
        run.count += 1;
        run.sentences.push(sentence.trim());
      } else {
        close();
        run = { ending, count: 1, sample: sentence.trim().slice(0, 24), sentences: [sentence.trim()] };
      }
    }
  }
  close();
  return runs;
}

/** 뜻만 좋고 정보가 없는 상투적인 문장 */
export const CLICHE =
  /매일\s*(?:딛는|밟는|쓰는|사용하는)[^.!?\n]{0,15}(?:안전|중요)|기본\s*중의\s*기본|기초\s*[가-힣]{0,6}[가이은는]?\s*기본(?:입니다|이에요|이죠)|아무리\s*강조해도|(?:무엇|가장)\s*(?:보다\s*)?중요한\s*것은/g;

const MEASURE =
  /(?<![\d.])(?!(?:19|20)\d{2}\s*년)\d{1,4}(?:[.,]\d+)?\s*(?:각|mm|cm|시간|분|명|장|개월|년|구|인치|[WKm](?![A-Za-z]))/g;

/** 메모에 적힌 규격·시간·인원·수량 가운데 본문에 없는 것 */
export function missingMeasures(plainBody: string, input: GenerateInput): string[] {
  if (input.mode === "info") return [];
  const body = squash(plainBody).toLowerCase();
  const found = Array.from(workText(input).replace(/^작업 위치:.*$/m, "").matchAll(MEASURE), (m) => m[0].trim());
  return Array.from(new Set(found)).filter((m) => !body.includes(squash(m).toLowerCase()));
}

const TITLE_SYNONYMS = ["교체", "시공", "해결", "수리", "보수"];
const TITLE_MAX = 38;

/** 제목은 고치지 않고 참고로만 알려 줄 점 */
export function titleNotes(title: string): string[] {
  const words = TITLE_SYNONYMS.filter((w) => title.includes(w));
  const length = Array.from(title.trim()).length;
  return [
    ...(words.length >= 3 ? [`제목에 비슷한 단어가 겹침: ${words.join(", ")}`] : []),
    ...(length > TITLE_MAX ? [`제목이 ${length}자로 긺 (권장 ${TITLE_MAX}자 이내)`] : []),
  ];
}

/** 번지수까지 적힌 전체 주소가 글에 나온 횟수. 번지수가 없는 위치는 세지 않아 0이다. */
export function fullAddressCount(body: string, location: string): number {
  const address = squash(location);
  return /\d/.test(address.replace(/\d+동/g, "")) ? squash(body).split(address).length - 1 : 0;
}

const SPACES = ["거실", "주방|부엌", "욕실|화장실", "베란다|발코니", "현관", "안방|침실", "다용도실|세탁실"];

/** 작업한 공간이 적혀 있는데, 글에 나온 그 밖의 공간 */
export function unrelatedSpaces(text: string, input: GenerateInput): string[] {
  if (input.mode === "info" || input.brandId === "doorlockhero") return [];
  const source = `${input.title}\n${workText(input)}`;
  const spaces = SPACES.map((s) => new RegExp(s === "현관" ? "현관(?!문)" : s));
  if (!spaces.some((p) => p.test(source))) return [];
  return spaces.filter((p) => !p.test(source)).flatMap((p) => text.match(p)?.[0] ?? []);
}

/** 앞 단계가 뒤 단계보다 늦게 나오면 안 되는 사진 장면의 짝 */
const STEP_ORDER: { before: RegExp; after: RegExp; label: string }[] = [
  { before: /(?:접착제|본드|몰탈)[^\]]*(?:도포|바르|바른|발라|펴)/, after: /클립|(?:새\s*)?타일[^\]]*(?:붙|부착|시공)/, label: "접착제 바르기 → 타일 붙이기·클립 고정" },
  { before: /클립[^\]]*(?:고정|끼|설치)/, after: /줄눈[^\]]*(?:채|시공|작업|넣|메우)/, label: "클립 고정 → 줄눈 채우기" },
  { before: /(?:기존|들뜬|깨진)[^\]]*(?:분리|제거|떼|걷어)/, after: /(?:접착제|본드|몰탈)[^\]]*(?:도포|바르|바른|발라|펴)/, label: "기존 타일 분리 → 접착제 바르기" },
  { before: /줄눈[^\]]*(?:채|시공|작업|넣|메우)/, after: /줄눈[^\]]*(?:닦|잔여물)/, label: "줄눈 채우기 → 닦아내기" },
];

/** 사진 장면이 시공 순서와 뒤바뀐 곳 */
export function misorderedSteps(body: string): string[] {
  const captions = Array.from(body.matchAll(/\[사진\s*\d+\s*:\s*([^\]]*)\]/g), (m) => m[1]);
  return STEP_ORDER.filter(({ before, after }) => {
    const [first, next] = [before, after].map((p) => captions.findIndex((c) => p.test(c)));
    return first >= 0 && next >= 0 && first > next;
  }).map((s) => s.label);
}

/** 한 문장에서 가까이 되풀이된 단어 */
export function doubledWords(sentences: string[]): string[] {
  const pattern = /(표면|상태|마감|확인|정리|간격|모서리|단차|작업|손상|고정)(?=[^.!?\n]{1,18}\1)[^.!?\n]*/;
  return sentences.flatMap((s) => s.match(pattern)?.[0] ?? []);
}

// 긴 낱말이 먼저 오도록 정렬해 "디지털도어락"을 한 단어로 센다.
const TAG_WORDS = (
  "디지털도어락 전자도어락 도어락 가스레인지 하이라이트 인덕션 주방후드 렌지후드 후드 세면대 양변기 변기 샤워기 수전 도기 " +
  "타일 줄눈 바닥 벽면 벽 주방 욕실 화장실 거실 현관문 현관 베란다 목문 미닫이문 유리문 방화문 아파트 상가 사무실 빌라 주택 " +
  "들뜸 깨짐 균열 크랙 누수 소음 고장 오류 방전 잠김 부분 신규 교체 시공 설치 수리 보수 점검 방문 출장 개문 작업 공사 업체 전문 추천 비용 가격 집수리 인테리어"
)
  .split(" ")
  .sort((a, b) => b.length - a.length);
const TAG_WORD_MAX = 3;
/** 이 길이까지는 자연스러운 복합어로 본다. */
const TAG_LENGTH_OK = 12;
const TAG_LENGTH_MAX = 15;
const TAG_REGION = /^(?:용인|수원|성남|화성|서울|경기|[가-힣]{1,3}\d?[시구동읍면])/;

function countTagWords(tag: string): number {
  let rest = tag.replace(/^#/, "");
  let count = 0;
  let unknown = 0;
  while (rest) {
    const known: string | undefined =
      TAG_WORDS.find((w) => rest.toUpperCase().startsWith(w)) ??
      rest.match(/^\d+(?:각|평|구|인치|mm|cm)?/i)?.[0] ??
      (unknown ? undefined : rest.match(/^[가-힣]{2,3}?\d?[시구동읍면](?=.)/)?.[0]);
    if (known) {
      // 목록에 없는 글자는 세 글자까지 한 단어로 센다. "용인언남"은 두 단어다.
      count += Math.ceil(unknown / 3) + 1;
      unknown = 0;
    } else {
      unknown += 1;
    }
    rest = rest.slice(known?.length ?? 1);
  }
  return count + Math.ceil(unknown / 3);
}

/** 해시태그를 문제별로 나눈다. #벽타일부분교체처럼 12자 이하인 복합어는 단어 수가 많아도 넘어간다. */
export function checkTags(tags: string[]): { clumsy: string[]; long: string[]; repeated: string[]; symbols: string[] } {
  const names = tags.map((t) => t.replace(/^#/, ""));
  const isClumsy = (name: string) =>
    name.length >= TAG_LENGTH_MAX || (TAG_REGION.test(name) && countTagWords(name) > TAG_WORD_MAX);
  const show = (list: string[]) => Array.from(new Set(list)).map((name) => `#${name}`);
  return {
    clumsy: show(names.filter(isClumsy)),
    long: show(names.filter((n) => n.length > TAG_LENGTH_OK && !isClumsy(n))),
    repeated: show(names.filter((n, i) => names.indexOf(n) !== i)),
    symbols: show(names.filter((n) => /[^\p{L}\p{N}_]/u.test(n))),
  };
}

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
