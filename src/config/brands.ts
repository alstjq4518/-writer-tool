export type BrandId = "danil" | "chaeum" | "kevin" | "doorlockhero";

export type ServiceItem = {
  id: string;
  label: string;
  /** 핵심 키워드 후보. 첫 번째가 기본값 */
  keywords: string[];
  /** 정보성 주제에서 품목을 추정할 때 찾는 표현 */
  hint: RegExp;
};

export type StyleRule = {
  label: string;
  pattern: RegExp;
  /** 제목까지 검사할지 여부 (기본은 본문과 ctaLine만) */
  includeTitles?: boolean;
  /** 글 전체에서 허용하는 개수 (기본 0) */
  allow?: number;
};

export type Brand = {
  id: BrandId;
  name: string;
  category: string;
  persuasion: string;
  tone: string;
  rhythm: string;
  vocabulary: string[];
  avoid: string[];
  ctaGuide: string;
  items: ServiceItem[];
  styleRules: StyleRule[];
  /** 글의 중심이 되어야 하는 어미. 다른 업체와 말투가 겹치는 것을 막는다. */
  mainEnding?: "haeyo" | "nida";
  /** 이 업체가 취급하지 않는 분야의 단어 */
  offScopeTerms: string[];
  /** 글에 드러낼 지역 범위: 구·동 / 구까지만 / 쓰지 않음 */
  regionScope: "gu-dong" | "gu" | "none";
  locationGuide: string;
};

const HOME_REPAIR_ITEMS: ServiceItem[] = [
  { id: "tile", label: "타일 교체", keywords: ["타일 교체", "욕실 타일 교체", "주방 타일 교체"], hint: /타일|줄눈|백시멘트/ },
  {
    id: "cooktop",
    label: "가스레인지·인덕션·하이라이트 교체",
    keywords: ["가스레인지 교체", "인덕션 교체", "하이라이트 교체"], hint: /가스\s?레인지|인덕션|하이라이트|쿡탑/,
  },
  { id: "hood", label: "주방 후드 교체", keywords: ["주방 후드 교체"], hint: /후드/ },
  { id: "led", label: "LED 조명 교체", keywords: ["LED 조명 교체"], hint: /LED|조명|전등|형광등|등기구/i },
  {
    id: "bath",
    label: "욕실 도기·기구 교체",
    keywords: ["세면대 교체", "양변기 교체", "욕실 수전 교체", "샤워기 교체"], hint: /세면대|변기|수전|수도꼭지|샤워기|욕조|도기/,
  },
];

const DOORLOCK_ITEMS: ServiceItem[] = [
  { id: "doorlock-install", label: "디지털 도어락 설치", keywords: ["도어락 설치", "디지털 도어락 설치"], hint: /설치|교체|타공|호환/ },
  { id: "doorlock-repair", label: "디지털 도어락 수리", keywords: ["도어락 수리", "디지털 도어락 수리"], hint: /수리|고장|오류|에러|배터리|건전지|방전|먹통|경고음|안\s?잠/ },
  { id: "doorlock-open", label: "디지털 도어락 개문", keywords: ["도어락 개문", "디지털 도어락 개문"], hint: /개문|잠겨|갇|안\s?열|못\s?열/ },
];

// 문장 끝에서만 매칭한다. "필요", "중요"처럼 명사로 끝나는 말은 걸리지 않는다.
const END = "(?=\\s*(?:[.!?~]|$))";
const HAEYO_EXCEPT_SEYO = `(?:[해어아여에예네군지까데돼봐와줘가나]요|죠)${END}`;
export const HAEYO_ENDING = new RegExp(HAEYO_EXCEPT_SEYO, "gm");
export const NIDA_ENDING = new RegExp(`니다${END}`, "gm");

