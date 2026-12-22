import {
  BRANDS,
  EXCLUDED_ITEMS,
  FORBIDDEN_WORDS,
  HAEYO_ENDING,
  LEGACY_COMPANY_NAMES,
  LIMITS,
  NIDA_ENDING,
  TARGET_REGIONS,
  getBrand,
  type Draft,
  type GenerateInput,
} from "../config/brands";
import { ADDRESS_PATTERNS, COMPLEX_PATTERN, limitRegion } from "./location";

export type Severity = "ERROR" | "WARNING" | "INFO";
export type DraftField = keyof Draft;

export type Issue = {
  severity: Severity;
  field: DraftField;
  message: string;
  /** 자동 교정 프롬프트에 넘길 수정 지시 */
  fix: string;
};

const PHOTO_TAG = /\[사진\s*(\d+)\s*(?::\s*([^\]]*))?\]/g;

const PHONE_PATTERNS = [
  // 휴대전화 (010-XXXX-XXXX 같은 가림 표기 포함)
  /(?<!\d)(?:\+?82[\s.)-]*1|01)[016789][\s.)-]*[\dXx*○]{3,4}[\s.-]*[\dXx*○]{4}(?!\d)/g,
  // 지역번호·인터넷전화·안심번호
  /(?<!\d)\(?0(?:2|[3-6]\d|70|80|50\d)[\s.)-]*\d{3,4}[\s.-]*\d{4}(?!\d)/g,
  // 대표번호 (1800-2000mm 같은 치수 범위는 제외)
  /(?<!\d)1(?:5(?:22|33|44|66|77|88|99)|6(?:00|11|44|55|6[0168]|70|88)|8(?:00|11|33|55|66|77|99))\s*[-.]\s*\d{4}(?!\d|\s*(?:mm|cm|m|k|w|lm|원|루멘|와트))/gi,
  /공\s*일\s*공[\s.-]*[공영일이삼사오육칠팔구\s.-]{8,}/g,
];

const CTA_PATTERN =
  /안내\s?글|링크|문의\s?(?:주세요|주시면|하세요|해\s?주|남겨|바랍니다|부탁)|상담\s?(?:신청|문의|받으|주세요|주시면)|사진[^.!?\n]{0,20}(?:보내|전달해|남겨|올려)\s?주(?:세요|시면|시기)|(?:연락|전화)\s?(?:주세요|주시면|바랍니다|부탁)|예약\s?(?:문의|주세요|하세요)|카톡|카카오톡|톡톡|아래\s?글|하단\s?글|참고\s?글/g;

// "허용인지", "사용인" 같은 단어에 걸리지 않도록 단어 첫머리에서만 찾는다.
const REGION_PATTERN = new RegExp(
  `(?<![가-힣])(?:${TARGET_REGIONS.flatMap((r) => [r.city, ...r.districts]).join("|")})`,
  "g"
);

export function stripPhotoTags(text: string): string {
  return text.replace(PHOTO_TAG, "");
}

/** 사진 번호와 괄호만 떼고 장면 설명은 남긴다. */
function stripPhotoTagMarks(text: string): string {
  return text.replace(PHOTO_TAG, (_, _n, scene?: string) => scene ?? "");
}

/** 공백과 [사진N] 태그를 제외한 글자 수 */
export function countBodyChars(body: string): number {
  return stripPhotoTags(body).replace(/\s/g, "").length;
}

export function redactPhoneNumbers(text: string): string {
  return PHONE_PATTERNS.reduce((t, p) => t.replace(p, ""), text.normalize("NFKC"));
}

function findAll(text: string, pattern: RegExp): string[] {
  return Array.from(new Set(Array.from(text.matchAll(pattern), (m) => m[0].trim())));
}

function countKeyword(text: string, keyword: string): number {
  const needle = keyword.replace(/\s/g, "").toLowerCase();
  if (!needle) return 0;
  return text.replace(/\s/g, "").toLowerCase().split(needle).length - 1;
}

