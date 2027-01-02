import { VISIT_REGION, getBrand, type BrandId, focusAngles, type FieldInput, type FocusAngle, type SlotA, type SlotCombo, type Style } from "../config/brands";
import { tipsFor } from "../config/extraTips";

const STORAGE_KEY = "writer_style_history";
/** 업체마다 남겨 두는 최근 글 수 */
const HISTORY_PER_BRAND = 5;

/** 항목별 선택지 수 */
const CHOICES: Record<keyof Style, number> = {
  heading: 8, headingWork: 8, headingDone: 8, scope: 3, area: 3, visit: 3, farewell: 8, angle: 4,
};
/** 직전 글 말고 더 앞까지 피하는 항목과 그 글 수 */
const RECENT_COUNT: Partial<Record<keyof Style, number>> = { farewell: 5, heading: 5, headingWork: 5, headingDone: 5 };
const KEYS = Object.keys(CHOICES) as (keyof Style)[];
/** 같은 날 다른 집수리 업체의 글과도 겹치지 않게 고르는 항목. */
const SHARED_KEYS: (keyof Style)[] = ["angle", "scope", "area", "visit"];

/** 조합 없이 온 요청에만 쓰는 업체별 시작 번호 */
const OFFSET: Record<BrandId, number> = { danil: 0, chaeum: 1, kevin: 2, doorlockhero: 3 };

/** 생성할 때마다 남기는 기록. 복사하지 않은 글도 포함한다. */
export type GeneratedRecord = { brandId: BrandId; day: string; slots: SlotCombo; style: Style; tipId?: string };

const today = () => new Date().toLocaleDateString("sv-SE");

function isRecord(value: unknown): value is GeneratedRecord {
  const r = value as GeneratedRecord | null;
  return (
    !!getBrand(r?.brandId) &&
    typeof r?.day === "string" &&
    typeof r.slots?.a === "string" &&
    typeof r.slots.b === "string" &&
    typeof r.slots.c === "string" &&
    Number.isInteger(r.style?.heading)
  );
}

const HOME_BRANDS: BrandId[] = ["danil", "chaeum", "kevin"];
const getHomeRivals = (brandId: BrandId) =>
  HOME_BRANDS.includes(brandId) ? HOME_BRANDS.filter((id) => id !== brandId) : [];

export function loadGenerated(): GeneratedRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
  } catch {
    return [];
  }
}

function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 16777619);
  return h >>> 0;
}

/**
 * 화면이 정해서 보낸 조합을 확인한다. 정상 요청이면 받은 값을 그대로 쓴다.
 * 값이 빠졌거나 잘못된 요청(배포 전에 열어 둔 화면)만 제목·메모로 정한다.
 * 서버는 앞 요청을 기억하지 못하므로, 초안과 검수가 같은 값을 쓰려면 이때는 무작위로 뽑으면 안 된다.
 */
export function toStyle(value: unknown, brandId: BrandId, seed: string): Style {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(
    KEYS.map((k) => {
      const count = CHOICES[k];
      const n = v[k];
      const isValid = typeof n === "number" && Number.isInteger(n) && n >= 0 && n < count;
      return [k, isValid ? n : (hash(`${k}:${seed}`) + OFFSET[brandId]) % count];
    })
  ) as Style;
}

/** 이번 글의 조합을 뽑는다. 항목마다 같은 업체의 직전 값을 뺀 나머지에서 무작위로 고른다. */
export function pickStyle(records: GeneratedRecord[], brandId: BrandId, random: () => number = Math.random): Style {
  const own = records.filter((r) => r.brandId === brandId).map((r) => r.style);
  const day = today();
  const others = getHomeRivals(brandId).flatMap(
    (id) => records.findLast((r) => r.brandId === id && r.day === day)?.style ?? []
  );

  const pick = (key: keyof Style): number => {
    const all = Array.from({ length: CHOICES[key] }, (_, i) => i);
    const recent = own.slice(-(RECENT_COUNT[key] ?? 1)).map((s) => s[key]);
    // 직전 값을 빼고 남는 것이 없으면 있는 후보를 그대로 쓴다.
    const fresh = all.filter((i) => !recent.includes(i));
    const allowed = fresh.length ? fresh : all;
    const apart = SHARED_KEYS.includes(key) ? allowed.filter((i) => !others.some((s) => s[key] === i)) : allowed;
    const pool = apart.length ? apart : allowed;
    return pool[Math.floor(random() * pool.length)];
  };
  return Object.fromEntries(KEYS.map((k) => [k, pick(k)])) as Style;
}

