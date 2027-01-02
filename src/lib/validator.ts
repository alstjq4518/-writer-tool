import {
  BODY_RANGE,
  BRANDS,
  EXCLUDED_ITEMS,
  FORBIDDEN_WORDS,
  LEGACY_COMPANY_NAMES,
  LIMITS,
  TARGET_REGIONS,
  VISIT_REGION,
  getBrand,
  type Draft,
  type GenerateInput,
} from "../config/brands";
import { isRegionWord, mentionedAreas, regionTags } from "./serviceArea";
import { VIDEO_TAG, splitSentences, unwrapMobile } from "./mobileFormat";
import {
  AWKWARD,
  checkTags,
  doubledWords,
  misorderedSteps,
  unrelatedSpaces,
  CLICHE,
  EXAGGERATION,
  PRESENT_WORK,
  TYPOS,
  fullAddressCount,
  findRepeats,
  isLongSection,
  isUniformLayout,
  monotonousEndings,
  yoShare,
  REPAIR_WORD,
  copiedPhrase,
  lateSteps,
  measureParagraphs,
  orderedPhotos,
  shuffledPhotos,
  unlistedWords,
  photoPhases,
  photoLayout,
  titleNotes,
  missingMeasures,
  titleSpaces,
  unconfirmedTerms,
  DIRECTIVE,
  ENDING_LIMITS,
  FORMAL_RUN_MAX,
  inventedGrinding,
  locationReasons,
  missingCtaDetails,
  processText,
  TILE_AWKWARD,
  formalRuns,
  inventedDetails,
  isTileContext,
  nounEndings,
} from "./bodyRules";
import { findTip } from "../config/extraTips";
import { areaOrder, hasVisitRegion, isNewInstall, isNotEntranceDoor, scopeRule, visitBase } from "./variation";
import { INFO_PHOTO_COUNT, SLOT_TAG } from "./slotTags";
import { brandKeyOf } from "./dynamicCombo";
import { BRAND_CONFIGS, COMMON_BANNED_PHRASES, checkBrandOutputRules } from "./dynamicPrompts";
import { infoTermIssues, hasCompanyName, isPromoTag, promoSentences, siteShots, unmarkedQuestions } from "./infoRules";
import { BACK_POSITION, FRONT_POSITION, LINK_TAG, VIDEO_AFTER_POSITION, VIDEO_BEFORE_POSITION, adjacentMedia, countVideoTags, hasLinkTag, isTagMisplaced, withoutProgramTags } from "./fieldTags";
import { openingIssues } from "./infoOpening";
import { UNIT_PATTERN, publicLocation, stripRegionSuffix } from "./location";

export type Severity = "ERROR" | "WARNING" | "INFO";
export type DraftField = keyof Draft;

export type Issue = {
  severity: Severity;
  field: DraftField;
  message: string;
  /** 자동 교정 프롬프트에 넘길 수정 지시 */
  fix: string;
  /** 사용자가 직접 판단할 항목. 자동 교정에 넘기지 않는다. */
  manual?: boolean;
};

const PHOTO_TAG = /\[사진\s*(\d+)\s*(?::\s*([^\]]*))?\]/g;

/** 마무리에서 방문을 안내하는 말. 이번 현장에 다녀온 이야기는 뺀다. */
const VISIT_VERB = /방문(?:하고\s*있|합니다|해요|하며|해\s*(?:시공|작업|드)|드리)|찾아(?:뵙|뵈|갑니다|가고)|출장(?:합니다|\s*방문|갑니다)/;
const VISIT_WORD = /방문(?!했|한\s)|출장|찾아(?:뵙|뵈|가|갑)/;
const VISIT_GROUP = /용인\s*[·,/]\s*수원\s*[·,/]\s*성남/;
/** 마무리에 나올 수 있는 구 이름 수의 한도 */
const DISTRICT_MAX = 4;
/** "수지·기흥"처럼 "구" 없이 적은 이름도 센다. 일반 단어로 쓰이는 이름은 "구"까지 있어야 한다. */
const districtsIn = (text: string) =>
  Array.from(
    new Set([
      ...mentionedAreas(text).filter((n) => n.endsWith("구")),
      ...TARGET_REGIONS.flatMap((r) => r.districts).filter(
        (d) => text.includes(d) || (!/^(?:수정|중원|장안)/.test(d) && text.includes(d.slice(0, -1)))
      ),
    ])
  );
/** 글마다 되풀이되던 방문 안내 꼬리말 */
const VISIT_CLICHE = /찾아뵙고\s*있[가-힣]*|[은는]\s*물론[^.!?\n]{0,60}까지/g;

/** 본문 끝에서 마무리 안내로 보고 유도 문구를 허용하는 길이 */
const CLOSING_CHARS = 400;

/** 번호가 없는 선택 자리. 사진 수와 글자 수에 넣지 않는다. */
const COMPARE_TAG = /\[전후 비교 사진[^\]]*\]/g;

const PHONE_PATTERNS = [
  // 휴대전화 (010-XXXX-XXXX 같은 가림 표기 포함)
  /(?<!\d)(?:\+?82[\s.)-]*1|01)[016789][\s.)-]*[\dXx*○]{3,4}[\s.-]*[\dXx*○]{4}(?!\d)/g,
  // 지역번호·인터넷전화·안심번호
  /(?<!\d)\(?0(?:2|[3-6]\d|70|80|50\d)[\s.)-]*\d{3,4}[\s.-]*\d{4}(?!\d)/g,
  // 대표번호 (1800-2000mm 같은 치수 범위는 제외)
  /(?<!\d)1(?:5(?:22|33|44|66|77|88|99)|6(?:00|11|44|55|6[0168]|70|88)|8(?:00|11|33|55|66|77|99))\s*[-.]\s*\d{4}(?!\d|\s*(?:mm|cm|m|k|w|lm|원|루멘|와트))/gi,
  /공\s*일\s*공[\s.-]*[공영일이삼사오육칠팔구\s.-]{8,}/g,
];

export const CTA_PATTERN =
  /안내\s?글|링크|문의\s?(?:주세요|주시면|하세요|해\s?주|남겨|바랍니다|부탁)|상담\s?(?:신청|문의|받으|주세요|주시면)|사진[^.!?\n]{0,20}(?:보내|전달해|남겨|올려)\s?주(?:세요|시면|시기)|(?:연락|전화)\s?(?:주세요|주시면|바랍니다|부탁)|예약\s?(?:문의|주세요|하세요)|카톡|카카오톡|톡톡|아래\s?글|하단\s?글|참고\s?글/g;

