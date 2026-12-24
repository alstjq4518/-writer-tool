import type { BrandId } from "./brands";

/**
 * 어느 현장에나 통하는 일반 실무 포인트. 특정 현장의 사실, 고객이 한 말, 이번 현장의 치수는 넣지 않는다.
 * 공간 이름을 쓰면 다른 공간의 글에 섞일 수 있으므로 문구에 넣지 않는다.
 */
export type ExtraTip = {
  id: string;
  /** 화면에 표시하는 짧은 이름 */
  label: string;
  /** 글에 그대로 옮기지 않는 참고용 내용. AI가 베껴 쓰지 않도록 완성된 문장이 아니라 토막말로 적는다. */
  text: string;
  /** 글에 이 포인트가 들어갔는지 보는 낱말 */
  mention: RegExp;
  /** 제목·메모에 이 말이 있을 때만 후보로 쓴다. */
  when?: RegExp;
};

type PoolId = "tile" | "cooktop" | "hood" | "bath" | "doorlock";
type Pool = { tips: ExtraTip[]; chips: string[] };

const POOLS: Record<PoolId, Pool> = {
  tile: {
    tips: [
      {
        id: "tile-tone",
        label: "타일 톤·줄눈 색 차이",
        text: "제품 단종 가능 / 생산 시기별 색 차이 / 새 타일 톤과 줄눈 색은 기존 타일 옆에 대어 보고 결정",
        mention: /단종|톤|색(?:상|감)?[이은을의]?\s*(?:차이|조금|다르|다를|비교)|줄눈\s*색/,
      },
      {
        id: "tile-tapping",
        label: "주변 타일 두드려 확인",
        text: "두드려서 판단 / 묵직하고 꽉 찬 소리 → 정상 접착 / 속이 빈 텅텅 소리 → 들뜸 / 들뜸이 좁으면 부분 교체, 넓으면 범위 확대",
        mention: /두드|타진|텅텅|꽉\s*찬|빈\s*소리|울리|울림/,
      },
      {
        id: "tile-curing",
        label: "양생 기간 주의점",
        text: "시공 직후 물기·충격·무거운 물건 피하기 / 필요한 시간은 자재마다 다름 → 안내받은 시간 기준",
        mention: /양생|굳(?:을|기|는|은)|무거운/,
      },
      {
        id: "tile-grout",
        label: "줄눈 탈락과 들뜸 구분",
        text: "줄눈만 빠지고 타일은 단단함 → 줄눈 재시공으로 충분할 수 있음 / 타일이 휘거나 움직임 → 타일 자체를 확인",
        mention: /줄눈만|줄눈이?\s*(?:떨어|빠)|탈락|휘(?:어|었|거나)|휨/,
      },
      {
        id: "tile-base",
        label: "바탕면 평활도",
        text: "바탕이 고르지 않음 → 접착제가 닿지 않는 빈 곳 발생 / 평평하게 정리 → 재들뜸을 줄이는 데 도움",
        mention: /바탕|평활|평평|고르(?:게|지)/,
      },
    ],
    chips: ["여분 타일 없음", "주변 타일 단단함", "비슷한 색 타일로 맞춤", "줄눈 색 맞춤", "밟으면 소리 났음", "양생 시간 안내함", "구축 아파트"],
  },
  cooktop: {
    tips: [
      {
        id: "cooktop-cutout",
        label: "빌트인 타공 치수",
        text: "겉 크기가 비슷한 빌트인도 타공은 제각각 / 비교할 것: 새 제품 도면 ↔ 지금 뚫린 가로·세로",
        mention: /타공|도면|가로/,
      },
      {
        id: "cooktop-counter",
        label: "상판 재질 확인",
        text: "인조대리석·스테인리스·기타 소재 / 소재에 따라 타공 확장 가능 여부가 갈림 / 제품 선택 전 확인",
        mention: /재질|소재|상판/,
      },
      {
        id: "cooktop-clearance",
        label: "상부장 간섭·환기",
        text: "상부장·옆 가구 간격 → 설명서 기준과 비교 / 열과 연기 → 후드로 빠지는 위치인지",
        mention: /상부장|간격|환기|연기/,
      },
      {
        id: "cooktop-power",
        label: "전원 규격 확인",
        text: "소비전력은 모델별로 다름 / 설치 전 확인: 콘센트, 차단기 용량 ↔ 설명서 전원 조건",
        mention: /소비\s*전력|차단기|콘센트|전원|용량/,
        when: /인덕션|하이라이트|전기/,
      },
      {
        id: "cooktop-gas",
        label: "가스 종류·연결 규격",
        text: "도시가스용·LPG용 구분 / 제품 선택 전 확인: 쓰는 가스 종류, 연결 규격",
        mention: /도시가스|LPG|가스\s*종류|연결\s*규격/i,
        when: /가스/,
      },
    ],
    chips: ["기존 타공에 맞음", "상판 타공 넓힘", "상부장 간섭 없음", "작동 확인함", "사용법 설명함", "기존 제품 오래됨", "구축 아파트"],
  },
  hood: {
    tips: [
      {
        id: "hood-width",
        label: "후드 폭 규격",
        text: "흔한 폭: 600mm, 900mm / 교체 전 잴 곳: 기존 제품 폭, 상부장 안쪽 폭",
        mention: /폭|600|900/,
      },
      {
        id: "hood-outlet",
        label: "배기구 위치",
        text: "배기구 방향 → 고를 제품과 배관 길이가 달라짐 / 제품보다 위치 확인이 먼저",
        mention: /배기구/,
      },
      {
        id: "hood-duct",
        label: "배기관 꺾임",
        text: "자바라 배기관 꺾임·눌림 → 새 제품도 배기 약함 / 짧고 완만한 연결이 유리",
        mention: /자바라|배기관|배관|꺾/,
      },
      {
        id: "hood-damper",
        label: "역류 방지 댐퍼",
        text: "꺼 둔 후드에서 냄새·찬 공기 유입 → 역류 방지 댐퍼 닫힘 상태 점검",
        mention: /댐퍼|역류/,
      },
      {
        id: "hood-check",
        label: "소음·흡입력 점검 순서",
        text: "소음 증가·흡입력 저하 / 점검 순서: 필터 기름때 → 배기관 → 그래도 같으면 교체 고려",
        mention: /흡입력|필터|기름때/,
      },
    ],
    chips: ["기존과 같은 폭", "배기관 새로 연결", "댐퍼 작동 확인", "흡입 상태 확인", "필터 청소법 안내", "기존 제품 오래됨", "구축 아파트"],
  },
  bath: {
    tips: [
      {
        id: "bath-drain",
        label: "배수구 중심 거리",
        text: "먼저 잴 치수 둘: 벽~배수구 중심, 옆 벽 간격 / 도기 제품마다 기준이 다름",
        mention: /배수구|중심|간격/,
        when: /변기|세면대|세면기|도기/,
      },
      {
        id: "bath-spacing",
        label: "수전 설치 간격",
        text: "벽붙이형·상판형에 따라 맞는 제품이 갈림 / 확인할 것: 급수 연결부 간격, 구멍 개수",
        mention: /간격|구멍|급수|벽붙이/,
        when: /수전|수도꼭지|샤워/,
      },
      {
        id: "bath-silicone",
        label: "기존 실리콘 정리",
        text: "덧바름 → 접착 불량·틈 발생 / 순서: 기존 실리콘 제거 → 물기 건조 → 새 마감",
        mention: /실리콘/,
      },
      {
        id: "bath-dry",
        label: "마감 후 건조 시간",
        text: "마감 직후 물 닿지 않게 / 마르는 시간은 자재·습도별로 다름 → 안내받은 시간 기준",
        mention: /마르|마를|말리|건조/,
      },
      {
        id: "bath-leak",
        label: "연결부 누수 확인",
        text: "사용 초기 며칠: 급수·배수 연결부 물방울 확인 / 마른 휴지를 대 보는 방법",
        mention: /연결부|물방울|휴지/,
      },
    ],
    chips: ["기존 실리콘 정리함", "누수 없음 확인", "배수 확인함", "건조 시간 안내함", "기존 위치 그대로 설치", "기존 제품 오래됨", "구축 아파트"],
  },
  doorlock: {
    tips: [
      {
        id: "doorlock-door",
        label: "문 종류·두께 확인",
        text: "방화문·목문·미닫이문·유리문 → 맞는 방식이 각각 다름 / 제품 선택 전 확인: 문 종류, 두께",
        mention: /두께|문\s*종류|방화문|미닫이/,
      },
      {
        id: "doorlock-strike",
        label: "걸쇠 유격 조정",
        text: "문틀 쪽 걸쇠(스트라이커)의 작은 어긋남 → 잠금이 뻑뻑함 / 유격 조정 → 여닫기 부드러움",
        mention: /걸쇠|스트라이커|유격/,
      },
      {
        id: "doorlock-password",
        label: "비밀번호 노출 방지",
        text: "번호판 누른 자국 → 가끔 닦기 / 허수 기능 있는 제품 → 앞뒤에 다른 숫자 섞기",
        mention: /비밀번호|허수|번호판|자국/,
      },
      {
        id: "doorlock-silent",
        label: "무음 설정",
        text: "밤 버튼 소리 부담 → 음량 조절·무음 설정 유무를 설명서에서 확인 / 방법은 모델별로 다름",
        mention: /무음|음량|버튼\s*소리/,
      },
      {
        id: "doorlock-battery",
        label: "건전지 교체 시기",
        text: "부족 알림음 → 새 알칼라인 건전지로 전부 교체 / 새것·쓰던 것 혼용 금지",
        mention: /건전지|배터리|알칼라인|알림음/,
      },
      {
        id: "doorlock-sag",
        label: "문이 뻑뻑할 때 확인 순서",
        text: "뻑뻑한 잠김 → 본체 고장 판단은 나중 / 먼저 볼 것: 문 처짐, 문틀 틈 변화",
        mention: /처[지졌짐]|뻑뻑|문틀/,
      },
    ],
    chips: ["기존 잠금장치 없음", "문틀 유격 조정", "무음 설정 안내", "사용법 설명", "새 건전지 사용", "비밀번호 설정 안내", "여러 번 여닫아 확인"],
  },
};

/** 도어락히어로는 항상 도어락 풀만 쓴다. 집수리 업체는 품목을 찾지 못하면 풀이 없다. */
function poolOf(brandId: BrandId, itemId: string): Pool | undefined {
  if (brandId === "doorlockhero") return POOLS.doorlock;
  return itemId !== "doorlock" && Object.hasOwn(POOLS, itemId) ? POOLS[itemId as PoolId] : undefined;
}

/** 이 글에 쓸 수 있는 포인트. 제품 종류가 갈리는 포인트는 제목·메모에 그 제품이 있을 때만 넣는다. */
export const tipsFor = (brandId: BrandId, itemId: string, text: string): ExtraTip[] =>
  poolOf(brandId, itemId)?.tips.filter((t) => !t.when || t.when.test(text)) ?? [];

/** 메모 아래에 보여 줄 현장 상황 칩 */
export const chipsFor = (brandId: BrandId, itemId: string): string[] => poolOf(brandId, itemId)?.chips ?? [];

/** 다른 업체·품목의 포인트는 찾지 않는다. */
export const findTip = (brandId: BrandId, itemId: string, tipId: string): ExtraTip | undefined =>
  poolOf(brandId, itemId)?.tips.find((t) => t.id === tipId);
