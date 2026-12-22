import { getBrand, type BrandId, type FieldInput, type SlotA, type SlotCombo, type Style } from "../config/brands";

const STORAGE_KEY = "writer_style_history";
const HISTORY_MAX = 60;

/** 항목별 선택지 수와, 같은 업체에서 다시 고르지 않을 최근 글 수 */
const CHOICES: Record<keyof Style, { count: number; avoid: number }> = {
  heading: { count: 4, avoid: 2 },
  related: { count: 3, avoid: 1 },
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
    KEYS.every((k) => Number.isInteger(r.style?.[k]))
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

/** 도어락히어로 전용 소제목 세트. 하지 않은 작업이 소제목에 나오지 않도록 가운데 문구는 품목에 맞춘다. */
function doorlockHeadings(input: FieldInput, text: string): Headings[] {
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

const RELATED: Record<string, [string, string]> = {
  tile: ["bath", "cooktop"],
  cooktop: ["hood", "tile"],
  hood: ["cooktop", "led"],
  led: ["hood", "bath"],
  bath: ["tile", "led"],
  "doorlock-install": ["doorlock-repair", "doorlock-open"],
  "doorlock-repair": ["doorlock-install", "doorlock-open"],
  "doorlock-open": ["doorlock-repair", "doorlock-install"],
};

/** 마무리에 적을 품목. 이번 글의 주 작업과 연관 품목 1~2개 */
export function closingItems(input: FieldInput): string[] {
  const items = getBrand(input.brandId)?.items ?? [];
  const main = items.find((i) => i.id === input.itemId) ?? items[0];
  if (!main) return [];
  const [first, second] = RELATED[main.id];
  const related = [[first], [second], [second, first]][input.style.related];
  return [main.id, ...related].flatMap((id) => items.find((i) => i.id === id)?.label ?? []);
}

/** 방문 안내 문장의 어순과 연결어 */
export function areaOrder(input: FieldInput): string {
  const orders = input.area
    ? [
        "기준 지역으로 시작해 주변 지역을 이어 붙이고 업체명은 뒤에 둡니다. 연결어는 '~을 비롯해'",
        "업체명으로 시작해 기준 지역, 주변 지역 순서로 씁니다. 연결어는 '~에서 ~까지'",
        "주변 지역에서도 방문한다는 점을 먼저 쓰고 기준 지역과 업체명은 뒤에 둡니다. 연결어는 '~은 물론 ~도'",
      ]
    : [
        "'서울·경기 전지역'으로 시작하고 업체명은 뒤에 둡니다",
        "업체명으로 시작하고 '서울·경기 전지역'을 이어서 씁니다",
        "일정을 맞추는 방식을 먼저 쓰고 '서울·경기 전지역'과 업체명은 뒤에 둡니다",
      ];
  return orders[input.style.area];
}