// "허용인지", "사용인" 같은 단어에 걸리지 않도록 단어 첫머리에서만 찾는다.
export const REGION_PATTERN = new RegExp(
  `(?<![가-힣])(?:${TARGET_REGIONS.flatMap((r) => [r.city, ...r.districts]).join("|")})`,
  "g"
);

/** 정보성 글에서 특정 사진 장면을 가리키는 말. 비슷한 참고 사진으로 바꾸면 어색해진다. "부위 사진"은 걸리지 않는다. */
const PHOTO_REFERENCE =
  /(?<![가-힣])(?:아래|위의?|다음|옆|첨부(?:한|된)?)\s*사진[가-힣]*|사진\s*속[가-힣]*|사진(?:에서|처럼|과\s*같이)|사진을\s*보시?면/g;

export function stripPhotoTags(text: string): string {
  return text.replace(PHOTO_TAG, "").replace(COMPARE_TAG, "").replace(VIDEO_TAG, "").replace(SLOT_TAG, "");
}

/** [사진N], [썸네일], [설명 카드 N] 같은 위치 태그를 뺀 글자 수. 현장 글은 공백을 포함하고(줄바꿈은 공백 1자), 정보성 글은 뺀다. */
export function countBodyChars(body: string, mode: GenerateInput["mode"]): number {
  return stripPhotoTags(mode === "field" ? withoutProgramTags(body) : body).replace(/\s+/g, mode === "field" ? " " : "").trim().length;
}

export function redactPhoneNumbers(text: string): string {
  return PHONE_PATTERNS.reduce((t, p) => t.replace(p, ""), text.normalize("NFKC"));
}

function findAll(text: string, pattern: RegExp): string[] {
  return Array.from(new Set(Array.from(text.matchAll(pattern), (m) => m[0].trim())));
}

