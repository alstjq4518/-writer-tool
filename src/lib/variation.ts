import { getBrand, type BrandId, type FieldInput, type Style } from "../config/brands";

const STORAGE_KEY = "writer_style_history";

/** 항목별 선택지 수와, 다시 고르지 않을 최근 글 수 */
const CHOICES: Record<keyof Style, { count: number; avoid: number }> = {
  heading: { count: 4, avoid: 2 },
  related: { count: 3, avoid: 1 },
  area: { count: 3, avoid: 1 },
  farewell: { count: 3, avoid: 1 },
};
const KEYS = Object.keys(CHOICES) as (keyof Style)[];
const HISTORY_MAX = Math.max(...KEYS.map((k) => CHOICES[k].avoid));

/** 범위를 벗어났거나 없는 값은 0으로 본다. */
export function toStyle(value: unknown): Style {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(
    KEYS.map((k) => {
      const n = Number(v[k]);
      return [k, Number.isInteger(n) && n >= 0 && n < CHOICES[k].count ? n : 0];
    })
  ) as Style;
}

/** 같은 업체의 직전 글과 항목마다 다른 값을 고르고 기록한다. */
export function pickStyle(brandId: BrandId, random: () => number = Math.random): Style {
  let all: Partial<Record<BrandId, Style[]>> = {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (typeof parsed === "object" && parsed !== null) all = parsed;
  } catch {
    // 기록을 읽지 못하면 처음부터 고른다.
  }
  const saved = all[brandId];
  const history = (Array.isArray(saved) ? saved : []).map(toStyle);
  const style = Object.fromEntries(
    KEYS.map((k) => {
      const used = history.slice(-CHOICES[k].avoid).map((s) => s[k]);
      const options = Array.from({ length: CHOICES[k].count }, (_, i) => i).filter((i) => !used.includes(i));
      return [k, options[Math.floor(random() * options.length)]];
    })
  ) as Style;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all, [brandId]: [...history, style].slice(-HISTORY_MAX) }));
  } catch {
    // 저장하지 못해도 글 생성은 계속한다.
  }
  return style;
}

const inputText = (input: FieldInput) => [input.title, input.memo, ...Object.values(input.facts)].join("\n");

const SYMPTOMS: [RegExp, string][] = [
  [/들뜸|들떠|들뜬|들떴/, "들뜸"],
  [/크랙|균열|금이\s*가/, "균열"],
  [/깨짐|깨진|깨져/, "깨짐"],
  [/누수|물이?\s*새/, "누수"],
  [/소음|시끄/, "소음"],
  [/깜빡|안\s*켜|점등/, "점등 이상"],
  [/방전/, "방전"],
  [/오류|에러/, "오류"],
];

/** 상태 확인 → 작업 → 마감 순서의 소제목 3개 */
export function headingSet(input: FieldInput): [string, string, string] {
  const text = inputText(input);
  const symptom = SYMPTOMS.find(([p]) => p.test(text))?.[1] ?? "증상";
  if (input.brandId === "doorlockhero") {
    const work = input.itemId === "doorlock-open" ? "개문" : input.itemId === "doorlock-repair" ? "수리" : "설치";
    const sets: [string, string, string][] = [
      ["문 상태 점검", `도어락 ${work} 작업`, "작동 테스트"],
      ["현장 확인", `${work} 진행 순서`, "마무리 점검"],
      [`${symptom} 살펴보기`, `${work} 과정 정리`, "작업 완료 확인"],
      [`${symptom} 확인`, `문과 도어락 ${work}`, "최종 작동 확인"],
    ];
    return sets[input.style.heading];
  }
  const sets: [string, string, string][] = [
    ["상태 점검", "교체 작업", "마감과 확인"],
    ["현장 확인", /부분|일부/.test(text) ? "부분 시공 진행" : "시공 진행", "마무리 상태"],
    ["불편 원인 살펴보기", "시공 과정 정리", "작업 완료 점검"],
    [`${symptom} 확인`, input.itemId === "tile" ? "바탕 정리와 교체" : "기존 제품 분리와 교체", "최종 점검"],
  ];
  return sets[input.style.heading];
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
