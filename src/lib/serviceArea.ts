import { SERVICE_AREAS, expandNear, type ServiceArea } from "../config/serviceAreas";
import { districtOfDong, isKnownDong } from "../config/dongDistricts";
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
  if (parent === "서울" && source === "title" && short !== "동작") return search(`${START}${short}구?${END}`);
  if (parent === "서울") return search(`${START}(?:${name}|서울(?:특별)?시?\\s*${short})${END}`);

  const full = search(`${START}${name}${END}`);
  if (full >= 0) return full;
  if (!AMBIGUOUS[source].includes(short)) return search(`${START}${short}${END}`);
  if (parent) {
    const withCity = search(`${START}${parent}시?\\s*${short}${END}`);
    if (withCity >= 0) return withCity;
  }
  // 뒤에 동 이름이 이어질 때만 인정한다. "2시간 동안 이동"의 "이동"은 동 이름이 아니다.
  const followed = new RegExp(`${START}${short}\\s+([가-힣]{1,4}\\d?동)(?=\\s|$)`).exec(text);
  if (followed && findRegion(followed[1]).dong) return followed.index;
  return source === "title" ? search(`^\\s*${short}(?=\\s)`) : -1;
}

function findArea(text: string, source: Source) {
  const matches = SERVICE_AREAS.map((area) => ({ area, at: positionOf(area.key, text, source) })).filter((m) => m.at >= 0);
  // 구까지 적혀 있으면 시보다 우선하고, 여러 곳이면 먼저 적힌 곳을 고른다.
  const specific = (key: string) => (/구$/.test(key) ? 0 : 1);
  return matches.sort((a, b) => specific(a.area.key) - specific(b.area.key) || a.at - b.at)[0]?.area;
}

const CITY_HINT = new RegExp(`${START}(용인|수원|성남|화성|안양|서울)(?=시|특별시|\\s|$)`);
const OTHER_CITY = new RegExp(
  `${START}(?:부산|대구|인천|대전|울산|세종|고양|일산|부천|김포|파주|남양주|구리|의정부|양주|안성|천안|청주|전주|광주광역시)(?=시|광역시|\\s|$)`
);

type AreaInfo = Pick<ServiceArea, "tier"> & { key: string };

/** 동·읍·면 이름만 있을 때 구를 찾는다. 시 이름이 함께 있으면 그 시 안에서만 찾는다. */
function areaOfDong(dong: string, city: string): AreaInfo | undefined {
  const key = dong && districtOfDong(dong, city);
  if (!key) return undefined;
  // 만세구처럼 매핑표에 없는 구는 주변 지역 없이 구 이름만 쓴다.
  return SERVICE_AREAS.find((a) => a.key === key) ?? { key, tier: null };
}

/** "동", "읍" 없이 쓰는 생활권 이름 */
const LIVING_AREA = new RegExp(`${START}(판교|광교|죽전|동백|신갈|위례|봉담|향남|포곡|모현)${END}`);
/** 매핑표에 없지만 제목에 있으면 지역명으로 보는 이름 */
const UNMAPPED_AREA = new RegExp(
  `${START}((?:종로|중|용산|성동|광진|동대문|중랑|성북|강북|도봉|노원|은평|서대문|마포|양천|강서|구로|금천|영등포|만세)구|구리시|[가-힣]{2,3}읍` +
    `|(?:화성|부산|대구|인천|대전|울산|세종|고양|일산|부천|김포|파주|남양주|의정부|양주|안성|천안|청주|전주)시?)${END}`
);

/**
 * 제목에 적힌 지역을 기준으로 주변 출장 지역을 붙인다. 제목에 지역명이 없으면 null이고, 이때는 용인·수원·성남 세부지역으로 안내한다.
 * 작업 위치와 메모는 제목의 동 이름이 여러 구에 있을 때 구를 가리는 데만 쓴다.
 */
export function resolveServiceArea(title: string, location: string, memo: string): ServiceArea | null {
  const { city, district, dong } = findRegion(title);
  const all = [title, location, memo].join("\n");
  const context = (findArea(location, "location") ?? findArea(memo, "memo"))?.key ?? "";
  const inferDistrict = (name: string) => {
    // "하동", "신동"처럼 짧은 이름은 일반 단어일 수 있어 작업 위치에도 적혀 있을 때만 인정한다.
    if (OTHER_CITY.test(all) || (name.length < 3 && !location.includes(name))) return undefined;
    const titleCity = title.match(CITY_HINT)?.[1];
    if (titleCity) return areaOfDong(name, titleCity);
    return (context && areaOfDong(name, context)) || areaOfDong(name, all.match(CITY_HINT)?.[1] ?? "") || areaOfDong(name, "");
  };
  const toArea = (area: AreaInfo, detail: string): ServiceArea => ({
    base: [area.key, detail].filter(Boolean).join(" "),
    near: expandNear(area.key),
    tier: area.tier,
  });
  const living = title.match(LIVING_AREA)?.[1] ?? "";
  const livingName = living && `${living}${/^(?:봉담|향남|포곡|모현)$/.test(living) ? "읍" : "동"}`;

  const written = findArea(title, "title");
  if (written) {
    // 시까지만 적혀 있으면 동 이름으로 구를 찾는다.
    const narrowed = /구$/.test(written.key) ? undefined : areaOfDong(dong || livingName, written.key);
    return toArea(narrowed ?? written, dong || (narrowed ? living : ""));
  }
  if (city || district) return { base: joinRegion({ city, district, dong }), near: [], tier: null };

  const inferred = (dong && inferDistrict(dong)) || (livingName && inferDistrict(livingName));
  if (inferred) return toArea(inferred, dong || living);
  const base = Array.from(new Set([title.match(UNMAPPED_AREA)?.[1] ?? "", dong || living])).filter(Boolean).join(" ");
  return base ? { base, near: [], tier: null } : null;
}

const AREA_NAMES = Array.from(new Set(SERVICE_AREAS.map((a) => a.key.split(" ").at(-1) ?? a.key)));

/** 매핑표에 있는 시·구 중 글에 적힌 이름 */
export function mentionedAreas(text: string): string[] {
  return AREA_NAMES.filter((name) => new RegExp(`${START}${name}`).test(text));
}

// "수정", "동작"처럼 일반 단어로도 쓰이는 이름은 태그에서도 "시/구"까지 있어야 지역으로 본다.
const TAG_AREA = new RegExp(
  `^(?:서울|경기|${AREA_NAMES.map((n) =>
    /^(?:수정|중원|동안|동작|오산|이천|광명|장안)/.test(n) ? n : n.slice(0, -1)
  ).join("|")}|판교|광교|죽전|동백|신갈|위례|봉담|향남|포곡|모현)`
);

/** 지역명으로 시작하는 해시태그 */
export function regionTags(tags: string[], region: string): string[] {
  const names = region.split(/\s+/).filter((n) => n.length >= 2);
  return tags.filter((tag) => {
    const text = tag.replace(/^#/, "");
    const dong = text.match(/^[가-힣]{2,4}?\d?[동읍면]/)?.[0] ?? "";
    return TAG_AREA.test(text) || isKnownDong(dong) || names.some((n) => text.startsWith(n));
  });
}

/** 낱말 하나가 지역명인지 */
export const isRegionWord = (word: string) => resolveServiceArea(word, "", "") !== null;
