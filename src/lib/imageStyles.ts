import { BRANDS, LEGACY_COMPANY_NAMES, type BrandId } from "../config/brands";
import { redactPhoneNumbers } from "./validator";

/** 정보성 글의 사진 1~3 자리에 넣을 이미지의 화풍과 지시문 */

export const IMAGE_STYLES = {
  photo: "예시 사진풍",
  illustration: "설명 도식·일러스트",
} as const;
export type ImageStyle = keyof typeof IMAGE_STYLES;
export const DEFAULT_IMAGE_STYLE: ImageStyle = "photo";
export const isImageStyle = (value: unknown): value is ImageStyle => typeof value === "string" && Object.hasOwn(IMAGE_STYLES, value);

export const IMAGE_ASPECT = "4:3";
export const IMAGE_SIZE = { w: 1200, h: 900 };
export const DESCRIPTION_MAX = 120;
/** 글에 이미지를 넣을 때 바로 아래에 붙이는 안내 */
export const IMAGE_NOTICE = "※ 이해를 돕기 위한 예시 이미지입니다.";

type BrandImagePreset = { illustration: string; photo: string };

/** photo는 벽면 색감과 조명 색온도, illustration은 화면 전체의 색과 그림 분위기를 정한다. */
export const BRAND_IMAGE_STYLES: Record<BrandId, BrandImagePreset> = {
  danil: {
    photo: "차분한 연회색 톤. 벽면은 옅은 회색이고, 흐린 날 창으로 들어오는 약간 서늘한 자연광이 비친다.",
    illustration: "청회색과 웜그레이를 쓰는 차분한 에디토리얼 일러스트. 옆에서 부드러운 빛이 들어와 입체감이 드러난다.",
  },
  chaeum: {
    photo: "웜 베이지 톤. 벽면은 모래빛 베이지이고, 노란 기가 살짝 도는 따뜻한 실내등이 비친다.",
    illustration: "슬레이트 블루와 연회색을 쓰는 정밀한 단면 일러스트. 층마다 두께와 재질 차이가 또렷하게 드러난다.",
  },
  kevin: {
    photo: "내추럴 화이트와 우드 톤. 벽면은 은은한 결이 있는 미색이고, 가까이에 밝은 원목 가구나 문틀이 일부 보인다. 낮의 자연광처럼 색이 치우치지 않은 빛이 고르게 비친다.",
    illustration: "베이지와 테라코타를 쓰는 따뜻한 에디토리얼 일러스트. 재질의 질감과 부드러운 그림자가 살아 있다.",
  },
  doorlockhero: {
    photo: "모던 뉴트럴 톤에 다크 포인트. 현관 벽과 문은 차분한 회베이지이고, 잠금장치와 손잡이만 차콜색이다. 현관 천장등의 중간 색온도 빛이 은은하게 비친다.",
    illustration: "네이비와 스카이 블루를 쓰는 입체 구조 일러스트. 문짝, 잠금장치, 걸쇠, 문틀의 맞물림이 한눈에 보인다.",
  },
};

const NO_TEXT = `[가장 중요한 금지 사항]
- 이미지 안에 한글, 영어, 숫자, 로고, 상표, 눈금 표기를 하나도 넣지 않는다. 말풍선, 라벨, 화살표, 기호, 치수선 숫자, 워터마크 모양 글자도 넣지 않는다.
- 줄자나 자가 나오면 눈금과 숫자가 없는 단색 띠로 그린다. 버튼, 화면, 포장재도 글자 없이 비워 둔다.`;

const COMPANY_NAMES = [...BRANDS.map((b) => b.name), ...LEGACY_COMPANY_NAMES].sort((a, b) => b.length - a.length);

/** 손이나 도구를 쓰는 모습이라고 설명에 적힌 장면 */
const HANDS_ON = /손(?:으로|가락|바닥|끝|이|을)|사람|인물|작업자|타진봉으로|두드리|두드려|재는|재기(?!동)|재\s*보|측정하|누르|눌러|들고|잡고|대\s*보|돌리|끼우|붙이/;
/** 뜯어내는 동작은 설명에 적혀 있어도 손을 그리지 않고 상태만 보여 준다. */
const TEARING = /떼어|떼는|떼내|뜯|뽑|잡아당|걷어|벗겨|벗기|깨뜨|부수/;

