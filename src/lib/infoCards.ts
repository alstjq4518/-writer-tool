import type { VisualPreset } from "../config/brandVisualPresets";
import type { InfoInput } from "../config/brands";
import { cleanInfoText } from "./infoRules";
import { redactPhoneNumbers } from "./validator";

export const CARD_TEMPLATES = {
  causeGrid: "원인·유형 2×2 카드",
  compareTable: "2열 비교표",
  checkSteps: "3단계 체크 카드",
} as const;
export type CardTemplate = keyof typeof CARD_TEMPLATES;

export const CARD_ICONS = {
  crack: "균열", water: "물·누수", heat: "열", layer: "층·단면", weight: "하중", dust: "먼지", check: "확인",
  warning: "주의", tool: "공구", clock: "시간", lock: "잠금", bolt: "전기", shield: "보호", flow: "흐름",
} as const;
export type CardIcon = keyof typeof CARD_ICONS;

export type CardItem = { label: string; desc: string; icon: CardIcon };
export type CardRow = { topic: string; left: string; right: string };

/** 템플릿을 바꿔도 적어 둔 내용이 남도록 항목과 비교 행을 함께 들고 있는다. 순서가 곧 [설명 카드 n]의 번호다. */
export type InfoCard = {
  id: string;
  template: CardTemplate;
  title: string;
  subtitle: string;
  items: CardItem[];
  leftHeader: string;
  rightHeader: string;
  rows: CardRow[];
  note: string;
};

export const CARD_MAX = 3;
export const ROW_MIN = 3;
export const ROW_MAX = 5;
const ITEM_COUNT = 4;

/** 템플릿이 실제로 그리는 항목 수 */
export const itemCount = (template: CardTemplate) => (template === "causeGrid" ? 4 : template === "checkSteps" ? 3 : 0);

const isBlank = (value: object) => Object.entries(value).every(([k, v]) => k === "icon" || !String(v).trim());

const emptyItem = (): CardItem => ({ label: "", desc: "", icon: "check" });
const emptyRow = (): CardRow => ({ topic: "", left: "", right: "" });

const pad = <T,>(list: T[], min: number, max: number, create: () => T): T[] => [
  ...list.slice(0, max),
  ...Array.from({ length: Math.max(0, min - list.length) }, create),
];

export function emptyCard(id: string): InfoCard {
  return {
    id, template: "causeGrid", title: "", subtitle: "", note: "", leftHeader: "", rightHeader: "",
    items: pad([], ITEM_COUNT, ITEM_COUNT, emptyItem),
    rows: pad([], ROW_MIN, ROW_MAX, emptyRow),
  };
}

/** 템플릿을 바꾼다. 새 템플릿의 칸이 비어 있으면 기존 내용을 옮겨 채운다. */
export function switchTemplate(card: InfoCard, template: CardTemplate): InfoCard {
  const next = { ...card, template };
  if (template === "compareTable" && card.rows.every(isBlank)) {
    const rows = card.items.filter((i) => !isBlank(i)).map((i) => ({ topic: i.label, left: i.desc, right: "" }));
    next.rows = pad(rows, ROW_MIN, ROW_MAX, emptyRow);
  }
  if (template !== "compareTable" && card.items.every(isBlank)) {
    const items = card.rows
      .filter((r) => !isBlank(r))
      .map((r) => ({ label: r.topic, desc: [r.left, r.right].filter(Boolean).join(" / "), icon: "check" as const }));
    next.items = pad(items, ITEM_COUNT, ITEM_COUNT, emptyItem);
  }
  return next;
}

export const addRow = (card: InfoCard): InfoCard => ({ ...card, rows: [...card.rows, emptyRow()].slice(0, ROW_MAX) });

/** 지금 템플릿에서 이미지에 그려지는 문구 */
export function cardTexts(card: InfoCard): string[] {
  const body =
    card.template === "compareTable"
      ? [card.leftHeader, card.rightHeader, ...card.rows.flatMap((r) => [r.topic, r.left, r.right])]
      : card.items.slice(0, itemCount(card.template)).flatMap((i) => [i.label, i.desc]);
  return [card.title, card.subtitle, ...body, card.note].filter((t) => t.trim());
}

const text = (value: unknown, max: number) =>
  typeof value === "string" ? Array.from(cleanInfoText(redactPhoneNumbers(value)).replace(/\s+/g, " ").trim()).slice(0, max).join("") : "";

const objects = (value: unknown) =>
  (Array.isArray(value) ? value : []).filter((v): v is Record<string, unknown> => typeof v === "object" && v !== null);

