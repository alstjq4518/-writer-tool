import { BRANDS, LEGACY_COMPANY_NAMES, guessItem, type Brand, type ServiceItem } from "../config/brands";
import {
  exposeRegion,
  findBuildingNames,
  findRegion,
  joinRegion,
  limitRegion,
  placeWord,
  stripPrivateLocation,
} from "./location";

export const MEMO_MAX = 3000;

type LabelKind = "title" | "keyword" | "time" | "people" | "location" | "detail" | "item" | "company";

const LABELS: { kind: LabelKind; names: string }[] = [
  { kind: "title", names: "제목\\s*/\\s*핵심\\s*키워드|제목" },
  { kind: "keyword", names: "핵심\\s*키워드|키워드" },
  { kind: "time", names: "작업\\s*시간|소요\\s*시간" },
  { kind: "people", names: "작업\\s*인원|인원" },
  { kind: "location", names: "작업\\s*(?:위치|현장|지역)|위치|현장|지역|주소" },
  { kind: "detail", names: "작업\\s*내용|내용" },
  { kind: "item", names: "품목" },
  { kind: "company", names: "업체\\s*명|업체|상호\\s*명|상호" },
];
// 한 줄로 이어 붙인 메모도 나눌 수 있도록, 오해할 일이 없는 긴 라벨은 줄 앞이 아니어도 인식한다.
const INLINE_LABEL =
  /(?<!\/)[^\S\n]+(?=(?:제목\s*\/\s*핵심\s*키워드|핵심\s*키워드|작업\s*(?:시간|인원|위치|현장|지역|내용)|업체\s*명)\s*(?:\([^)\n]*\))?\s*[:：])/g;

const LABEL_PATTERNS = LABELS.map(({ kind, names }) => ({
  kind,
  pattern: new RegExp(`^[\\s\\-•*\\[]*(?:${names})\\s*\\]?\\s*(?:\\([^)]*\\))?\\s*[:：]\\s*(.*)$`),
}));

