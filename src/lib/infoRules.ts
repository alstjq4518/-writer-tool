import { getBrand, type InfoInput } from "../config/brands";
import { isTileContext } from "./bodyRules";
import { ITEM_START, formatForMobile, splitSentences, unwrapMobile } from "./mobileFormat";
import { SLOT_TAG } from "./slotTags";
import { CTA_PATTERN, redactPhoneNumbers } from "./validator";

/** 정보성 글에만 적용하는 규칙. 현장 글에서는 부르지 않는다. */

const PHONE = /(?<!\d)0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}(?!\d)/;
const hasPhone = (text: string) => PHONE.test(text) || redactPhoneNumbers(text) !== text.normalize("NFKC");

/** 상담·문의·방문을 권하거나 업체가 해 주겠다고 말하는 문구 */
const PROMO = new RegExp(
  [
    "(?:문의|상담|연락|전화|예약)(?:를|을|은|는|도|만|이)?\\s*(?:언제든지?\\s*|편하게\\s*|먼저\\s*|한번\\s*)?(?:주세요|주시|주셔|하세요|하시|하셔|해\\s*(?:주|보)|받아|받으|가능|남겨|바랍|부탁|드리|드려)",
    "물어\\s*(?:보세요|보시|보셔|봐\\s*(?:주|도))|여쭤|편(?:한|하신)\\s*(?:시기|시간|때)에",
    "(?:짚어|안내해|확인해|도와|봐|알려|설명해|점검해|상담해|시공해|교체해)\\s*(?:드리|드려|드립|드릴)",
    "(?:방문|출장)(?:해\\s*드|합니다|하고\\s*있|드리|\\s*가능)|저희\\s*(?:업체|가|는|에게|에)|맡겨\\s*(?:주|보)",
  ].join("|")
);
/** 관리사무소나 제조사에 알아보라는 말은 업체 홍보가 아니라 필요한 안내다. */
const OTHER_CONTACT = /관리\s*(?:사무소|실|주체)|제조사|서비스\s*센터|고객\s*센터|도시가스|가스\s*(?:공사|회사)|소방|임대인|집주인|판매처|구매처|시공\s*업체/;

const isPromo = (sentence: string, brandName: string) =>
  sentence.includes(brandName) ||
  (!OTHER_CONTACT.test(sentence) && (PROMO.test(sentence) || sentence.search(CTA_PATTERN) >= 0));

