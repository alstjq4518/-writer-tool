import {
  EXCLUDED_ITEMS,
  FORBIDDEN_WORDS,
  LEGACY_COMPANY_NAMES,
  getBrand,
  guessItem,
  type BrandId,
  type Draft,
  type GenerateInput,
} from "../config/brands";
import { limitRegion, stripPrivateLocation } from "./location";
import { redactPhoneNumbers } from "./validator";

/** 브랜드마다 쓰는 필드가 다르며, 쓰지 않는 필드는 빈 값이다. */
export type Thumbnail = {
  tags: string[];
  titleLine1: string;
  titleLine2: string;
  category: string;
  title: string;
  subtitle: string;
};

type TextField = Exclude<keyof Thumbnail, "tags">;

type ThumbnailSpec = {
  tagCount: number;
  fields: { key: TextField; label: string }[];
  /** 프롬프트에 넣는 필드 설명 */
  guide: string;
};

const TAG_COUNT = 3;
const KEVIN_SUFFIX = " | 케빈홈픽스";

export const THUMBNAIL_SPECS: Record<BrandId, ThumbnailSpec> = {
  danil: {
    tagCount: TAG_COUNT,
    fields: [
      { key: "titleLine1", label: "제목 첫째 줄" },
      { key: "titleLine2", label: "제목 둘째 줄" },
    ],
    guide: `- tags: 정확히 ${TAG_COUNT}개. 각 4~8자, 품목·증상 중심. 지역명은 꼭 필요할 때만 최대 1개.
- titleLine1, titleLine2: 두 줄로 이어지는 제목. 각 8~12자.`,
  },
  chaeum: {
    tagCount: 0,
    fields: [
      { key: "category", label: "품목 분류" },
      { key: "title", label: "제목" },
    ],
    guide: `- category: 작업 품목 분류. 형식 예: 주방 후드 · 인덕션 교체
- title: 1~2줄 분량의 핵심 제목. 30자 이내.`,
  },
  kevin: {
    tagCount: 0,
    fields: [{ key: "title", label: "제목" }],
    guide: `- title: 1줄 짧은 제목. 18자 이내. 형식 예: 욕실 세면대 교체 현장 기록. 업체명은 자동으로 붙으므로 쓰지 않습니다.`,
  },
  doorlockhero: {
    tagCount: 0,
    fields: [
      { key: "subtitle", label: "보조 문구" },
      { key: "title", label: "제목" },
    ],
    guide: `- subtitle: 실제 작업 성격에 맞는 짧은 키워드 2개. 형식 예: 당일 교체 · 비파괴 점검. 입력에 없는 사실은 쓰지 않습니다.
- title: 1줄 핵심 제목. 20자 이내.`,
  },
};

export function thumbnailSchema(brandId: BrandId) {
  const spec = THUMBNAIL_SPECS[brandId];
  const properties: Record<string, object> = {};
  if (spec.tagCount) properties.tags = { type: "ARRAY", items: { type: "STRING" } };
  for (const f of spec.fields) properties[f.key] = { type: "STRING" };
  return { type: "OBJECT", properties, required: Object.keys(properties) };
}

/** 워밍업 정보성 글은 썸네일에도 업체명을 넣지 않는다. */
export function hidesBrandName(input: GenerateInput): boolean {
  return input.mode === "info" && input.warmup;
}

export function thumbnailRules(input: GenerateInput): string {
  return `[썸네일 문구]
- 같은 JSON에 thumbnail 객체를 함께 출력합니다. 대표 이미지에 얹을 짧은 문구입니다.
${THUMBNAIL_SPECS[input.brandId].guide}
- 형식 예를 그대로 베끼지 말고, 이번에 입력된 작업·주제에 맞춰 새로 씁니다.
- 전화번호, 카톡 ID, "최저가", "1위", "무료 견적" 같은 홍보·과장 문구를 쓰지 않습니다.
- "철거" 대신 "교체", "분리", "정비"로 씁니다. 위의 사실 원칙과 금지 항목도 그대로 적용합니다.${
    hidesBrandName(input) ? "\n- 워밍업 모드이므로 썸네일 문구에도 지역명과 업체명을 쓰지 않습니다." : ""
  }`;
}

const PROMO_PATTERN = /최저가|1\s*위(?!치)|무료\s*(?:견적|출장|상담)|카톡|카카오|오픈\s*채팅|@[\w.-]+/;

