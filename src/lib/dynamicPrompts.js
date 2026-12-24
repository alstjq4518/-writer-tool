// dynamicPrompts.js
// 4개 브랜드(단일·채움·케빈·도어락) 동적 프롬프트 자동 조합 & localStorage 중복 방지 모듈

const STORAGE_KEY = "writer_tool_dynamic_combo_history_v1";
const MAX_HISTORY_PER_BRAND = 10;
const LOOKBACK_COUNT = 2; // 직전 2편과 2개 이상 축(유형·구조·마무리)이 겹치지 않게 제외

// AI 상투어·과장어 공통 금지어. 정보성 글과 현장 글 검수에 똑같이 쓴다.
export const COMMON_BANNED_PHRASES = [
  "최저가",
  "100%",
  "무조건",
  "완벽하게",
  "완벽 시공",
  "알아보겠습니다",
  "결론적으로",
];

// 과거 브랜드명·공통 금지어 검수 목록
const COMMON_BANNED_TERMS = [
  "손끝홈케어",
  "섭군의집수리",
  "후니홈컴퍼니",
  "지유홈케어",
  "만년집수리",
  "라니홈픽스",
  "케이엠에스솔루션",
  "열쇠히어로",
  "열쇠히어로119",
  "도어락119",
  ...COMMON_BANNED_PHRASES,
];

// 구조·도입 코드 (1~4)
export const STRUCTURES = {
  1: {
    code: "1",
    label: "결론 두괄식 (소제목 3개)",
    rule: "첫 문단 3줄 안에 판단 기준을 먼저 제시하고, 소제목 3개로 근거를 풀어냅니다.",
  },
  2: {
    code: "2",
    label: "현장 질문 출발 (소제목 2개)",
    rule: "고객이 현장에서 던진 실제 질문으로 시작하고, 대화체 비중을 높여 소제목 2개로 깊게 설명합니다.",
  },
  3: {
    code: "3",
    label: "오해 바로잡기 (소제목 4개)",
    rule: "흔히 잘못 아는 상식 1가지를 짚어 바로잡고, 소제목 4개를 짧고 간결하게 끊어 정리합니다.",
  },
  4: {
    code: "4",
    label: "비교표·목록형 (소제목 3개 + 3줄 정리)",
    rule: "간단한 비교표나 번호 목록 1개를 본문 중심에 두고, 소제목 3개와 핵심 3줄 정리로 마감합니다.",
  },
};

// 마무리·문의 유도 코드 (①~④)
export const CLOSINGS = {
  1: {
    code: "①",
    label: "사진 확인 안내형",
    includePhone: true,
    rule: "현재 상태 사진 2장 정도를 보내 주시면 가능 여부를 먼저 확인해 드린다는 문장과 전화번호 1회만 배치합니다.",
  },
  2: {
    code: "②",
    label: "자가 점검 질문형",
    includePhone: true,
    rule: "독자가 스스로 확인해 볼 질문 2개로 본문을 끝맺고, 맨 아래에 전화번호 1줄만 담백하게 적습니다.",
  },
  3: {
    code: "③",
    label: "사전 문의 완화형",
    includePhone: true,
    rule: "바로 교체하지 않더라도 치수·시기만 편하게 물어봐도 된다는 문장과 전화번호 1회만 배치합니다.",
  },
  4: {
    code: "④",
    label: "순수 정보 마감형 (번호 생략)",
    includePhone: false,
    rule: "전화번호와 문의 유도 문구를 아예 넣지 말고, 본문 핵심 기준 1~2문장으로만 깔끔하게 끝냅니다.",
  },
};