export const BRANDS: Brand[] = [
  {
    id: "danil",
    name: "단일홈솔루션",
    category: "종합 집수리",
    persuasion:
      "고객의 생활 불편에 먼저 공감하고, 내 집처럼 세심하게 챙겨드리는 따뜻함과 안심감으로 자연스럽게 문의를 끌어들이는 메인 브랜드",
    tone: "따뜻하고 부드러운 배려형 이야기체. 고객에게 조용히 말을 거는 듯한 온기를 유지. 문장 끝은 ~드렸어요/~했어요/~예요 중심의 부드러운 해요체. 느낌표는 글 전체에서 0~1개",
    rhythm: "차분하고 부드럽게 이어지는 이야기 호흡",
    vocabulary: ["내 집처럼", "불편하셨을", "마음 놓이시도록", "안심하고", "편안한 일상", "부담 없이", "함께 살펴본", "차분히"],
    avoid: [
      "딱딱한 보고서체(~하였습니다, ~처리함, ~실시함)",
      "과장·호객 표현(지금 당장, 무조건, 최저가)",
      "가벼운 유행어",
      "느낌표 남발",
    ],
    ctaGuide:
      "본문 끝의 따뜻한 안심 한마디 바로 뒤에 이어지는 부담 없는 1줄 초대 멘트. 예: 비슷한 불편으로 고민 중이실 때, 편하실 때 아래 안내글에서 사진 남기는 방법만 가볍게 확인해 보세요",
    items: HOME_REPAIR_ITEMS,
    styleRules: [
      {
        label: "딱딱한 보고서체(~하였습니다/~처리함)",
        pattern: /(하였습니다|처리하였습니다|진행하였습니다|완료하였습니다|처리함|실시함|완료함)/g,
      },
      { label: "과장·호객 표현(지금 당장/무조건)", pattern: /지금\s?당장|무조건/g, includeTitles: true },
      { label: "느낌표 남발", pattern: /[!！]/g, includeTitles: true, allow: 1 },
    ],
    mainEnding: "haeyo",
    regionScope: "gu-dong",
    locationGuide: "구·동 이름과 순화된 장소 표현을 함께 씁니다. 예: 기흥구 언남동 인근 아파트 세대",
    offScopeTerms: ["도어락"],
  },
  {
    id: "chaeum",
    name: "채움홈픽스",
    category: "종합 집수리",
    persuasion: "문의 부담·비용 불안 해소. 솔직하고 명쾌한 Q&A 가이드, 실속 체크형",
    tone: "쉽고 명쾌한 문답 설명형. 문장 끝은 ~합니다/~됩니다/~확인해 보세요 중심",
    rhythm: "Q. / A. 형식을 적극 활용한 문답식 전개, 답부터 먼저 말하고 이유를 짧게 설명",
    vocabulary: ["교체 기준", "미리 체크", "비용 부담", "먼저 확인", "해당된다면", "헷갈리는 부분"],
    avoid: ["감성적인 생활 공감 스토리", "딱딱한 한자어 보고서체(~하였습니다)"],
    ctaGuide: "자주 묻는 질문 한 줄 뒤에 이어지는 명쾌한 1줄. 사진 한 장으로 가능 여부를 먼저 확인할 수 있다는 내용",
    items: HOME_REPAIR_ITEMS,
    styleRules: [
      {
        label: "감성 구어체(~드렸어요/~네요/~랍니다)",
        pattern: /(드렸어요|셨겠어요|하셨을|네요|랍니다)/g,
      },
      { label: "딱딱한 보고서체(~하였습니다)", pattern: /하였습니다/g },
    ],
    mainEnding: "nida",
    regionScope: "gu",
    locationGuide: "구 이름과 순화된 장소 표현만 씁니다. 동 이름은 쓰지 않습니다. 예: 기흥구 인근 세대",
    offScopeTerms: ["도어락"],
  },
  {
    id: "kevin",
    name: "케빈홈픽스",
    category: "종합 집수리",
    persuasion: "실력·깔끔한 마감 기대. 말이 길지 않고 핵심만 짚는 현장감",
    tone: "담백하고 실용적인 메모형. ~했어요와 ~입니다를 섞어 사용",
    rhythm: "짧은 2~3줄 단락 위주, 결과 중심",
    vocabulary: ["바로 잡아", "핵심은", "대충 덮지 않고", "실제로 보면"],
    avoid: ["장황한 서론", "감정적 공감 멘트"],
    ctaGuide: "2줄 현장 팁 요약 아래에 이어지는 간결한 1줄. 상태와 사이즈 확인에 참고하라는 내용",
    items: HOME_REPAIR_ITEMS,
    styleRules: [
      {
        label: "감정적 공감 멘트",
        pattern: /속상하셨|걱정\s?많으셨|힘드셨|답답하셨|얼마나\s?(?:불편|놀라|당황)|마음이\s?(?:아프|무거)/g,
      },
    ],
    regionScope: "none",
    locationGuide: "시·구·동을 포함한 지역명을 전혀 쓰지 않습니다. 욕실, 주방 같은 공간과 품목만 씁니다",
    offScopeTerms: ["도어락"],
  },
  {
    id: "doorlockhero",
    name: "도어락히어로",
    category: "디지털 도어락 전용",
    persuasion: "긴급 불안 해소·안전 확인. 헛걸음과 문 손상이 없다는 안정감",
    tone: "침착한 안내형. 문장 끝은 ~합니다/~하세요로 고정",
    rhythm: "단계별 체크리스트, 빠르게 읽히는 짧은 문장",
    vocabulary: ["당황", "오류 코드", "비파괴", "타공 호환", "작동 테스트"],
    avoid: ["종합 집수리 어휘", "여유로운 일상 잡담"],
    ctaGuide: "긴급할 때 찍어둘 사진 기준 2~3줄 아래에서 안내글로 연결하는 1줄",
    items: DOORLOCK_ITEMS,
    styleRules: [{ label: "구어체 어미(~해요)", pattern: HAEYO_ENDING }],
    regionScope: "gu-dong",
    locationGuide: "구·동 이름만 간결하게 씁니다. 건물이나 단지를 가리키는 표현은 붙이지 않습니다",
    offScopeTerms: ["집수리", "타일", "인덕션", "가스레인지", "하이라이트", "후드", "세면대", "양변기", "수전", "욕실"],
  },
];