export type ParsedMemo = {
  /** 메모의 업체명이 4개 업체 중 하나일 때만 값이 있다. */
  brand?: Brand;
  /** 4개 업체가 아닌 업체명 */
  foreignCompany: string;
  titleText: string;
  keywordText: string;
  /** 지역을 찾는 데만 쓰고 AI에는 보내지 않는다. */
  locationText: string;
  /** 업체명, 상세 위치, 금지 표현을 정리한 메모 */
  cleaned: string;
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function removeNames(text: string, names: string[]): string {
  return names.reduce(
    (t, n) => t.replace(new RegExp(`${escapeRegExp(n)}(?:입니다[.,!]?\\s*|에서는|에서|은|는|이|가)?`, "g"), ""),
    text
  );
}

/** 업체명, 상세 위치, "철거"를 정리한다. 여러 번 적용해도 결과가 같다. */
function scrub(text: string, extraNames: string[] = []): string {
  const names = [...extraNames, ...LEGACY_COMPANY_NAMES, ...BRANDS.map((b) => b.name)];
  return stripPrivateLocation(removeNames(text, names)).replace(/철거/g, "분리").trim();
}

/** AI에 보내는 모든 자유 입력에 적용한다. */
export function sanitizeText(text: string, brand: Brand): string {
  return limitRegion(scrub(text), brand).trim();
}

export function parseMemo(raw: string): ParsedMemo {
  const lines = raw
    .normalize("NFC")
    .slice(0, MEMO_MAX)
    .replace(/가스\s?렌지/g, "가스레인지")
    .replace(INLINE_LABEL, "\n")
    .split(/\r?\n/);

  const values: Partial<Record<LabelKind, string>> = {};
  const free: string[] = [];
  let current: LabelKind | null = null;
  for (const line of lines) {
    const label = LABEL_PATTERNS.map((l) => ({ kind: l.kind, match: line.match(l.pattern) })).find((l) => l.match);
    if (label?.match) {
      current = label.kind;
      values[current] ||= label.match[1].trim();
    } else if (current === "detail") {
      values.detail = `${values.detail}\n${line}`;
    } else if (current && !values[current]) {
      values[current] = line.trim();
    } else {
      free.push(line);
    }
  }

  const company = (values.company ?? "").replace(/[(,/].*$/, "").trim();
  const brand = BRANDS.find((b) => company.replace(/\s/g, "").includes(b.name));
  const foreignCompany = brand ? "" : company;
  const locationText = values.location ?? "";
  const hidden = [...(foreignCompany.length >= 2 ? [foreignCompany] : []), ...findBuildingNames(locationText)];
  const get = (kind: LabelKind) => scrub(values[kind] ?? "", hidden);

  const titleText = get("title") || get("keyword");
  const keywordText = get("keyword") || get("title");
  const cleaned = [
    ["작업 요약", titleText],
    ["품목", get("item")],
    ["작업 시간", get("time")],
    ["작업 인원", get("people")],
    ["작업 내용", get("detail")],
    ["", scrub(free.join("\n"), hidden)],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => (label ? `${label}: ${value}` : value))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  return { brand, foreignCompany, titleText, keywordText, locationText, cleaned };
}

/** 조사나 서술형이 있으면 완성형 제목, 명사만 이어지면 키워드 나열로 본다. */
export function isCompleteTitle(text: string): boolean {
  const words = text.trim().split(/\s+/);
  if (words.length < 3) return false;
  if (/(?:[요다까죠]|[?!.])$/.test(text.trim())) return true;
  return words.some(
    (w) =>
      !/^(?:작은|마을|가을)$/.test(w) &&
      /(?:[은는을를]|에서|으로|때문에|다면|라면|으면|했던|때|이유|방법|원인|순서|주의점)$/.test(w)
  );
}

export type ResolvedMemo = {
  item?: ServiceItem;
  /** 중복 확인용 전체 지역. AI에는 보내지 않는다. */
  fullRegion: string;
  /** 업체 노출 범위에 맞춘 지역 */
  region: string;
  place: string;
  keyword: string;
  /** 살려 쓸 완성형 제목. 키워드 나열이면 빈 문자열 */
  title: string;
  memo: string;
};

function itemKeyword(item: ServiceItem | undefined, text: string): string {
  return item?.keywords.find((k) => text.includes(k.split(" ")[0])) ?? item?.keywords[0] ?? "";
}

/** 메모에서 글 생성에 쓸 값을 정한다. 직접 입력한 값이 있으면 그 값이 우선이다. */
export function resolveMemo(
  parsed: ParsedMemo,
  brand: Brand,
  manual: { itemId: string; region: string; keyword: string }
): ResolvedMemo {
  const item =
    brand.items.find((i) => i.id === manual.itemId) ??
    guessItem(brand, parsed.keywordText) ??
    guessItem(brand, parsed.cleaned);

  const location = manual.region.trim() || parsed.locationText;
  let parts = findRegion(location, true);
  if (!joinRegion(parts)) parts = findRegion(parsed.keywordText);
  if (!joinRegion(parts)) parts = findRegion(parsed.cleaned);
  const region = exposeRegion(parts, brand);

  const complete = isCompleteTitle(parsed.titleText);
  const words = limitRegion(parsed.keywordText, brand).split(/\s+/).filter(Boolean);
  let keyword = sanitizeText(manual.keyword, brand);
  if (!keyword) {
    const near = region.split(" ").at(-1) ?? "";
    if (words.length > 0 && words.length <= 3 && !isCompleteTitle(parsed.keywordText)) {
      keyword = words.join(" ");
    } else {
      // 긴 문장을 그대로 반복하면 어색하므로 "언남동 타일 교체"처럼 줄인다.
      const subject = brand.id === "doorlockhero" ? /도어락/ : item?.hint;
      const at = subject ? words.findLastIndex((w) => w.search(subject) >= 0) : -1;
      const fromWords = !isCompleteTitle(parsed.keywordText) && words.length ? words.slice(at >= 0 ? at : -2).slice(0, 2).join(" ") : "";
      const work = fromWords || itemKeyword(item, parsed.cleaned);
      keyword = work && [near, work].filter(Boolean).join(" ").slice(0, 50);
    }
  }

  return {
    item,
    fullRegion: joinRegion(parts),
    region,
    place: placeWord(`${location} ${parsed.cleaned}`, brand),
    keyword,
    title: complete ? limitRegion(parsed.titleText, brand) : "",
    memo: limitRegion(parsed.cleaned, brand),
  };
}