/** 고객 말 인용과 Q. 줄은 업체 문체가 아니므로 문체 검사에서 뺀다. */
function narrationOnly(text: string): string {
  return stripPhotoTags(text)
    .replace(/^\s*Q\d*\s*[.:].*$/gm, "")
    .replace(/["“][^"”\n]*["”]/g, "");
}

function sentenceCount(paragraph: string): number {
  return paragraph.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim()).length;
}

export function validateDraft(draft: Draft, ctx: GenerateInput): Issue[] {
  const issues: Issue[] = [];
  const add = (severity: Severity, field: DraftField, message: string, fix: string) =>
    issues.push({ severity, field, message, fix });

  const brand = getBrand(ctx.brandId);
  const texts: Record<DraftField, string> = {
    titles: draft.titles.join("\n"),
    body: draft.body,
    ctaLine: draft.ctaLine,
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
      const found = findAll(text, item.pattern);
      if (found.length) add("ERROR", field, `제외 품목(${item.label}): "${found.join('", "')}"`, item.hint);
    }

    const otherNames = [...LEGACY_COMPANY_NAMES, ...BRANDS.filter((b) => b.id !== ctx.brandId).map((b) => b.name)].filter(
      (n) => text.includes(n)
    );
    if (otherNames.length) {
      add("ERROR", field, `다른 업체명 노출: ${otherNames.join(", ")}`, "다른 업체명을 삭제하고 문장을 자연스럽게 잇기");
    }

    const located = stripPhotoTagMarks(text);
    const places = [...ADDRESS_PATTERNS, COMPLEX_PATTERN].flatMap((p) => findAll(located, p));
    if (places.length) {
      add("ERROR", field, `상세 위치 노출: ${places.join(", ")}`, "번지·도로명·동호수·단지명을 빼고 '인근 세대'처럼 무난하게 쓰기");
    }
    const squash = (t: string) => t.replace(/\s/g, "");
    if (ctx.mode === "field" && brand && squash(limitRegion(located, brand)) !== squash(located)) {
      add("WARNING", field, `${brand.name} 노출 범위를 넘는 지역명이 있음`, brand.locationGuide);
    }

    const words = FORBIDDEN_WORDS.filter((w) => text.includes(w));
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
      if (texts[field].includes(brand.name)) found.push(brand.name);
      if (found.length) {
        add("WARNING", field, `워밍업 정보성 글에 지역명·업체명: ${found.join(", ")}`, "지역명과 업체명을 빼고 문장을 자연스럽게 잇기");
      }
    }
  }

  // 2. CTA
  const bodyCta = findAll(plainBody, CTA_PATTERN);
  if (ctx.warmup) {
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
    const targets: DraftField[] = rule.includeTitles ? ["titles", "body", "ctaLine"] : ["body", "ctaLine"];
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
          ? `제목·본문·유도 멘트를 합쳐 ${allow}개 이내로 줄이기`
          : `해당 부분만 업체 문체(${brand?.tone})로 고치기`
      );
    }
  }
  if (brand?.mainEnding) {
    const narration = narrationOnly(draft.body);
    const haeyo = Array.from(narration.matchAll(HAEYO_ENDING)).length;
    const nida = Array.from(narration.matchAll(NIDA_ENDING)).length;
    const [main, other] = brand.mainEnding === "haeyo" ? [haeyo, nida] : [nida, haeyo];
    if (other > main) {
      add("WARNING", "body", `중심 어미가 업체 문체와 다름: ~해요 ${haeyo}곳, ~니다 ${nida}곳`, `문장 끝을 업체 문체(${brand.tone})로 고치기`);
    }
  }
  if (brand?.id === "kevin") {
    const narration = narrationOnly(draft.body);
    if (!/요(?=\s*[.?~])/.test(narration) || !/니다(?=\s*[.?~])/.test(narration)) {
      add("INFO", "body", "~했어요와 ~입니다가 섞여 있지 않음", "두 어미를 자연스럽게 섞기");
    }
  }

  // 4. 글자 수
  const chars = countBodyChars(draft.body);
  if (chars < LIMITS.bodyMin) {
    add("WARNING", "body", `글자 수 부족: ${chars}자 (기준 ${LIMITS.bodyMin}~${LIMITS.bodyMax}자)`, `입력된 현장 팩트 설명을 보강해 ${LIMITS.bodyMin}자 이상으로 늘리기`);
  } else if (chars > LIMITS.bodyHardMax) {
    add("WARNING", "body", `글자 수 초과: ${chars}자 (최대 ${LIMITS.bodyHardMax}자)`, `중복 설명을 줄여 ${LIMITS.bodyMax}자 이내로 맞추기`);
  } else if (chars > LIMITS.bodyMax) {
    add("INFO", "body", `글자 수 ${chars}자: 권장 ${LIMITS.bodyMax}자를 넘었지만 최대치 이내`, `${LIMITS.bodyMax}자 이내로 줄이기`);
  }

  // 5. 사진
  const photos = Array.from(draft.body.matchAll(PHOTO_TAG));
  const { infoPhotoMin, infoPhotoMax } = LIMITS;
  if (ctx.mode === "info") {
    if (photos.length < infoPhotoMin || photos.length > infoPhotoMax) {
      add("WARNING", "body", `사진 태그 ${photos.length}개 (기준 ${infoPhotoMin}~${infoPhotoMax}장)`, `[사진N: 장면] 태그를 ${infoPhotoMin}~${infoPhotoMax}개로 맞추기`);
    }
  } else if (photos.length !== ctx.photoCount) {
    add("WARNING", "body", `사진 태그 ${photos.length}개 (요청 ${ctx.photoCount}장)`, `[사진N: 장면] 태그를 정확히 ${ctx.photoCount}개로 맞추기`);
  }
  if (photos.some((p, i) => Number(p[1]) !== i + 1)) {
    add("WARNING", "body", "사진 번호가 1부터 순서대로 이어지지 않음", "사진 번호를 1부터 순서대로 다시 매기기");
  }
  if (photos.some((p) => !p[2]?.trim())) {
    add("INFO", "body", "장면 설명이 없는 사진 태그가 있음", "[사진N: 장면] 형태로 장면 채우기");
  }
  if (/(?:\[사진[^\]]*\]\s*){3,}/.test(draft.body)) {
    add("INFO", "body", "설명 없이 사진이 3장 이상 이어짐", "사진 1~2장마다 설명 2~3문장 넣기");
  }

  // 6. 핵심 키워드 (비어 있으면 검사하지 않음)
  const inBody = countKeyword(plainBody, ctx.keyword);
  if (ctx.keyword && (inBody < LIMITS.keywordBodyMin || inBody > LIMITS.keywordBodyMax)) {
    add("WARNING", "body", `본문 키워드 "${ctx.keyword}" ${inBody}회 (기준 ${LIMITS.keywordBodyMin}~${LIMITS.keywordBodyMax}회)`, `본문의 "${ctx.keyword}"를 ${LIMITS.keywordBodyMin}~${LIMITS.keywordBodyMax}회로 맞추기`);
  }
  // 메모의 제목을 살린 1번 후보는 키워드·지역 검사에서 뺀다.
  const keepsTitle = ctx.mode === "field" && ctx.title !== "";
  // 정보성 글은 붙여넣은 원문 제목이 우선이므로 제목의 키워드·지역은 검사하지 않는다.
  const badTitles = ctx.mode === "info" || !ctx.keyword ? [] : draft.titles.flatMap((t, i) => (countKeyword(t, ctx.keyword) === 1 || (i === 0 && keepsTitle) ? [] : [i + 1]));
  if (badTitles.length) {
    add("WARNING", "titles", `키워드가 1회가 아닌 제목: ${badTitles.join(", ")}번`, `각 제목에 "${ctx.keyword}"를 정확히 1회 넣기`);
  }

  // 7. 제목
  if (draft.titles.length !== LIMITS.titleCount) {
    add("WARNING", "titles", `제목 후보 ${draft.titles.length}개 (기준 ${LIMITS.titleCount}개)`, `제목 후보를 ${LIMITS.titleCount}개로 맞추기`);
  }
  if (draft.titles.some((t) => /[|/]|,.*,/.test(t))) {
    add("WARNING", "titles", "키워드 나열형으로 보이는 제목이 있음", "구분 기호 없이 문장형 제목으로 고치기");
  }
  const regionWords = ctx.region.split(/\s+/).filter(Boolean).map((w) => (w.length > 2 ? w.replace(/[시구동]$/, "") : w));
  if (ctx.mode === "field" && regionWords.length && draft.titles.slice(keepsTitle ? 1 : 0).some((t) => !regionWords.some((w) => t.includes(w)))) {
    add("INFO", "titles", "지역명이 없는 제목이 있음", "제목에 세부 지역 넣기");
  }

  // 8. 해시태그
  if (draft.hashtags.length < LIMITS.hashtagMin || draft.hashtags.length > LIMITS.hashtagMax) {
    add("WARNING", "hashtags", `해시태그 ${draft.hashtags.length}개 (기준 ${LIMITS.hashtagMin}~${LIMITS.hashtagMax}개)`, `지역·품목·증상 관련 태그로 ${LIMITS.hashtagMin}~${LIMITS.hashtagMax}개 맞추기`);
  }

  // 9. 문단 호흡
  const paragraphs = plainBody.split(/\n\s*\n/).map(sentenceCount).filter((n) => n > 0);
  if (paragraphs.some((n) => n > 4)) {
    add("INFO", "body", "4문장을 넘는 문단이 있음", "긴 문단 나누기");
  } else if (paragraphs.length > 3 && !paragraphs.some((n) => n >= 3)) {
    add("INFO", "body", "짧은 문단만 이어짐", "3~4줄 문단을 불규칙하게 섞기");
  }

  const order: Record<Severity, number> = { ERROR: 0, WARNING: 1, INFO: 2 };
  return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}

export function hasError(issues: Issue[]): boolean {
  return issues.some((i) => i.severity === "ERROR");
}

/** 자동 교정 대상. INFO는 참고용이라 재요청하지 않는다. */
export function fixableIssues(issues: Issue[]): Issue[] {
  return issues.filter((i) => i.severity !== "INFO");
}