// 4개 브랜드 설정
export const BRAND_CONFIGS = {
  single: {
    key: "single",
    code: "A",
    name: "단일홈솔루션",
    phone: "010-2694-5143",
    role: "집수리 교체 전문 브랜드의 현장 상담 담당자",
    services: "타일 교체, 가스레인지·인덕션·하이라이트 교체, 주방 후드 교체, 욕실 도기 교체",
    excluded: "가스레인지 수리, 철거",
    excludedWarningTerms: ["가스레인지 수리", "부분 수리", "철거 전문", "철거해 드립니다"],
    regions: "용인(수지구·기흥구 등)·수원(팔달구·영통구 등)·성남 세부지역",
    tone: "부드럽고 차분한 현장 상담 톤('~습니다', '~해요', '~거든요', '~죠', '~텐데요'를 섞음)",
    photoGuide: "[사진1: 구체적 증상·교체 판단 장면]",
    extraBanned: ["채움홈픽스", "케빈홈픽스", "도어락히어로"],
    closingWeights: { 1: 25, 2: 25, 3: 25, 4: 25 },
    types: {
      A1: {
        label: "증상 감별형",
        rule: "당장 교체할 증상과 조금 더 지켜봐도 되는 상태를 현실적으로 구분합니다.",
      },
      A2: {
        label: "고객 고민 사연형",
        rule: "교체 시기를 몰라 망설이던 집주인의 고민으로 시작해 판단 과정을 풀어냅니다.",
      },
      A3: {
        label: "비교 판단형",
        rule: "임시 보수로 버티기 vs 교체하기의 장단점과 비용·시간 손익을 비교합니다.",
      },
      A4: {
        label: "Q&A 문답형",
        rule: "현장에서 자주 나오는 질문 3~4개를 골라 짧은 답으로 정리합니다.",
      },
    },
  },
  chaeum: {
    key: "chaeum",
    code: "B",
    name: "채움홈픽스",
    phone: "010-5933-4518",
    role: "집수리 규격·실측 전문 브랜드의 실무 안내자",
    services: "타일 교체, 가스레인지·인덕션·하이라이트 교체, 주방 후드 교체, 욕실 도기 교체",
    excluded: "가스레인지 수리, 철거",
    excludedWarningTerms: ["가스레인지 수리", "부분 수리", "철거 전문", "철거해 드립니다"],
    regions: "용인(수지구·기흥구 등)·수원(팔달구·영통구 등)·성남 세부지역",
    tone: "군더더기 없고 밝은 가이드 톤('~입니다', '~됩니다', '~거든요', '~확인하세요' 혼용), 수치·단위를 깔끔히 구분",
    photoGuide: "[사진1: 줄자·규격·타공 구조 중심 설명]",
    extraBanned: ["단일홈솔루션", "케빈홈픽스", "도어락히어로"],
    closingWeights: { 1: 25, 2: 25, 3: 25, 4: 25 },
    types: {
      B1: {
        label: "실측 가이드형",
        rule: "문의 전 줄자로 직접 잴 위치·단위·사진 찍는 정면 구도를 안내합니다.",
      },
      B2: {
        label: "호환·타공 체크형",
        rule: "기존 타공 크기·배관·덕트·전원 조건에서 어긋나기 쉬운 규격 포인트를 짚습니다.",
      },
      B3: {
        label: "오선택 방지형",
        rule: "치수나 제품 방식을 대충 골랐을 때 생기는 재작업·반품 상황을 설명합니다.",
      },
      B4: {
        label: "단계별 점검표형",
        rule: "제품 구매 전 → 현장 확인 → 설치 가능 판별 순서로 체크리스트를 짭니다.",
      },
    },
  },
  kevin: {
    key: "kevin",
    code: "C",
    name: "케빈홈픽스",
    phone: "010-7639-1429",
    role: "집수리 안전·마감 점검 전문 브랜드의 현장 기술자",
    services: "타일 교체, 가스레인지·인덕션·하이라이트 교체, 주방 후드 교체, 욕실 도기 교체",
    excluded: "가스레인지 수리, 철거",
    excludedWarningTerms: ["가스레인지 수리", "부분 수리", "철거 전문", "철거해 드립니다"],
    regions: "용인(수지구·기흥구 등)·수원(팔달구·영통구 등)·성남 세부지역",
    tone: "직설적이고 담백한 기술자 톤('~했습니다', '~됩니다', '~하셔야 합니다', '~죠'), 짧고 단단한 문장",
    photoGuide: "[사진1: 마감선·연결부·안전 확인 장면]",
    extraBanned: ["단일홈솔루션", "채움홈픽스", "도어락히어로"],
    closingWeights: { 1: 25, 2: 25, 3: 25, 4: 25 },
    types: {
      C1: {
        label: "위험·하자 경고형",
        rule: "방치하거나 대충 마감할 때 생기는 누수·냄새·들뜸·배기 역류 등 안전 문제를 짚습니다.",
      },
      C2: {
        label: "마감 기준 해부형",
        rule: "교체 직후 집주인이 직접 눈으로 확인할 마감 포인트 3가지를 알려 줍니다.",
      },
      C3: {
        label: "현장 변수형",
        rule: "구축·신축 차이, 상판·벽체 재질, 배관 노후도에 따라 시공 방식과 시간이 달라지는 이유를 설명합니다.",
      },
      C4: {
        label: "사후 관리형",
        rule: "교체한 설비를 오래 안전하게 쓰기 위해 피해야 할 습관과 점검 주기를 정리합니다.",
      },
    },
  },
  doorlock: {
    key: "doorlock",
    code: "D",
    name: "도어락히어로",
    phone: "010-2131-5143",
    role: "디지털 도어락 교체·설치·잠금해제 전문 브랜드의 현장 엔지니어",
    services: "디지털 도어락 신규 설치·교체, 고장 진단, 잠김 해제(개문)",
    excluded: "열쇠 복사, 키 제작, 차키 제작",
    excludedWarningTerms: [
      "열쇠 복사",
      "키 복사",
      "키 제작",
      "차키",
      "24시간 즉시출동",
      "즉시출동",
      "초특가",
      "긴급 연락",
    ],
    regions: "용인(수지구·기흥구 등)·수원(팔달구·영통구 등)·성남 세부지역",
    tone: "침착하고 믿음 가는 안내 톤('~입니다', '~해 보시면 됩니다', '~거든요', '~죠'), 과장 긴급체·특수문자 남발 금지",
    photoGuide: "[사진1: 현관문 옆면·걸쇠·번호판 상태]",
    extraBanned: ["단일홈솔루션", "채움홈픽스", "케빈홈픽스"],
    // 도어락 분야는 스팸 필터링 예방을 위해 ④(번호 생략 순수 정보) 비중을 높게 배정 (~35%)
    closingWeights: { 1: 22, 2: 21, 3: 22, 4: 35 },
    types: {
      D1: {
        label: "증상별 1차 대처형",
        rule: "터치 무반응·방전·헛돎·문 안 잠김 시 집에서 먼저 해 볼 조치와 교체 경계선을 나눕니다.",
      },
      D2: {
        label: "타입·호환성 비교형",
        rule: "푸시풀·주키·보조키·무타공/유타공 중 현관문 두께와 타공 구멍에 맞는 선택 기준을 설명합니다.",
      },
      D3: {
        label: "교체 준비·확인형",
        rule: "고장 시 문 안쪽·옆면·바깥쪽 사진 중 어떤 것을 찍어 보내면 상담이 정확한지 정리합니다.",
      },
      D4: {
        label: "설치 마감·보안 점검형",
        rule: "교체 직후 확인할 문틀 유격·걸쇠 물림·허수기능·내부 비상 개폐감을 짚습니다.",
      },
    },
  },
};

