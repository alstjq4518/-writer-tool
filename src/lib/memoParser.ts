import {
  BRANDS,
  LEGACY_COMPANY_NAMES,
  TARGET_REGIONS,
  guessItem,
  type Brand,
  type ServiceItem,
} from "../config/brands";

export const MEMO_MAX = 3000;

export type ParsedMemo = {
  /** 메모의 업체명이 4개 업체 중 하나일 때만 값이 있다. */
  brand?: Brand;
  /** 4개 업체가 아닌 업체명 */
  foreignCompany: string;
  keywordText: string;
  regionText: string;
  /** 업체명과 금지 표현을 정리한, AI에 보낼 메모 */
  cleaned: string;
};

type LabelKind = "keyword" | "detail" | "region" | "item" | "company";

const LABELS: { kind: LabelKind; names: string }[] = [
  { kind: "keyword", names: "핵심\\s*키워드|키워드" },
  { kind: "detail", names: "작업\\s*내용|내용" },
  { kind: "region", names: "작업\\s*현장|현장|작업\\s*지역|지역|위치|주소" },
  { kind: "item", names: "품목" },
  { kind: "company", names: "업체\\s*명|업체|상호\\s*명|상호" },
];
// 한 줄로 이어 붙인 메모도 나눌 수 있도록, 문장 속에서 오해할 일이 없는 긴 라벨은 줄 앞이 아니어도 인식한다.
const INLINE_LABEL = /[^\S\n]+(?=(?:핵심\s*키워드|작업\s*내용|작업\s*현장|작업\s*지역|업체\s*명)\s*(?:\([^)\n]*\))?\s*[:：])/g;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function removeNames(text: string, names: string[]): string {
  return names
    .filter((n) => n.length >= 2)
    .reduce((t, n) => t.replace(new RegExp(`${escapeRegExp(n)}(?:입니다[.,!]?\\s*|에서는|에서|은|는|이|가)?`, "g"), ""), text);
}

function labelOf(line: string): { kind: LabelKind; value: string } | null {
  for (const { kind, names } of LABELS) {
    const match = line.match(new RegExp(`^[\\s\\-•*\\[]*(?:${names})\\s*\\]?\\s*(?:\\([^)]*\\))?\\s*[:：]\\s*(.*)$`));
    if (match) return { kind, value: match[1].trim() };
  }
  return null;
}

export function parseMemo(raw: string): ParsedMemo {
  const lines = raw
    .normalize("NFC")
    .slice(0, MEMO_MAX)
    .replace(/가스\s?렌지/g, "가스레인지")
    .replace(INLINE_LABEL, "\n")
    .split(/\r?\n/);

  const values: Partial<Record<LabelKind, string>> = {};
  const kept: string[] = [];
  for (const line of lines) {
    const label = labelOf(line);
    if (label) values[label.kind] ??= label.value;
    if (label?.kind !== "company") kept.push(line);
  }

  const company = (values.company ?? "").replace(/[(,/].*$/, "").trim();
  const brand = BRANDS.find((b) => company.replace(/\s/g, "").includes(b.name));
  const foreignCompany = brand ? "" : company;
  const scrub = (text: string) =>
    removeNames(text, [...(foreignCompany ? [foreignCompany] : []), ...LEGACY_COMPANY_NAMES, ...BRANDS.map((b) => b.name)]);

  return {
    brand,
    foreignCompany,
    keywordText: scrub(values.keyword ?? "").replace(/철거(?:\s*(?:후|및))?/g, "").replace(/\s+/g, " ").trim(),
    regionText: scrub(values.region ?? "").trim(),
    cleaned: scrub(kept.join("\n")).replace(/철거/g, "분리").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

// 실제 동 이름인 정자동(분당·장안)은 "자동"으로 끝나도 동으로 본다.
const NOT_DONG = /^(?!정자동$).*(?:작동|자동|수동|이동|활동|공동|연동|진동|가동|구동|전동|행동|변동|유동|아동|운동|노동|반동|충동|기동|시동|출동|냉동|부동|소동|감동)$/;

/** 글에서 시·구·동을 찾아 "용인 기흥구 언남동"처럼 정리한다. */
function findRegion(text: string): string {
  let city = "";
  let district = "";
  for (const region of TARGET_REGIONS) {
    for (const name of region.districts) {
      const short = name.slice(0, -1);
      // "수정"과 "중원"은 일반 단어로도 쓰이므로 "구"까지 있어야 인정한다.
      const pattern = short === "수정" || short === "중원" ? name : `${short}구?`;
      if (!district && new RegExp(`(?<![가-힣\\d])${pattern}(?![가-힣])`).test(text)) {
        city = region.city;
        district = name;
      }
    }
    if (!city && new RegExp(`(?<![가-힣])${region.city}시?(?![가-힣])`).test(text)) city = region.city;
  }
  const dong = Array.from(text.matchAll(/(?<![가-힣\d])[가-힣]{1,4}\d?동(?=\s|$|[,.]|에서|의)/g), (m) => m[0]).find(
    (d) => !NOT_DONG.test(d)
  );
  return [city, district, dong].filter(Boolean).join(" ");
}

export type ResolvedMemo = { item?: ServiceItem; region: string; keyword: string };

/** 메모에서 품목, 지역, 짧은 핵심 키워드를 정한다. 직접 입력한 값이 있으면 그 값이 우선이다. */
export function resolveMemo(
  memo: ParsedMemo,
  brand: Brand,
  manual: { itemId: string; region: string; keyword: string }
): ResolvedMemo {
  const item =
    brand.items.find((i) => i.id === manual.itemId) ??
    guessItem(brand, memo.keywordText) ??
    guessItem(brand, memo.cleaned);

  const region =
    manual.region.trim() ||
    findRegion(`${memo.regionText} ${memo.keywordText}`) ||
    memo.regionText.slice(0, 100) ||
    findRegion(memo.cleaned);

  if (manual.keyword.trim()) return { item, region, keyword: manual.keyword.trim() };

  // 긴 키워드 문장을 그대로 반복하면 어색하므로 "언남동 타일 교체"처럼 줄인다.
  const words = memo.keywordText.split(" ").filter(Boolean);
  if (words.length > 0 && words.length <= 3) return { item, region, keyword: words.join(" ") };

  const subject = brand.id === "doorlockhero" ? /도어락/ : item?.hint;
  const at = subject ? words.findLastIndex((w) => w.search(subject) >= 0) : -1;
  const work = words.length ? words.slice(at >= 0 ? at : -2).slice(0, 2).join(" ") : (item?.keywords[0] ?? "");
  const place = region.split(" ").at(-1) ?? "";
  return { item, region, keyword: work && [place, work].filter(Boolean).join(" ").slice(0, 50) };
}
