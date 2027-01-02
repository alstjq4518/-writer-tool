import type { ServiceArea } from "./serviceAreas";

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
  /** 글 전체에서 허용하는 개수 (기본 0) */
  allow?: number;
  /** 고치는 방법. 없으면 업체 문체에 맞추라고만 안내한다. */
  fix?: string;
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
  /** 현장 글의 링크 유도 지침이 정보성 글과 다를 때만 적는다. */
  fieldCtaGuide?: string;
  items: ServiceItem[];
  styleRules: StyleRule[];
  /** 업체 말투에 맞게 어미를 섞는 방법. 같은 어미가 이어지지 않게 한다. */
  endingGuide: string;
  /** 같은 메모로 써도 업체마다 글이 갈리도록, 현장 글에서 무게를 두는 관점 */
  fieldFocus: string;
  /** 이 업체가 취급하지 않는 분야의 단어 */
  offScopeTerms: string[];
  /** 글에 쓰면 안 되는, 취급하지 않는 작업 */
  bannedWork: { list: string; pattern: RegExp };
  /** 업체마다 문장 구조가 겹치지 않도록 나눈 도입·방문 안내·마무리 틀 */
  introGuide: string;
  areaGuide: string;
  /** 제목에 지역명이 없을 때 쓰는 용인·수원·성남 방문 안내 */
  wideAreaGuide: string;
  /** 위 안내에 덧붙이는 상담 진행 방식. 워밍업 모드에서는 쓰지 않는다. */
  wideConsultGuide: string;
  closingGuide: string;
  /** 글마다 바꿔 쓰는 끝인사. 어떤 작업 글에도 어울리게 쓰고, "업체명+였습니다" 같은 고정 맺음말이 되지 않게 업체명은 넣지 않고, 문장은 줄바꿈으로 나눈다. */
  farewells: [string, string, string, string, string];
  /** 마무리에 쓰는 취급 범위와, 글마다 번갈아 참고하는 예시 */
  scope: string;
  scopeExamples: [string, string, string];
};

const HOME_REPAIR_ITEMS: ServiceItem[] = [
  { id: "tile", label: "타일 교체", keywords: ["타일 교체", "욕실 타일 교체", "주방 타일 교체"], hint: /타일|줄눈|백시멘트/ },
  {
    id: "cooktop",
    label: "가스레인지·인덕션·하이라이트 교체",
    keywords: ["가스레인지 교체", "인덕션 교체", "하이라이트 교체"], hint: /가스\s?레인지|인덕션|하이라이트|쿡탑/,
  },
  { id: "hood", label: "주방 후드 교체", keywords: ["주방 후드 교체"], hint: /후드/ },
  {
    id: "bath",
    label: "욕실 도기 교체",
    keywords: ["세면대 교체", "양변기 교체", "욕실 수전 교체", "샤워기 교체"], hint: /세면대|변기|수전|수도꼭지|샤워기|욕조|도기/,
  },
];

/** 방문 안내의 기본 지역 문구. 모든 업체가 같다. */
export const VISIT_REGION = "용인·수원·성남 지역";

const HOME_SCOPE = "타일, 가스레인지·인덕션·하이라이트, 주방 후드, 욕실 도기 교체";
/** 취급하지 않는 분야. 조명은 "조명을 비춰 보니"처럼 쓸 수 있어 작업을 뜻하는 말만 넣는다. */
const HOME_OFF_SCOPE = ["도어락", "대리석 복원", "벽지", "도배", "몰딩", "문짝", "조명 교체", "조명교체", "LED 조명", "LED조명", "전등 교체"];

const DOORLOCK_SCOPE =
  "현관문, 목문, 미닫이문, 유리문 등 문 종류에 맞춘 디지털 도어락 신규 설치, 교체, 고장 점검, 잠김 개문 등 전자도어락 작업 전반";