function readHistory() {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeHistory(historyObj) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(historyObj));
  } catch {
    // 저장 공간 제한 시 조용히 무시
  }
}

function countOverlap(a, b) {
  let n = 0;
  if (a.typeCode === b.typeCode) n += 1;
  if (a.structureId === b.structureId) n += 1;
  if (a.closingId === b.closingId) n += 1;
  return n;
}

function pickWeighted(candidates, weights) {
  const total = candidates.reduce((sum, c) => sum + (weights[c.closingId] || 1), 0);
  let r = Math.random() * total;
  for (const c of candidates) {
    r -= weights[c.closingId] || 1;
    if (r <= 0) return c;
  }
  return candidates[candidates.length - 1];
}

// 브랜드 키로 직전 2편과 덜 겹치는 조합을 자동 선정
// manual 예: { typeCode: "A2", structureId: "3", closingId: "4" } (일부만 수동 고정 가능)
export function pickDynamicCombo(brandKey, manual = {}) {
  const brand = BRAND_CONFIGS[brandKey];
  if (!brand) throw new Error(`알 수 없는 브랜드 키: ${brandKey}`);

  const typeKeys = manual.typeCode ? [manual.typeCode] : Object.keys(brand.types);
  const structKeys = manual.structureId ? [String(manual.structureId)] : Object.keys(STRUCTURES);
  const closeKeys = manual.closingId ? [String(manual.closingId)] : Object.keys(CLOSINGS);

  const all = [];
  for (const t of typeKeys) {
    for (const s of structKeys) {
      for (const c of closeKeys) {
        all.push({
          typeCode: t,
          structureId: s,
          closingId: c,
          code: `${t}-${s}-${CLOSINGS[c].code}`,
        });
      }
    }
  }

  const history = readHistory()[brandKey] || [];
  const recent = history.slice(-LOOKBACK_COUNT);

  let valid = all.filter((cand) => recent.every((prev) => countOverlap(cand, prev) <= 1));
  if (valid.length === 0) {
    const last = history[history.length - 1];
    valid = last ? all.filter((cand) => countOverlap(cand, last) < 3) : all;
  }
  if (valid.length === 0) valid = all;

  return pickWeighted(valid, brand.closingWeights);
}

