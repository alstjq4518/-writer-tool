import { TARGET_REGIONS, type Brand } from "../config/brands";

/** 번지수, 도로명 주소, 동·호수. 검수에서도 쓰므로 일반 문장에 걸리지 않게 좁게 잡는다. */
export const ADDRESS_PATTERNS = [
  /(?:제\s*)?(?:\d{1,4}|(?<![A-Za-z])[A-Za-z])\s*동\s*\d{1,4}\s*호(?!기|선|점|차)/g,
  /(?<![가-힣\d])\d{2,4}\s*동(?![가-힣])/g,
  /(?<!\d)\d{3,4}\s*호(?!기|선|점|차)/g,
  /(?:산\s*)?\d{1,4}(?:-\d{1,4})?\s*번지/g,
  // 언남동 123-4
  /(?<=[가-힣]\d?(?:동|읍|면|리)[^\S\n])\d{1,4}(?:-\d{1,4})?(?![\d\-.~]|[^\S\n]*(?:[A-Za-z×*%㎜]|[가-힣]))/g,
  // 동백중앙로16번길 22
  /[가-힣]+(?:대로|로)[^\S\n]*\d+번길(?:[^\S\n]*\d+(?:-\d+)?)?/g,
  // 기흥구 구성로 123
  /(?<=[가-힣](?:시|구|읍|면|동)[^\S\n])[가-힣]+(?:대로|로|길)[^\S\n]*\d+(?:-\d+)?/g,
];

/** 단지명으로 쓰이는 이름. 앞뒤에 붙은 글자까지 함께 잡는다. */
export const COMPLEX_PATTERN =
  /[가-힣A-Za-z0-9]*(?:래미안|푸르지오|힐스테이트|롯데캐슬|편한세상|아이파크|더\s?샵|센트레빌|휴먼시아|베르디움|데시앙|스위첸|어울림|두산위브|하늘채|블루밍|SK\s?뷰)[A-Za-z0-9]*(?:\s*\d{1,2}\s*(?:단지|차))?(?:\s*아파트)?|(?<![가-힣])[가-힣A-Za-z0-9]{0,6}(?<!디|용|업)자이(?=\s|$|[,.]|\d|아파트)(?:\s*\d{1,2}\s*(?:단지|차))?(?:\s*아파트)?|[가-힣A-Za-z0-9]{1,12}마을(?:\s*\d{1,2}\s*단지)?|(?<!\d)\d{1,2}\s*단지/g;

const BUILDING_TYPES = "아파트|빌라|오피스텔|빌딩|타워|맨션|상가|주택";
// 건물 유형 바로 앞 단어가 이름이 아니라 꾸미는 말이면 남긴다.
const NAMED_BUILDING = new RegExp(`(?<![가-힣A-Za-z0-9])([가-힣A-Za-z0-9]+)(\\s*)(${BUILDING_TYPES})(?![가-힣]*동)`, "g");
const DESCRIPTIVE =
  /(?:[는은된의한형평님]|년\s?차|\d차|시|구|동|읍|면|고층|저층)$|^(?:차|구축|신축|노후|일반|인근|단독|다세대|다가구|전원|고객|해당|이|그|소형|대형|복도식|계단식|층|\d+층)$/;

const NOT_DONG =
  /^(?!정자동$).*(?:작동|자동|수동|이동|활동|공동|연동|진동|가동|구동|전동|행동|변동|유동|아동|운동|노동|반동|충동|기동|시동|출동|냉동|부동|소동|감동|미동|합동|협동|거동|발동)$/;
const PARTICLE = "(?:에서는|에서|에는|에|의)?";
const EDGE = "(?=\\s|$|[,.)·]|에서|에|의|입니다)";
const DONG = new RegExp(`(?<![가-힣\\d])[가-힣]{1,4}\\d?동${EDGE}`, "g");
const AREA_NAMES = "동백|죽전|광교|판교|위례|신갈|동탄|서현|야탑|미금|망포|매탄|인계|상현|성복";