export function getBrand(id: unknown): Brand | undefined {
  return BRANDS.find((b) => b.id === id);
}

/** WRITER_PASSWORDS의 역할명을 업체로 연결한다. 업체 id와 업체명을 모두 허용한다. */
export function getBrandByRole(role: string): Brand | undefined {
  return BRANDS.find((b) => b.id === role || b.name === role);
}

/** 주제에서 가장 먼저 언급된 취급 품목을 고른다. 없으면 undefined */
export function guessItem(brand: Brand, topic: string): ServiceItem | undefined {
  return brand.items
    .map((item) => ({ item, at: topic.search(item.hint) }))
    .filter((c) => c.at >= 0)
    .sort((a, b) => a.at - b.at)[0]?.item;
}

/** 더 이상 쓰지 않는 업체명. 메모에 남아 있어도 글과 썸네일에 나오면 안 된다. */
export const LEGACY_COMPANY_NAMES = [
  "손끝홈케어",
  "섭군의집수리",
  "후니홈컴퍼니",
  "지유홈케어",
  "만년집수리",
  "라니홈픽스",
  "열쇠히어로119",
];

export const FORBIDDEN_WORDS = [
  "안녕하세요",
  "오늘 소개해 드릴",
  "무엇보다",
  "꼼꼼하게",
  "결론적으로",
  "다양한",
  "전문가",
  "당일 최저가",
  "최저가",
  "무조건 해결",
  "지금 전화하세요",
  "지금 바로 전화",
  "압도적인",
  "완벽한",
  "완벽하게",
  "극대화",
];

/** 전 업체 공통 제외 품목. 부정문이라도 언급 자체를 막는다. */
export const EXCLUDED_ITEMS: { label: string; pattern: RegExp; hint: string }[] = [
  {
    label: "열쇠 복사(키 제작)",
    pattern: /열쇠\s*(?:를\s*)?(?:복사|제작|복제)|(?<![가-힣])키\s*(?:를\s*)?(?:복사|제작|복제)/g,
    hint: "해당 문장을 삭제",
  },
  {
    label: "차키",
    pattern: /(?<![가-힣\d])차\s?키(?!패드)|자동차\s*(?:키|열쇠)|차량\s*(?:키|열쇠)/g,
    hint: "해당 문장을 삭제",
  },
  {
    label: "가스레인지 수리",
    pattern: /가스\s*레인지[^.!?\n]{0,8}수리/g,
    hint: "'교체'만 언급하도록 수정",
  },
  { label: "철거", pattern: /철거/g, hint: "'기존 제품 분리'처럼 교체 과정의 표현으로 수정" },
];

export const TARGET_REGIONS = [
  { city: "용인", districts: ["수지구", "기흥구", "처인구"] },
  { city: "수원", districts: ["팔달구", "영통구", "장안구", "권선구"] },
  { city: "성남", districts: ["분당구", "수정구", "중원구"] },
];