// Gemini API 응답이 정상 완료된 뒤에만 호출해서 이력에 기록
export function commitDynamicCombo(brandKey, combo) {
  const history = readHistory();
  const list = Array.isArray(history[brandKey]) ? history[brandKey] : [];
  list.push({
    typeCode: combo.typeCode,
    structureId: combo.structureId,
    closingId: combo.closingId,
    code: combo.code,
    ts: Date.now(),
  });
  history[brandKey] = list.slice(-MAX_HISTORY_PER_BRAND);
  writeHistory(history);
}

export function getRecentCombos(brandKey) {
  const history = readHistory();
  return Array.isArray(history[brandKey]) ? history[brandKey] : [];
}

// 기존 브랜드명("단일홈솔루션" 등)을 내부 키로 변환할 때 사용
export function resolveBrandKey(brandNameOrKey) {
  if (BRAND_CONFIGS[brandNameOrKey]) return brandNameOrKey;
  const found = Object.values(BRAND_CONFIGS).find((b) => b.name === String(brandNameOrKey).trim());
  return found ? found.key : null;
}

// 최종 Gemini API 전달용 동적 프롬프트 생성
export function buildDynamicPrompt({ brandKey, keyword, region = "", siteFact = "", combo }) {
  const brand = BRAND_CONFIGS[brandKey];
  if (!brand) throw new Error(`알 수 없는 브랜드 키: ${brandKey}`);

  const chosen = combo || pickDynamicCombo(brandKey);
  const typeObj = brand.types[chosen.typeCode];
  const structObj = STRUCTURES[chosen.structureId];
  const closeObj = CLOSINGS[chosen.closingId];
  const phoneRule = closeObj.includePhone
    ? `전화번호(${brand.phone})는 본문 최하단에 평문으로 딱 1회만 적고, 중간에 반복하지 마세요.`
    : `이번 글은 순수 정보 마감형입니다. 전화번호(${brand.phone})와 문의 유도 문구를 절대 넣지 마세요.`;

  const factLine = siteFact.trim()
    ? siteFact.trim()
    : "(현장 메모 없음: 일반론 반복을 피하고 구체적 가정 상황 1가지를 자연스럽게 설정)";

  return `당신은 '${brand.name}'${closeObj.includePhone ? `(${brand.phone})` : ""}의 ${brand.role}입니다.
주력 업무는 ${brand.services}입니다.
활동 권역은 ${brand.regions}입니다.
'${brand.excluded}' 업무는 취급하지 않으므로 가능한 것처럼 쓰지 마세요.

[이번 글 자동 조합: ${chosen.code}]
- 타깃 키워드: ${keyword}${region ? ` (세부지역: ${region})` : ""}
- 글 유형 (${chosen.typeCode} · ${typeObj.label}): ${typeObj.rule}
- 구조·도입 (구조 ${structObj.code} · ${structObj.label}): ${structObj.rule}
- 마무리 (${closeObj.code} · ${closeObj.label}): ${closeObj.rule}
- 이번 현장 고유 사실: ${factLine}

[문체·중복 방지 규칙]
- 말투: ${brand.tone}
- 같은 어미(~요, ~했어요, ~었어요, ~습니다)를 3문장 이상 잇지 말고, 짧은 단문을 섞으세요. '${brand.name}이었어요', '${brand.name}였습니다' 같은 고정 끝맺음은 쓰지 마세요.
- '생활 집수리 공간', '염려스러우셨을 환경', '가닥을 잡았어요', '안착시켰어요', '거듭 주의해 주셔야', '정돈해 드렸어요', '보금자리가 되도록', '발걸음을 옮겼어요', '보살펴드리고 있어요', '파손 최소화 분리' 같은 번역투·우회 표현을 쓰지 마세요.
- 양생 시간, 보행 주의, 당부 같은 주의사항은 종류마다 가장 알맞은 한 곳에 딱 1회만 쓰세요.
- 팁·FAQ·규칙의 예시 문장은 원문 복사 금지입니다. 내용만 참고해 이번 주제와 말투에 맞게 새로 풀어 쓰세요.
- 상투어·과장어('오늘은 ~에 대해 알아보겠습니다', '결론적으로', '완벽하게', '무조건', '최저가', '100%')를 쓰지 마세요.
- ${phoneRule}
- [이번 현장 고유 사실]을 본문 자연스러운 위치에 녹여 AI 일반론처럼 보이지 않게 작성하세요.
- 소제목 이름과 문단 길이를 직전 글과 다르게 구성하고, 고정 맺음말 패턴을 피하세요.
- 사진 배치 위치는 ${brand.photoGuide} 형태로 2~3곳만 표시하세요.
- 다른 브랜드명, 예전 상호, 대표자 개인 이름, 자격증 나열 문구는 넣지 마세요.
- 본문만 출력하고, 조합 코드(${chosen.code})나 메타 설명은 글에 넣지 마세요.`;
}