/** 다시 고르지 않을 최근 실무 포인트 수 */
const RECENT_TIPS = 3;

/** 품목에 맞는 일반 실무 포인트를 뽑는다. 같은 업체의 최근 포인트를 빼고 무작위로 고르며, 맞는 것이 없으면 빈 문자열이다. */
export function pickTip(
  records: GeneratedRecord[],
  target: { brandId: BrandId; itemId: string; text: string },
  random: () => number = Math.random
): string {
  const ids = tipsFor(target.brandId, target.itemId, target.text).map((t) => t.id);
  if (!ids.length) return "";
  // 후보가 적으면 둘은 남도록 제외 수를 줄이되, 직전 포인트는 항상 뺀다.
  const avoid = Math.max(1, Math.min(RECENT_TIPS, ids.length - 2));
  const used = records.filter((r) => r.brandId === target.brandId).flatMap((r) => r.tipId ?? []).filter((id) => ids.includes(id));
  const fresh = ids.filter((id) => !used.slice(-avoid).includes(id));
  const allowed = fresh.length ? fresh : ids;
  const day = today();
  const others = getHomeRivals(target.brandId).map((id) => records.findLast((r) => r.brandId === id && r.day === day)?.tipId);
  const apart = allowed.filter((id) => !others.includes(id));
  const pool = apart.length ? apart : allowed;
  return pool[Math.floor(random() * pool.length)];
}

/** 화면의 '다른 문구' 버튼. 지금 문구와 바로 앞 글의 문구를 빼고 고른다. */
export function pickFarewell(records: GeneratedRecord[], input: FieldInput, random: () => number = Math.random): number {
  const previous = records.filter((r) => r.brandId === input.brandId).at(-2)?.style.farewell;
  const pool = Array.from({ length: CHOICES.farewell }, (_, i) => i).filter((i) => i !== input.style.farewell && i !== previous);
  return pool[Math.floor(random() * pool.length)];
}

const writeRecords = (records: GeneratedRecord[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // 저장하지 못해도 글 생성은 계속한다.
  }
  return records;
};

/** 화면에서 바꾼 끝인사를 최근 기록에 반영해, 다음 글이 실제로 쓴 문구를 피하게 한다. */
export function updateFarewell(records: GeneratedRecord[], input: FieldInput, farewell: number): GeneratedRecord[] {
  const isSame = (r: GeneratedRecord) =>
    r.brandId === input.brandId &&
    Object.entries(input.slots).every(([k, v]) => r.slots[k as keyof SlotCombo] === v) &&
    KEYS.every((k) => r.style[k] === input.style[k]);
  const at = records.findLastIndex(isSame);
  return at < 0 ? records : writeRecords(records.map((r, i) => (i === at ? { ...r, style: { ...r.style, farewell } } : r)));
}

export function saveGenerated(records: GeneratedRecord[], input: FieldInput): GeneratedRecord[] {
  const { brandId, slots, style, tipId } = input;
  const all = [...records, { brandId, day: today(), slots, style, tipId }];
  const next = all.filter((r, i) => all.slice(i).filter((l) => l.brandId === r.brandId).length <= HISTORY_PER_BRAND);
  return writeRecords(next);
}

/** 오늘 다른 업체가 이미 쓴 도입 방식 */
export function openingsUsedToday(records: GeneratedRecord[], brandId: BrandId): SlotA[] {
  const day = today();
  return records.filter((r) => r.brandId !== brandId && r.day === day).map((r) => r.slots.a);
}

