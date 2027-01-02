import type { BrandId } from "./brands";

/** 현장 글의 도입 후킹, 핵심 강조 포인트, 첫 문장 패턴. 정보성 글에는 쓰지 않는다. */
type Option = { label: string; guide: string };

export const HOOKS = {
  symptom: {
    label: "증상·공감형",
    guide:
      "고객이 지금 겪는 불편이나 당황스러운 상황을 메모의 증상으로 구체적으로 그립니다. 언제, 어디서, 어떤 일이 생기는지를 장면으로 쓰고, \"속상하셨죠\", \"힘드셨을\"처럼 감정을 넘겨짚는 말은 쓰지 않습니다",
  },
  loss: {
    label: "손실·방치 방지형",
    guide:
      "이 상태를 미루면 작업 범위나 비용이 커질 수 있는 까닭을 차분하게 짚습니다. \"~질 수 있습니다\"처럼 가능성으로만 말하고, 겁을 주거나 금액, 사고, 피해 사례를 지어내지 않습니다",
  },
  cost: {
    label: "비용·범위 안심형",
    guide:
      "전체를 바꾸지 않고 필요한 부분의 작업이나 점검으로 해결되는 점을 먼저 꺼냅니다. 메모에 부분 작업이 적혀 있지 않으면 \"점검해 보고 필요한 범위만 정하면 된다\"는 일반 기준으로만 쓰고, 이 현장이 부분 작업이었다고 쓰지 않습니다. 금액이나 할인은 쓰지 않습니다",
  },
  faq: {
    label: "현장 자주 묻는 질문형",
    guide:
      "문의할 때 많이 궁금해하는 질문 가운데 이번 메모의 증상·규격·작업 범위와 이어지는 것 하나로 시작하고, 바로 다음 문장에서 답합니다. 실제 고객이 한 말이나 후기처럼 꾸미지 않습니다",
  },
} as const satisfies Record<string, Option>;
export type HookId = keyof typeof HOOKS;

export const EMPHASES = {
  cause: {
    label: "원인 진단·해결 과정",
    home: "어떤 상태를 보고 무엇이 문제라고 판단했고, 그래서 어떤 순서로 해결했는지",
    doorlock: "어떤 잠금 증상이나 설치 조건을 보고 무엇을 확인했고, 그래서 어떤 순서로 해결했는지",
  },
  spec: {
    label: "자재 규격·실측·부분 교체",
    home: "자재의 규격과 수량, 재어 봐야 할 곳, 어디까지 바꾸고 어디를 그대로 두는지",
    doorlock: "문 두께와 타공 같은 치수, 제품 규격, 본체 전체를 바꿀지 필요한 부분만 손볼지",
  },
  finish: {
    label: "마감 품질·재발 방지·관리",
    home: "이음새·모서리·연결부의 마감 상태, 같은 문제가 다시 생기지 않게 한 공정, 앞으로의 관리",
    doorlock: "본체와 걸쇠가 자리 잡은 마감 상태, 같은 문제가 다시 생기지 않게 살필 곳, 건전지와 번호 관리",
  },
  compat: {
    label: "호환성·보안·작동 점검",
    home: "새로 넣는 자재나 제품이 기존 자리와 맞는지, 안전하게 쓸 수 있는지, 작업 뒤 제대로 쓰이는지",
    doorlock: "문 종류와 타공에 제품이 맞는지, 걸쇠가 제대로 물리고 잠기는지, 여닫을 때 작동이 정상인지",
  },
} as const;
export type EmphasisId = keyof typeof EMPHASES;
export const emphasisGuide = (brandId: BrandId, id: EmphasisId) => EMPHASES[id][brandId === "doorlockhero" ? "doorlock" : "home"];

/** 첫 문장의 짜임. 화면에서 고르지 않고 직전 글과 다른 것을 뽑는다. */
export const LEADS = {
  scene: "눈에 보이는 장면이나 상태를 먼저 적는 문장",
  condition: "\"~할 때\", \"~라면\"처럼 상황이나 조건을 먼저 꺼내는 문장",
  verdict: "판단이나 결과를 먼저 말하고 까닭을 뒤에 붙이는 문장",
  part: "작업한 부위나 자재 이름을 주어로 시작하는 문장",
  question: "짧은 질문 한 문장",
} as const;
export type LeadId = keyof typeof LEADS;

export type PostFocus = { hook: HookId; emphasis: EmphasisId; lead: LeadId };
/** 화면에서 직접 고른 값. 빈 문자열이면 자동 */
export type FocusPick = { hook: HookId | ""; emphasis: EmphasisId | "" };
export const AUTO_FOCUS: FocusPick = { hook: "", emphasis: "" };

/** 요청으로 받은 값을 확인한다. 배포 전에 열어 둔 화면처럼 값이 없으면 null이고, 이때는 예전 규칙으로만 쓴다. */
export function toPostFocus(value: unknown): PostFocus | null {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const [hook, emphasis, lead] = [String(v.hook), String(v.emphasis), String(v.lead)];
  return Object.hasOwn(HOOKS, hook) && Object.hasOwn(EMPHASES, emphasis) && Object.hasOwn(LEADS, lead)
    ? { hook: hook as HookId, emphasis: emphasis as EmphasisId, lead: lead as LeadId }
    : null;
}