// 기존 금지어 검수 파이프라인에 붙일 교차 브랜드·번호 규칙 검수 함수
export function checkBrandOutputRules(text, brandKey, combo) {
  const brand = BRAND_CONFIGS[brandKey];
  if (!brand) return [];

  const issues = [];
  for (const term of [...COMMON_BANNED_TERMS, ...brand.extraBanned]) {
    if (text.includes(term)) {
      issues.push({ level: "error", message: `금지어 감지: "${term}"` });
    }
  }
  // 제외 업무 표현은 "안 합니다" 같은 부정문일 수 있어 warning으로 분리
  for (const term of brand.excludedWarningTerms) {
    if (text.includes(term)) {
      issues.push({ level: "warning", message: `문맥 확인 필요(제외·과장어): "${term}"` });
    }
  }

  const normalizedPhone = brand.phone.replace(/-/g, "");
  const digitsOnly = text.replace(/[^0-9]/g, "");
  const phoneCount = digitsOnly.split(normalizedPhone).length - 1;
  const expectPhone = combo ? CLOSINGS[combo.closingId]?.includePhone : true;

  if (!expectPhone && phoneCount > 0) {
    issues.push({
      level: "error",
      message: `마무리 ④(순수 정보형)인데 전화번호가 ${phoneCount}회 포함됨`,
    });
  } else if (expectPhone && phoneCount > 1) {
    issues.push({
      level: "warning",
      message: `전화번호가 ${phoneCount}회 중복 삽입됨 (1회 권장)`,
    });
  }

  return issues;
}