const HOME_BANNED_WORK = {
  list: "전체 철거 전문, 가스레인지 수리, 대리석 복원, 벽지·도배, 몰딩, 문짝 수리, 열쇠 복사, 차키 제작, 도어락",
  pattern:
    /전체\s*(?:철거|분리)\s*(?:전문|공사|작업)|대리석\s*(?:복원|연마|광택)|(?:벽지|도배|몰딩|문짝)\s*(?:시공|교체|수리|보수|복원|작업)/g,
};

const DOORLOCK_BANNED_WORK = {
  list: "열쇠 복사, 차키 제작, 타일, 주방, 욕실 등 도어락이 아닌 모든 작업",
  pattern:
    /(?:타일|주방|욕실|후드|인덕션|가스레인지|하이라이트|세면대|양변기|수전|조명)\s*(?:시공|교체|수리|설치|보수|작업)/g,
};

const DOORLOCK_ITEMS: ServiceItem[] = [
  { id: "doorlock-install", label: "디지털 도어락 설치", keywords: ["도어락 설치", "디지털 도어락 설치"], hint: /설치|교체|타공|호환/ },
  { id: "doorlock-repair", label: "디지털 도어락 수리", keywords: ["도어락 수리", "디지털 도어락 수리"], hint: /수리|고장|오류|에러|배터리|건전지|방전|먹통|경고음|안\s?잠/ },
  { id: "doorlock-open", label: "디지털 도어락 개문", keywords: ["도어락 개문", "디지털 도어락 개문"], hint: /개문|잠겨|갇|안\s?열|못\s?열/ },
];

/** 뜻은 통하지만 사람이 잘 쓰지 않는 번역투·우회 표현. 프롬프트의 금지 목록과 검수에 함께 쓴다. */
export const STIFF_PHRASES: { example: string; pattern: RegExp; fix: string }[] = [
  { example: "생활 집수리 공간", pattern: /생활\s*집수리/g, fix: "'주방 타일 교체'처럼 실제 작업 이름으로 바꾸기" },
  { example: "염려스러우셨을 환경", pattern: /염려스[러런]/g, fix: "'걱정되셨을 상황'처럼 쉬운 말로 바꾸거나 빼기" },
  { example: "가닥을 잡았어요", pattern: /가닥을?\s*잡/g, fix: "'정했습니다', '하기로 했습니다'로 바꾸기" },
  { example: "안착시켰어요", pattern: /안착(?=시|하|했|되|됐|된)/g, fix: "'붙였습니다', '고정했습니다'로 바꾸기" },
  { example: "거듭 주의해 주셔야", pattern: /거듭\s*(?:주의|당부|부탁|강조)/g, fix: "'거듭'을 빼고 주의할 점만 한 번 적기" },
  { example: "정돈해 드렸어요", pattern: /정돈해\s*(?:드|두|놓|주)/g, fix: "'정리했습니다', '치웠습니다'로 바꾸기" },
  { example: "보금자리가 되도록", pattern: /보금자리/g, fix: "그 표현을 빼고 작업 결과로 끝내기" },
  { example: "발걸음을 옮겼어요", pattern: /발걸음/g, fix: "'방문했습니다', '다녀왔습니다'로 바꾸기" },
  { example: "보살펴드리고 있어요", pattern: /보살[펴피핍]/g, fix: "'교체하고 있습니다', '방문합니다'처럼 하는 일로 바꾸기" },
  { example: "파손 최소화 분리", pattern: /(?:파손|손상|오염|먼지|소음)\s*최소화/g, fix: "'옆 타일이 깨지지 않게 떼어 냈습니다'처럼 풀어 쓰기" },
  { example: "자재 적치", pattern: /적치/g, fix: "'물건을 올려 두다', '쌓아 두다'로 바꾸기" },
  { example: "보통 확인해 두시면 좋은 기준은", pattern: /확인해\s*두시면\s*좋은\s*기준/g, fix: "그 말머리를 빼고 기준을 바로 말하기" },
  {
    example: "부분만 갈아도 옆 타일이 곧 같이 들뜨지 않을까요?",
    pattern: /부분만[^.?\n]{0,30}들뜨지\s*않을까/g,
    fix: "이번 메모의 규격·상태에서 나온 다른 질문으로 바꾸기",
  },
];

