import { getBrand, type BrandId, type FieldInput, type SlotA, type SlotCombo, type Style } from "../config/brands";

const STORAGE_KEY = "writer_style_history";
const HISTORY_MAX = 60;

/** 항목별 선택지 수와, 같은 업체에서 다시 고르지 않을 최근 글 수 */
const CHOICES: Record<keyof Style, { count: number; avoid: number }> = {
  heading: { count: 4, avoid: 2 },
  scope: { count: 3, avoid: 1 },
  area: { count: 3, avoid: 1 },
  compare: { count: 2, avoid: 0 },
  farewell: { count: 3, avoid: 1 },
};
const KEYS = Object.keys(CHOICES) as (keyof Style)[];

/** 업체마다 다른 시작 번호. 첫 글부터 서로 다른 조합이 나오게 한다. */
const OFFSET: Record<BrandId, number> = { danil: 0, chaeum: 1, kevin: 2, doorlockhero: 3 };
const FIRST_OPENING: Record<BrandId, SlotA> = { danil: "A2", chaeum: "A3", kevin: "A1", doorlockhero: "A2" };

/** 생성할 때마다 남기는 기록. 복사하지 않은 글도 포함한다. */
export type GeneratedRecord = { brandId: BrandId; day: string; slots: SlotCombo; style: Style };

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

/** 요청에 조합이 없거나 값이 잘못됐으면 제목·메모와 업체 시작 번호로 정한다. 같은 입력이면 항상 같은 값이다. */
export function toStyle(value: unknown, brandId: BrandId, seed: string): Style {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(
    KEYS.map((k) => {
      const { count } = CHOICES[k];
      const n = v[k];
      const isValid = typeof n === "number" && Number.isInteger(n) && n >= 0 && n < count;
      return [k, isValid ? n : (hash(`${k}:${seed}`) + OFFSET[brandId]) % count];
    })
  ) as Style;
}

/**
 * 이번 글의 조합을 정한다. 같은 업체의 최근 글과 겹치지 않는 값 가운데 가장 적게 쓴 것을 고르고,
 * 소제목은 집수리 업체끼리 같은 날 겹치지 않게 한다.
 */
export function pickStyle(records: GeneratedRecord[], brandId: BrandId, random: () => number = Math.random): Style {
  const own = records.filter((r) => r.brandId === brandId);
  const isHome = brandId !== "doorlockhero";
  const day = today();
  const others = records.filter((r) => isHome && r.brandId !== brandId && r.brandId !== "doorlockhero" && r.day === day);

  const pick = (key: keyof Style): number => {
    const { count, avoid } = CHOICES[key];
    if (!own.length && !(key === "heading" && others.length)) return OFFSET[brandId] % count;
    const recent = avoid ? own.slice(-avoid).map((r) => r.style[key]) : [];
    // 피하는 순서: 직전 글 > 같은 날 다른 업체 > 그 전 글 > 많이 쓴 값
    const cost = (i: number) =>
      (recent.at(-1) === i ? 1000 : recent.includes(i) ? 50 : 0) +
      (key === "heading" ? others.filter((r) => r.style.heading === i).length * 100 : 0) +
      own.filter((r) => r.style[key] === i).length;
    const options = Array.from({ length: count }, (_, i) => i);
    const least = Math.min(...options.map(cost));
    const pool = options.filter((i) => cost(i) === least);
    return !own.length && pool.includes(OFFSET[brandId] % count) ? OFFSET[brandId] % count : pool[Math.floor(random() * pool.length)];
  };
  return Object.fromEntries(KEYS.map((k) => [k, pick(k)])) as Style;
}

export function saveGenerated(records: GeneratedRecord[], brandId: BrandId, slots: SlotCombo, style: Style): GeneratedRecord[] {
  const next = [...records, { brandId, day: today(), slots, style }].slice(-HISTORY_MAX);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장하지 못해도 글 생성은 계속한다.
  }
  return next;
}

/** 도입 방식을 추천할 때 쓰는 기준: 첫 글의 시작 방식과 오늘 다른 업체가 이미 쓴 방식 */
export function openingHints(records: GeneratedRecord[], brandId: BrandId): { first: SlotA; usedToday: SlotA[] } {
  const day = today();
  return {
    first: FIRST_OPENING[brandId],
    usedToday: records.filter((r) => r.brandId !== brandId && r.day === day).map((r) => r.slots.a),
  };
}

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

