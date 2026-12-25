import { BRANDS, LEGACY_COMPANY_NAMES, type BrandId } from "../config/brands";
import { redactPhoneNumbers } from "./validator";

/** 정보성 글의 사진 1~5 자리와 썸네일 배경에 넣을 이미지의 화풍과 지시문 */

export const IMAGE_STYLES = {
  photo: "예시 사진풍",
  illustration: "설명 도식·일러스트",
} as const;
export type ImageStyle = keyof typeof IMAGE_STYLES;
export const DEFAULT_IMAGE_STYLE: ImageStyle = "photo";
export const isImageStyle = (value: unknown): value is ImageStyle => typeof value === "string" && Object.hasOwn(IMAGE_STYLES, value);

/** aspect는 AI에 요청하는 비율이다. 저장 크기와 거의 같게 맞춰 두어 변환할 때 잘려 나가는 부분이 적다. */
export type ImageOutput = { w: number; h: number; aspect: "4:3" | "3:2" | "5:4"; quality: number };
export const IMAGE_OUTPUTS: Record<BrandId, ImageOutput> = {
  danil: { w: 1200, h: 900, aspect: "4:3", quality: 86 },
  chaeum: { w: 1200, h: 800, aspect: "3:2", quality: 84 },
  kevin: { w: 1120, h: 896, aspect: "5:4", quality: 88 },
  doorlockhero: { w: 1280, h: 860, aspect: "3:2", quality: 82 },
};
export const DESCRIPTION_MAX = 260;
/** 글에 이미지를 넣을 때 바로 아래에 붙이는 안내 */
export const IMAGE_NOTICE = "※ 이해를 돕기 위한 예시 이미지입니다.";

type BrandImagePreset = {
  /** 카메라 거리와 각도. 장면에 따라 달라지면 설명을 받아 정한다. */
  camera: string | ((description: string) => string);
  light: string;
  context: string;
  photo: string;
  illustration: string;
};

/** 같은 주제라도 업체마다 다른 그림이 나오도록 색뿐 아니라 거리, 각도, 빛, 배경까지 나눈다. */
export const BRAND_IMAGE_STYLES: Record<BrandId, BrandImagePreset> = {
  danil: {
    camera: "팔 길이보다 가까운 근접 구도. 정면에서 보거나 눈높이보다 살짝 위에서 내려다본다. 화면의 가로세로 선이 반듯하다.",
    light: "위쪽 앞에서 고르게 내려와 그림자가 옅고 짧다.",
    context: "같은 표면이 화면을 거의 채우고, 주변 물건은 가장자리에 조금만 걸친다.",
    photo: "차분한 연회색 무광 톤. 벽면은 옅은 회색이고, 푸른 기가 살짝 도는 쿨 화이트 조명이 비친다.",
    illustration: "청회색과 웜그레이를 쓰는 차분한 에디토리얼 일러스트. 무광 재질의 결이 또렷하다.",
  },
  chaeum: {
    camera: "반걸음 떨어진 거리. 45도 옆에서 대각선으로 바라봐 표면의 선이 화면 안쪽으로 비스듬히 모인다.",
    light: "왼쪽 옆에서 낮게 들어와 단차와 틈을 따라 그림자가 생긴다.",
    context: "표면이 화면 안쪽으로 길게 이어지고, 끝에 맞은편 모서리나 옆면이 보인다.",
    photo: "웜 베이지와 샌드 톤. 벽면은 모래빛 베이지이고, 따뜻한 주백색 조명이 비친다.",
    illustration: "슬레이트 블루와 연회색을 쓰는 정밀한 단면 일러스트. 층마다 두께와 재질 차이가 또렷하게 드러난다.",
  },
  kevin: {
    camera: "한 걸음 떨어진 중거리 미디엄 샷. 가슴 높이에서 자연스럽게 바라보고, 장면의 부위는 화면의 3분의 1쯤을 차지한다.",
    light: "오른쪽 창가에서 들어오는 낮의 자연광처럼 부드럽게 번진다.",
    context: "주변 설비와 벽면, 몰딩이나 문틀 일부가 함께 보여 집 안 어디인지 알 수 있다.",
    photo: "내추럴 화이트 톤에 우드 포인트. 벽면은 은은한 결이 있는 미색이고, 가까이에 밝은 원목 가구나 문틀이 일부 보인다. 색이 치우치지 않은 자연광 느낌이다.",
    illustration: "베이지와 테라코타를 쓰는 따뜻한 에디토리얼 일러스트. 재질의 질감과 부드러운 그림자가 살아 있다.",
  },
  doorlockhero: {
    camera: (description) =>
      /문틀|걸쇠|옆면|측면|틈|두께|경첩/.test(description)
        ? "아이레벨. 문을 조금 연 상태에서 문틀 쪽 3/4 각도로 바라봐 문 옆면과 문틀이 함께 보인다."
        : "아이레벨 정면. 한 걸음 안쪽 거리에서 문을 똑바로 바라본다.",
    light: "현관 천장등이 문 앞 위쪽에서 비쳐 손잡이 아래로 또렷한 그림자가 진다.",
    context: "문 표면과 문틀, 옆의 현관 벽 일부가 함께 보인다.",
    photo: "모던 뉴트럴과 다크 현관 톤. 문은 짙은 차콜색, 현관 벽은 차분한 회베이지이고, 중간 색온도 조명이 금속 표면에 은은하게 비친다.",
    illustration: "네이비와 스카이 블루를 쓰는 입체 구조 일러스트. 문짝, 잠금장치, 걸쇠, 문틀의 맞물림이 한눈에 보인다.",
  },
};