export const BRANDS: Brand[] = [
  {
    id: "danil",
    name: "단일홈솔루션",
    category: "집수리 교체",
    persuasion:
      "고객이 겪은 불편을 먼저 짚고, 어떻게 판단하고 고쳤는지 차분히 설명해 믿고 문의하게 하는 메인 브랜드",
    tone: "부드럽고 차분한 현장 상담 톤. 현장에서 고객에게 직접 설명하듯 쉬운 말로 씀. 느낌표는 글 전체에서 0~1개",
    rhythm: "차분하고 부드럽게 이어지는 이야기 호흡",
    vocabulary: ["확인해 보니", "불편하셨을", "걱정되셨을", "이런 경우에는", "부담 없이", "편하게"],
    avoid: [
      "딱딱한 보고서체(~하였습니다, ~처리함, ~실시함)",
      "과장·호객 표현(지금 당장, 무조건, 최저가)",
      "가벼운 유행어",
      "느낌표 남발",
    ],
    ctaGuide:
      "본문 끝의 따뜻한 안심 한마디 바로 뒤에 이어지는 부담 없는 1줄 초대 멘트. 예: 비슷한 불편으로 고민 중이시라면 아래 안내글에서 사진 남기는 방법만 가볍게 확인해 보세요",
    items: HOME_REPAIR_ITEMS,
    styleRules: [
      {
        label: "딱딱한 보고서체(~하였습니다/~처리함)",
        pattern: /(하였습니다|처리하였습니다|진행하였습니다|완료하였습니다|처리함|실시함|완료함)/g,
      },
      { label: "과장·호객 표현(지금 당장/무조건)", pattern: /지금\s?당장|무조건/g },
      { label: "느낌표 남발", pattern: /[!！]/g, allow: 1 },
    ],
    endingGuide: "~했어요, ~해요와 ~했습니다, ~입니다를 고루 쓰고 ~거든요, ~죠, ~텐데요를 가끔 섞어 상담하듯 부드럽게 씁니다. 예: \"주방 바닥 타일이 들떠 있었어요. 밟으면 소리가 났거든요. 두 장만 바꾸면 되는 상태였습니다.\"",
    fieldFocus: "고객이 겪은 불편과, 어디까지 교체할지 판단한 과정을 중심에 둡니다",
    offScopeTerms: HOME_OFF_SCOPE,
    bannedWork: HOME_BANNED_WORK,
    introGuide: "메모에 적힌 불편을 한마디로 짚고, 업체명과 함께 무엇을 교체하러 갔는지 쉬운 말로 적습니다",
    areaGuide: "이야기하듯 부드럽게 이어지는 한 문장",
    wideAreaGuide: "이야기하듯 이어지는 한 문장. 예: 용인·수원·성남 지역이라면 편한 날로 일정을 맞춰 단일홈솔루션이 방문합니다",
    wideConsultGuide: "사진으로 상태를 먼저 보고 상담해 드립니다",
    closingGuide: "작업 뒤 달라진 점을 담백한 한마디로 닫습니다",
    farewells: [
      "오늘 현장 이야기는 여기까지입니다.\n끝까지 읽어 주셔서 감사합니다.",
      "비슷한 고민을 하고 계셨다면 참고가 되었으면 합니다.",
      "오늘도 편안한 하루 보내세요.\n읽어 주셔서 고맙습니다.",
      "궁금했던 부분이 조금은 풀리셨으면 좋겠습니다.",
      "긴 이야기 함께 읽어 주셔서 감사합니다.\n좋은 하루 보내세요.",
    ],
    scope: HOME_SCOPE,
    scopeExamples: [
      "타일과 가스레인지·인덕션·하이라이트, 주방 후드, 욕실 도기 교체를 맡고 있습니다",
      "타일 교체와 함께 가스레인지나 인덕션, 주방 후드, 욕실 도기 교체도 진행해요",
      "주방 후드나 인덕션, 욕실 도기, 타일처럼 오래돼 바꿀 때가 된 곳을 교체해 드립니다",
    ],
  },
  {
    id: "chaeum",
    name: "채움홈픽스",
    category: "집수리 교체",
    persuasion: "문의 부담·비용 불안 해소. 솔직하고 명쾌한 Q&A 가이드, 실속 체크형",
    tone: "쉽고 명쾌한 문답 설명형",
    rhythm: "Q. / A. 형식을 적극 활용한 문답식 전개, 답부터 먼저 말하고 이유를 짧게 설명",
    vocabulary: ["교체 기준", "미리 체크", "비용 부담", "먼저 확인", "해당된다면", "헷갈리는 부분"],
    avoid: ["감성적인 생활 공감 스토리", "딱딱한 한자어 보고서체(~하였습니다)"],
    ctaGuide: "자주 묻는 질문 한 줄 뒤에 이어지는 명쾌한 1줄. 사진 한 장으로 가능 여부를 먼저 확인할 수 있다는 내용",
    fieldCtaGuide:
      "교체할 수량과 규격을 알면 가능 여부를 먼저 확인할 수 있다는 명쾌한 1줄. 타일 글은 '부분 교체'할 장수와 타일 한 장 크기를, 다른 품목 글은 교체할 개수와 제품 규격을 사진과 함께 언급. 예: 부분 교체할 타일 장수와 규격을 사진과 함께 남기는 방법은 아래 안내글에 정리해 두었습니다. 예문은 그대로 옮기지 않고 이번 작업에 맞게 새로 씀",
    items: HOME_REPAIR_ITEMS,
    styleRules: [
      {
        label: "감성 구어체(~드렸어요/~네요/~랍니다)",
        pattern: /(드렸어요|셨겠어요|하셨을|네요|랍니다)/g,
      },
      { label: "딱딱한 보고서체(~하였습니다)", pattern: /하였습니다/g },
    ],
    endingGuide: "답은 ~합니다, ~됩니다로 짧게 끊고, 한 일을 적을 때는 ~했어요와 ~했습니다를 섞습니다. 이유는 ~거든요, ~죠, ~입니다로 풉니다. 독자에게 확인을 권하는 ~확인해 보세요는 도입과 마무리에서만 씁니다. 예: \"부분 교체도 됩니다. 옆 타일이 단단하면 그대로 둬도 되거든요. 먼저 두드려 보세요.\"",
    fieldFocus: "규격·치수·수량·단차를 확인하는 관점이 1~2문단 이상 뚜렷하게 드러나야 합니다. 메모에 적힌 숫자(타일 크기, 장수, 폭, 간격)를 먼저 꺼내 왜 그 치수를 봐야 하는지 풀고, 새 자재와 기존 자리가 맞는지, 옆면과 높이가 맞는지 확인한 내용을 씁니다. 메모에 숫자가 없으면 지어내지 말고 교체 전에 무엇을 재야 하는지 일반 기준으로 적습니다",
    offScopeTerms: HOME_OFF_SCOPE,
    bannedWork: HOME_BANNED_WORK,
    introGuide: "궁금한 점에 바로 답하는 말투로 업체명과 이번 작업을 밝힙니다",
    areaGuide: "질문 없이 답만 하듯 짧게 끊는 한 문장",
    wideAreaGuide: "질문 없이 답만 하듯 짧게 끊는 한 문장. 예: 채움홈픽스는 용인·수원·성남 지역 현장을 일정에 맞춰 방문합니다",
    wideConsultGuide: "사진으로 교체 가능 여부를 먼저 확인한 뒤 상담합니다",
    closingGuide: "교체 수량과 규격처럼 독자가 먼저 확인할 점 하나를 짚고 닫습니다",
    farewells: [
      "고르기 전에 치수부터 재 보시면 한결 수월합니다.\n감사합니다.",
      "비슷한 고민에 참고가 되면 좋겠습니다.",
      "끝까지 읽어 주셔서 감사합니다.\n편한 하루 보내세요.",
      "궁금했던 점이 조금은 풀리셨길 바랍니다.",
      "필요하실 때 다시 떠오르는 기록이면 좋겠습니다.",
    ],
    scope: HOME_SCOPE,
    scopeExamples: [
      "교체하는 품목은 타일, 가스레인지·인덕션·하이라이트, 주방 후드, 욕실 도기로 나뉩니다",
      "타일과 욕실 도기, 주방 후드, 인덕션 교체를 함께 봅니다",
      "주방 후드와 가스레인지·인덕션, 욕실 도기, 타일은 한 번에 확인할 수 있습니다",
    ],
  },
  {
    id: "kevin",
    name: "케빈홈픽스",
    category: "집수리 교체",
    persuasion: "실력·깔끔한 마감 기대. 말이 길지 않고 핵심만 짚는 현장감",
    tone: "담백하고 실용적인 현장 기록형. 짧게 쓰되 문장은 서술어로 맺음",
    rhythm: "짧은 2~3줄 단락 위주, 결과 중심",
    vocabulary: ["바로 잡아", "핵심은", "실제로 보면"],
    avoid: ["장황한 서론", "감정적 공감 멘트", "수동형 안내(도움을 받으실 수 있습니다, 안내받으실 수 있습니다)"],
    ctaGuide: "사진과 사이즈 남기는 방법을 안내글에 적어 두었다는 간결한 1줄. 예: 사진 찍을 곳과 사이즈 재는 방법은 아래 안내글에 적어 두었습니다. '확인에 도움이 됩니다'라고 쓰지 않음",
    items: HOME_REPAIR_ITEMS,
    styleRules: [
      {
        label: "감정적 공감 멘트",
        pattern: /속상하셨|걱정\s?많으셨|힘드셨|답답하셨|얼마나\s?(?:불편|놀라|당황)|마음이\s?(?:아프|무거)/g,
      },
      {
        label: "수동형 안내(~받으실 수 있습니다)",
        pattern: /[가-힣]+\s*(?:받으실|받을|받아\s*보실)\s*수\s*있[가-힣]*/g,
        fix: "'방문합니다', '시공합니다', '확인합니다'처럼 업체가 하는 일을 담백한 능동형으로 쓰기",
      },
      {
        label: "어색한 안내(일정을 조율하여/~을 시작으로/확인에 도움이 됩니다)",
        pattern: /일정을?\s*조율(?:하여|해서?)|[을를]\s*시작으로|도움이\s*(?:됩니다|돼요|될\s*(?:겁니다|것입니다))/g,
        fix: "'일정에 맞춰 방문합니다', '안내글에 적어 두었습니다'처럼 짧고 담백하게 쓰기",
      },
    ],
    endingGuide: "~했습니다, ~입니다를 바탕으로 두세 문장마다 ~했어요, ~해요를 한 번 끼웁니다. ~죠는 이유를 설명할 때만 한두 번 쓰고, \"작업을 이어갔죠\"처럼 한 일을 적는 문장에는 쓰지 않습니다. 예: \"원인은 배기관이었습니다. 중간이 꺾여 있었어요. 새로 이었습니다.\"",
    fieldFocus: "시공 순서와 마감 상태를 중심에 둡니다. 모서리, 연결부, 마감선처럼 눈으로 확인할 수 있는 지점을 짧게 짚습니다",
    offScopeTerms: HOME_OFF_SCOPE,
    bannedWork: HOME_BANNED_WORK,
    introGuide: "업체명과 이번 작업을 한 문장으로 짧게 밝히고 바로 본론으로 들어갑니다",
    areaGuide: "군더더기 없는 짧은 한 문장",
    wideAreaGuide: "군더더기 없는 짧은 한 문장. 예: 케빈홈픽스는 일정에 맞춰 용인·수원·성남 지역으로 출장합니다",
    wideConsultGuide: "사진 확인 후 상담, 그다음 방문 순서입니다",
    closingGuide: "작업 결과나 핵심 한 줄로 짧게 닫습니다. '도움을 받으실 수 있습니다' 같은 수동형이 아니라 '방문합니다', '시공합니다'처럼 업체가 하는 일로 씁니다",
    farewells: [
      "이번 현장 기록은 여기서 마칩니다.",
      "다음 현장 기록으로 다시 찾아뵙겠습니다.",
      "긴 기록 끝까지 읽어 주셔서 감사합니다.",
      "현장에서 확인한 내용만 적었습니다.\n감사합니다.",
      "오늘 작업 기록은 여기까지 남깁니다.",
    ],
    scope: HOME_SCOPE,
    scopeExamples: [
      "타일, 가스레인지·인덕션·하이라이트, 주방 후드, 욕실 도기를 교체합니다",
      "타일과 주방 후드, 인덕션, 욕실 도기 교체 현장을 직접 다닙니다",
      "주방 후드와 인덕션, 욕실 도기, 타일 교체 작업을 합니다",
    ],
  },
  {
    id: "doorlockhero",
    name: "도어락히어로",
    category: "디지털 도어락 전용",
    persuasion: "긴급 불안 해소·안전 확인. 헛걸음을 줄이는 안정감",
    tone: "침착한 안내형",
    rhythm: "단계별 체크리스트, 빠르게 읽히는 짧은 문장",
    vocabulary: ["당황", "오류 코드", "타공 호환", "작동 테스트"],
    avoid: ["집수리 어휘", "여유로운 일상 잡담"],
    ctaGuide: "긴급할 때 찍어둘 사진 기준 2~3줄 아래에서 안내글로 연결하는 1줄",
    items: DOORLOCK_ITEMS,
    styleRules: [],
    endingGuide: "~합니다, ~입니다, ~하세요를 번갈아 쓰되 두세 문장마다 ~했어요, ~해요를 끼우고, 까닭을 설명할 때만 ~거든요, ~죠를 섞습니다. 예: \"걸쇠 위치가 어긋나 있었습니다. 이러면 문이 뻑뻑하게 잠기죠. 문틀부터 확인해 보세요.\"",
    fieldFocus: "문 종류, 타공 호환, 걸쇠 물림, 작동 확인을 중심에 둡니다",
    offScopeTerms: ["집수리", "타일", "인덕션", "가스레인지", "하이라이트", "후드", "세면대", "양변기", "수전", "욕실"],
    bannedWork: DOORLOCK_BANNED_WORK,
    introGuide: "도어락만 다루는 업체라는 점을 업체명과 함께 침착하게 안내합니다",
    areaGuide: "침착하게 알리는 한 문장",
    wideAreaGuide: "상황을 가정한 한 문장. 예: 용인·수원·성남 지역에서 도어락 문제가 생기면 도어락히어로가 거리와 시간을 조율해 방문합니다",
    wideConsultGuide: "문 상태를 사진으로 확인한 뒤 상담하고 방문 시간을 안내합니다",
    closingGuide: "독자가 지금 할 일 하나를 안내하며 닫습니다",
    farewells: [
      "도어락을 살피실 때 참고하시기 바랍니다.",
      "문 앞에서 당황할 일이 줄어들길 바랍니다.",
      "오늘도 안전한 하루 보내시기 바랍니다.",
      "드나드는 문이 늘 편안하길 바랍니다.",
      "끝까지 읽어 주셔서 감사합니다.\n안전한 하루 보내세요.",
    ],
    scope: DOORLOCK_SCOPE,
    scopeExamples: [
      "현관문과 목문, 미닫이문, 유리문까지 문 종류에 맞춰 디지털 도어락 신규 설치와 교체, 고장 점검, 잠김 개문을 맡고 있습니다",
      "디지털 도어락은 문 종류마다 맞는 방식이 다르므로 현관문, 목문, 유리문을 확인한 뒤 신규 설치, 교체, 고장 점검, 개문까지 진행합니다",
      "신규 설치와 교체, 고장 점검, 잠김 개문까지 현관문·목문·미닫이문·유리문에 맞춘 전자도어락 작업 전반을 다룹니다",
    ],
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
  "열쇠히어로",
  "도어락119",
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
    pattern: /가스\s*레인지[^.!?\n]{0,8}(?<!집)수리/g,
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
    A1: { label: "현장 방문 요약", guide: "어디에서 어떤 작업을 했는지 요약하는 문장으로 시작하고, 증상과 업체 소개는 그 뒤에 적음" },
    A2: { label: "증상·고민 질문", guide: "메모의 증상에서 나온 독자의 고민을 질문 한 줄로 던지며 시작하고, 업체 소개는 답을 한 뒤에 적음. '불편하시죠?' 같은 상투적인 질문은 쓰지 않음" },
    A3: { label: "시공 판단 기준", guide: "이번 작업 범위를 정한 판단 기준 한 줄로 시작하고, 현장 위치와 업체 소개는 그 뒤에 적음" },
  },
  B: {
    B1: { label: "단계별 설명", guide: "소제목 구간마다 판단 기준을 먼저 적고 그다음 작업을 설명하는 방식으로 전개" },
    B2: { label: "작업 중 Q&A", guide: "작업 중 나올 만한 Q&A 2개(Q. / A. 형식)와 사진 설명으로 전개. 질문은 정해진 문구 없이 이번 메모의 규격·상태·작업 범위에서 새로 만듦" },
    B3: { label: "시간 순 메모", guide: "시간 순서대로 짧고 담백한 문장으로 전개" },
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

/** 같은 메모라도 글마다 다르게 풀어 쓰도록 정하는 강조 관점. 화면에는 D1~D4로 표시한다. */
export type FocusAngle = { label: string; guide: string };

const HOME_ANGLES: FocusAngle[] = [
  {
    label: "생활 불편·안전 해소",
    guide: "메모의 증상이 생활에서 어떤 불편이나 위험으로 이어지는지에 무게를 둡니다. 문장은 '불편 → 한 작업' 순서로 잇습니다",
  },
  {
    label: "부분·전체 교체 판단 기준",
    guide: "어디까지 손보고 어디를 그대로 둘지 가르는 기준에 무게를 둡니다. 문장은 '기준 → 그에 따른 작업' 순서로 잇습니다",
  },
  {
    label: "기초 정리·마감 디테일",
    guide: "메모에 적힌 바탕 정리와 마감 작업에 무게를 둡니다. 문장은 '한 작업 → 그 작업이 필요한 까닭' 순서로 잇습니다",
  },
  {
    label: "시공 후 관리·주의사항",
    guide: "작업을 마친 뒤 살펴볼 점과 주의할 점에 무게를 둡니다. 주의할 점은 사진마다 되풀이하지 않고 마감 단계 한 곳에 모읍니다",
  },
];

const DOORLOCK_ANGLES: FocusAngle[] = [
  {
    label: "보안·출입 안정성",
    guide: "문이 제대로 잠기고 드나들기 편한지에 무게를 둡니다. 문장은 '출입 상황 → 한 작업' 순서로 잇습니다",
  },
  {
    label: "문 구조 맞춤·호환성",
    guide: "메모에 적힌 문 종류와 구조에 맞는 방식을 고르는 기준에 무게를 둡니다. 문장은 '문 조건 → 그에 맞춘 작업' 순서로 잇습니다",
  },
  {
    label: "작동 정밀도·개폐 테스트",
    guide: "메모에 적힌 작동과 개폐 확인에 무게를 둡니다. 문장은 '한 작업 → 확인한 상태' 순서로 잇습니다",
  },
  {
    label: "사용법·배터리 관리",
    guide: "쓰면서 알아 둘 점과 배터리 관리에 무게를 둡니다. 알아 둘 점은 사진마다 되풀이하지 않고 마감 단계 한 곳에 모읍니다",
  },
];

export const focusAngles = (brandId: BrandId) => (brandId === "doorlockhero" ? DOORLOCK_ANGLES : HOME_ANGLES);

/** 글마다 바꾸는 표현 묶음의 번호. 생성할 때 정해져 검수까지 그대로 쓰인다. */
export type Style = {
  heading: number;
  /** 취급 범위 문장의 예시 */
  scope: number;
  area: number;
  farewell: number;
  /** 강조 관점 (focusAngles의 번호) */
  angle: number;
};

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

/**
 * 본문 글자 수 기준. min 미만이나 hardMax 초과면 WARNING을 띄운다.
 * 현장 글은 공백을 포함해서, 정보성 글은 공백을 빼고 센다.
 */
export const BODY_RANGE = {
  field: { min: 1350, max: 1750, hardMax: 1750 },
  info: { min: 1200, max: 1600, hardMax: 1800 },
};

export const LIMITS = {
  photoMin: 4,
  photoMax: 15,
  photoDefault: 10,
  hashtagMin: 5,
  hashtagMax: 8,
  /** 제목에 지역명이 없는 글의 지역 태그 수 */
  wideRegionTagMax: 2,
  brandNameMin: 2,
  brandNameMax: 4,
};

/** 현장 글 입력 */
export type FieldInput = {
  mode: "field";
  brandId: BrandId;
  /** 붙여넣은 메모. 세부 항목만 입력했으면 빈 문자열 */
  memo: string;
  /** 메모에서 품목·키워드·지역을 찾지 못하면 빈 문자열 */
  itemId: string;
  /** 메모에 적힌 제목 원문. 없으면 빈 문자열 */
  title: string;
  keyword: string;
  region: string;
  /** 메모에 적힌 작업 위치 원문. 본문에 그대로 한 번 이상 들어가야 한다. */
  location: string;
  /** 마무리 방문 안내에 쓸 기준·주변 지역. 제목에 지역명이 없으면 null(용인·수원·성남 지역 안내) */
  area: ServiceArea | null;
  facts: Facts;
  photoCount: number;
  /** 시공 전·후 동영상 자리를 본문에 넣을지 */
  videoSlots: boolean;
  slots: SlotCombo;
  style: Style;
  /** 글에 녹여 쓸 일반 실무 포인트의 id. 현장 상황 칩을 골랐거나 품목을 모르면 빈 문자열 */
  tipId: string;
  warmup: boolean;
};

/** 정보성 글의 유형·구조·마무리 조합. 생성할 때 정해져 검수까지 그대로 쓰인다. */
export type DynamicCombo = {
  typeCode: string;
  structureId: string;
  closingId: string;
  /** 화면 표시용. 예: A2-3-① */
  code: string;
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
  /** 설명 카드 수. 0이면 썸네일과 사진만 쓴다. */
  cardCount: 0 | 1 | 2;
  /** 이번 현장 고유 사실 1~2줄. 비어 있을 수 있다. */
  siteFact: string;
  /** 배포 전에 열어 둔 화면이 보낸 요청에는 없다. */
  combo: DynamicCombo | null;
  warmup: boolean;
};

export type GenerateInput = FieldInput | InfoInput;

export type Draft = {
  /** 입력한 제목 원문. AI가 만들거나 고치지 않는다. */
  title: string;
  body: string;
  ctaLine: string;
  /** 복사할 때 유도 멘트 뒤에 붙는 끝인사. AI가 아니라 프로그램이 넣고, 화면에서 고칠 수 있다. */
  farewell: string;
  hashtags: string[];
};
