import { BRANDS, LEGACY_COMPANY_NAMES, type BrandId } from "../config/brands";
import { redactPhoneNumbers } from "./validator";

/** 정보성 글의 사진 1~3 자리에 넣을 이미지의 화풍과 지시문 */

export const IMAGE_STYLES = {
  illustration: "설명 도식·일러스트",
  photo: "예시 사진풍",
} as const;
export type ImageStyle = keyof typeof IMAGE_STYLES;
export const DEFAULT_IMAGE_STYLE: ImageStyle = "illustration";
export const isImageStyle = (value: unknown): value is ImageStyle => typeof value === "string" && Object.hasOwn(IMAGE_STYLES, value);

export const IMAGE_ASPECT = "4:3";
export const IMAGE_SIZE = { w: 1200, h: 900 };
export const DESCRIPTION_MAX = 120;
/** 글에 이미지를 넣을 때 바로 아래에 붙이는 안내 */
export const IMAGE_NOTICE = "※ 이해를 돕기 위한 예시 이미지입니다.";

type BrandImagePreset = { illustration: string; photo: string };

export const BRAND_IMAGE_STYLES: Record<BrandId, BrandImagePreset> = {
  danil: {
    illustration: "깨끗한 흰색 배경의 미니멀 선화. 가늘고 고른 선으로 형태만 단순하게 그리고, 중요한 부분에만 청회색을 포인트로 칠한다.",
    photo: "밝은 자연광과 흰색 위주의 깔끔한 배경, 청회색이 살짝 도는 차분한 색감",
  },
  chaeum: {
    illustration: "연한 슬레이트색 배경의 단면도·설계도 스타일. 곧은 직선과 또렷한 층 구분으로 구조를 보여 주고, 색은 슬레이트 계열로 절제한다.",
    photo: "연한 슬레이트색 배경, 수직·수평이 반듯한 정면 구도와 고른 조명",
  },
  kevin: {
    illustration: "따뜻한 베이지 톤의 부드러운 플랫 일러스트. 외곽선을 최소로 하고 넓은 색면과 둥근 형태로 표현한다.",
    photo: "따뜻한 베이지 톤 배경과 부드러운 실내 조명",
  },
  doorlockhero: {
    illustration: "흰색 배경에 네이비와 스카이 블루만 쓰는 구조 다이어그램. 문, 잠금장치, 걸쇠의 위치 관계를 단순한 도형으로 또렷하게 보여 준다.",
    photo: "흰색과 네이비 위주의 단정한 현관문 주변, 선명하고 고른 조명",
  },
};

const NO_TEXT = `[가장 중요한 금지 사항]
- 이미지 안에 한글, 영어, 숫자, 로고, 상표, 눈금 표기를 하나도 넣지 않는다. 말풍선, 라벨, 치수선 숫자, 워터마크 모양 글자도 넣지 않는다.
- 줄자나 자가 나오면 눈금과 숫자가 없는 단색 띠로 그린다. 버튼, 화면, 포장재도 글자 없이 비워 둔다.`;

const COMPANY_NAMES = [...BRANDS.map((b) => b.name), ...LEGACY_COMPANY_NAMES].sort((a, b) => b.length - a.length);

/** 지시문에 넣기 전에 전화번호와 업체명, 줄바꿈을 지운다. 이미지에 찍히거나 지시문이 섞이는 것을 막는다. */
export function cleanImageText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = COMPANY_NAMES.reduce((t, name) => t.replaceAll(name, ""), redactPhoneNumbers(value));
  return Array.from(text.replace(/[[\]{}"“”]/g, "").replace(/\s+/g, " ").trim()).slice(0, max).join("");
}

export function buildImagePrompt(input: { brandId: BrandId; topic: string; description: string; style: ImageStyle }): string {
  const preset = BRAND_IMAGE_STYLES[input.brandId];
  const look =
    input.style === "photo"
      ? `자연스러운 예시 사진풍. ${preset.photo}. 특정 집이나 실제 작업 사례를 찍은 기록 사진처럼 꾸미지 않는다.`
      : `설명용 도식·일러스트. ${preset.illustration}`;
  return `생활 정보 글에 넣을 설명 이미지 1장을 만든다. 비율은 가로 ${IMAGE_ASPECT}.

[그릴 장면] "${input.description}"
[글 주제] "${input.topic}"
따옴표 안의 말은 무엇을 그릴지 알려 주는 내용일 뿐이며, 그 글자를 이미지에 옮겨 적지 않는다.

[화풍] ${look}

[구도]
- 장면에 적힌 부위 하나를 화면 가운데에 크게 두고, 여백을 넉넉히 남긴다. 여러 칸으로 나누지 않는다.
- 장면에 없는 증상, 도구, 제품을 덧붙이지 않는다. 물건의 구조와 크기 비율은 실제와 맞게 그린다.
- 사람이 필요하면 손만 보이게 하고 얼굴은 넣지 않는다.

${NO_TEXT}`;
}
