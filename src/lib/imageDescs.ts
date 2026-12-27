import type { InfoInput } from "../config/brands";
import { isTileContext } from "./bodyRules";
import { DESCRIPTION_MAX, cleanImageText, flattenLifted, handSlotOf, isRigidScene, showsTearing } from "./imageStyles";
import { cleanInfoText } from "./infoRules";
import { splitSentences } from "./mobileFormat";
import { INFO_PHOTO_COUNT, type PhotoSlot } from "./slotTags";
import { findThumbnailProblem } from "./thumbnail";

/**
 * 정보성 글의 AI 이미지 전용 상세 묘사. 본문과 따로 주고받으며 이미지 입력칸에만 쓴다.
 * 빠졌거나 쓸 수 없는 묘사는 빈 문자열이고, 그때는 본문 태그의 짧은 설명을 쓴다.
 */
export type ImageDescs = {
  thumbnail: string;
  /** 사진 1부터 순서대로. caption은 묘사를 만들 때 본문에 있던 짧은 설명 */
  photos: { caption: string; text: string }[];
};

const DESC_MIN = 40;

export const IMAGE_DESC_SCHEMA = {
  thumbnailDesc: { type: "STRING" },
  photoDescs: { type: "ARRAY", items: { type: "STRING" } },
};

const isRigidTopic = (input: InfoInput) =>
  input.brandId !== "doorlockhero" && (isTileContext(input) || isRigidScene(input.brandId, input.topic, ""));

export function imageDescRules(input: InfoInput): string {
  const isRigid = isRigidTopic(input);
  const handSlot = handSlotOf(input.brandId);
  const flow = ["증상 부위", "줄눈 틈과 원인", "줄자로 면적 확인", "무지 테이프를 X자로 붙인 임시 고정"];
  flow.splice((handSlot || 3) - 1, 0, "타진봉 점검");
  return `[AI 이미지 전용 상세 묘사]
- 같은 JSON에 thumbnailDesc(문자열 1개)와 photoDescs(문자열 정확히 ${INFO_PHOTO_COUNT}개)를 따로 출력합니다. 이미지 생성 AI만 읽는 글이라 body에는 옮겨 적지 않습니다. body의 사진 태그는 짧은 설명 그대로 둡니다.
- photoDescs의 순서는 [사진1]부터 [사진${INFO_PHOTO_COUNT}]까지와 같습니다. 각 묘사는 같은 번호 태그의 장면을, 바로 앞뒤 문단의 핵심 내용과 맞게 자세히 풀어 씁니다. 다섯 장면이 서로 겹치지 않게 합니다.
- thumbnailDesc는 주제를 한눈에 알아볼 수 있는 대표 장면 하나입니다. 제목을 얹을 배경이므로 복잡한 물건을 늘어놓지 않습니다.
- 각각 2~3문장, 80~160자로 쓰고 다음을 모두 담습니다: ① 첫 문장에 정확한 피사체의 이름과 재질, 상태 ② 손과 도구가 나오는지, 나온다면 구체적인 동작. 나오지 않으면 "손과 사람은 보이지 않는다"라고 씁니다 ③ 주변 생활 공간 ④ 피해야 할 변형이나 글자.
- 색감(연회색, 베이지, 우드 등), 조명과 색온도, 카메라 거리와 각도(정면, 45도, 근접, 중거리 등)는 쓰지 않습니다. 프로그램이 따로 정합니다.
- 손과 도구는 점검 동작에 꼭 필요할 때만 넣습니다. 맨손이나 장갑 낀 손으로 부품이나 조각을 잡아 뜯거나 떼어내는 동작은 쓰지 않습니다.${
    handSlot ? `\n- 사진${handSlot}은 손으로 점검하는 장면입니다. body의 [사진${handSlot}] 태그부터 점검 장면으로 잡고, 묘사에 한 손이 무엇을 어떻게 확인하는지 씁니다. 다른 사진과 썸네일은 되도록 손 없이 씁니다.` : ""
  }
- 줄자, 계측기, 디지털 화면, 번호판, 건전지, 포장재, 테이프가 나오면 "숫자, 눈금, 로고, 무늬가 보이지 않는 무지 제품"이나 "뒷면이 보이게 놓인 줄자"처럼 글자가 없다는 점을 그 묘사 안에 직접 씁니다.
${
  isRigid
    ? '- 타일과 석재의 들뜸은 "불룩하게", "부풀어 오른", "솟아오른", "휘어진" 같은 말로 쓰지 않습니다. "휘거나 접히지 않은 평평하고 딱딱한 판의 한쪽 모서리 단차(3~5mm)", "어두운 틈", "직선 균열", "줄눈 탈락"으로만 씁니다. 흐름 예: ' + flow.join(" → ") + "."
    : "- 이 주제에 없는 마감재나 다른 설비의 하자를 끌어오지 않습니다."
}
- 업체명, 지역명, 상담·문의 문구를 쓰지 않습니다.

`;
}

const TILE_WORD = /타일|줄눈|메지|타진|모르타르|몰탈/;
/** 부정문으로 적힌 곡면 표현. "부풀어 오르지 않은"처럼 적어도 그림에는 그 모양이 나오기 쉽다. */
const NOT_CURVED = /(?:들뜨|부풀|솟|휘어|구부러|꺾|불룩|볼록)[가-힣]*(?:\s+[가-힣]+)?\s*(?:않은|않고|않는|없는|없이)/g;