const isTag = (block: string) => block.replace(SLOT_TAG, "").trim() === "";
const isHeading = (block: string) => !isTag(block) && !ITEM_START.test(block) && block.length <= 40 && !/[.!?…:,]["”’)]*$/.test(block);
const blocksOf = (body: string) => unwrapMobile(body).split(/\n\s*\n/).filter(Boolean);
const brandNameOf = (input: InfoInput) => getBrand(input.brandId)?.name ?? "\n";

/** 정보성 본문에 섞인 홍보·문의 유도 문장 */
export const promoSentences = (body: string, input: InfoInput): string[] =>
  blocksOf(body)
    .filter((b) => !isTag(b))
    .flatMap(splitSentences)
    .filter((s) => isPromo(s, brandNameOf(input)));

/** "왜 들뜰까"처럼 묻는 말로 끝나는데 물음표가 없는 소제목 */
const QUESTION = /(?:나요|까요?|[인은는한된던른운]가요?|(?:야|왜|어떻게)\s*하나|(?:무엇|뭘|왜|언제|어디)일?까?요?)$/;
export const unmarkedQuestions = (body: string): string[] => blocksOf(body).filter((b) => isHeading(b) && QUESTION.test(b));

const TO_MORTAR: Record<string, string> = { 이: "가", 을: "를", 은: "는", 과: "와", 이나: "나", 이라: "라", 으로: "로" };
const TO_MONTAL: Record<string, string> = { 가: "이", 를: "을", 는: "은", 와: "과", 나: "이나", 라: "이라" };
const swap = (text: string, from: RegExp, to: string, josa: Record<string, string>) =>
  text.replace(from, (_, tail = "") => to + (josa[tail] ?? tail));

const usesMontal = (input: InfoInput) => /몰탈/.test(`${input.topic}\n${input.keyword}`);
/** 이번 글에서 쓸 표기. 제목이나 키워드가 "몰탈"이면 그 말에 맞춘다. */
export const mortarName = (input: InfoInput) => (usesMontal(input) ? "몰탈" : "모르타르");

const DRYING = /건조|양생|말리|말려|말린|마르|마를|굳|샤워|물\s*사용|물을?\s*(?:쓰|써|쓸)|물기[^.!?\n]*(?:차단|막|닿지|피)/;
const DRY_TIME = "자재와 현장 환경에 따라 보통 24시간 이상";

/** 뜻이 바뀔 일이 없는 용어를 바로 고친다. */
export function fixInfoTerms(text: string, input: InfoInput): string {
  let fixed = text
    .replace(/(?<![가-힣])금판\s*현상/g, "실금 현상")
    .replace(/(?<![가-힣])금판(?=[이은을과도의\s,.])/g, "실금")
    .replace(/(?<![가-힣])응력/g, "힘");
  fixed = usesMontal(input)
    ? swap(fixed, /(?:모르타르|몰타르)(이?[가-힣])?/g, "몰탈", TO_MONTAL)
    : swap(fixed.replace(/몰타르/g, "모르타르"), /몰탈(이나|이라|으로|[가-힣])?/g, "모르타르", TO_MORTAR);
  if (!isTileContext(input)) return fixed;
  return fixed.replace(/[^.!?\n]*반나절[^.!?\n]*/g, (s) =>
    DRYING.test(s) && !/24\s*시간|하루/.test(s) ? s.replace(/(?:최소\s*|약\s*)?반나절\s*(?:이상|정도|가량|쯤)?(?=[\s은는,]|$)/, DRY_TIME) : s
  );
}

/** 욕실 타일을 24시간보다 짧게 말려도 된다고 읽히는 문장 */
const shortDrying = (text: string, input: InfoInput): string[] =>
  isTileContext(input)
    ? splitSentences(text.replace(/\n+/g, " ")).filter(
        (s) => DRYING.test(s) && !/24\s*시간|하루/.test(s) && /반나절|(?<!\d)(?:[1-9]|1\d|2[0-3])\s*시간/.test(s)
      )
    : [];

/** 실제 시공 현장이 있어야 찍을 수 있는 장면 */
const SITE_SHOT =
  /(?:벽면|바닥)\s*정비|(?:시공|작업|교체|설치|철거|분리|제거|정비)\s*(?:을|를)?\s*(?:진행|중|과정|작업|모습|장면|완료|마무리|하는|후(?![가-힣]))|(?:바르|붙이|채우|떼어\s*내|뜯어\s*내|걷어\s*내|긁어\s*내)는/;
export const siteShots = (body: string): string[] =>
  Array.from(body.matchAll(/\[사진\s*\d*\s*:\s*([^\]\n]+)\]/g), (m) => m[1].trim()).filter((c) => SITE_SHOT.test(c) && !/임시/.test(c));

/** 손으로 고친 글까지 포함해 남은 용어 문제를 알려 준다. */
export function infoTermIssues(text: string, input: InfoInput): { message: string; fix: string }[] {
  const issues: { message: string; fix: string }[] = [];
  if (/(?<![가-힣])금판/.test(text)) issues.push({ message: '오탈자: "금판"', fix: "'금 가는 현상', '실금 현상', '균열 현상' 가운데 맞는 말로 바꾸기" });
  // "대응력", "적응력"은 다른 말이다.
  if (/(?<![대적반호순감부])응력/.test(text)) issues.push({ message: '딱딱한 표현: "응력"', fix: "'힘'이나 '압력'으로 쉽게 풀어 쓰기" });
  if (/몰탈|몰타르/.test(text) && /모르타르/.test(text)) issues.push({ message: "'몰탈'과 '모르타르'가 섞임", fix: `'${mortarName(input)}'로 통일하기` });
  const dry = shortDrying(text, input);
  if (dry.length) issues.push({ message: `건조 시간이 짧게 적힘: "${dry[0].trim().slice(0, 40)}"`, fix: `"${DRY_TIME}"으로 안내하기` });
  return issues;
}

/** 마무리로 보는 끝 문단 수 */
const CLOSING_BLOCKS = 3;

/**
 * 정보성 본문의 후처리. 전화번호가 든 문장은 어디서든, 홍보·문의 유도 문장은 마무리에서 지운다.
 * 본문 중간의 유도 문장은 지우면 앞뒤가 끊길 수 있어 검수 경고로 넘긴다.
 */
