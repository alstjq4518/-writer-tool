import { VISIT_REGION, getBrand, type BrandId, focusAngles, type FieldInput, type FocusAngle, type SlotA, type SlotCombo, type Style } from "../config/brands";
import { tipsFor } from "../config/extraTips";

const STORAGE_KEY = "writer_style_history";
/** 업체마다 남겨 두는 최근 글 수 */
const HISTORY_PER_BRAND = 5;

/** 항목별 선택지 수 */
const CHOICES: Record<keyof Style, number> = { heading: 8, scope: 3, area: 3, compare: 3, farewell: 5, angle: 4 };
/** 도어락 글의 [전후 비교 사진] 위치는 두 가지다. */
const choicesOf = (key: keyof Style, brandId: BrandId) => (key === "compare" && brandId === "doorlockhero" ? 2 : CHOICES[key]);
/** 직전 글 말고 더 앞까지 피하는 항목과 그 글 수 */
const RECENT_COUNT: Partial<Record<keyof Style, number>> = { farewell: 3, heading: 5 };
const KEYS = Object.keys(CHOICES) as (keyof Style)[];
/** 같은 날 다른 집수리 업체의 글과도 겹치지 않게 고르는 항목 */
const SHARED_KEYS: (keyof Style)[] = ["angle"];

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
      const count = choicesOf(k, brandId);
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
    const all = Array.from({ length: choicesOf(key, brandId) }, (_, i) => i);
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

type Headings = [string, string, string];