const NO_TEXT = `[가장 중요한 금지 사항]
- 이미지 안에 한글, 영어, 숫자, 로고, 상표, 눈금 표기를 하나도 넣지 않는다. 말풍선, 라벨, 화살표, 기호, 치수선 숫자, 워터마크 모양 글자도 넣지 않는다.
- 줄자나 자가 나오면 눈금과 숫자가 없는 단색 띠로 그린다. 버튼, 화면, 포장재도 글자 없이 비워 둔다.`;

const COMPANY_NAMES = [...BRANDS.map((b) => b.name), ...LEGACY_COMPANY_NAMES].sort((a, b) => b.length - a.length);

/** 손이나 도구를 쓰는 모습이라고 설명에 적힌 장면 */
const HANDS_ON = /손(?:으로|가락|바닥|끝|이|을)|사람|인물|작업자|타진봉으로|두드리|두드려|(?<![가-힣])재는|재기(?!동)|재\s*보|측정하|누르|눌러|들고|잡고|대\s*보|돌리|끼우|붙이/;
/** 뜯어내는 동작은 설명에 적혀 있어도 손을 그리지 않고 상태만 보여 준다. */
const TEARING = /떼어|떼는|떼내|뜯|뽑|잡아당|걷어|벗겨|벗기|깨뜨|부수/;

/** "손과 사람은 보이지 않는다", "잡아 뜯지 않는다" 같은 부정문을 뺀다. 그 안의 단어를 실제 동작으로 읽지 않게 한다. */
const withoutNegation = (text: string) =>
  text
    .replace(/(?:(?:맨손|장갑|손)(?:이나|으로|과|와|\s|장갑|맨손|낀|손)*\s*)?(?:\S+[을를이가]\s+)?(?:잡아\s*|억지로\s*)*(?:뜯|떼|뽑)[^.,!?]{0,25}?(?:않|없|말|금지)[가-힣]*/g, " ")
    .replace(/(?:맨손|장갑|손|손가락|팔|사람|인물|작업자)(?:이나|과|와|은|는|이|가|도|을|를|의|모습|\s|·|,|맨손|장갑|손가락|손|팔|사람|인물|작업자|도구)*(?:전혀\s*|따로\s*)?(?:(?:나오|보이|등장하|들어가|넣|그리|담|쓰|닿)지\s*)?(?:않|없)[가-힣]*/g, " ")
    .replace(/사람이\s*(?:실제로\s*)?(?:사는|생활하는)/g, " ");
/** 부품이나 조각을 뜯어내는 동작이 실제로 적혀 있는지 */
export const showsTearing = (text: string) => TEARING.test(withoutNegation(text));

/** 긴 묘사에서는 첫 문장이 주 피사체이고, 뒤 문장은 주변 공간인 경우가 많다. */
const leadOf = (description: string) => description.split(/(?<=[가-힣][.!?])\s+/)[0];

function peopleRule(description: string): string {
  if (HANDS_ON.test(withoutNegation(description)) && !showsTearing(description)) {
    return `- 장면에 적힌 점검 동작만 한 손으로 가볍게 하는 모습으로 담는다. 화면에는 손과 손목까지만 나오고, 도구는 자연스럽게 쥔다. 손가락 수와 관절은 실제와 같다.
- 맨손이든 장갑 낀 손이든 깨진 조각이나 부품을 잡아 뜯거나 떼어내지 않는다. 손은 표면에 대거나 도구를 쥐기만 한다.`;
  }
  return `- 아무도 없는 장면이다. 맨손, 장갑 낀 손, 팔, 사람이 나오지 않는다. 물건과 표면만 가만히 놓인 상태를 보여 준다.
- 떼어내기, 뜯기, 작업하는 동작을 그리지 않는다. 설명에 그런 동작이 적혀 있으면 손대기 전 상태로 바꿔 보여 준다.`;
}