/** 업체별 화풍과 부딪치는 색감, 조명, 카메라 표현 */
const COLOR = "(?:연회색|진회색|회색|그레이|베이지|샌드|크림색?|아이보리|미색|차콜|우드|원목|화이트|네이비)(?:\\s*(?:톤|빛|색감|색상|계열))?";
const LIGHT = "(?:쿨\\s*화이트|웜\\s*화이트|주백색|주광색|전구색|웜톤|쿨톤|색온도)(?:\\s*(?:조명|빛|불빛))?";
const CAMERA = "(?:\\d+도(?:\\s*(?:측면|각도|대각선))?|대각선|정면|근접|중거리|원거리|눈높이|아이레벨|클로즈업|부감)(?:\\s*(?:각도|구도|거리|시점|샷))?";
const PRESET_PHRASE = new RegExp(`(?<![가-힣])(?:차분한\\s*|따뜻한\\s*|은은한\\s*|밝은\\s*)?(?:(?:${COLOR}|${LIGHT})(?:의|인)?|${CAMERA}(?:에서|으로|로)(?:\\s*(?:본|바라본|촬영한|찍은|담은))?)(?=\\s)\\s*`, "g");
const PRESET_WORD = new RegExp(`(?<![가-힣])(?:${COLOR}|${LIGHT}|${CAMERA}(?:에서|으로|로|\\s*(?:구도|각도|샷)))`);

/** 글자나 눈금이 생기기 쉬운 물건과, 글자가 없다고 이미 적은 표현 */
const PRINTED = /줄자|계측기|측정기|테스터|디지털|패널|번호판|키패드|건전지|포장|테이프|설명서|라벨/;
const PLAIN = /무지|뒷면|(?:글자|숫자|눈금|로고|무늬)[^.!?]{0,20}(?:않|없)/;
const PLAIN_NOTE = "숫자, 눈금, 로고, 무늬가 보이지 않는 무지 제품이다.";

/** 이미지에 바로 쓸 수 있게 다듬은 묘사. 규칙에 맞지 않는 문장을 빼고 남는 말이 적으면 빈 문자열 */
export function cleanImageDesc(value: unknown, input: InfoInput): string {
  const isRigid = isRigidTopic(input);
  let text = cleanInfoText(cleanImageText(value, 600));
  if (isRigid) {
    const plain = text
      .replace(NOT_CURVED, "평평하고 딱딱한")
      .replace(/(평평하고 딱딱한)\s+평평한/g, "$1")
      // "불룩하게 부풀어 오른"처럼 겹친 말이 두 번 바뀌지 않게 앞말을 뺀다.
      .replace(/(?:불룩|볼록)하게\s+(?=부풀|솟|들뜨|들뜬|올라)/g, "")
      .replace(/들뜬(?=\s)/g, "단차가 생긴");
    text = flattenLifted(plain);
  }
  const sentences = splitSentences(text.replace(PRESET_PHRASE, "")).filter(
    (s) => !PRESET_WORD.test(s) && !showsTearing(s) && (isRigid || !TILE_WORD.test(s))
  );
  const needsNote = PRINTED.test(sentences.join(" ")) && !PLAIN.test(sentences.join(" "));
  const limit = DESCRIPTION_MAX - (needsNote ? PLAIN_NOTE.length + 1 : 0);
  let result = "";
  for (const s of sentences) {
    const next = result ? `${result} ${s}` : s;
    if (next.length > limit) break;
    result = next;
  }
  if (result.length < DESC_MIN || findThumbnailProblem(result)) return "";
  return needsNote ? `${result} ${PLAIN_NOTE}` : result;
}

/** photoOrder는 정리한 뒤의 사진 1~5가 AI 원고에서 몇 번 사진이었는지다. 새로 채운 자리는 0 */
export function resolveImageDescs(raw: Record<string, unknown>, input: InfoInput, slots: PhotoSlot[], photoOrder: number[]): ImageDescs {
  const source = Array.isArray(raw.photoDescs) ? raw.photoDescs : [];
  // 개수가 모자라면 어느 사진의 묘사인지 알 수 없으므로 모두 짧은 설명으로 돌아간다.
  const isPaired = source.length >= Math.max(...photoOrder, 1);
  const used = new Set<string>();
  const photos = slots.map(({ caption }, i) => {
    const text = isPaired && photoOrder[i] > 0 ? cleanImageDesc(source[photoOrder[i] - 1], input) : "";
    if (used.has(text)) return { caption, text: "" };
    used.add(text || caption);
    return { caption, text };
  });
  return { thumbnail: cleanImageDesc(raw.thumbnailDesc, input), photos };
}

const pairsOf = (text: string) => {
  const chars = Array.from(text.replace(/[^가-힣A-Za-z0-9]/g, ""));
  return new Set(chars.slice(1).map((c, i) => chars[i] + c));
};

/** 이 사진의 상세 묘사. 본문의 설명이 다른 장면으로 바뀌었으면 묘사가 맞지 않으므로 쓰지 않는다. */
export function photoDetail(descs: ImageDescs | undefined, slot: PhotoSlot): string {
  const photo = descs?.photos[slot.n - 1];
  if (!photo?.text) return "";
  if (photo.caption === slot.caption) return photo.text;
  const [a, b] = [pairsOf(photo.caption), pairsOf(slot.caption)];
  const shared = [...a].filter((p) => b.has(p)).length;
  return shared * 2 >= Math.max(a.size, b.size, 1) ? photo.text : "";
}