export function cleanInfoBody(body: string, input: InfoInput): string {
  const blocks = blocksOf(fixInfoTerms(body, input));
  const texts = blocks.flatMap((b, i) => (isTag(b) ? [] : [i]));
  const closingFrom = texts.at(-CLOSING_BLOCKS) ?? 0;
  const name = brandNameOf(input);
  const kept = blocks.flatMap((block, i) => {
    if (isTag(block)) return [block];
    const text = splitSentences(block)
      .filter((s) => !hasPhone(s) && !(i >= closingFrom && isPromo(s, name)))
      .join(" ");
    return text ? [isHeading(text) && QUESTION.test(text) ? `${text}?` : text] : [];
  });
  // 유도 문장만 있던 마지막 소제목은 내용이 없으므로 함께 뺀다.
  const last = kept.findLastIndex((b) => !isTag(b));
  if (last >= 0 && last === kept.length - 1 && kept.length < blocks.length && (isHeading(kept[last]) || /^[^.!]{1,40}\?$/.test(kept[last]))) kept.pop();
  return kept.some((b) => !isTag(b)) ? formatForMobile(kept.join("\n\n")) : body;
}

/** 초안과 검수에 똑같이 넣는 정보성 글 지침 */
export function infoRules(input: InfoInput): string {
  const isDoorlock = input.brandId === "doorlockhero";
  const isTile = isTileContext(input);
  const shots = isDoorlock
    ? '문 옆면 걸쇠와 문틀 틈 상태, 번호판과 건전지 칸 확인, 줄자로 문 두께 재기, 제품 부속 확인. 예: [사진1: 문틀과 걸쇠 사이 틈 상태], [사진2: 줄자로 문 두께를 재는 모습], [사진3: 건전지 칸과 단자 확인]'
    : isTile
      ? '균열·들뜸 상태, 타진봉으로 두드려 보기, 줄자로 규격 재기, 테이프로 임시 고정, 타일과 줄눈재 같은 자재 확인. 예: [사진1: 솟아오른 바닥 타일 상태], [사진2: 타진봉으로 들뜸을 확인하는 모습], [사진3: 줄자로 타일 규격을 재는 모습]'
      : '해당 부위의 현재 상태, 스스로 눈으로 점검하기, 줄자로 치수 재기, 제품 규격 표시나 부속 확인. 예: [사진1: 상판과 화구 전반 상태], [사진2: 줄자로 타공 폭을 재는 모습], [사진3: 제품 규격 표시 확인]';
  return `[정보성 글 전용 규칙]
- 홍보 없는 순수 정보 글입니다. 본문, 소제목, 해시태그, 썸네일에 업체명, 업체 소개, 전화번호, 상담·문의·방문 안내, 링크나 사진 전달을 권하는 말을 쓰지 않습니다. 업체 정보는 말투와 전문 분야를 맞추는 데만 씁니다.
- "편한 시기에 물어보세요", "친절히 짚어드릴게요", "연락 주세요", "상담 가능합니다"처럼 업체가 도와주겠다고 말하는 문장은 부드럽게 돌려서도 쓰지 않습니다. 관리사무소나 제조사에 확인하라는 안내는 필요할 때만 씁니다.
- 본문은 독자가 바로 쓸 수 있는 핵심 요약 1~2줄(안전 주의나 점검 기준)로 담백하게 마치고, 그 뒤에는 아무 문장도 붙이지 않습니다.
- 묻는 말로 된 소제목은 끝에 물음표를 붙입니다.${
    isDoorlock
      ? ""
      : `
- 금이 간 상태는 "금 가는 현상", "실금 현상", "균열 현상"으로만 씁니다. "금판"은 없는 말입니다.
- "${mortarName(input)}"로만 쓰고 같은 자재를 다른 표기로 섞지 않습니다. "응력" 같은 전문 용어는 "힘"이나 "압력"으로 풀어 씁니다.`
  }${isTile ? `\n- 욕실 타일을 교체한 뒤 물기를 막고 말리는 시간은 "반나절"처럼 짧게 쓰지 않고 "${DRY_TIME}"으로 안내합니다.` : ""}
- 사진 설명은 시공 현장이 없어도 준비할 수 있는 점검·설명용 장면으로 적습니다: ${shots}. "시공 진행 중", "벽면 정비", "작업 마무리 후 모습"처럼 실제 시공 현장이 있어야 하는 장면은 쓰지 않습니다. 부위와 상황만 넓게 적고, 주제에 맞는 장면을 고릅니다.`;
}