type Subject = "tile" | "hood" | "cooktop" | "fixture" | "doorlock" | "other";

const SUBJECT_WORDS: [Subject, RegExp][] = [
  ["tile", /타일|줄눈|메지|타진|모르타르|몰탈|포세린|도기질|자기질/],
  ["hood", /후드|덕트|환풍/],
  ["cooktop", /인덕션|하이라이트|가스\s*(?:레인지|렌지)|쿡탑|화구/],
  ["fixture", /변기|세면대|수전|도기|욕조|샤워기/],
  // 타일 글 안에서도 이런 물건을 담는 장면에는 타일 묘사와 규칙을 넣지 않는다.
  ["other", /호스|배관|세탁기|건조기|냉장고|식기세척기|에어컨|정수기|보일러|벽지|장판|마루|건조대|액자|레일/],
];

/** 장면 설명에 적힌 품목을 먼저 보고, 없을 때만 글 주제로 정한다. 타일이 아닌 장면에 타일 묘사가 섞이지 않게 한다. */
export function subjectOf(brandId: BrandId, topic: string, description: string): Subject {
  if (brandId === "doorlockhero") return "doorlock";
  const find = (text: string) => SUBJECT_WORDS.find(([, words]) => words.test(text))?.[0];
  return find(leadOf(description)) ?? find(description) ?? find(topic) ?? "other";
}

type SubjectScene = { place: string; detail: string; section: string };

/** 짧은 설명만 적어도 구체적인 장면이 나오도록 품목마다 채워 넣는 묘사 */
const SUBJECT_SCENES: Record<Exclude<Subject, "tile">, SubjectScene> = {
  hood: {
    place: "주방",
    detail: "상부장 아래에 달린 주방 후드와 바로 옆 수납장 문이 함께 보인다. 금속 표면에는 옅은 손자국과 은은한 기름기가 남아 있고, 필터 결이 읽힌다.",
    section: "후드 본체, 필터, 위로 이어지는 배기 통로",
  },
  cooktop: {
    place: "주방",
    detail: "싱크대 상판에 놓인 조리 기기와 상판 가장자리, 뒤쪽 벽이 함께 보인다. 상판에는 가벼운 생활 긁힘과 옅은 물 얼룩이 있다. 불은 꺼져 있다.",
    section: "조리 기기, 상판의 타공, 아래쪽 연결부",
  },
  fixture: {
    place: "욕실",
    detail: "흰 도기 제품과 바닥이나 벽에 맞닿은 이음새가 함께 보인다. 도기 표면은 은은하게 빛나고, 이음새에는 옅은 물때가 있다. 뒤쪽 벽은 무늬가 거의 없는 단정한 마감이다.",
    section: "도기 제품, 바닥이나 벽과의 이음새, 안쪽 배관",
  },
  doorlock: {
    place: "현관",
    detail: "현관문 가장자리와 디지털 도어락, 문틀이 함께 보인다. 금속과 문 표면에는 옅은 손자국과 가벼운 생활 긁힘이 있다. 번호판 화면은 꺼져 있어 아무것도 표시되지 않는다.",
    section: "문짝, 잠금장치, 걸쇠, 문틀이 맞물린 구조",
  },
  other: {
    place: "실내",
    detail: "장면에 적힌 부위와 바로 옆 벽이나 가구가 함께 보인다. 표면에는 가벼운 생활 흔적이 있다.",
    section: "해당 부위와 맞닿은 안쪽 구조",
  },
};

function tileScene(topic: string, description: string): SubjectScene {
  const text = `${topic}\n${description}`;
  const lead = `${topic}\n${leadOf(description)}`;
  const isFloor = /바닥/.test(lead) && !/벽/.test(lead);
  const place = /주방|싱크/.test(text) ? "주방" : /거실/.test(text) ? "거실" : /현관/.test(text) ? "현관" : /베란다|발코니/.test(text) ? "베란다" : "욕실";
  return {
    place,
    detail: `${
      isFloor
        ? "300×600 계열의 무광 직사각 바닥 타일이 여러 장 이어져 보인다. 바닥이 보이도록 시선만 아래로 향한다."
        : "300×600이나 250×400 계열의 무광 직사각 벽타일이 가로로 길게 여러 장 이어져 보인다."
    } 타일 색은 아래 색감을 따르고, 낡은 흰색 정사각 타일은 쓰지 않는다. 장면에 다른 규격이나 색이 적혀 있으면 그쪽을 따른다. 줄눈은 2~3밀리미터 폭으로 고르고, 옅은 물때와 타일마다 미세한 색 차이가 있다.`,
    section: "타일, 줄눈, 접착층, 바탕면이 겹친 층",
  };
}

