import type { BrandId, InfoInput } from "../config/brands";
import { ITEM_START, splitSentences, unwrapMobile } from "./mobileFormat";
import { SLOT_TAG } from "./slotTags";

/** 정보성 글의 첫 문단과 메모 배치 규칙. 현장 글에서는 부르지 않는다. */

/** 업체마다 답을 꺼내는 순서. 문장 틀이 겹치지 않게 내용의 순서만 정하고, 같은 업체 안에서도 셋을 번갈아 쓴다. */
const OPENINGS: Record<BrandId, [string, string, string]> = {
  danil: [
    "바로 손봐야 하는 상태와 지켜봐도 되는 상태를 가르는 기준부터 말하고, 이유와 지금 할 일을 차분한 상담 말투로 잇습니다.",
    "이 증상에서 가장 흔한 원인부터 말하고, 그 원인이면 어떻게 해결하는지를 차분한 상담 말투로 잇습니다.",
    "이 증상을 해결하는 방법부터 말하고, 그 방법이 통하지 않는 경우를 차분한 상담 말투로 잇습니다.",
  ],
  chaeum: [
    "먼저 확인할 위치나 규격, 순서부터 짚고, 그 결과에 따라 판단이 어떻게 갈리는지 군더더기 없이 잇습니다.",
    "맞는 규격과 맞지 않는 규격을 가르는 조건부터 말하고, 어디를 재면 알 수 있는지 군더더기 없이 잇습니다.",
    "잘못 고르기 쉬운 지점부터 짚고, 그 실수를 막는 확인 방법을 군더더기 없이 잇습니다.",
  ],
  kevin: [
    "그대로 두면 생기는 문제나 당장 멈출 행동부터 짧게 끊어 말하고, 원인과 판단 기준을 단단한 문장으로 잇습니다.",
    "통과와 교체를 가르는 점검 기준부터 짧게 끊어 말하고, 그 기준을 확인하는 방법을 단단한 문장으로 잇습니다.",
    "오래 쓰려면 지켜야 할 관리 방법부터 짧게 끊어 말하고, 지키지 않았을 때의 변화를 단단한 문장으로 잇습니다.",
  ],
  doorlockhero: [
    "증상에서 가장 먼저 해 볼 조치부터 알려 주고, 그래도 안 될 때 의심할 원인과 교체 경계를 침착하게 잇습니다.",
    "문 종류나 타공처럼 제품을 가르는 조건부터 알려 주고, 조건에 맞는 방식을 침착하게 잇습니다.",
    "잠금이 제대로 되는지 가르는 확인 동작부터 알려 주고, 어긋났을 때 살필 부위를 침착하게 잇습니다.",
  ],
};

/** 조합이 글마다 바뀌므로 그 번호로 고른다. 초안과 검수가 같은 것을 쓴다. */
const openingOf = ({ brandId, combo }: InfoInput) =>
  OPENINGS[brandId][combo ? (Number(combo.structureId) + Number(combo.closingId)) % 3 : 0];

/** 초안과 검수에 똑같이 넣는다. */
export function openingRules(input: InfoInput): string {
  const hasMemo = Boolean(input.tip.trim() || input.siteFact.trim());
  return `[첫 문단과 메모 배치] 글 유형, 구조·도입, 마무리 지침과 다르면 이 규칙을 따릅니다.
- 첫 문단은 2~3문장, 120자 안팎입니다. 제목/주제가 묻는 것의 답을 여기서 끝냅니다. 주요 원인, 판단 기준, 지금 할 조치나 주의점 가운데 두 가지 이상을 구체적으로 적습니다. 첫 문장부터 답이어야 합니다.
- 첫 문단에는 인사말, 감정 공감, 묻는 문장, 글 소개, 용어 정의를 쓰지 않습니다. 금지 예: "~하면 당황하기 쉽습니다", "오늘은 ~에 대해 알아보겠습니다", "많은 분들이 궁금해하시는", "어느 날 갑자기 ~한 이유는 무엇일까요?". 말만 바꾼 비슷한 문장도 쓰지 않습니다.
- 답을 꺼내는 순서: ${openingOf(input)} 제목/주제가 묻는 것과 맞지 않으면 주제의 답을 먼저 씁니다. 이 설명을 문장으로 옮기지 말고 이번 주제의 내용으로 새로 씁니다. "핵심은 ~입니다", "가장 먼저 ~해야 합니다"처럼 어느 글에나 붙는 틀로 시작하지 않습니다.
- 질문, 오해 바로잡기, 고민 이야기로 풀어 가는 구성은 첫 문단에서 답을 준 다음 문단부터 시작합니다.
- ${
    hasMemo
      ? "입력된 현장 팁·주의사항과 이번 현장 고유 사실은 첫 문단 바로 뒤나 첫 소제목 아래에 가장 먼저 씁니다. 원리 설명이나 용어 풀이를 그보다 앞에 두지 않습니다. 메모에 적힌 내용만 쓰고, 문장은 이번 글에 맞게 새로 씁니다. 메모에 질문이 있으면 질문과 답을 함께 적습니다."
      : "입력된 메모가 없으므로 첫 문단 바로 뒤에 이 주제에서 자주 착각하는 점이나 판단이 갈리는 기준을 구체적으로 1~2가지 씁니다. 실제로 다녀온 현장이나 고객의 말처럼 꾸미지 않습니다."
  }
- "~란 ~을 말합니다" 같은 교과서식 정의와 일반 원리는 꼭 필요할 때만 글 뒤쪽에 짧게 둡니다.`;
}