/** 집수리 3개 업체의 소제목 세트. 상태 확인 → 작업 → 마감 순서이고, 업체끼리 같은 문구를 쓰지 않는다. */
function homeHeadings(input: FieldInput, symptom: string, text: string): Headings[] {
  const isTile = input.itemId === "tile";
  if (input.brandId === "chaeum") {
    return [
      ["규격과 상태 확인", "규격에 맞춘 교체", "마감 확인"],
      [`${symptom} 범위 체크`, "수량에 맞춘 교체", "마지막 점검 항목"],
      ["교체 전 체크할 점", "교체 진행 내용", "교체 후 체크"],
      ["먼저 본 치수와 상태", isTile ? "바탕 정리와 교체" : "기존 제품 분리와 교체", "맞춤 상태 확인"],
      ["교체 기준 세우기", "기준대로 진행한 시공", "결과 확인"],
      ["자리와 규격 살피기", "자재 교체 순서", "마감 상태 체크"],
      ["얼마나 바꿀지 정하기", "바꾼 과정 한눈에", "완료 상태 점검"],
      ["현장 조건 확인", "조건에 맞춘 작업", "작업 결과 체크"],
    ];
  }
  if (input.brandId === "kevin") {
    return [
      ["현장 확인", /부분|일부/.test(text) ? "부분 시공 진행" : "시공 진행", "마무리 상태"],
      [`${symptom} 확인`, isTile ? "바탕 작업과 타일 시공" : "분리와 설치", "최종 점검"],
      ["작업 전 상태", "작업 순서", "작업 후 상태"],
      ["원인 파악", "교체 공정", "마감선 확인"],
      ["문제 부위", "시공 기록", "완료 기록"],
      ["착수 전 점검", "본 작업", "완료 점검"],
      ["상태 진단", "단계별 시공", "마감 체크"],
      ["작업 범위", "교체 시공", "끝난 현장"],
    ];
  }
  return [
    ["상태 점검", "교체 작업", "마감과 확인"],
    ["어떤 점이 불편했는지", "교체를 진행한 순서", "끝난 뒤 확인한 점"],
    ["현장에서 먼저 본 것", "차근차근 교체하기", "정돈된 모습"],
    [`${symptom} 부위 살펴보기`, isTile ? "바탕 정리부터 새 타일까지" : "기존 제품 분리부터 설치까지", "달라진 모습"],
    ["교체 범위를 정한 과정", "차례대로 진행한 작업", "작업 뒤 모습"],
    ["불편 원인 살펴보기", "시공 과정 정리", "작업 완료 점검"],
    ["방문해서 확인한 상태", isTile ? "타일 교체 과정" : "제품 교체 과정", "정리 후 확인"],
    ["손볼 곳 가려내기", "하나씩 바꾼 과정", "마무리된 자리"],
  ];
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

/** 도어락히어로 전용 소제목 세트. 하지 않은 작업이 소제목에 나오지 않도록 가운데 문구는 품목에 맞춘다. */
function doorlockHeadings(input: FieldInput, text: string): Headings[] {
  if (isNewInstall(input)) {
    return [
      ["설치 위치 점검", /타공|구멍/.test(text) ? "타공과 본체 설치 진행" : "본체 설치 진행", "작동과 번호 확인"],
      ["현장 확인 사항", "도어락 신규 설치 작업", "마무리 테스트"],
      ["설치 조건 확인", "본체 시공 과정", "개폐 점검 완료"],
      ["문 상태 살펴보기", "새 도어락 설치", "최종 보안 점검"],
      ["설치할 문 점검", "새 본체 설치 과정", "잠금 작동 확인"],
      ["설치 전 살핀 점", "도어락 설치 진행", "설치 후 작동 점검"],
      ["문 구조 확인", "설치 순서 정리", "잠김 상태 확인"],
      ["설치 자리 살피기", "도어락 다는 과정", "여닫힘 최종 확인"],
    ];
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
  return [
    ["고장·잠금 상태 점검", work[0], "작동과 번호 확인"],
    ["현장 확인 사항", work[1], "마무리 테스트"],
    ["문제 원인 확인", work[2], "개폐 점검 완료"],
    ["증상 살펴보기", work[3], "최종 보안 점검"],
    ["도착 후 살핀 점", work[4], "잠금 작동 확인"],
    ["도어락 상태 확인", work[5], "여닫힘 최종 확인"],
    ["점검으로 찾은 문제", work[6], "작업 후 작동 점검"],
    ["문과 본체 살피기", work[7], "잠김 상태 확인"],
  ];
}

/** 이번 글에 확정된 소제목 3개 */
export function headingSet(input: FieldInput): Headings {
  const text = inputText(input);
  if (input.brandId === "doorlockhero") return doorlockHeadings(input, text)[input.style.heading];
  const symptom = SYMPTOMS.find(([p]) => p.test(text))?.[1] ?? "증상";
  return homeHeadings(input, symptom, text)[input.style.heading];
}

/** 방문 안내에 쓰는 현장 지역. 구까지 있으면 동 이름은 뺀다. 예: 용인시 기흥구 언남동 → 용인시 기흥구 */
const districtOf = (base: string) => base.replace(/^(.*구)\s.*$/, "$1");
export const visitBase = (input: FieldInput) => districtOf(input.area?.base ?? "");
const isWholeCity = (base: string) => /^(?:용인|수원|성남)시$/.test(base);

/** 이웃 구 대신 '용인·수원·성남 지역'으로 묶어 안내하는 글인지. 현장 지역이 시까지만 있으면 겹치는 말이 되므로 묶지 않는다. */
export const isGroupedVisit = (input: FieldInput) =>
  !!input.area?.near.length && input.style.area === 2 && !isWholeCity(visitBase(input));

/** 생성 전에 화면에 보여 줄 방문 안내 요약. 글마다 실제로 들어갈 이웃 지역은 생성할 때 정해진다. */
export function visitSummary(area: FieldInput["area"]): string {
  if (!area) return `${VISIT_REGION} (제목에 지역명 없음)`;
  const base = districtOf(area.base);
  if (!area.near.length) return `${base} 중심으로 안내합니다.`;
  const count = area.near.length > 1 ? " 중 1~2곳" : "";
  return `${base}에 ${area.near.join(", ")}${count}${isWholeCity(base) ? "" : `(또는 ${VISIT_REGION})`}을 더해 한 문장으로 안내합니다.`;
}

/** 이번 글의 방문 안내에 이름을 적을 이웃 지역. 가장 가까운 1곳은 늘 넣고, 두 번째는 글마다 바꾼다. */
export function nearAreas(input: FieldInput): string[] {
  const [first, ...rest] = input.area?.near ?? [];
  if (!first || isGroupedVisit(input)) return [];
  return rest.length ? [first, rest[input.style.scope % rest.length]] : [first];
}

/** 방문 안내에서 현장 지역 뒤에 붙일 이름. 붙일 것이 없으면 빈 배열 */
export const visitPlaces = (input: FieldInput): string[] =>
  isGroupedVisit(input) ? [VISIT_REGION] : groupAreas(nearAreas(input), visitBase(input));

/** "수지구", "수원시 영통구"처럼 적힌 이름이 속한 시. 시 이름이 없으면 기준 지역과 같은 시다. */
const cityOfArea = (name: string, base: string) => (/ |시$/.test(name) ? name : base).split(" ")[0];

/** 같은 시의 구를 한데 묶는다. 예: 수원시 영통구·팔달구 */
export function groupAreas(names: string[], base: string): string[] {
  const groups = new Map<string, string[]>();
  for (const name of names) {
    const city = cityOfArea(name, base);
    groups.set(city, [...(groups.get(city) ?? []), name]);
  }
  return Array.from(groups.values(), ([first, ...rest]) =>
    [first, ...rest.map((n) => n.split(" ").at(-1) ?? n)].join("·")
  );
}

/** 방문 안내 문장의 서술어. 취급 범위 예시와 함께 글마다 바뀐다. */
const VISIT_ENDINGS = ["일정에 맞춰 방문합니다", "출장 방문해 시공합니다", "직접 방문해 작업합니다"];

/** 방문 안내 한 문장의 어순과 서술어 */
export function areaOrder(input: FieldInput): string {
  const base = input.area ? "현장 지역" : `'${VISIT_REGION}'`;
  const places = visitPlaces(input).length ? `${base}, ${isGroupedVisit(input) ? `'${VISIT_REGION}'` : "주변 지역"}` : base;
  const orders = [
    `${places}으로 시작하고 업체명은 그 뒤에 한 번 둡니다`,
    `업체명으로 시작해 ${places} 순서로 씁니다`,
    `일정을 맞추는 방식을 먼저 꺼내고 ${places}, 업체명 순서로 잇습니다`,
  ];
  return `한 문장. ${orders[input.style.area]}. 서술어는 '${VISIT_ENDINGS[input.style.scope]}' 같은 짜임`;
}