/** 종합 집수리 3개 업체의 소제목 세트. 상태 확인 → 작업 → 마감 순서 */
function homeHeadings(input: FieldInput, symptom: string, text: string): Headings[] {
  return [
    ["상태 점검", "교체 작업", "마감과 확인"],
    ["현장 확인", /부분|일부/.test(text) ? "부분 시공 진행" : "시공 진행", "마무리 상태"],
    ["불편 원인 살펴보기", "시공 과정 정리", "작업 완료 점검"],
    [`${symptom} 확인`, input.itemId === "tile" ? "바탕 정리와 교체" : "기존 제품 분리와 교체", "최종 점검"],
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
    ];
  }
  const isNonDestructive = /비파괴/.test(text);
  const work =
    input.itemId === "doorlock-open"
      ? ["개문 작업 진행", "도어락 개문 작업", "개문 과정", isNonDestructive ? "비파괴 개문" : "잠긴 문 개문"]
      : input.itemId === "doorlock-repair"
        ? ["분해·수리 진행", "도어락 수리 작업", "본체 수리 과정", "고장 부분 수리"]
        : [
            "분해·설치 진행",
            /교체/.test(text) ? "도어락 교체 작업" : "도어락 설치 작업",
            "본체 시공 과정",
            isNonDestructive && /개문/.test(text) ? "비파괴 개문·교체" : "기존 본체 분리와 설치",
          ];
  return [
    ["고장·잠금 상태 점검", work[0], "작동과 번호 확인"],
    ["현장 확인 사항", work[1], "마무리 테스트"],
    ["문제 원인 확인", work[2], "개폐 점검 완료"],
    ["증상 살펴보기", work[3], "최종 보안 점검"],
  ];
}

/** 이번 글에 확정된 소제목 3개 */
export function headingSet(input: FieldInput): Headings {
  const text = inputText(input);
  if (input.brandId === "doorlockhero") return doorlockHeadings(input, text)[input.style.heading];
  const symptom = SYMPTOMS.find(([p]) => p.test(text))?.[1] ?? "증상";
  return homeHeadings(input, symptom, text)[input.style.heading];
}

const NEAR_FIXED = 3;

/** 이번 글의 방문 안내에 쓸 주변 지역 5~7곳. 가장 가까운 3곳은 늘 넣고 나머지와 개수는 글마다 바꾼다. */
export function nearAreas(input: FieldInput): string[] {
  const pool = input.area?.near ?? [];
  const rest = pool.slice(NEAR_FIXED);
  const count = 5 + input.style.area - NEAR_FIXED;
  const chosen = rest.map((_, i) => rest[(i + input.style.scope) % rest.length]).slice(0, count);
  return pool.filter((name, i) => i < NEAR_FIXED || chosen.includes(name));
}

/** "수지구", "수원시 영통구"처럼 적힌 이름이 속한 시. 시 이름이 없으면 기준 지역과 같은 시다. */
export const cityOfArea = (name: string, base: string) => (/ |시$/.test(name) ? name : base).split(" ")[0];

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

/** 방문 안내 문장의 어순과 연결어 */
export function areaOrder(input: FieldInput): string {
  const orders = input.area
    ? [
        "기준 지역으로 시작해 주변 지역을 이어 붙이고 업체명은 그 뒤에 둡니다. 연결어는 '~을 비롯해'",
        "업체명으로 시작해 기준 지역, 주변 지역 순서로 씁니다. 연결어는 '~에서 ~까지'",
        input.brandId === "kevin"
          ? "기준 지역으로 시작해 주변 지역과 업체명까지 한 문장으로 잇습니다. 연결어는 '~은 물론 ~까지'"
          : "두 문장으로 나눠 첫 문장에는 기준 지역 방문을, 둘째 문장에는 업체명과 주변 지역을 씁니다. 연결어는 '~은 물론 ~까지'",
      ]
    : [
        "'서울·경기 전지역'으로 시작하고 업체명은 뒤에 둡니다",
        "업체명으로 시작하고 '서울·경기 전지역'을 이어서 씁니다",
        "일정을 맞추는 방식을 먼저 쓰고 '서울·경기 전지역'과 업체명은 뒤에 둡니다",
      ];
  return orders[input.style.area];
}