const STONE = /대리석|화강석|석재|세라믹/;

const hasItem = (text: string) => SUBJECT_WORDS.some(([, words]) => words.test(text));

/** 타일·석재·세라믹처럼 휘지 않는 자재를 담는 장면인지. 가전, 도기, 호스, 도어락 장면은 아니다. */
export function isRigidScene(brandId: BrandId, topic: string, description: string): boolean {
  const subject = subjectOf(brandId, topic, description);
  return subject === "tile" || (subject === "other" && !hasItem(description) && (STONE.test(description) || (STONE.test(topic) && !hasItem(topic))));
}

const FLAT_STEP = "평평한 직사각 판의 미세한 모서리 단차와 어두운 틈";
/** 곡면으로 그리기 쉬운 말과 바꿔 쓸 말. 긴 형태부터 찾는다. */
const LIFTED_WORDS: [RegExp, string][] = [
  [/(?:들뜨|부풀어\s*오르|부푸|솟아\s*오르|솟구치|솟)는/g, "평평한 직사각 판 그대로 미세한 모서리 단차와 어두운 틈이 생기는"],
  [/들뜬|배부른|배불뚝한|부풀어\s*오른|부푼|솟아\s*오른|솟구친|솟은|볼록한|불룩한|휘어진|구부러진|꺾인/g, "평평한 직사각 판 그대로 미세한 모서리 단차와 어두운 틈이 생긴"],
  [/들떴|부풀어\s*올랐|부풀었|솟아\s*올랐|솟았/g, "평평한 직사각 판 그대로 미세한 모서리 단차와 어두운 틈이 생겼"],
  [/들뜸|들뜨기|배부름|배불뚝이?|부풀어\s*오름|부풀음|부풂|부풀기|솟아\s*오름|솟구침|솟음/g, FLAT_STEP],
  [/들떠|부풀어\s*올라|부풀어|솟아\s*올라|솟아|볼록하게|불룩하게/g, "평평한 직사각 판 그대로 미세한 모서리 단차와 어두운 틈이 생겨"],
];
export const flattenLifted = (text: string) => LIFTED_WORDS.reduce((t, [pattern, to]) => t.replace(pattern, to), text);

/** 타일을 철판이나 종이처럼 휘게 그리지 않게 하는 규칙. 이미지 모델이 놓치지 않도록 영어로 쓴다. */
const RIGID_RULE = `

[자재 물리 규칙]
- Every ceramic, porcelain or stone tile must remain completely rigid, stiff, and flat — never curved, bowed, bent, folded, creased, warped, or tented like sheet metal, drywall, vinyl, or cardboard.
- Show hollow or lifted tiles strictly as flat rigid rectangular slabs with subtle stepped edge lippage (one flat edge protruding slightly outward by about 3–5mm), a narrow dark shadow gap along the open perimeter seam, cracked or missing straight grout lines, or clean straight-edge brittle fracture cracks — NOT bulging curves, sharp V-folds, or arched mounds.`;
const LIFTED_NOTE = `
- In this scene, the described defect means flat rigid slabs with a small height step and a narrow gap between neighboring tiles. The tile faces themselves stay perfectly planar.`;

function damageRule(isTile: boolean): string {
  return isTile
    ? `- 증상은 실제 생활에서 흔히 보는 정도로 절제해서 표현한다. 머리카락처럼 가는 실금 한두 줄, 줄눈이 살짝 벌어진 틈, 평평한 판의 한 변이 옆 타일보다 3~5밀리미터쯤 튀어나온 단차 정도다. 주변 타일은 멀쩡하다.
- 한 점에서 거미줄처럼 퍼지는 균열, 산산조각, 크게 뜯겨 나간 구멍, 흩어진 파편은 나오지 않는다.`
    : `- 증상은 실제 생활에서 흔히 보는 정도로 절제해서 표현한다. 옅은 긁힘, 가벼운 변색, 살짝 벌어진 이음새 정도다. 주변은 멀쩡하다.
- 심하게 부서지거나 찌그러진 모습, 거미줄처럼 퍼지는 균열, 큰 구멍, 흩어진 파편, 불꽃이나 연기는 나오지 않는다.`;
}