function peopleRule(description: string): string {
  if (HANDS_ON.test(description) && !TEARING.test(description)) {
    return `- 장면에 적힌 점검 동작만 한 손으로 가볍게 하는 모습으로 담는다. 화면에는 손과 손목까지만 나오고, 도구는 자연스럽게 쥔다. 손가락 수와 관절은 실제와 같다.
- 맨손이든 장갑 낀 손이든 깨진 조각이나 부품을 잡아 뜯거나 떼어내지 않는다. 손은 표면에 대거나 도구를 쥐기만 한다.`;
  }
  return `- 아무도 없는 장면이다. 맨손, 장갑 낀 손, 팔, 사람이 나오지 않는다. 물건과 표면만 가만히 놓인 상태를 보여 준다.
- 떼어내기, 뜯기, 작업하는 동작을 그리지 않는다. 설명에 그런 동작이 적혀 있으면 손대기 전 상태로 바꿔 보여 준다.`;
}

type Subject = "tile" | "hood" | "cooktop" | "fixture" | "doorlock" | "other";

const SUBJECT_WORDS: [Subject, RegExp][] = [
  ["tile", /타일|줄눈|타진|모르타르|몰탈/],
  ["hood", /후드|덕트|환풍/],
  ["cooktop", /인덕션|하이라이트|가스\s*(?:레인지|렌지)|쿡탑|화구/],
  ["fixture", /변기|세면대|수전|도기|욕조|샤워기/],
];