/** 이번 글의 강조 관점 */
export const focusAngle = (input: FieldInput): FocusAngle => focusAngles(input.brandId)[input.style.angle];

/** 화면에 표시하는 조합 코드. 예: A2·B3·C1·D4 */
export const comboCode = (input: FieldInput) => [...Object.values(input.slots), `D${input.style.angle + 1}`].join("·");

const inputText = (input: FieldInput) => [input.title, input.memo, ...Object.values(input.facts)].join("\n");

const SYMPTOMS: [RegExp, string][] = [
  [/들뜸|들떠|들뜬|들떴/, "들뜸"],
  [/크랙|균열|금이\s*가/, "균열"],
  [/깨짐|깨진|깨져/, "깨짐"],
  [/누수|물이?\s*새/, "누수"],
  [/소음|시끄/, "소음"],
  [/깜빡|안\s*켜|점등/, "점등 이상"],
];

/** 앞(확인), 가운데(작업), 뒤(완료) 소제목의 후보. 세 자리를 따로 뽑으므로 어떤 셋을 이어도 자연스러워야 한다. */
type HeadingPool = { check: string[]; work: string[]; done: string[] };

/** 집수리 3개 업체의 소제목 후보. 업체의 관점이 드러나게 짓고, 업체끼리 같은 문구를 쓰지 않는다. */
function homeHeadings(input: FieldInput, symptom: string, text: string): HeadingPool {
  const isTile = input.itemId === "tile";
  // 규격·실측
  if (input.brandId === "chaeum") {
    return {
      check: ["규격과 상태 확인", "먼저 본 치수와 상태", "교체 수량 정하기", "자리와 규격 살피기", `${symptom} 범위 체크`, "얼마나 바꿀지 정하기", "맞는 규격 찾기", "치수로 본 현장 조건"],
      work: ["규격에 맞춘 교체", "수량에 맞춘 교체", "치수대로 진행한 시공", isTile ? "높이를 맞춘 타일 시공" : "자리에 맞춘 제품 교체", "새 자재 맞춰 넣기", "조건에 맞춘 작업", "자재 교체 순서", "기존 자리에 맞춘 과정"],
      done: ["맞춤 상태 확인", "높이와 간격 살피기", "맞물린 자리 체크", "규격대로 끝난 자리", "수량과 마감 점검", "옆면과 맞는지 보기", "완료 상태 체크", "교체 후 체크"],
    };
  }
  // 점검 기준·유지관리
  if (input.brandId === "kevin") {
    return {
      check: ["작업 전 점검 항목", "점검에서 나온 문제", `${symptom} 점검`, "교체 판단 기준", "상태 진단", "착수 전 점검", isTile ? "바탕 상태 점검" : "연결부 상태 점검", "기준에 못 미친 곳"],
      work: [/부분|일부/.test(text) ? "부분 시공 진행" : "시공 진행", "교체 공정", "기준에 맞춘 시공", isTile ? "바탕 작업과 타일 시공" : "분리와 설치", "단계별 시공", "본 작업", "시공 기록", "마감까지의 공정"],
      done: ["마감선 확인", "완료 점검", "관리할 때 볼 곳", "오래 쓰기 위한 점검", "최종 점검", "앞으로 살필 지점", "마감 기준 확인", "유지관리 기준"],
    };
  }
  // 증상·해결 과정
  return {
    check: ["어떤 점이 불편했는지", `${symptom} 부위 살펴보기`, "증상이 보이던 자리", "불편 원인 살펴보기", "손볼 곳 가려내기", "교체를 결정한 이유", "눈에 띈 이상 증상", "그대로 두기 어려웠던 이유"],
    work: ["증상에 맞춰 바꾼 과정", "차근차근 교체하기", isTile ? "바탕 정리부터 새 타일까지" : "기존 제품 분리부터 설치까지", "문제를 풀어 간 순서", "하나씩 바꾼 과정", "불편을 덜어 낸 작업", "차례대로 손본 과정", "교체로 해결한 과정"],
    done: ["달라진 모습", "끝난 뒤 확인한 점", "바뀐 자리 살펴보기", "작업 뒤 모습", "마무리된 자리", "증상이 있던 곳의 변화", "해결된 상태 확인", "전과 달라진 점"],
  };
}