/** 썸네일에 쓸 수 없는 문구면 이유를 돌려준다. */
export function findThumbnailProblem(text: string): string | null {
  const value = text.normalize("NFKC");
  if (redactPhoneNumbers(value) !== value) return "전화번호";
  const excluded = EXCLUDED_ITEMS.find((e) => value.search(e.pattern) >= 0);
  if (excluded) return `제외 품목(${excluded.label})`;
  const company = LEGACY_COMPANY_NAMES.find((n) => value.includes(n));
  if (company) return `다른 업체명(${company})`;
  const promo = value.match(PROMO_PATTERN);
  if (promo) return `홍보 문구(${promo[0]})`;
  const word = FORBIDDEN_WORDS.find((w) => value.includes(w));
  return word ? `금지어(${word})` : null;
}

/** 정리한 문구. 쓸 수 없으면 빈 문자열 */
function clean(value: unknown, max = 40): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/철거/g, "분리").replace(/\s+/g, " ").trim();
  return findThumbnailProblem(text) ? "" : Array.from(text).slice(0, max).join("").trim();
}

/** 길이가 가장 비슷해지는 띄어쓰기에서 두 줄로 나눈다. */
function splitInTwo(text: string): [string, string] {
  const words = text.split(" ");
  if (words.length < 2) return [text, ""];
  const options = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")] as [string, string]);
  const widest = (o: [string, string]) => Math.max(o[0].length, o[1].length);
  return options.reduce((best, o) => (widest(o) < widest(best) ? o : best));
}

function buildFallback(input: GenerateInput, draft: Draft): Thumbnail {
  const brand = getBrand(input.brandId);
  const item =
    brand?.items.find((i) => i.id === input.itemId) ??
    (brand && input.mode === "info" ? guessItem(brand, input.topic) : undefined);
  const subject = clean(input.keyword) || item?.keywords[0] || "생활 설비 점검";
  const kind = input.mode === "info" ? "확인 기준" : "현장 기록";
  const title = draft.titles.map((t) => clean(t)).find(Boolean) || `${subject} ${kind}`;
  const [titleLine1, titleLine2] = splitInTwo(title);
  const tags = [...draft.hashtags.map((t) => t.replace(/^#/, "")), subject, kind, "점검 순서", "마감 확인"]
    .map((t) => clean(t))
    .filter((t, i, all) => t.length >= 2 && t.length <= 8 && all.indexOf(t) === i)
    .slice(0, TAG_COUNT);

  return {
    tags,
    titleLine1,
    titleLine2,
    category: subject,
    title: input.brandId === "kevin" ? `${subject} ${kind}` : title,
    subtitle: `${subject} · ${kind}`,
  };
}

/** AI가 준 썸네일 문구를 정리한다. 빠졌거나 쓸 수 없는 필드는 제목 기반 기본값으로 채운다. */
export function resolveThumbnail(raw: unknown, input: GenerateInput, draft: Draft): Thumbnail {
  const spec = THUMBNAIL_SPECS[input.brandId];
  const source = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const fallback = buildFallback(input, draft);
  const result: Thumbnail = { tags: [], titleLine1: "", titleLine2: "", category: "", title: "", subtitle: "" };

  if (spec.tagCount) {
    const tags = Array.isArray(source.tags) ? source.tags.map((t) => clean(t, 12).replace(/^#/, "")).filter(Boolean) : [];
    result.tags = Array.from(new Set([...tags, ...fallback.tags])).slice(0, spec.tagCount);
  }
  // 두 줄 제목은 한 줄만 바꾸면 말이 이어지지 않으므로 전체를 함께 바꾼다.
  const values = spec.fields.map((f) => clean(source[f.key]));
  const isPair = input.brandId === "danil";
  const useFallback = isPair && values.some((v) => !v);
  spec.fields.forEach((f, i) => {
    result[f.key] = useFallback ? fallback[f.key] : values[i] || fallback[f.key];
  });

  const brand = getBrand(input.brandId);
  if (input.mode === "field" && brand) {
    const limit = (t: string) => limitRegion(stripPrivateLocation(t), brand);
    result.tags = result.tags.map(limit).filter(Boolean);
    for (const f of spec.fields) result[f.key] = limit(result[f.key]);
  }

  if (hidesBrandName(input)) {
    const name = getBrand(input.brandId)?.name ?? "";
    const strip = (t: string) =>
      t.replaceAll(name, "").replace(/\s+/g, " ").replace(/^[\s|·]+|[\s|·]+$/g, "");
    result.tags = result.tags.map(strip).filter(Boolean);
    for (const f of spec.fields) result[f.key] = strip(result[f.key]);
  } else if (input.brandId === "kevin") {
    result.title = result.title.replace(/\s*\|?\s*케빈홈픽스\s*$/, "") + KEVIN_SUFFIX;
  }
  return result;
}