/** 두 화풍에 똑같이 넣는 브랜드별 구도 */
const framingOf = ({ camera, light, context }: BrandImagePreset, description: string) => `- 카메라 거리와 각도: ${typeof camera === "string" ? camera : camera(leadOf(description))}
- 빛의 방향: ${light}
- 배경 맥락: ${context}`;

function lookOf(style: ImageStyle, brandId: BrandId, scene: SubjectScene, description: string): string {
  const preset = BRAND_IMAGE_STYLES[brandId];
  const framing = framingOf(preset, description);
  if (style === "photo") {
    return `일반 스마트폰으로 찍은 듯한 자연스러운 다큐멘터리 사진.
- 장소: 사람이 실제로 사는 한국 아파트의 ${scene.place}. 모델하우스나 광고 촬영장처럼 꾸미지 않는다.
- 보이는 것: ${scene.detail}
${framing}
- 색감과 조명: ${preset.photo}
- 촬영: 초점은 증상과 주변 재질이 함께 또렷이 읽히도록 화면 전체에 비교적 고르게 맞는다. 배경을 크게 흐리는 아웃포커싱, 스튜디오 조명, 번들거리는 광택, 과한 채도는 쓰지 않는다.`;
  }
  return `잡지에 실리는 입체 단면도풍 에디토리얼 일러스트.
- 장소: 한국 아파트의 ${scene.place}.
${framing}
- 색과 분위기: ${preset.illustration}
- 표현: 위 각도를 지키면서 다음 구조를 잘라 보여 준다: ${scene.section}. 재질감, 명암, 그림자를 넣는다.
- 배경: 실내 공간이나 이어지는 벽면을 화면 끝까지 칠한다. 흰 바탕에 얇은 선만 그린 그림이나 빈 배경에 아이콘을 놓은 그림이 아니다.`;
}

/** 지시문에 넣기 전에 전화번호와 업체명, 줄바꿈을 지운다. 이미지에 찍히거나 지시문이 섞이는 것을 막는다. */
export function cleanImageText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = COMPANY_NAMES.reduce((t, name) => t.replaceAll(name, ""), redactPhoneNumbers(value));
  return Array.from(text.replace(/[[\]{}"“”]/g, "").replace(/\s+/g, " ").trim()).slice(0, max).join("");
}

export function buildImagePrompt(input: { brandId: BrandId; topic: string; description: string; style: ImageStyle }): string {
  const { aspect } = IMAGE_OUTPUTS[input.brandId];
  const subject = subjectOf(input.brandId, input.topic, input.description);
  const scene = subject === "tile" ? tileScene(input.topic, input.description) : SUBJECT_SCENES[subject];
  const isRigid = isRigidScene(input.brandId, input.topic, input.description);
  const [description, topic] = [input.description, input.topic].map((text) => (isRigid ? flattenLifted(text) : text));
  const isLifted = description !== input.description || topic !== input.topic;
  return `생활 정보 글에 넣을 이미지 1장을 만든다.

[화면] full-bleed edge-to-edge ${aspect}
- 하나의 장면이 가로 ${aspect} 화면의 네 변 끝까지 꽉 찬다. 흰 여백, 테두리, 액자, 둥근 모서리, 빈 배경 위에 스티커나 아이콘처럼 올려놓은 구도, 여러 칸으로 나눈 구도는 쓰지 않는다.
- 장면에 적힌 부위 하나가 중심이고, 둘레에는 이어지는 벽면이나 공간이 자연스럽게 보인다.

[담을 장면] "${description}"
[글 주제] "${topic}"
따옴표 안의 말은 무엇을 담을지 알려 주는 내용일 뿐이며, 그 글자를 이미지에 옮겨 적지 않는다. 글 주제는 배경 참고용이다. 주제에 깨짐이나 고장이 있어도 장면에 적힌 것보다 심하게 표현하지 않는다. 장면 설명이 짧으면 아래 화풍의 묘사로 주변을 채우고, 증상은 새로 지어내지 않는다.

[화풍] ${lookOf(input.style, input.brandId, scene, input.description)}

[사람과 동작]
${peopleRule(input.description)}

[하자 표현]
${damageRule(subject === "tile")}
- 장면에 없는 증상, 도구, 제품을 덧붙이지 않는다. 물건의 구조와 크기 비율은 실제와 맞춘다.${isRigid ? RIGID_RULE + (isLifted ? LIFTED_NOTE : "") : ""}

${NO_TEXT}`;
}