/** 떼어 낼 기존 도어락이 없는 첫 설치인지 */
export function isNewInstall(input: FieldInput): boolean {
  if (input.brandId !== "doorlockhero") return false;
  const text = inputText(input);
  if (/(?:잠금\s*장치|도어락|번호\s*키)[이가은는도]?\s*(?:전혀\s*|아예\s*)?없|미설치|설치(?:된|되어)\s*(?:적|있지)\s*(?:이\s*)?(?:없|않)/.test(text)) return true;
  if (/기존\s*(?:도어락|본체|제품|잠금\s*장치)[^.\n]{0,15}(?:분리|제거|떼|교체|철거|탈거)/.test(text)) return false;
  const device = "(?:디지털\\s*)?(?:도어락\\s*)?";
  if (new RegExp(`(?:신규|첫|처음)(?:으?로)?\\s*${device}(?:설치|시공|다는|달아)`).test(text)) return true;
  return !/교체/.test(text) && new RegExp(`(?:새로|새)\\s*${device}(?:설치|시공)`).test(text);
}

/** 도어락 글에서 "현관문"이라고 쓰면 안 되는지. 다른 문이거나, 첫 설치인데 문 종류가 적혀 있지 않은 경우 */
export function isNotEntranceDoor(input: FieldInput): boolean {
  if (input.brandId !== "doorlockhero") return false;
  const text = inputText(input);
  if (/현관/.test(text)) return false;
  return isNewInstall(input) || /목문|미닫이|유리\s*문|강화\s*(?:유리|도어)|(?:사무실|상가|매장|창고)\s*(?:출입)?문/.test(text);
}

/** 도어락히어로 전용 소제목 후보. 하지 않은 작업이 소제목에 나오지 않도록 가운데 문구는 품목에 맞춘다. */
function doorlockHeadings(input: FieldInput, text: string): HeadingPool {
  const done = ["작동과 번호 확인", "걸쇠 물림 상태", "개폐 점검 완료", "최종 보안 점검", "잠금 작동 확인", "여닫힘 최종 확인", "설치부 작동 점검", "잠김 상태 확인"];
  if (isNewInstall(input)) {
    return {
      check: ["설치 위치 점검", "현장 확인 사항", "설치 조건 확인", "문 상태 살펴보기", "설치할 문 점검", "설치 전 살핀 점", "문 구조 확인", "설치 자리 살피기"],
      work: [/타공|구멍/.test(text) ? "타공과 본체 설치 진행" : "본체 설치 진행", "도어락 신규 설치 작업", "본체 시공 과정", "새 도어락 설치", "새 본체 설치 과정", "도어락 설치 진행", "설치 순서 정리", "도어락 다는 과정"],
      done,
    };
  }
  const isNonDestructive = /비파괴/.test(text);
  const work =
    input.itemId === "doorlock-open"
      ? ["개문 작업 진행", "도어락 개문 작업", "개문 과정", isNonDestructive ? "비파괴 개문" : "잠긴 문 개문", "개문 순서 정리", "문 여는 작업", "잠김 해제 과정", "개문 진행 기록"]
      : input.itemId === "doorlock-repair"
        ? ["분해·수리 진행", "도어락 수리 작업", "본체 수리 과정", "고장 부분 수리", "수리 순서 정리", "고장 부위 작업", "작동 복구 과정", "수리 진행 기록"]
        : [
            "분해·설치 진행",
            /교체/.test(text) ? "도어락 교체 작업" : "도어락 설치 작업",
            "본체 시공 과정",
            isNonDestructive && /개문/.test(text) ? "비파괴 개문·교체" : "기존 본체 분리와 설치",
            "설치 순서 정리",
            "본체 장착 작업",
            "도어락 시공 내용",
            "설치 진행 기록",
          ];
  return {
    check: ["고장·잠금 상태 점검", "걸쇠와 문틈 살피기", "문과 제품 조건 확인", "잠금 증상 살펴보기", "도착 후 살핀 점", "도어락 상태 확인", "점검으로 찾은 문제", "문과 본체 살피기"],
    work,
    done,
  };
}