const CLICHES: [RegExp, string][] = [
  [/안녕하세요|반갑습니다/, "인사말"],
  [/당황(?:하|스러)|막막하|답답하(?:시|셨|죠|실)|속상하|걱정(?:되시|이\s*(?:되|많|크)|하시)|불안하(?:시|셨|실)|난감하|고민(?:이\s*(?:많|되|깊)|되시|하시는\s*분)/, "감정 공감"],
  [/(?:오늘|이번\s*(?:글|시간|포스팅)|지금부터)(?:은|에서는|에는|에)?\s[^.!?]{0,50}(?:알아보|살펴보|정리해\s*(?:보|드)|소개|이야기|다뤄|다루|말씀)|알아보(?:겠|도록|려)|살펴보(?:겠|도록)/, "글 소개"],
  [/많은\s*분들?(?:이|께서)|(?:궁금해|궁금하)(?:하시|하는|신|실)|한\s*번쯤/, "상투적인 도입"],
  [/어느\s*날\s*갑자기/, "상투적인 도입"],
  [/[가-힣]란\s[^.!?]{2,60}(?:을|를)\s*(?:말합니다|말해요|뜻합니다|뜻해요|의미합니다|의미해요)/, "용어 정의"],
];

const isTag = (block: string) => block.replace(SLOT_TAG, "").trim() === "";
const isHeading = (block: string) => block.length <= 40 && !ITEM_START.test(block) && !/[.!?…:,]["”’)]*$/.test(block);

/** 첫 소제목이나 사진 태그 앞의 문장 가운데 처음 3개. 모바일 줄바꿈 때문에 문단이 나뉘어도 함께 본다. */
export function openingSentences(body: string): string[] {
  const blocks = unwrapMobile(body).split(/\n\s*\n/).filter(Boolean);
  const start = blocks.findIndex((b) => !isTag(b));
  if (start < 0) return [];
  const rest = blocks.slice(start);
  const end = rest.findIndex((b) => isTag(b) || isHeading(b));
  return (end < 0 ? rest : rest.slice(0, end)).flatMap(splitSentences).map((s) => s.trim()).slice(0, 3);
}

/** 메모가 앞쪽에 나왔는지 견줄 낱말. 조사가 달라도 맞도록 앞 두 글자만 쓴다. */
const stems = (text: string) => new Set((text.match(/[가-힣]{2,}|\d+/g) ?? []).map((w) => w.slice(0, /\d/.test(w) ? undefined : 2)));
const COMMON_STEMS = /^(?:있는|있음|있습|없는|없음|하는|합니|했습|경우|정도|때문|그리|확인|교체|상태|현장|고객|아파|이번|문제|부분|사용|설치)$/;

/** 첫 문단이 답이 아니라 서론이거나 메모가 뒤로 밀렸을 때의 경고 */
export function openingIssues(body: string, input: InfoInput): { message: string; fix: string }[] {
  const issues: { message: string; fix: string }[] = [];
  const sentences = openingSentences(body);
  if (!sentences.length) return issues;
  const bad = sentences.flatMap((s) => {
    const kind = CLICHES.find(([pattern]) => pattern.test(s))?.[1] ?? (/\?["”’)]*$/.test(s) ? "묻는 문장" : "");
    return kind ? [`${kind}: "${s.slice(0, 40)}"`] : [];
  });
  if (bad.length) {
    issues.push({
      message: `첫 문단에 서론이 섞임 (${bad.join(", ")})`,
      fix: "그 문장을 지우고 첫 문단 2~3문장을 이 주제의 원인, 판단 기준, 지금 할 조치로 바로 시작하기",
    });
  }

  const known = stems(`${input.topic} ${input.keyword}`);
  const words = [...stems(`${input.tip} ${input.siteFact}`)].filter((w) => !known.has(w) && !COMMON_STEMS.test(w));
  const text = body.replace(SLOT_TAG, " ");
  const front = text.slice(0, Math.ceil(text.length / 2));
  const back = text.slice(front.length);
  // 메모의 낱말이 뒤쪽에만 몰려 있을 때만 알린다. 다른 말로 풀어 쓴 글까지 고치게 하지 않는다.
  if (words.length >= 3 && !words.some((w) => front.includes(w)) && words.filter((w) => back.includes(w)).length >= 2) {
    issues.push({ message: "입력한 메모 내용이 글 뒤쪽에만 있음", fix: "메모 내용을 첫 문단 바로 뒤나 첫 소제목 아래로 옮기고, 일반 원리 설명은 그 뒤로 보내기" });
  }
  return issues;
}
