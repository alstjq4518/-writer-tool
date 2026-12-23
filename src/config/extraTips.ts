import type { BrandId } from "./brands";

/**
 * 어느 현장에나 통하는 일반 실무 포인트. 특정 현장의 사실, 고객이 한 말, 이번 현장의 치수는 넣지 않는다.
 * 공간 이름을 쓰면 다른 공간의 글에 섞일 수 있으므로 문구에 넣지 않는다.
 */
export type ExtraTip = {
  id: string;
  /** 화면에 표시하는 짧은 이름 */
  label: string;
  text: string;
  /** 글에 이 포인트가 들어갔는지 보는 낱말 */
  mention: RegExp;
  /** 제목·메모에 이 말이 있을 때만 후보로 쓴다. */
  when?: RegExp;
};

type PoolId = "tile" | "cooktop" | "hood" | "bath" | "led" | "doorlock";
type Pool = { tips: ExtraTip[]; chips: string[] };

const POOLS: Record<PoolId, Pool> = {
  tile: {
    tips: [
      {
        id: "tile-tone",
        label: "타일 톤·줄눈 색 차이",
        text: "같은 제품이 단종됐을 수 있고 생산 시기에 따라 색이 조금 다를 수 있으므로, 새 타일의 톤과 줄눈 색을 기존 타일 옆에 대어 보고 정하는 편이 좋다",
        mention: /단종|톤|색(?:상|감)?[이은을의]?\s*(?:차이|조금|다르|다를|비교)|줄눈\s*색/,
      },
      {
        id: "tile-tapping",
        label: "주변 타일 두드려 확인",
        text: "주변 타일을 두드렸을 때 속이 빈 소리가 나는 칸이 드물면 부분 교체로, 넓게 이어지면 범위를 넓히는 쪽으로 판단한다",
        mention: /두드|타진|빈\s*소리|울리|울림/,
      },
      {
        id: "tile-curing",
        label: "양생 기간 주의점",
        text: "시공 직후에는 접착제와 줄눈이 굳을 때까지 물기와 충격을 피하고 무거운 물건을 올리지 않는다. 필요한 시간은 자재마다 다르므로 안내받은 시간을 따른다",
        mention: /양생|굳(?:을|기|는|은)|무거운/,
      },
      {
        id: "tile-grout",
        label: "줄눈 탈락과 들뜸 구분",
        text: "줄눈만 떨어지고 타일이 단단히 붙어 있으면 줄눈 보수로 충분할 수 있지만, 타일이 휘거나 들떠 움직이면 타일 자체를 살펴야 한다",
        mention: /줄눈만|줄눈이?\s*(?:떨어|빠)|탈락|휘(?:어|었|거나)|휨/,
      },
      {
        id: "tile-base",
        label: "바탕면 평활도",
        text: "바탕면이 고르지 않으면 접착제가 닿지 않는 빈 곳이 생기므로, 평평하게 정리해 두는 것이 다시 들뜨는 일을 줄이는 데 도움이 된다",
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
        text: "빌트인 제품은 겉 크기가 비슷해도 상판에 뚫린 타공 치수가 다를 수 있어, 새 제품의 설치 도면과 기존 타공의 가로·세로를 먼저 비교한다",
        mention: /타공|도면|가로/,
      },
      {
        id: "cooktop-counter",
        label: "상판 재질 확인",
        text: "상판이 인조대리석인지 스테인리스나 다른 소재인지에 따라 타공을 넓힐 수 있는지가 달라지므로, 제품을 고르기 전에 재질을 확인한다",
        mention: /재질|소재|상판/,
      },
      {
        id: "cooktop-clearance",
        label: "상부장 간섭·환기",
        text: "상부장이나 옆 가구와의 간격이 제품 설명서 기준에 맞는지, 조리할 때 나는 열과 연기가 후드 쪽으로 잘 빠지는 위치인지 함께 본다",
        mention: /상부장|간격|환기|연기/,
      },
      {
        id: "cooktop-power",
        label: "전원 규격 확인",
        text: "전기 제품은 모델마다 소비전력이 달라, 설치 전에 콘센트와 차단기 용량이 제품 설명서의 전원 조건에 맞는지 확인한다",
        mention: /소비\s*전력|차단기|콘센트|전원|용량/,
        when: /인덕션|하이라이트|전기/,
      },
      {
        id: "cooktop-gas",
        label: "가스 종류·연결 규격",
        text: "가스를 쓰는 제품은 도시가스용과 LPG용이 나뉘므로, 교체할 제품을 고를 때 사용하는 가스 종류와 연결 규격을 먼저 확인한다",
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
        text: "후드는 폭 600mm와 900mm 같은 규격이 흔하므로, 교체 전에 기존 제품의 폭과 상부장 안쪽 폭을 함께 재어 둔다",
        mention: /폭|600|900/,
      },
      {
        id: "hood-outlet",
        label: "배기구 위치",
        text: "배기구가 어느 쪽에 있는지에 따라 고를 수 있는 제품과 배관 길이가 달라지므로, 제품을 정하기 전에 배기구 위치부터 확인한다",
        mention: /배기구/,
      },
      {
        id: "hood-duct",
        label: "배기관 꺾임",
        text: "자바라 배기관이 심하게 꺾이거나 눌리면 새 제품을 달아도 연기가 잘 빠지지 않으므로, 되도록 짧고 완만하게 잇는다",
        mention: /자바라|배기관|배관|꺾/,
      },
      {
        id: "hood-damper",
        label: "역류 방지 댐퍼",
        text: "후드를 쓰지 않을 때 냄새나 찬 공기가 들어온다면 역류 방지 댐퍼가 제대로 닫히는지 살펴본다",
        mention: /댐퍼|역류/,
      },
      {
        id: "hood-check",
        label: "소음·흡입력 점검 순서",
        text: "소리가 커지거나 흡입력이 떨어졌을 때는 필터의 기름때와 배기관을 먼저 확인하고, 그래도 그대로라면 교체를 고려한다",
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
        text: "도기류는 벽에서 배수구 중심까지의 거리와 옆 벽과의 간격이 제품마다 다르므로, 고르기 전에 두 치수를 먼저 잰다",
        mention: /배수구|중심|간격/,
        when: /변기|세면대|세면기|도기/,
      },
      {
        id: "bath-spacing",
        label: "수전 설치 간격",
        text: "수전은 벽붙이형과 상판에 세우는 형태에 따라 맞는 제품이 다르므로, 급수 연결부의 간격과 구멍 개수를 먼저 확인한다",
        mention: /간격|구멍|급수|벽붙이/,
        when: /수전|수도꼭지|샤워/,
      },
      {
        id: "bath-silicone",
        label: "기존 실리콘 정리",
        text: "실리콘을 덧바르면 잘 붙지 않고 틈이 생기기 쉬우므로, 기존 실리콘을 걷어 내고 물기를 말린 뒤 새로 마감한다",
        mention: /실리콘/,
      },
      {
        id: "bath-dry",
        label: "마감 후 건조 시간",
        text: "마감 직후에는 실리콘이 마를 때까지 물이 닿지 않게 한다. 마르는 시간은 자재와 습도에 따라 다르므로 안내받은 시간을 지킨다",
        mention: /마르|마를|말리|건조/,
      },
      {
        id: "bath-leak",
        label: "연결부 누수 확인",
        text: "새 제품을 쓰기 시작한 뒤 며칠 동안은 급수와 배수 연결부에 물방울이 맺히는지 마른 휴지로 한 번씩 확인해 본다",
        mention: /연결부|물방울|휴지/,
      },
    ],
    chips: ["기존 실리콘 정리함", "누수 없음 확인", "배수 확인함", "건조 시간 안내함", "기존 위치 그대로 설치", "기존 제품 오래됨", "구축 아파트"],
  },
  led: {
    tips: [
      {
        id: "led-color",
        label: "색온도 고르기",
        text: "쉬는 공간에는 노란빛이 도는 전구색이, 글을 읽거나 일하는 공간에는 흰빛에 가까운 색이 잘 맞으므로 용도에 맞춰 색온도를 고른다",
        mention: /색온도|전구색|주백색|주광색|노란빛|흰빛/,
      },
      {
        id: "led-brightness",
        label: "공간에 맞는 밝기",
        text: "밝기는 소비전력(W)보다 광속(lm) 표시로 비교하고, 공간 넓이와 벽 색까지 함께 고려해 고른다",
        mention: /밝기|광속|lm|루멘/i,
      },
      {
        id: "led-glare",
        label: "눈부심 줄이기",
        text: "앉거나 누웠을 때 빛이 눈에 바로 들어오는 자리라면 빛을 퍼뜨리는 커버가 있는 제품을 고르거나 위치를 조정한다",
        mention: /눈부심|커버|눈에/,
      },
      {
        id: "led-size",
        label: "기존 자리 크기",
        text: "등기구를 바꿀 때는 기존 고정 자리와 천장 구멍의 크기를 먼저 재어 둔다. 새 제품이 더 작으면 가려져 있던 자국이 드러날 수 있다",
        mention: /구멍|자국|고정\s*자리|천장/,
      },
      {
        id: "led-flicker",
        label: "깜빡임 확인 순서",
        text: "불이 깜빡일 때는 램프만의 문제가 아니라 등기구 안쪽 부품이나 스위치, 배선 접촉이 원인일 수 있어 함께 확인한다",
        mention: /깜빡/,
      },
    ],
    chips: ["기존 배선 그대로 사용", "천장 구멍 그대로 사용", "깜빡임 있었음", "밝기 비교 후 선택", "점등 확인함", "기존 제품 오래됨", "구축 아파트"],
  },
  doorlock: {
    tips: [
      {
        id: "doorlock-door",
        label: "문 종류·두께 확인",
        text: "방화문, 목문, 미닫이문, 유리문은 맞는 도어락 방식이 서로 다르므로, 제품을 고르기 전에 문 종류와 두께를 먼저 확인한다",
        mention: /두께|문\s*종류|방화문|미닫이/,
      },
      {
        id: "doorlock-strike",
        label: "걸쇠 유격 조정",
        text: "문틀 쪽 걸쇠(스트라이커) 위치가 조금만 어긋나도 잠금 장치가 걸려 뻑뻑해지므로, 유격을 맞추면 여닫는 느낌이 한결 부드러워진다",
        mention: /걸쇠|스트라이커|유격/,
      },
      {
        id: "doorlock-password",
        label: "비밀번호 노출 방지",
        text: "번호판에 자주 누르는 자국이 남지 않도록 가끔 닦고, 앞뒤에 다른 숫자를 섞어 누르는 허수 기능이 있는 제품이면 함께 써 본다",
        mention: /비밀번호|허수|번호판|자국/,
      },
      {
        id: "doorlock-silent",
        label: "무음 설정",
        text: "밤에 버튼 소리가 신경 쓰이면 음량 조절이나 무음 설정이 있는지 설명서에서 확인한다. 설정 방법은 모델마다 다르다",
        mention: /무음|음량|버튼\s*소리/,
      },
      {
        id: "doorlock-battery",
        label: "건전지 교체 시기",
        text: "건전지 부족 알림음이 나면 미루지 말고 새 알칼라인 건전지로 한꺼번에 바꾼다. 쓰던 것과 새것을 섞어 넣지 않는다",
        mention: /건전지|배터리|알칼라인|알림음/,
      },
      {
        id: "doorlock-sag",
        label: "문이 뻑뻑할 때 확인 순서",
        text: "문이 뻑뻑하게 잠길 때는 본체 고장으로 보기 전에 문이 처졌거나 문틀과의 틈이 달라지지 않았는지부터 확인한다",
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