/** 고객 말 인용과 Q. 줄은 업체 문체가 아니므로 문체 검사에서 뺀다. */
export function narrationOnly(text: string): string {
  return stripPhotoTags(text)
    .replace(/^\s*Q\d*\s*[.:].*$/gm, "")
    .replace(/["“][^"”\n]*["”]/g, "");
}

function sentenceCount(paragraph: string): number {
  return paragraph.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim()).length;
}

export function validateDraft(source: Draft, ctx: GenerateInput): Issue[] {
  // 모바일 줄바꿈 때문에 문구가 끊겨 놓치거나 잘못 걸리지 않도록 문단을 이어 붙여 검사한다.
  // 현장 글의 [썸네일]과 [문의 링크]는 글이 아니므로 문구 검사에서 뺀다.
  const draft: Draft = { ...source, body: unwrapMobile(ctx.mode === "field" ? withoutProgramTags(source.body) : source.body) };
  const issues: Issue[] = [];
  const add = (severity: Severity, field: DraftField, message: string, fix: string, manual = false) =>
    issues.push({ severity, field, message, fix, manual });

  const brand = getBrand(ctx.brandId);
  const texts: Record<DraftField, string> = {
    title: draft.title,
    body: draft.body,
    ctaLine: draft.ctaLine,
    farewell: draft.farewell,
    hashtags: draft.hashtags.join("\n"),
  };
  const fields = Object.keys(texts) as DraftField[];
  const plainBody = stripPhotoTags(draft.body);

  // 1. 전 영역 공통 검사
  for (const field of fields) {
    const text = texts[field].normalize("NFKC");

    const phones = PHONE_PATTERNS.flatMap((p) => findAll(text, p));
    if (phones.length) {
      add("ERROR", field, `전화번호 노출: ${phones.join(", ")}`, "전화번호를 삭제하고 앞뒤 문장을 자연스럽게 잇기");
    }

    for (const item of EXCLUDED_ITEMS) {
      // 제목은 원문 그대로 쓰므로 "철거"가 있어도 막지 않는다.
      if (field === "title" && item.label === "철거") continue;
      const found = findAll(text, item.pattern);
      if (found.length) add("ERROR", field, `제외 품목(${item.label}): "${found.join('", "')}"`, item.hint);
    }

    const otherNames = [...LEGACY_COMPANY_NAMES, ...BRANDS.filter((b) => b.id !== ctx.brandId).map((b) => b.name)].filter(
      (n) => text.includes(n)
    );
    if (otherNames.length) {
      add("ERROR", field, `다른 업체명 노출: ${otherNames.join(", ")}`, "다른 업체명을 삭제하고 문장을 자연스럽게 잇기");
    }

    // 제목은 원문을 그대로 쓰므로 복사를 막아야 하는 항목까지만 검사한다.
    if (field === "title") continue;

    // 위치는 메모대로 쓰되, 세대를 특정하는 동·호수만 알려 준다. 복사는 막지 않는다.
    const units = findAll(text, UNIT_PATTERN);
    if (units.length) {
      add("WARNING", field, `동·호수 노출: ${units.join(", ")}`, "동·호수만 빼고 나머지 위치 표현은 그대로 두기");
    }

    const hanja = findAll(text, /[\u4e00-\u9fff]+/g);
    if (hanja.length) {
      add("WARNING", field, `한자 표기: ${hanja.join(", ")}`, "숫자와 한글로만 쓰기");
    }
    // 열쇠·차키처럼 위에서 제외 품목으로 잡은 말은 되풀이하지 않는다.
    if (ctx.mode === "field" && ctx.brandId === "doorlockhero") {
      const spam = (BRAND_CONFIGS.doorlock.excludedWarningTerms as string[]).filter(
        (w) => text.includes(w) && !EXCLUDED_ITEMS.some((i) => w.search(i.pattern) >= 0)
      );
      if (spam.length) add("WARNING", field, `도어락 스팸·과장어: ${spam.join(", ")}`, "그 표현을 빼고 담백하게 쓰기");
    }

    // 정보성 글은 아래 동적 조합 검사에서 같은 목록을 본다.
    const common = ctx.mode === "field" ? COMMON_BANNED_PHRASES.filter((w) => text.includes(w)) : [];
    if (common.length) {
      add("ERROR", field, `금지어: ${common.join(", ")}`, "그 표현을 빼거나 담백한 말로 바꾸기");
    }

    const words = FORBIDDEN_WORDS.filter((w) => text.includes(w) && !common.some((c) => w.includes(c)));
    // "당일 최저가"가 걸리면 그 안의 "최저가"는 따로 표시하지 않는다.
    const distinct = words.filter((w) => !words.some((o) => o !== w && o.includes(w)));
    if (distinct.length) {
      add("WARNING", field, `금지어: ${distinct.join(", ")}`, "금지어를 빼거나 다른 표현으로 바꾸기");
    }

    const offScope = brand?.offScopeTerms.filter((w) => text.includes(w)) ?? [];
    if (offScope.length) {
      add("WARNING", field, `${brand?.name} 취급 분야가 아닌 단어: ${offScope.join(", ")}`, "해당 단어가 든 표현을 취급 분야에 맞게 고치기");
    }
  }

  if (ctx.mode === "info" && ctx.warmup && brand) {
    for (const field of fields) {
      const found = findAll(texts[field], REGION_PATTERN);
      if (found.length) {
        add("WARNING", field, `워밍업 정보성 글에 지역명: ${found.join(", ")}`, "지역명을 빼고 문장을 자연스럽게 잇기");
      }
    }
  }

  // 동적 조합의 업체별 규칙. 위에서 같은 말을 같은 수준 이상으로 잡았으면 되풀이하지 않는다.
  if (ctx.mode === "info" && ctx.combo) {
    for (const field of ["body", "ctaLine", "hashtags"] as const) {
      const found: { level: string; message: string }[] = checkBrandOutputRules(texts[field], brandKeyOf(ctx.brandId));
      for (const { level, message } of found) {
        const severity = level === "error" ? "ERROR" : "WARNING";
        const term = message.match(/"(.+)"/)?.[1];
        if (term && issues.some((i) => i.field === field && (i.severity === "ERROR" || i.severity === severity) && i.message.includes(term))) continue;
        add(
          severity,
          field,
          message,
          level === "error" ? "그 표현을 빼거나 담백한 말로 바꾸기" : "할 수 있는 일처럼 읽히면 그 표현을 빼기"
        );
      }
    }
  }

  if (ctx.mode === "info") {
    const promoTags = draft.hashtags.filter(isPromoTag);
    if (promoTags.length) {
      add("ERROR", "hashtags", `정보성 글 해시태그에 업체명·홍보 문구: ${promoTags.join(", ")}`, "품목·증상 태그로 바꾸기");
    }
    if (hasCompanyName(draft.title)) add("WARNING", "title", "정보성 글 제목에 업체명이 있음", "제목을 직접 고치기", true);
    for (const { message, fix } of infoTermIssues(plainBody, ctx)) add("WARNING", "body", message, fix);
    for (const { message, fix } of openingIssues(draft.body, ctx)) add("WARNING", "body", message, fix);
    const questions = unmarkedQuestions(draft.body);
    if (questions.length) {
      add("WARNING", "body", `물음표가 빠진 소제목: "${questions.join('", "')}"`, "소제목 끝에 '?'를 붙이기");
    }
    const shots = siteShots(draft.body);
    if (shots.length) {
      add("WARNING", "body", `시공 현장이 있어야 하는 사진 설명: "${shots.join('", "')}"`, "태그 번호와 위치는 그대로 두고, 설명만 상태 확인·자가 점검·줄자나 자재 확인 장면으로 바꾸기");
    }
  }

  // 제목은 고치지 않으므로 참고로만 알려 준다.
  for (const note of titleNotes(draft.title)) add("INFO", "title", note, "제목을 직접 고치기", true);

  // 2. CTA
  const bodyCta =
    ctx.mode === "info" ? promoSentences(draft.body).map((s) => s.trim().slice(0, 40)) : findAll(plainBody, CTA_PATTERN);
  if (ctx.mode === "info") {
    // 정보성 글은 워밍업과 상관없이 유도 멘트와 홍보 문장을 두지 않는다.
    if (draft.ctaLine.trim()) add("ERROR", "ctaLine", "정보성 글인데 유도 멘트가 있음", "ctaLine을 빈 문자열로 비우기");
    if (bodyCta.length) {
      add("ERROR", "body", `본문에 업체명이나 홍보·문의 유도 문장이 섞임: "${bodyCta.join('", "')}"`, "그 문장을 지우거나 업체와 무관한 정보로 바꾸고, 마무리는 점검 기준이나 안전 주의 1~2줄로 맺기");
    }
  } else if (ctx.warmup) {
    const farewellCta = findAll(draft.farewell, CTA_PATTERN);
    if (farewellCta.length) {
      add("ERROR", "farewell", `워밍업 모드 끝인사에 CTA 누출: "${farewellCta.join('", "')}"`, "끝인사를 직접 고치거나 다른 문구로 바꾸기");
    }
    if (hasLinkTag(source.body)) {
      add("ERROR", "body", `워밍업 모드인데 ${LINK_TAG} 태그가 있음`, "본문에서 그 줄을 직접 지우기", true);
    }
    if (draft.ctaLine.trim()) {
      add("ERROR", "ctaLine", "워밍업 모드인데 링크 유도 멘트가 있음", "ctaLine을 빈 문자열로 비우기");
    }
    if (bodyCta.length) {
      add("ERROR", "body", `워밍업 모드 본문에 CTA 누출: "${bodyCta.join('", "')}"`, "문의·링크·사진 전달 유도 문장을 삭제");
    }
  } else {
    if (!draft.ctaLine.trim()) {
      add("WARNING", "ctaLine", "링크 유도 멘트(ctaLine)가 비어 있음", "업체 링크 유도 지침에 맞는 1줄 작성");
    } else if (draft.ctaLine.trim().includes("\n")) {
      add("WARNING", "ctaLine", "링크 유도 멘트가 1줄이 아님", "1줄로 줄이기");
    }
    if (bodyCta.length) {
      add("WARNING", "body", `본문에 유도 멘트가 섞임: "${bodyCta.join('", "')}"`, "유도 문장은 본문에서 빼고 ctaLine에만 두기");
    }
  }

  // 3. 문체
  for (const rule of brand?.styleRules ?? []) {
    const targets: DraftField[] = ["body", "ctaLine"];
    const counts = targets.map((field) => ({
      field,
      count: Array.from(narrationOnly(texts[field]).matchAll(rule.pattern)).length,
    }));
    const allow = rule.allow ?? 0;
    if (counts.reduce((sum, c) => sum + c.count, 0) <= allow) continue;
    for (const { field, count } of counts) {
      if (!count) continue;
      add(
        "WARNING",
        field,
        `문체 위반: ${rule.label} ${count}곳`,
        allow
          ? `본문과 유도 멘트를 합쳐 ${allow}개 이내로 줄이기`
          : rule.fix ?? `해당 부분만 업체 문체(${brand?.tone})로 고치기`
      );
    }
  }
  const runs = monotonousEndings(narrationOnly(draft.body));
  if (brand && runs.length) {
    add(
      "WARNING",
      "body",
      `같은 어미가 3문장 이상 이어짐 ${runs.length}곳: ${runs.slice(0, 4).map((r) => `"${r.sample}..."부터 ${r.ending} ${r.count}문장`).join(", ")}`,
      `이어진 문장 가운데 일부만 다른 어미로 바꾸기. 명사로 끝내지 않기. ${brand.endingGuide}`
    );
  }

  const share = yoShare(narrationOnly(draft.body));
  if (brand && share > 0.5) {
    add("WARNING", "body", `~요로 끝나는 문장이 ${Math.round(share * 100)}%`, `절반 아래로 줄이고 다른 어미와 짧은 문장을 섞기. ${brand.endingGuide}`);
  }
  if (ctx.mode === "field") {
    const narration = narrationOnly(draft.body);
    for (const { label, max, pattern } of ENDING_LIMITS) {
      const count = Array.from(`${narration}\n${narrationOnly(draft.ctaLine)}`.matchAll(pattern)).length;
      if (count > max) {
        add("WARNING", "body", `${label} ${count}번 (한 글에 최대 ${max}번)`, `이유를 설명하는 문장 ${max}개까지만 남기고 나머지는 ~했어요, ~했습니다를 섞어 바꾸기`);
      }
    }
    const formal = formalRuns(narration);
    if (formal.length) {
      add("WARNING", "body", `~습니다류가 ${FORMAL_RUN_MAX}문장을 넘게 이어짐 ${formal.length}곳: ${formal.slice(0, 4).map((r) => `"${r.sample}..."부터 ${r.count}문장`).join(", ")}`, `세 문장 안에 한 번은 ~했어요, ~해요로 바꾸기. 명사로 끝내지 않기. ${brand?.endingGuide}`);
    }
    const nouns = nounEndings(narration);
    if (nouns.length) {
      add("WARNING", "body", `명사로 끝난 문장 ${nouns.length}개: "${nouns.slice(0, 4).join('", "')}"`, "'~했습니다', '~했어요', '~입니다'처럼 서술어로 맺기");
    }
    const carried = findAll(narration, /(?:작업|시공|교체|과정)[을를]?\s*이어\s*(?:갔|나갔)[가-힣]*/g);
    const carriedCount = Array.from(narration.matchAll(/(?:작업|시공|교체|과정)[을를]?\s*이어\s*(?:갔|나갔)/g)).length;
    if (carriedCount > 1) {
      add("WARNING", "body", `'작업을 이어갔다'는 말 ${carriedCount}번: "${carried.join('", "')}"`, "한 번만 남기고, 나머지는 그 장면에서 실제로 한 작업(분리, 접착, 줄눈 등)으로 바꾸거나 지우기");
    }
    const reasons = locationReasons(narration, ctx);
    if (reasons.length) {
      add("WARNING", "body", `현장 위치 소개에 ~거든요: "${reasons.join('", "')}"`, "'~입니다', '~였습니다'로 바꾸기. ~거든요는 이유를 설명할 때만 쓰기");
    }
    const directives = findAll(narrationOnly(processText(draft.body, ctx)), DIRECTIVE);
    if (directives.length) {
      add("WARNING", "body", `시공 과정에서 독자에게 지시하는 말투: "${directives.join('", "')}"`, "작업자가 한 일('~확인했습니다')이나 일반 기준('~확인합니다')으로 바꾸기");
    }
  }
  // 집수리 업체는 교체·시공만 다룬다. 정보성 글의 본문에서는 임시 보수와 교체를 비교할 수 있어 보지 않는다.
  if (brand && brand.id !== "doorlockhero") {
    const input = ctx.mode === "field" ? `${ctx.title}\n${ctx.memo}\n${Object.values(ctx.facts).join("\n")}` : "";
    // 메모에 적힌 말이면 본문 앞부분에서는 쓸 수 있고, 마무리에서는 쓰지 않는다.
    const body = ctx.mode === "info" ? "" : input.search(REPAIR_WORD) >= 0 ? plainBody.trim().slice(-CLOSING_CHARS) : plainBody;
    for (const [field, text] of [["body", body], ["ctaLine", draft.ctaLine], ["hashtags", texts.hashtags]] as const) {
      const found = findAll(text, REPAIR_WORD);
      if (found.length) add("WARNING", field, `'${found.join("', '")}' 표현`, "'교체'나 '시공'으로 바꾸고 앞뒤를 자연스럽게 잇기. 예: 수리 범위 → 교체 범위");
    }
  }

  // 4. 글자 수
  const chars = countBodyChars(draft.body, ctx.mode);
  const range = BODY_RANGE[ctx.mode];
  const target = `${range.min}~${range.max}자`;
  if (chars < range.min) {
    add("WARNING", "body", `글자 수 ${chars}자 (기준 ${target})`, `이미 한 말을 되풀이하지 말고, 부분 교체가 가능한 경우처럼 독자가 판단할 때 쓰는 일반 기준을 보태 ${range.min}자 이상으로 맞추기`);
  } else if (chars > range.max) {
    add(chars > range.hardMax ? "WARNING" : "INFO", "body", `글자 수 ${chars}자 (기준 ${target})`, `되풀이한 설명과 군더더기 문장을 지워 ${range.max}자 이내로 줄이기`);
  }

  // 5. 사진
  const photos = Array.from(draft.body.matchAll(PHOTO_TAG));
  if (ctx.mode === "field" && photos.length !== ctx.photoCount) {
    add("WARNING", "body", `사진 태그 ${photos.length}개 (요청 ${ctx.photoCount}장)`, `[사진N: 장면] 태그를 정확히 ${ctx.photoCount}개로 맞추기`);
  }
  if (ctx.mode === "field" && ctx.videoSlots) {
    const videos = countVideoTags(draft.body);
    if (videos.before !== 1 || videos.after !== 1) {
      add(
        "WARNING",
        "body",
        `동영상 자리: 시공 전 ${videos.before}곳, 시공 후 ${videos.after}곳 (기준 각 1곳)`,
        `[동영상: 시공 전 - 설명]은 ${VIDEO_BEFORE_POSITION}에, [동영상: 시공 후 - 설명]은 ${VIDEO_AFTER_POSITION}에 단독 줄로 하나씩만 두기`
      );
    }
  }
  if (ctx.mode === "info") {
    if (photos.length !== INFO_PHOTO_COUNT) {
      add("INFO", "body", `사진 태그 ${photos.length}개 (기준 ${INFO_PHOTO_COUNT}개)`, `[사진N: 설명] 태그를 ${INFO_PHOTO_COUNT}개로 맞추기`);
    }
    const captions = photos.map((p) => p[2]?.replace(/[^가-힣\w]/g, "") ?? "").filter(Boolean);
    if (new Set(captions).size < captions.length) {
      add("WARNING", "body", "사진 설명이 서로 같음", "겹치는 [사진N: 설명]을 증상, 원인 부위, 점검 방법, 판단 기준, 예방 관리 중 빠진 장면으로 바꾸기");
    }
    const pointed = findAll(plainBody, PHOTO_REFERENCE);
    if (pointed.length) {
      add("WARNING", "body", `특정 사진을 가리키는 표현: "${pointed.join('", "')}"`, "사진 없이 읽어도 자연스럽게 그 표현을 빼고 내용을 바로 설명하기");
    }
  }
  if (photos.some((p, i) => Number(p[1]) !== i + 1)) {
    add("WARNING", "body", "사진 번호가 1부터 순서대로 이어지지 않음", "사진 번호를 1부터 순서대로 다시 매기기");
  }
  if (photos.some((p) => !p[2]?.trim())) {
    add("INFO", "body", "장면 설명이 없는 사진 태그가 있음", "[사진N: 장면] 형태로 장면 채우기");
  }
  const adjacent = ctx.mode === "field" ? adjacentMedia(draft.body, ctx) : [];
  if (adjacent.length) {
    add(
      "WARNING",
      "body",
      `본문 없이 이어진 사진·동영상 태그 ${adjacent.length}곳: ${adjacent.slice(0, 4).join(", ")}`,
      "태그의 수와 번호는 그대로 두고, 두 태그 사이에 앞 장면의 상태나 다음 작업의 까닭을 적은 문단(40~60자)을 하나 넣기. 소제목만 있는 곳은 소제목 바로 아래에 넣기. 없던 사실을 지어내거나 이미 한 말을 되풀이하지 않기"
    );
  }
  if (ctx.mode === "info" && /(?:\[사진[^\]]*\]\s*){3,}/.test(draft.body)) {
    add("INFO", "body", "설명 없이 사진이 3장 이상 이어짐", "사진마다 설명 1~2문장 넣기");
  }

  // 6. 핵심 키워드: 붙은 문구의 횟수가 아니라 주요 단어가 본문에 흩어져 있는지 본다.
  // 제목에 지역명이 없는 현장 글은 지역명이 빠지거나 달라도 경고하지 않는다.
  const wide = ctx.mode === "field" && !ctx.area;
  // 결과 화면에서 고친 제목을 기준으로 본다.
  const title = draft.title.trim() || (ctx.mode === "field" ? ctx.title : "");
  const spaces = titleSpaces(ctx.mode === "field" ? { ...ctx, title } : ctx);
  const words = ctx.keyword
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !(wide && isRegionWord(w)) && !spaces.unknown.includes(w));
  const squash = (t: string) => t.replace(/\s/g, "").toLowerCase();
  const blocks = plainBody.split(/\n\s*\n/).map(squash);
  // "기흥구"는 본문에 "기흥"만 있어도 통과시킨다.
  const hasWord = (block: string, word: string) => block.includes(squash(stripRegionSuffix(word, ctx.region)));
  const missing = words.filter((w) => !blocks.some((b) => hasWord(b, w)));
  const covered = blocks.filter((b) => words.some((w) => hasWord(b, w))).length;
  if (missing.length) {
    add("WARNING", "body", `본문에 없는 키워드 단어: ${missing.join(", ")}`, `${missing.join(", ")}을(를) 본문에 자연스럽게 넣기`);
  } else if (words.length && covered < 2) {
    add("WARNING", "body", "키워드 단어가 한 문단에만 몰려 있음", `${words.join(", ")}을(를) 여러 문단에 자연스럽게 나눠 넣기`);
  }

  // 7. 작업 위치 원문
  const location = ctx.mode === "field" ? publicLocation(ctx.location) : "";
  if (!wide && location && !squash(plainBody).includes(squash(location))) {
    add("WARNING", "body", `본문에 작업 위치 원문이 없음: ${location}`, `"${location}"을(를) 줄이거나 바꾸지 말고 본문에 한 번 넣기`);
  }

  // 업체 소개와 방문 안내 (현장 글만)
  if (ctx.mode === "field" && brand) {
    for (const field of ["body", "ctaLine", "hashtags"] as const) {
      const found = findAll(field === "body" ? plainBody : texts[field], brand.bannedWork.pattern);
      if (found.length) {
        add("ERROR", field, `취급하지 않는 작업: ${found.join(", ")}`, "해당 작업을 언급한 표현을 삭제하고 취급 품목만 남기기");
      }
    }

    const { brandNameMin, brandNameMax } = LIMITS;
    const nameCount = squash(`${plainBody}${draft.ctaLine}${draft.farewell}`).split(brand.name).length - 1;
    if (nameCount < brandNameMin || nameCount > brandNameMax) {
      add("WARNING", "body", `업체명 ${nameCount}회, 끝인사 포함 (기준 ${brandNameMin}~${brandNameMax}회)`, `본문과 유도 멘트를 합쳐 "${brand.name}"을(를) 도입과 마무리에 한 번씩만 남기기`);
    }

    const mentioned = mentionedAreas(plainBody);
    const lastName = (name: string) => name.split(" ").at(-1) ?? name;
    const ending = plainBody.trim().split("\n").flatMap(splitSentences).slice(-8);
    const siteNames = ctx.area ? [visitBase(ctx), ctx.area.base].map(lastName) : [];
    const firstOf = (text: string, names: string[]) => Math.min(...names.map((n) => text.indexOf(n)).filter((i) => i >= 0));
    const visitRule = `방문 안내를 한 문장으로 쓰기. ${areaOrder(ctx)}`;
    if (ctx.area && hasVisitRegion(ctx.area)) {
      const sentence = ending.find((s) => VISIT_GROUP.test(s)) ?? "";
      const isWholeCity = /^(?:용인|수원|성남)시$/.test(visitBase(ctx));
      if (!sentence) {
        add("WARNING", "body", `마무리에 ${VISIT_REGION} 방문 안내가 없음`, visitRule);
      } else if (!isWholeCity && !(firstOf(sentence, siteNames) < sentence.search(VISIT_GROUP))) {
        add("WARNING", "body", `방문 안내에서 현장 지역(${visitBase(ctx)})이 맨 앞이 아님`, visitRule);
      }
    } else if (!ctx.area && !VISIT_GROUP.test(plainBody)) {
      add("INFO", "body", `마무리에 ${VISIT_REGION} 방문 안내가 없음`, visitRule);
    }
    const visits = ending.filter(
      (s) => VISIT_VERB.test(s) || (VISIT_WORD.test(s) && (VISIT_GROUP.test(s) || siteNames.some((n) => s.includes(n))))
    );
    if (visits.length > 1) {
      add("WARNING", "body", `방문 안내가 ${visits.length}문장으로 나뉨`, `하나로 합치고 나머지는 지우기. ${visitRule}`);
    }
    const nameRepeat = ending.join(" ").split(brand.name).length - 1;
    if (nameRepeat > 1) {
      add("WARNING", "body", `마무리에 업체명이 ${nameRepeat}번 나옴`, "방문 안내 문장에 한 번만 남기기");
    }
    const districts = districtsIn(ending.join("\n"));
    if (districts.length > DISTRICT_MAX) {
      add("WARNING", "body", `마무리에 구 이름 ${districts.length}개 나열: ${districts.join(", ")}`, visitRule);
    }
    const all = plainBody.trim().split("\n").flatMap(splitSentences);
    const twice = all.find((s, i) => i > 0 && s.includes(brand.name) && all[i - 1].includes(brand.name));
    if (twice) {
      add("WARNING", "body", `연속 두 문장에 업체명 반복: "${twice.trim().slice(0, 40)}"`, "앞 문장에만 업체명을 남기고 뒤 문장에서는 빼거나, 두 문장을 하나로 합치기");
    }
    const visitCliches = findAll(plainBody, VISIT_CLICHE);
    if (visitCliches.length) {
      add("WARNING", "body", `되풀이되는 방문 안내 꼬리말: "${visitCliches.join('", "')}"`, visitRule);
    }
    const known = mentionedAreas([ctx.area?.base ?? "", ctx.region, ctx.location, ctx.title, ctx.memo, wide ? `${VISIT_REGION.replace(/[()·]/g, " / ")} / ${TARGET_REGIONS.map((r) => `${r.city}시`).join(" / ")}` : ""].join(" / "));
    const extra = mentioned.filter((n) => !known.includes(n));
    if (extra.length) {
      add(wide ? "INFO" : "WARNING", "body", `입력과 방문 안내에 없는 지역: ${extra.join(", ")}`, "해당 지역명을 빼기");
    }
    if (plainBody.split(/[.!?\n]/).some((t) => (t.match(/인근/g) ?? []).length > 1)) {
      add("WARNING", "body", "한 문장에 '인근'이 두 번 나옴", "하나를 빼거나 다른 표현으로 바꾸기");
    }
  }

  // 8. 표현과 구조
  const quoteList = (found: string[]) => `"${found.join('", "')}"`;
  for (const field of ["body", "ctaLine"] as const) {
    const exaggerated = findAll(texts[field], EXAGGERATION);
    if (exaggerated.length) {
      add("WARNING", field, `과장·절대 표현: ${quoteList(exaggerated)}`, "그 표현을 빼고 한 작업만 담백하게 적기");
    }
    for (const { pattern, to } of TYPOS) {
      const found = findAll(texts[field], pattern);
      if (found.length) add("WARNING", field, `오타: ${quoteList(found)}`, to ? `"${to}"(으)로 바꾸기` : "그 말을 빼고 문장을 자연스럽게 잇기");
    }
    for (const { pattern, fix } of isTileContext(ctx) ? [...AWKWARD, ...TILE_AWKWARD] : AWKWARD) {
      const found = findAll(field === "body" && ctx.mode === "info" ? plainBody : texts[field], pattern);
      if (found.length) add("WARNING", field, `어색한 표현: ${quoteList(found)}`, fix);
    }
    if (/(?:^|\s)#[^\s#]/.test(texts[field])) {
      add("WARNING", field, "해시태그가 맨 아래가 아닌 곳에 있음", "해시태그를 지우고 hashtags에만 두기");
    }
  }
  if (ctx.mode === "field") {
    const invented = unconfirmedTerms(draft.body, ctx);
    if (invented.length) {
      add("WARNING", "body", `메모에 없는 도구·공법: ${invented.join(", ")}`, "그 명칭을 빼고 메모에 적힌 작업 표현으로만 쓰기");
    }
    for (const field of ["body", "ctaLine", "hashtags"] as const) {
      const details = inventedDetails(texts[field], ctx);
      if (details.length) {
        add("WARNING", field, `메모에 없는 색상·종류·방식: ${details.join(", ")}`, "그 말을 빼고 '줄눈재', '새 제품'처럼 메모에 적힌 만큼만 쓰기");
      }
    }
    const grinding = inventedGrinding(draft.body, ctx);
    if (grinding.length) {
      add("WARNING", "body", `메모에 없는 연삭 표현: ${quoteList(grinding)}`, "'긁어내고', '긁어냈습니다'로 바꾸기");
    }
    const ctaDetails = draft.ctaLine.trim() ? missingCtaDetails(draft.ctaLine, ctx) : [];
    if (ctaDetails.length) {
      add("WARNING", "ctaLine", `유도 멘트에 빠진 내용: ${ctaDetails.join(", ")}`, `한 줄 안에 자연스럽게 넣기. ${brand?.fieldCtaGuide}`);
    }
    const present = Array.from(narrationOnly(draft.body).matchAll(PRESENT_WORK), (m) => m[0].trim());
    if (present.length >= 2) {
      add("WARNING", "body", `시공 과정이 현재형: ${quoteList(Array.from(new Set(present)))}`, "이 현장에서 한 작업이면 업체 말투의 과거형으로 바꾸기");
    }
    const repeats = findRepeats(plainBody);
    if (repeats.length) {
      add("WARNING", "body", `같은 뜻 반복: ${repeats.slice(0, 4).join(", ")}`, "처음 한 번만 남기고 나머지 문장은 지우기. 지운 자리를 새 문장으로 채우지 않기");
    }

    const cliches = findAll(plainBody, CLICHE);
    if (cliches.length) {
      add("WARNING", "body", `상투적인 일반론: ${quoteList(cliches)}`, "그 문장을 지우거나 메모에 적힌 규격·현장 조건 이야기로 바꾸기");
    }
    const unused = missingMeasures(plainBody, ctx);
    if (unused.length) {
      add("WARNING", "body", `메모의 규격·수치가 본문에 없음: ${unused.join(", ")}`, "메모에 적힌 숫자와 단위 그대로, 관련된 작업 설명에 넣기");
    }

    const phases = photoPhases(ctx);
    const { sections, headings } = photoLayout(draft.body);
    // 마지막 사진 뒤에는 마무리 문단이 이어지므로 세지 않는다.
    const long = sections.slice(0, -1).filter(isLongSection);
    if (long.length) {
      add("WARNING", "body", `설명이 긴 사진: ${long.map((s) => `사진${s.no}(${s.paragraphs}문단 ${s.sentences}문장)`).join(", ")}`, "3문장 이내로 줄이기");
    }
    if (isUniformLayout(sections)) {
      add("WARNING", "body", "사진 설명 길이가 거의 다 같음", "내용이 적은 사진은 1문장으로 줄이고, 설명이 필요한 사진만 3문장까지 두기. 새 내용을 지어내지 않기");
    }
    // 이번 글에 확정된 소제목 3개가 있는지, 실제 사진 단계와 맞는지 본다.
    const layout = phases.map((p) => `"${p.heading}"(사진${p.from}~${p.to})`).join(" → ");
    const absent = phases.filter((p) => !headings.some((h) => h.heading === p.heading));
    if (absent.length || headings.length !== phases.length) {
      add(
        "WARNING",
        "body",
        absent.length
          ? `이번 글의 소제목이 없음: ${absent.map((p) => p.heading).join(", ")}`
          : `사진 앞 소제목 ${headings.length}개 (기준 ${phases.length}개)`,
        `소제목을 ${layout} 순서로 3개만 두기. 같은 단계의 다른 소제목이 있으면 이 문구로 바꾸기`
      );
    } else {
      // 사진이 적으면 한 장 차이는 자연스러운 배치로 본다. 첫 사진은 도입부에서 먼저 보여 줘도 된다.
      const slack = ctx.photoCount < 10 ? 1 : 0;
      const misplaced = headings.filter(
        (h, i) => h.heading !== phases[i].heading || (Math.abs(h.from - phases[i].from) > slack && !(i === 0 && h.from === 2))
      );
      if (misplaced.length) {
        add("WARNING", "body", `사진 단계와 맞지 않는 소제목: ${misplaced.map((h) => `${h.heading}(사진${h.from}부터)`).join(", ")}`, `문장은 그대로 두고 소제목 위치만 ${layout}에 맞추기`);
      }
    }
    if (isTagMisplaced(source.body, ctx)) {
      add("WARNING", "body", "[썸네일], [전후 비교 사진], [문의 링크]가 정해진 자리에 없거나 더 많이 들어감", `문장은 그대로 두고 [전후 비교 사진] 줄만 옮기기. 앞: ${FRONT_POSITION}. 뒤: ${BACK_POSITION}`);
    }

    if (spaces.unknown.length) {
      add("WARNING", "title", `제목의 공간이 메모 작업 내용에 없음: ${spaces.unknown.join(", ")}. 실제 작업 범위인지 확인하세요`, "제목이나 메모를 직접 고치기", true);
    }
    const unmentioned = spaces.worked.filter((p) => !p.test(plainBody)).map((p) => title.match(p)?.[0]);
    if (unmentioned.length) {
      add("WARNING", "body", `작업한 공간이 본문에 없음: ${unmentioned.join(", ")}`, "작업 공간을 소개하는 문장에 함께 적기");
    }

    const tail = plainBody.trim().slice(-600);
    const closing = plainBody.trim().split("\n").flatMap(splitSentences).slice(-2).join(" ");
    if (brand) {
      if (!tail.includes(brand.name)) {
        add("WARNING", "body", "본문 끝에 업체명이 든 방문 안내가 없음", `본문 맨 끝에 ${areaOrder(ctx)} 넣기`);
      }
      // 취급 품목을 모두 늘어놓는 문장은 글마다 똑같아지기 쉽다.
      if (brand.items.filter((i) => i.hint.test(closing)).length >= 3) {
        add("WARNING", "body", "본문 끝에 취급 품목을 늘어놓음", `그 나열을 지우기. ${scopeRule(ctx)}`);
      }
      if ((closing.match(/도어락/g) ?? []).length > 2) {
        add("WARNING", "body", "마지막 두 문장에 '도어락'이 되풀이됨", "'도어락'은 한두 번만 남기고 나머지는 빼기");
      }
    }
    const sentences = plainBody.trim().split("\n").flatMap(splitSentences);
    // 취급 범위를 말하는 마지막 두 문장은 여러 공간과 문 종류를 함께 적는 자리라 뺀다.
    const [story, ending] = [sentences.slice(0, -2), sentences.slice(-8, -2).join(" ")];
    const doubled = doubledWords(story);
    if (doubled.length) {
      add("WARNING", "body", `한 문장에 같은 단어 반복: ${quoteList(doubled.slice(0, 4))}`, "한쪽을 빼거나 다른 말로 바꾸기");
    }
    for (const [field, text] of [["ctaLine", draft.ctaLine], ["body", ending]] as const) {
      const spacesOut = unrelatedSpaces(text, ctx);
      if (spacesOut.length) {
        add("WARNING", field, `마무리에 이번 작업과 무관한 공간: ${spacesOut.join(", ")}`, "그 공간을 빼고 이번 작업 공간이나 품목 이름만 쓰기");
      }
    }
    if (ctx.focus?.hook === "faq" && !sentences.slice(0, 2).some((s) => /\?["'”’)]*$/.test(s.trim()))) {
      add("WARNING", "body", "도입 첫 문장에 질문이 없음 (현장 자주 묻는 질문형)", "첫 문장을 이번 증상·규격·작업 범위에서 나온 질문으로 바꾸고 다음 문장에서 바로 답하기. 실제 고객이 한 말처럼 쓰지 않기");
    }
    const tip = findTip(ctx.brandId, ctx.itemId, ctx.tipId);
    if (tip && !tip.mention.test(plainBody)) {
      add("WARNING", "body", `실무 포인트가 본문에 없음: ${tip.label}`, `참고 내용(${tip.text})을 그대로 옮기지 말고 업체 말투로 새로 풀어 일반 안내로 1~2문장만 넣기. 이 현장에서 있었던 일처럼 쓰지 않기`);
    }
    const copied = tip ? copiedPhrase(plainBody, tip.text) : "";
    if (copied) {
      add("WARNING", "body", `참고용 실무 포인트를 그대로 옮김: "${copied}..."`, "낱말 순서와 문장 짜임을 바꾸고, 이번 현장의 규격이나 상태에 이어 붙여 새 문장으로 쓰기");
    }
    for (const [field, text] of [["body", draft.body], ["ctaLine", draft.ctaLine], ["hashtags", texts.hashtags]] as const) {
      const unlisted = unlistedWords(text, ctx);
      if (unlisted.length) add("WARNING", field, `입력에 없는 장소·품목: ${unlisted.join(", ")}`, "그 말을 빼거나 입력에 적힌 장소·품목으로 바꾸기");
    }
    if (brand?.id === "chaeum" && measureParagraphs(plainBody) < 2) {
      add("WARNING", "body", "규격·치수·수량·단차를 다룬 문단이 2개보다 적음", "메모에 적힌 숫자로 치수를 확인한 이야기를 보태기. 숫자가 없으면 지어내지 말고 교체 전에 재야 할 곳을 일반 기준으로 적기");
    }
    const hasOrder = orderedPhotos(ctx).length > 0;
    const shuffled = shuffledPhotos(draft.body, ctx);
    if (shuffled.length) {
      add("WARNING", "body", `메모의 사진 순서와 다른 장면: ${shuffled.join(", ")}`, "사진 번호와 순서는 메모대로 두고, 장면 설명과 그 아래 문장을 메모의 같은 번호에 맞추기");
    }
    const late = lateSteps(draft.body, ctx);
    if (late.length) {
      add("WARNING", "body", `완료 소제목 "${phases[2].heading}" 아래에 시공 단계가 있음: ${late.join(", ")}`, hasOrder
        ? `사진 번호는 그대로 두고 소제목 위치를 ${layout}에 맞추기`
        : `시공 장면은 모두 "${phases[1].heading}"(사진${phases[1].from}~${phases[1].to})에 담고, 사진${phases[2].from}부터는 완료된 모습과 확인만 쓰기`);
    }
    // 메모에 사진 순서가 적혀 있으면 그 순서가 우선이다.
    const misordered = hasOrder ? [] : misorderedSteps(draft.body);
    if (misordered.length) {
      add("WARNING", "body", `사진 장면이 시공 순서와 다름: ${misordered.join(", ")}`, "사진 번호는 1번부터 그대로 두고, 장면 설명과 그 아래 문장을 함께 시공 순서대로 옮기기");
    }
    if (isNewInstall(ctx)) {
      const removed = findAll(plainBody, /기존\s*(?:도어락|본체|제품|잠금\s*장치)[^.!?\n]{0,12}(?:분리|제거|떼|철거|탈거)/g);
      if (removed.length) {
        add("WARNING", "body", `첫 설치 현장인데 기존 제품을 뗀 표현: ${quoteList(removed)}`, "그 표현을 빼고 새로 설치한 과정으로 고치기");
      }
    }
    if (isNotEntranceDoor(ctx) && /현관문/.test(story.join(" "))) {
      add("WARNING", "body", "입력에 없는 '현관문' 표현", "'설치할 문'이나 '문 안팎', 또는 입력에 적힌 문 종류로 바꾸기");
    }
    const addressCount = fullAddressCount(draft.body, publicLocation(ctx.location));
    if (addressCount > 1) {
      add("WARNING", "body", `번지수가 든 전체 주소가 ${addressCount}번 나옴`, "처음 한 번만 남기고 뒤에서는 동 이름이나 '이번 현장'으로 바꾸기");
    }
    if (/그리고\s[^.!?\n]{0,60}입니다/.test(tail)) {
      add("WARNING", "body", "방문 지역을 나열하는 문장", "'~에서 ~까지 방문해 시공합니다'처럼 서술형으로 바꾸기");
    }
  }

  // 9. 해시태그
  if (wide) {
    const tags = regionTags(draft.hashtags, ctx.region);
    if (tags.length > LIMITS.wideRegionTagMax) {
      add("WARNING", "hashtags", `지역 태그 ${tags.length}개: ${tags.join(", ")}`, `지역 태그를 ${LIMITS.wideRegionTagMax}개 이하로 줄이고 품목·증상·시공 태그로 바꾸기`);
    }
  }
  const { clumsy, long, repeated, symbols } = checkTags(draft.hashtags);
  if (repeated.length) add("WARNING", "hashtags", `중복 태그: ${repeated.join(", ")}`, "같은 태그는 하나만 남기고 다른 관련 태그로 바꾸기");
  if (symbols.length) add("WARNING", "hashtags", `공백이나 특수문자가 든 태그: ${symbols.join(", ")}`, "글자와 숫자만 남기기");
  if (long.length) add("INFO", "hashtags", `조금 긴 태그: ${long.join(", ")}`, "12자 이하로 줄이기");
  if (clumsy.length) {
    add("WARNING", "hashtags", `단어를 무리하게 이어 붙인 태그: ${clumsy.join(", ")}`, "실제로 검색할 법한 2~3단어 태그로 줄이기. 예: #언남동타일교체, #600각타일교체");
  }
  if (draft.hashtags.length < LIMITS.hashtagMin || draft.hashtags.length > LIMITS.hashtagMax) {
    add("WARNING", "hashtags", `해시태그 ${draft.hashtags.length}개 (기준 ${LIMITS.hashtagMin}~${LIMITS.hashtagMax}개)`, `${wide ? "품목·증상·시공" : "지역·품목·증상"} 관련 태그로 ${LIMITS.hashtagMin}~${LIMITS.hashtagMax}개 맞추기`);
  }

  // 10. 문단 호흡
  const paragraphs = plainBody.split(/\n\s*\n/).map(sentenceCount).filter((n) => n > 0);
  if (paragraphs.some((n) => n > 3)) {
    add("INFO", "body", "3문장을 넘는 문단이 있음", "1~2문장 단위로 문단 나누기");
  }

  const order: Record<Severity, number> = { ERROR: 0, WARNING: 1, INFO: 2 };
  return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}

export function hasError(issues: Issue[]): boolean {
  return issues.some((i) => i.severity === "ERROR");
}

/** 자동 교정 대상. INFO는 참고용이고, 제목과 끝인사는 사용자가 직접 고친다. */
export function fixableIssues(issues: Issue[]): Issue[] {
  return issues.filter((i) => i.severity !== "INFO" && i.field !== "title" && i.field !== "farewell" && !i.manual);
}

/** 교정본이 원고보다 나빠졌으면 이유를 돌려준다. */
export function findRegression(before: string, after: string, ctx: GenerateInput): string | null {
  const [from, to] = [before, after].map((b) => countBodyChars(b, ctx.mode));
  const { min, max } = BODY_RANGE[ctx.mode];
  // 기준 범위 안으로 늘어난 것은 정상적인 보강이다. 최대 기준을 넘겨 더 늘어났을 때만 막는다.
  if (to > from && to > max) return `본문이 ${from}자에서 ${to}자로 늘어나 최대 ${max}자를 넘음`;
  if (to < min && to < from * 0.75) return `본문이 ${from}자에서 ${to}자로 크게 줄어듦`;
  const known = unconfirmedTerms(before, ctx);
  const invented = unconfirmedTerms(after, ctx).filter((t) => !known.includes(t));
  if (invented.length) return `메모에 없는 도구·공법이 추가됨(${invented.join(", ")})`;
  // 모자란 분량을 채우면 사진 설명이 길어질 수 있다. 이때는 막지 않고 검수 경고로만 알린다.
  const isRefill = from < min && to >= min;
  if (ctx.mode === "field" && !isRefill) {
    const longCount = (body: string) =>
      photoLayout(body).sections.slice(0, -1).filter(isLongSection).length;
    if (longCount(after) > longCount(before)) return "사진 설명이 길어짐";
  }
  return null;
}
