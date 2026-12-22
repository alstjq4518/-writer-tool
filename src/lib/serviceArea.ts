import { SERVICE_AREAS, type ServiceArea } from "../config/serviceAreas";
import { findRegion, joinRegion } from "./location";

type Source = "location" | "title" | "memo";

const START = "(?<![가-힣\\d])";
const END = "(?=$|[^가-힣]|에서|에\\s|의\\s|은\\s|는\\s|역|신도시)";
// 일반 단어로도 쓰이는 약칭. 위치 칸이 아니면 지역으로 볼 근거가 있을 때만 인정한다.
const AMBIGUOUS: Record<Source, string[]> = {
  location: [],
  title: ["수정", "중원", "동안", "오산", "이천", "광명"],
  memo: ["수정", "중원", "동안", "오산", "이천", "광명", "수지", "안산", "하남", "장안"],
};

function positionOf(key: string, text: string, source: Source): number {
  const parts = key.split(" ");
  const name = parts[parts.length - 1];
  const short = name.slice(0, -1);
  const parent = parts.length > 1 ? parts[0].replace(/시$/, "") : "";
  const search = (pattern: string) => text.search(new RegExp(pattern));

  if (key === "경기 광주시") {
    if (/광주\s*광역시|전라|전남|광주시?\s*(?:광산|동|서|남|북)구/.test(text)) return -1;
    return source === "memo" ? search(`${START}(?:경기도?\\s*광주시?|광주시)${END}`) : search(`${START}광주시?${END}`);
  }
  // "동작", "강남" 등은 구 이름을 다 적었거나 앞에 서울이 있을 때만 인정한다.
  if (parent === "서울") return search(`${START}(?:${name}|서울(?:특별)?시?\\s*${short})${END}`);

  const full = search(`${START}${name}${END}`);
  if (full >= 0) return full;
  if (!AMBIGUOUS[source].includes(short)) return search(`${START}${short}${END}`);
  const qualified = search(
    `${parent ? `${START}${parent}시?\\s*${short}${END}|` : ""}${START}${short}(?=\\s+[가-힣]{1,4}\\d?동(?:\\s|$))`
  );
  if (qualified >= 0) return qualified;
  return source === "title" ? search(`^\\s*${short}(?=\\s)`) : -1;
}

function findArea(text: string, source: Source) {
  const matches = SERVICE_AREAS.map((area) => ({ area, at: positionOf(area.key, text, source) })).filter((m) => m.at >= 0);
  // 구까지 적혀 있으면 시보다 우선하고, 여러 곳이면 먼저 적힌 곳을 고른다.
  const specific = (key: string) => (/구$/.test(key) ? 0 : 1);
  return matches.sort((a, b) => specific(a.area.key) - specific(b.area.key) || a.at - b.at)[0]?.area;
}

/** 위치, 제목, 메모 순서로 기준 지역을 찾아 주변 출장 지역을 붙인다. 지역이 전혀 없으면 null */
export function resolveServiceArea(location: string, title: string, memo: string): ServiceArea | null {
  const sources: [Source, string][] = [
    ["location", location],
    ["title", title],
    ["memo", memo],
  ];
  const dong = sources.map(([source, text]) => findRegion(text, source === "location").dong).find(Boolean) ?? "";
  for (const [source, text] of sources) {
    const area = findArea(text, source);
    if (area) return { base: [area.key, dong].filter(Boolean).join(" "), near: area.near, tier: area.tier };
    // 매핑에 없는 시·구가 적혀 있으면 다른 곳에서 지역을 끌어오지 않는다.
    const region = findRegion(text, source === "location");
    if (region.city || region.district) return { base: joinRegion({ ...region, dong: region.dong || dong }), near: [], tier: null };
  }
  return dong ? { base: dong, near: [], tier: null } : null;
}

const AREA_NAMES = Array.from(new Set(SERVICE_AREAS.map((a) => a.key.split(" ").at(-1) ?? a.key)));

/** 매핑표에 있는 시·구 중 글에 적힌 이름 */
export function mentionedAreas(text: string): string[] {
  return AREA_NAMES.filter((name) => new RegExp(`${START}${name}`).test(text));
}