/** 이번 글에 확정된 소제목 3개 */
export function headingSet(input: FieldInput): [string, string, string] {
  const text = inputText(input);
  const symptom = SYMPTOMS.find(([p]) => p.test(text))?.[1] ?? "증상";
  const pool = input.brandId === "doorlockhero" ? doorlockHeadings(input, text) : homeHeadings(input, symptom, text);
  const { heading, headingWork, headingDone } = input.style;
  return [pool.check[heading], pool.work[headingWork], pool.done[headingDone]];
}

/** 방문 안내에 쓰는 현장 지역. 구까지 있으면 동 이름은 뺀다. 예: 용인시 기흥구 언남동 → 용인시 기흥구 */
const districtOf = (base: string) => base.replace(/^(.*구)\s.*$/, "$1");
export const visitBase = (input: FieldInput) => districtOf(input.area?.base ?? "");
const isWholeCity = (base: string) => /^(?:용인|수원|성남)시$/.test(base);

/** 받침에 맞는 조사를 붙인다. */
function withJosa(word: string, afterFinal: string, afterVowel: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code % 28 ? afterFinal : afterVowel);
}

/** 방문 안내에 '용인·수원·성남 지역'을 넣는 글인지. 가까운 곳이 이 세 도시와 이어지지 않는 현장은 현장 지역만 쓴다. */
export const hasVisitRegion = (area: FieldInput["area"]) => !area || area.near.length > 0;

/** 방문 안내에 쓰는 지역 표현. 구 이름을 나열하지 않고 모든 업체가 '현장 구 + 용인·수원·성남 지역'으로 쓴다. */
export function visitPlace(area: FieldInput["area"]): string {
  const base = districtOf(area?.base ?? "");
  if (!base || isWholeCity(base)) return VISIT_REGION;
  if (!hasVisitRegion(area)) return base;
  return /^(?:용인|수원|성남)/.test(base) ? `${withJosa(base, "을", "를")} 비롯한 ${VISIT_REGION}` : `${withJosa(base, "과", "와")} ${VISIT_REGION}`;
}

/** 생성 전에 화면에 보여 줄 방문 안내 요약 */
export const visitSummary = (area: FieldInput["area"]): string =>
  area ? `${visitPlace(area)} (한 문장으로 안내)` : `${VISIT_REGION} (제목에 지역명 없음)`;

const AREA_ORDERS = ["지역을 먼저 꺼내고 업체명을 뒤에", "업체명을 먼저 꺼내고 지역을 뒤에", "이번에 작업한 품목을 먼저 꺼내고 지역, 업체명 순서로"];
const VISIT_WORDS = ["'방문'을 서술어로", "'출장'을 서술어로", "날짜나 시간을 맞춘다는 말을 넣고 '방문'을 서술어로"];

/** 이번 글의 방문 안내 짜임. 완성된 예문을 주면 모든 글에 같은 문장이 남으므로 지역 표현과 어순만 정한다. */
export function areaOrder(input: FieldInput): string {
  return `지역은 "${visitPlace(input.area)}"으로 적고, ${AREA_ORDERS[input.style.area]} 두며, ${VISIT_WORDS[input.style.visit]} 쓰는 한 문장`;
}

/** 본문 맨 끝에서 취급 품목을 말하는 정도. 품목 전체를 나열하는 문장은 어느 글에도 쓰지 않는다. */
export function scopeRule(input: FieldInput): string {
  return [
    "방문 안내 문장으로 본문을 끝내고, 취급 품목은 따로 말하지 않습니다",
    "방문 안내 문장 안에 이번에 작업한 품목만 자연스럽게 넣고 본문을 끝냅니다",
    "방문 안내 뒤에 이번 작업과 가까운 취급 작업 한 가지만 짧은 한 문장으로 덧붙이고 본문을 끝냅니다",
  ][input.style.scope];
}