export const SLOTS = {
  A: {
    A1: { label: "고장 증상 장면", guide: "도착 직후 눈으로 본 고장 증상을 한 장면으로 묘사하며 시작" },
    A2: { label: "고객 질문", guide: "증상과 관련된 고객 질문 한 줄을 큰따옴표로 적으며 시작" },
    A3: { label: "방치 시 불편", guide: "그대로 두면 흔히 겪는 불편을 한 줄로 적으며 시작" },
  },
  B: {
    B1: { label: "3단 소제목", guide: "소제목 3개로 전개: 원인 진단 → 교체 기준 → 마감 확인" },
    B2: { label: "작업 중 Q&A", guide: "작업 중 나온 Q&A 2개(Q. / A. 형식)와 사진 설명으로 전개" },
    B3: { label: "시간 순 메모", guide: "시간 순서대로 짧은 현장 메모처럼 전개" },
  },
  C: {
    C1: { label: "체크리스트", guide: "체크리스트 2줄로 마무리", cta: "안내글 링크로 유도" },
    C2: { label: "교체 불필요 기준", guide: "교체하지 않아도 되는 기준 1줄로 마무리", cta: "사진 확인 링크로 유도" },
    C3: { label: "관리 팁", guide: "관리 팁 1줄로 마무리", cta: "참고 안내글 링크로 유도" },
  },
} as const;

export type SlotA = keyof typeof SLOTS.A;
export type SlotB = keyof typeof SLOTS.B;
export type SlotC = keyof typeof SLOTS.C;
export type SlotCombo = { a: SlotA; b: SlotB; c: SlotC };

export const FACT_FIELDS = [
  { key: "housing", label: "세부 지역/주거 형태", placeholder: "예: 풍덕천동 20년 차 아파트 24평" },
  { key: "symptom", label: "고장 증상", placeholder: "예: 후드를 켜도 연기가 안 빠지고 소음이 큼" },
  { key: "cause", label: "현장 원인", placeholder: "예: 모터 노후, 배기 덕트 연결부 벌어짐" },
  { key: "model", label: "교체 모델·규격/수치", placeholder: "예: 600mm 슬라이드형, 덕트 지름 125mm" },
  { key: "difficulty", label: "까다로웠던 점", placeholder: "예: 상부장 높이가 달라 고정 위치 재조정" },
  { key: "aftercare", label: "사후 안내", placeholder: "예: 필터는 한 달에 한 번 세척" },
] as const;

export type FactKey = (typeof FACT_FIELDS)[number]["key"];
export type Facts = Record<FactKey, string>;

export const LIMITS = {
  bodyMin: 1200,
  bodyMax: 1600,
  bodyHardMax: 1800,
  photoMin: 8,
  photoMax: 15,
  photoDefault: 10,
  infoPhotoMin: 3,
  infoPhotoMax: 8,
  keywordBodyMin: 3,
  keywordBodyMax: 5,
  hashtagMin: 5,
  hashtagMax: 8,
  titleCount: 3,
};

/** 현장 글 입력 */
export type FieldInput = {
  mode: "field";
  brandId: BrandId;
  /** 붙여넣은 메모. 세부 항목만 입력했으면 빈 문자열 */
  memo: string;
  /** 메모에서 품목·키워드·지역을 찾지 못하면 빈 문자열 */
  itemId: string;
  /** 메모에 적힌 완성형 제목. 없으면 빈 문자열 */
  title: string;
  keyword: string;
  /** 업체 노출 범위에 맞춘 지역 */
  region: string;
  /** "인근 세대" 같은 순화된 장소 표현 */
  place: string;
  facts: Facts;
  photoCount: number;
  slots: SlotCombo;
  warmup: boolean;
};

/** 정보성 글 입력. brandId와 topic 말고는 비어 있을 수 있다. */
export type InfoInput = {
  mode: "info";
  brandId: BrandId;
  topic: string;
  /** 빈 문자열이면 주제에서 추정한다. */
  itemId: string;
  keyword: string;
  region: string;
  tip: string;
  warmup: boolean;
};

export type GenerateInput = FieldInput | InfoInput;

export type Draft = {
  titles: string[];
  body: string;
  ctaLine: string;
  hashtags: string[];
};