/** "수정"과 "중원"은 일반 단어로도 쓰이므로 "구"까지 있어야 인정한다. */
const districtSource = (name: string) => (/^(?:수정|중원)구$/.test(name) ? name : `${name.slice(0, -1)}구?`);

const tidy = (text: string) =>
  text
    .replace(/\([\s,]*\)/g, "")
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/[^\S\n]+([,.)])/g, "$1")
    .replace(/^[^\S\n,.·]+|[^\S\n]+$/gm, "");

/** 상세 주소와 단지명·건물명을 지운다. 건물 유형(아파트 등)은 남긴다. */
export function stripPrivateLocation(text: string): string {
  const withoutAddress = ADDRESS_PATTERNS.reduce((t, p) => t.replace(p, ""), text);
  return tidy(
    withoutAddress
      .replace(COMPLEX_PATTERN, (m) => (/마을|^\d/.test(m) && !/아파트/.test(m) ? "" : "아파트"))
      .replace(/아파트(?:\s*아파트)+/g, "아파트")
      .replace(NAMED_BUILDING, (m, name: string, _gap: string, type: string) => (DESCRIPTIVE.test(name) ? m : type))
  );
}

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
  const dong = Array.from(text.matchAll(DONG), (m) => m[0]).find((d) => !NOT_DONG.test(d)) ?? "";
  return { city, district, dong };
}

export const joinRegion = (r: RegionParts) => [r.city, r.district, r.dong].filter(Boolean).join(" ");

/** 업체 노출 범위에 맞춘 지역 표기 */
export function exposeRegion(r: RegionParts, brand: Brand): string {
  if (brand.regionScope === "none") return "";
  const parts = brand.regionScope === "gu" ? [r.district] : [r.district, r.dong];
  return parts.filter(Boolean).join(" ") || r.city;
}

/** 글 속의 지역명 중 업체 노출 범위를 넘는 것을 지운다. */
export function limitRegion(text: string, brand: Brand): string {
  if (brand.regionScope === "gu-dong") return text;
  let out = text.replace(new RegExp(DONG.source + PARTICLE, "g"), (m) =>
    NOT_DONG.test(m.replace(new RegExp(`${PARTICLE}$`), "")) ? m : ""
  );
  out = out.replace(new RegExp(`(?<![가-힣])(?:${AREA_NAMES})(?:역|지구|신도시)?${EDGE}${PARTICLE}`, "g"), "");
  if (brand.regionScope === "none") {
    const names = TARGET_REGIONS.flatMap((r) => [`${r.city}시?`, ...r.districts.map(districtSource)]).join("|");
    out = out.replace(new RegExp(`(?<![가-힣\\d])(?:${names})${EDGE}${PARTICLE}`, "g"), "");
  }
  return tidy(out);
}

/** 건물 유형만 살린 무난한 위치 표현 */
export function placeWord(text: string, brand: Brand): string {
  if (brand.id === "doorlockhero") return "";
  if (brand.regionScope === "none") return "주거 공간";
  const type = text.match(/아파트|빌라|오피스텔|상가|사무실|주택/)?.[0];
  if (type === "상가" || type === "사무실") return `인근 ${type}`;
  return type ? `인근 ${type} 세대` : "인근 세대";
}

const GENERIC_PLACE =
  /^(?:아파트|빌라|오피스텔|빌딩|상가|단독주택|주택|다세대|원룸|투룸|사무실|거실|주방|욕실|화장실|현관|베란다|발코니|안방|작은방|고객|댁|세대|건물|신축|구축|인근|근처|내부|공용|\d)/;

/** 위치 칸에서 지역과 일반 명사를 뺀 나머지를 단지명·건물명·도로명으로 본다. 두 글자 이하는 일반 단어와 겹쳐 제외한다. */
export function findBuildingNames(locationText: string): string[] {
  const rest = ADDRESS_PATTERNS.reduce((t, p) => t.replace(p, " "), locationText);
  return rest
    .split(/[\s,()/]+/)
    .filter((w) => w.length >= 3 && !GENERIC_PLACE.test(w) && !/(?:시|구|동|읍|면|리|도)$/.test(w));
}
