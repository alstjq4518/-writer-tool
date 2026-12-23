/** 썸네일과 설명 카드가 함께 쓰는 업체별 색·비율·구도. 새 업체는 여기에 한 항목만 추가하면 된다. */

export type VisualRatio = "1:1" | "4:3" | "4:5" | "16:9";

/** 저장되는 이미지의 실제 픽셀 크기 */
export const RATIO_SIZE: Record<VisualRatio, { w: number; h: number }> = {
  "1:1": { w: 1080, h: 1080 },
  "4:3": { w: 1200, h: 900 },
  "4:5": { w: 1080, h: 1200 },
  "16:9": { w: 1280, h: 720 },
};

export type VisualPreset = {
  id: string;
  /** 업체 설정의 이름과 맞춰 본다. */
  name: string;
  color: {
    main: string;
    accent: string;
    background: string;
    /** 배경 위에 옅게 까는 보조 면 */
    soft: string;
    ink: string;
  };
  thumbnail: {
    ratio: VisualRatio;
    /** creamBand: 하단 반투명 띠, magazine: 위 사진·아래 여백, gradient: 하단 그라데이션, darkSplit: 좌측·상단 어두운 블록 */
    layout: "creamBand" | "magazine" | "gradient" | "darkSplit";
    /** 태그 1~3을 그리는 구도인지 */
    usesTags: boolean;
  };
  /** rounded: 둥근 카드, grid: 직각 선 구획, line: 얇은 선, contrast: 고대비 */
  cardTone: "rounded" | "grid" | "line" | "contrast";
  /** AI 도식 프롬프트에 넣는 그림 분위기 */
  artStyle: string;
};

const DEFAULT_PRESET: VisualPreset = {
  id: "default",
  name: "기본",
  color: { main: "#3C4A57", accent: "#7A8A99", background: "#FFFFFF", soft: "#EEF1F4", ink: "#1F2933" },
  thumbnail: { ratio: "1:1", layout: "magazine", usesTags: true },
  cardTone: "grid",
  artStyle: "차분한 플랫 벡터 도식",
};

export const VISUAL_PRESETS: VisualPreset[] = [
  {
    id: "danil",
    name: "단일홈솔루션",
    color: { main: "#2F5D50", accent: "#D98254", background: "#FAF7F2", soft: "#EFE9DE", ink: "#1F2D27" },
    thumbnail: { ratio: "1:1", layout: "creamBand", usesTags: true },
    cardTone: "rounded",
    artStyle: "모서리가 둥글고 따뜻한 느낌의 플랫 일러스트",
  },
  {
    id: "chaeum",
    name: "채움홈픽스",
    color: { main: "#2B5B84", accent: "#5B8AB0", background: "#FFFFFF", soft: "#E9EEF3", ink: "#1F2933" },
    thumbnail: { ratio: "1:1", layout: "magazine", usesTags: true },
    cardTone: "grid",
    artStyle: "흰 배경에 직각 선으로 구획한 깔끔한 매거진형 도식",
  },
  {
    id: "kevin",
    name: "케빈홈픽스",
    color: { main: "#30343A", accent: "#C27D2C", background: "#FFFFFF", soft: "#F3F4F6", ink: "#1E2125" },
    thumbnail: { ratio: "4:3", layout: "gradient", usesTags: false },
    cardTone: "line",
    artStyle: "얇은 선으로만 그린 군더더기 없는 단면 도식",
  },
  {
    id: "doorlockhero",
    name: "도어락히어로",
    color: { main: "#17191C", accent: "#D94F30", background: "#FFFFFF", soft: "#F2F2F3", ink: "#17191C" },
    thumbnail: { ratio: "1:1", layout: "darkSplit", usesTags: true },
    cardTone: "contrast",
    artStyle: "대비가 뚜렷한 진단·흐름형 도식",
  },
];

const key = (name: string) => name.replace(/\s/g, "").toLowerCase();

/** 업체 id나 이름으로 찾는다. 맞는 업체가 없으면 기본 프리셋을 쓴다. */
export function getVisualPreset(idOrName: string): VisualPreset {
  const target = key(idOrName);
  return VISUAL_PRESETS.find((p) => p.id === target || key(p.name) === target) ?? DEFAULT_PRESET;
}
