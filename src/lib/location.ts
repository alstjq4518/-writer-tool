import { TARGET_REGIONS } from "../config/brands";
import { findTown, isKnownDong } from "../config/dongDistricts";

/** 세대나 매장을 특정하는 동·호수, 층·호수 (101동 1204호, 1층 102호) */
export const UNIT_PATTERN = /(?:(?:\d{1,4}|(?<![A-Za-z])[A-Za-z])\s*동|(?:지하\s*)?\d{1,3}\s*층)\s*\d{1,4}\s*호(?!기|선|점|차)/g;

const HOUSE_UNIT = /(?:\d{1,4}|(?<![A-Za-z])[A-Za-z])\s*동\s*\d{1,4}\s*호(?!기|선|점|차)/g;

/** 본문에 그대로 넣을 위치. 세대를 특정하는 동·호수만 빼고 원문을 유지한다. */
export const publicLocation = (location: string) =>
  location.replace(HOUSE_UNIT, "").replace(/\s{2,}/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");

const NOT_DONG =
  /^(?!정자동$).*(?:작동|자동|수동|이동|활동|공동|연동|진동|가동|구동|전동|행동|변동|유동|아동|운동|노동|반동|충동|기동|시동|출동|냉동|부동|소동|감동|미동|합동|협동|거동|발동)$/;
const DONG = /(?<![가-힣\d])[가-힣]{1,4}\d?동(?=\s|$|[,.)·]|에서|에|의|입니다)/g;

/** "수정"과 "중원"은 일반 단어로도 쓰이므로 "구"까지 있어야 인정한다. */
const districtSource = (name: string) => (/^(?:수정|중원)구$/.test(name) ? name : `${name.slice(0, -1)}구?`);

/** dong에는 읍·면도 들어간다. */
export type RegionParts = { city: string; district: string; dong: string };

/** loose는 위치 칸처럼 주소라는 것이 확실한 글에만 쓴다. 타겟 지역 밖의 시·구도 찾는다. */
export function findRegion(text: string, loose = false): RegionParts {
  let city = "";
  let district = "";
  for (const region of TARGET_REGIONS) {
    for (const name of region.districts) {
      if (!district && new RegExp(`(?<![가-힣\\d])${districtSource(name)}(?![가-힣])`).test(text)) {
        city = region.city;
        district = name;
      }
    }
    if (!city && new RegExp(`(?<![가-힣])${region.city}시?(?![가-힣])`).test(text)) city = region.city;
  }
  if (loose) {
    city ||= text.match(/(?<![가-힣])[가-힣]{2,4}시(?=\s|$)/)?.[0] ?? "";
    district ||= text.match(/(?<![가-힣])[가-힣]{1,4}구(?=\s|$)/)?.[0] ?? "";
  }
  const dong = Array.from(text.matchAll(DONG), (m) => m[0]).find(
    // "수진동", "둔전동"처럼 일반 단어와 끝이 같은 실제 동 이름은 살린다.
    (d) => !NOT_DONG.test(d) || (d.length >= 3 && isKnownDong(d))
  ) ?? findTown(text);
  return { city, district, dong };
}

export const joinRegion = (r: RegionParts) => [r.city, r.district, r.dong].filter(Boolean).join(" ");

/** 동→구→시 순으로 가장 좁은 지역 하나 */
const nearestRegion = (r: RegionParts) => r.dong || r.district || r.city;

const AREA_NAME = /(?<![가-힣])(?:동백|죽전|광교|판교|위례|신갈|동탄|봉담|향남|포곡|모현)(?![가-힣])/;

/** 문구에 지역명이 없을 때만 가장 좁은 지역을 앞에 붙인다. */
export function prefixRegion(phrase: string, parts: RegionParts): string {
  const near = nearestRegion(parts);
  const words = phrase.split(/\s+/);
  const hasRegion =
    joinRegion(findRegion(phrase)) !== "" ||
    AREA_NAME.test(phrase) ||
    [parts.dong, parts.district, parts.city].some((name) => name !== "" && words.includes(name));
  return near && !hasRegion ? `${near} ${phrase}` : phrase;
}

/** 시·구 이름이면 끝의 "시/구"를 뗀다. "배수구" 같은 일반 단어와 동 이름은 그대로 둔다. */
export function stripRegionSuffix(word: string, region: string): string {
  if (word.length < 3 || !/[시구]$/.test(word)) return word;
  const isRegion =
    region.split(/\s+/).includes(word) ||
    TARGET_REGIONS.some((r) => `${r.city}시` === word || r.districts.includes(word));
  return isRegion ? word.slice(0, -1) : word;
}

const COMPLEX_BRAND =
  /[가-힣A-Za-z0-9]*(?:래미안|푸르지오|힐스테이트|롯데캐슬|편한세상|아이파크|더샵|센트레빌|휴먼시아|베르디움|데시앙|스위첸|어울림|두산위브|하늘채|블루밍)[가-힣A-Za-z0-9]*|[가-힣A-Za-z0-9]{1,12}마을/g;
const BUILDING_SUFFIX = /(?:아파트|빌라|오피스텔|빌딩|타워|맨션|상가|단지)$/;
const NAMED_BUILDING = /([가-힣A-Za-z0-9]+)\s*(?:아파트|빌라|오피스텔|빌딩|타워|맨션|상가)/g;
const NOT_NAME =
  /(?:[는은된의한형평님차]|시|구|동|읍|면|리|도|로|길|층|호|고층|저층)$|^(?:\d.*|구축|신축|노후|일반|인근|근처|단독.*|다세대|다가구|원룸|투룸|사무실|거실|주방|욕실|화장실|현관|베란다|발코니|안방|작은방|고객.*|댁|세대|건물|내부|공용.*|해당|이|그|소형|대형|복도식|계단식|아파트.*|빌라.*|오피스텔.*|상가.*|주택.*)$/;

/** 최근 글과 겹치는지 비교할 단지명·건물명을 찾는다. 비교에만 쓰고 글은 바꾸지 않는다. */
export function findBuildingNames(locationText: string, text: string): string[] {
  const names = [
    ...locationText.split(/[\s,()/]+/).filter((w) => w.length >= 3),
    ...Array.from(`${locationText}\n${text}`.matchAll(NAMED_BUILDING), (m) => m[1]),
    ...(text.match(COMPLEX_BRAND) ?? []),
  ];
  const normalized = names.filter((n) => !NOT_NAME.test(n)).map((n) => n.replace(BUILDING_SUFFIX, ""));
  return Array.from(new Set(normalized.filter((n) => n.length >= 2)));
}