/** 장면 설명에 적힌 품목을 먼저 보고, 없을 때만 글 주제로 정한다. 타일이 아닌 장면에 타일 묘사가 섞이지 않게 한다. */
export function subjectOf(brandId: BrandId, topic: string, description: string): Subject {
  if (brandId === "doorlockhero") return "doorlock";
  const find = (text: string) => SUBJECT_WORDS.find(([, words]) => words.test(text))?.[0];
  return find(description) ?? find(topic) ?? "other";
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

function tileScene(text: string): SubjectScene {
  const isFloor = /바닥/.test(text) && !/벽/.test(text);
  const place = /주방|싱크/.test(text) ? "주방" : /거실/.test(text) ? "거실" : /현관/.test(text) ? "현관" : /베란다|발코니/.test(text) ? "베란다" : "욕실";
  return {
    place,
    detail: `${
      isFloor
        ? "300×600 계열의 무광 직사각 바닥 타일이 여러 장 이어져 보이고, 살짝 내려다본 각도다."
        : "300×600이나 250×400 계열의 무광 직사각 벽타일이 가로로 반듯하게 여러 장 이어져 보인다."
    } 타일 색은 아래 색감을 따르고, 낡은 흰색 정사각 타일은 쓰지 않는다. 장면에 다른 규격이나 색이 적혀 있으면 그쪽을 따른다. 줄눈은 2~3밀리미터 폭으로 고르고, 옅은 물때와 타일마다 미세한 색 차이가 있다.`,
    section: "타일, 줄눈, 접착층, 바탕면이 겹친 층",
  };
}

function damageRule(isTile: boolean): string {
  return isTile
    ? `- 증상은 실제 생활에서 흔히 보는 정도로 절제해서 표현한다. 머리카락처럼 가는 실금 한두 줄, 줄눈이 살짝 벌어진 틈, 모서리가 1~2밀리미터 들린 정도다. 주변 타일은 멀쩡하다.
- 한 점에서 거미줄처럼 퍼지는 균열, 산산조각, 크게 뜯겨 나간 구멍, 흩어진 파편은 나오지 않는다.`
    : `- 증상은 실제 생활에서 흔히 보는 정도로 절제해서 표현한다. 옅은 긁힘, 가벼운 변색, 살짝 벌어진 이음새 정도다. 주변은 멀쩡하다.
- 심하게 부서지거나 찌그러진 모습, 거미줄처럼 퍼지는 균열, 큰 구멍, 흩어진 파편, 불꽃이나 연기는 나오지 않는다.`;
}

function lookOf(style: ImageStyle, brandId: BrandId, scene: SubjectScene): string {
  const preset = BRAND_IMAGE_STYLES[brandId];
  if (style === "photo") {
    return `일반 스마트폰으로 가깝게 찍은 듯한 자연스러운 다큐멘터리 사진.
- 장소: 사람이 실제로 사는 한국 아파트의 ${scene.place}. 모델하우스나 광고 촬영장처럼 꾸미지 않는다.
- 보이는 것: ${scene.detail}
- 색감과 조명: ${preset.photo}
- 촬영: 증상에서 한두 걸음 안쪽 거리, 살짝 비스듬한 각도. 초점은 증상과 주변 재질이 함께 또렷이 읽히도록 화면 전체에 비교적 고르게 맞는다. 배경을 크게 흐리는 아웃포커싱, 스튜디오 조명, 번들거리는 광택, 과한 채도는 쓰지 않는다.`;
  }
  return `잡지에 실리는 입체 단면도풍 에디토리얼 일러스트.
- 장소: 한국 아파트의 ${scene.place}.
- 색과 분위기: ${preset.illustration}
- 표현: 비스듬히 내려다본 각도로 ${scene.section}을(를) 잘라 보여 준다. 재질감, 명암, 그림자를 넣는다.
- 배경: 실내 공간이나 이어지는 벽면을 화면 끝까지 칠한다. 흰 바탕에 얇은 선만 그린 그림이나 빈 배경에 아이콘을 놓은 그림이 아니다.`;
}

/** 지시문에 넣기 전에 전화번호와 업체명, 줄바꿈을 지운다. 이미지에 찍히거나 지시문이 섞이는 것을 막는다. */
export function cleanImageText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = COMPANY_NAMES.reduce((t, name) => t.replaceAll(name, ""), redactPhoneNumbers(value));
  return Array.from(text.replace(/[[\]{}"“”]/g, "").replace(/\s+/g, " ").trim()).slice(0, max).join("");
}

export function buildImagePrompt(input: { brandId: BrandId; topic: string; description: string; style: ImageStyle }): string {
  const subject = subjectOf(input.brandId, input.topic, input.description);
  const scene = subject === "tile" ? tileScene(`${input.topic}\n${input.description}`) : SUBJECT_SCENES[subject];
  return `생활 정보 글에 넣을 이미지 1장을 만든다.

[화면] full-bleed edge-to-edge ${IMAGE_ASPECT}
- 하나의 장면이 가로 ${IMAGE_ASPECT} 화면의 네 변 끝까지 꽉 찬다. 흰 여백, 테두리, 액자, 둥근 모서리, 빈 배경 위에 스티커나 아이콘처럼 올려놓은 구도, 여러 칸으로 나눈 구도는 쓰지 않는다.
- 장면에 적힌 부위 하나가 중심이고, 둘레에는 이어지는 벽면이나 공간이 자연스럽게 보인다.

[담을 장면] "${input.description}"
[글 주제] "${input.topic}"
따옴표 안의 말은 무엇을 담을지 알려 주는 내용일 뿐이며, 그 글자를 이미지에 옮겨 적지 않는다. 글 주제는 배경 참고용이다. 주제에 깨짐이나 고장이 있어도 장면에 적힌 것보다 심하게 표현하지 않는다. 장면 설명이 짧으면 아래 화풍의 묘사로 주변을 채우고, 증상은 새로 지어내지 않는다.

[화풍] ${lookOf(input.style, input.brandId, scene)}

[사람과 동작]
${peopleRule(input.description)}

[하자 표현]
${damageRule(subject === "tile")}
- 장면에 없는 증상, 도구, 제품을 덧붙이지 않는다. 물건의 구조와 크기 비율은 실제와 맞춘다.

${NO_TEXT}`;
}