/** AI가 준 카드를 정리한다. slot은 본문의 [설명 카드 n]과 짝을 맞출 때 쓴다. */
export function parseCards(raw: unknown, max: number): { slot: number; card: InfoCard }[] {
  return objects(raw)
    .map((v, index) => {
      const items = objects(v.items)
        .map((i) => ({
          label: text(i.label, 24),
          desc: text(i.desc, 60),
          icon: Object.hasOwn(CARD_ICONS, String(i.icon)) ? (i.icon as CardIcon) : ("check" as const),
        }))
        .filter((i) => !isBlank(i));
      const rows = objects(v.rows)
        .map((r) => ({ topic: text(r.topic, 20), left: text(r.left, 60), right: text(r.right, 60) }))
        .filter((r) => !isBlank(r));
      const wanted = Object.hasOwn(CARD_TEMPLATES, String(v.template)) ? (v.template as CardTemplate) : "causeGrid";
      // 고른 템플릿의 내용이 비었으면 내용이 있는 쪽으로 그린다.
      const template = wanted === "compareTable" ? (rows.length ? wanted : "causeGrid") : items.length ? wanted : "compareTable";
      const card: InfoCard = {
        ...emptyCard(`ai-${index + 1}`),
        template,
        // 업체명만 적힌 제목이라도 카드가 통째로 빠지지 않게 한다.
        title: text(v.title, 36) || (typeof v.title === "string" && v.title.trim() ? "핵심 정리" : ""),
        subtitle: text(v.subtitle, 50),
        items: pad(items, ITEM_COUNT, ITEM_COUNT, emptyItem),
        leftHeader: text(v.leftHeader, 20),
        rightHeader: text(v.rightHeader, 20),
        rows: pad(rows, ROW_MIN, ROW_MAX, emptyRow),
        note: text(v.note, 60),
      };
      return { slot: Number(String(v.slot ?? "").match(/\d+/)?.[0] ?? index + 1), card, filled: items.length + rows.length > 0 };
    })
    .filter((c) => c.card.title && c.filled)
    .slice(0, max)
    .map(({ slot, card }) => ({ slot, card }));
}

const STRING = { type: "STRING" };
const listOf = (properties: Record<string, object>) => ({
  type: "ARRAY",
  items: { type: "OBJECT", properties, required: Object.keys(properties) },
});

export const INFO_CARD_SCHEMA = {
  infoCards: {
    type: "ARRAY",
    items: {
      type: "OBJECT",
      properties: {
        slot: STRING,
        template: { type: "STRING", enum: Object.keys(CARD_TEMPLATES) },
        title: STRING,
        subtitle: STRING,
        items: listOf({ label: STRING, desc: STRING, icon: { type: "STRING", enum: Object.keys(CARD_ICONS) } }),
        leftHeader: STRING,
        rightHeader: STRING,
        rows: listOf({ topic: STRING, left: STRING, right: STRING }),
        note: STRING,
      },
      required: ["slot", "template", "title"],
    },
  },
};

export function infoCardRules(input: InfoInput): string {
  if (!input.cardCount) return "";
  return `[설명 카드]
- 같은 JSON에 infoCards 배열로 정확히 ${input.cardCount}장을 만듭니다. 본문 내용을 한눈에 보여 주는 이미지에 그대로 찍힐 글자입니다. 본문에 없는 수치나 사실을 새로 넣지 않습니다.
- slot은 "[설명 카드 1]"처럼 본문 태그와 똑같이 씁니다.
- template은 내용에 맞는 것을 고릅니다. 2장이면 서로 다른 템플릿을 씁니다.
  · causeGrid: 원인이나 유형 4가지. items를 정확히 4개.
  · compareTable: 두 가지 비교. leftHeader, rightHeader와 rows 3~5개(topic, left, right).
  · checkSteps: 확인 순서나 단계. items를 정확히 3개.
- title 18자 이내, subtitle 26자 이내(없어도 됨), label 12자 이내, desc 28자 이내, topic 8자 이내, left·right 20자 이내, note 한 줄 요약 30자 이내(없어도 됨).
- 카드 글은 문장보다 짧은 구로 씁니다. 번호는 프로그램이 그리므로 넣지 않습니다. 전화번호, 업체명, 가격, 상담·문의를 권하는 말을 쓰지 않습니다.

`;
}

/** 카드 배경에 깔 그림을 외부 도구에서 만들 때 쓰는 지시문. API는 부르지 않는다. */
export function buildArtPrompt(card: InfoCard, preset: VisualPreset): string {
  const { main, accent, background } = preset.color;
  const labels =
    card.template === "compareTable" ? card.rows.map((r) => r.topic) : card.items.slice(0, itemCount(card.template)).map((i) => i.label);
  const topic = redactPhoneNumbers([card.title, labels.filter(Boolean).join(", ")].filter(Boolean).join(": ")) || "생활 설비 점검";
  const ratio = { causeGrid: "1:1", compareTable: "세로형(9:10)", checkSteps: "16:9" }[card.template];
  return `주제: ${topic}
${preset.artStyle}로 위 주제의 배경 도식 또는 단면 일러스트만 그려 주세요.
색상: 주색 ${main}, 포인트 ${accent}, 바탕 ${background}. 비율: ${ratio}.
한글과 영어를 포함한 모든 글자, 숫자, 로고, 가짜 브랜드 이름, 전화번호는 넣지 마세요. 설명 글자를 얹을 수 있도록 여백을 넉넉히 두세요.`;
}
