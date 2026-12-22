/** 구별 법정동·행정동. 숫자가 붙은 행정동(풍덕천1동)은 숫자를 뺀 이름으로 찾는다. 키는 serviceAreas의 키와 같다. */
const DONGS: Record<string, string> = {
  "용인시 기흥구":
    "신갈 구갈 상갈 하갈 영덕 보라 지곡 기흥 공세 고매 서농 서천 농서 구성 언남 청덕 마북 동백 중 상하 보정 어정",
  "용인시 수지구": "풍덕천 신봉 죽전 동천 고기 상현 성복",
  "용인시 처인구": "김량장 남 역북 삼가 유림 유방 고림 동부 마평 운학 호 해곡 중앙",
  "수원시 영통구": "매탄 원천 영통 망포 신 광교 이의 하 태장",
  "수원시 팔달구":
    "행궁 구천 남수 남창 매향 북수 신풍 영 장안 중 매교 교 매산 고등 화서 지 우만 인계",
  "수원시 장안구": "파장 이목 율천 율전 천천 정자 영화 송죽 조원 연무 상광교 하광교",
  "수원시 권선구":
    "세류 장지 평 고색 오목천 평리 서둔 탑 구운 금곡 호매실 권선 곡선 곡반정 대황교 입북 당수",
  "성남시 분당구":
    "분당 수내 정자 율 서현 이매 야탑 판교 삼평 백현 금곡 궁내 동원 구미 운중 대장 석운 하산운",
  "성남시 수정구":
    "신흥 태평 수진 단대 산성 양지 복정 창곡 위례 신촌 오야 심곡 고등 상적 둔전 시흥 금토 사송",
  "성남시 중원구": "성남 중앙 금광 은행 상대원 하대원 도촌 여수 갈현",
  "화성시 동탄구": "동탄 능 반송 석우 오산 여울 청계 영천 중 신 목 산척 장지 송 방교 금곡",
  "화성시 병점구": "진안 병점 능 기산 반월 반정 황계 송산 안녕 화산",
  "화성시 효행구": "기배 배양 기안",
  "화성시 만세구": "새솔",
  "안양시 동안구": "비산 부흥 달안 관양 인덕원 부림 평촌 평안 귀인 호계 범계 신촌 갈산",
  "안양시 만안구": "안양 명학 병목안 석수 충훈 박달 호현",
  "서울 서초구": "방배 양재 우면 원지 잠원 반포 서초 내곡 염곡 신원",
  "서울 강남구": "역삼 개포 청담 삼성 대치 신사 논현 압구정 세곡 자곡 율현 일원 수서 도곡",
  "서울 송파구": "잠실 신천 풍납 송파 석촌 삼전 가락 문정 장지 방이 오금 거여 마천 위례",
  "서울 동작구": "노량진 상도 본 흑석 동작 사당 대방 신대방",
  "서울 관악구": "봉천 신림 남현",
  "서울 강동구": "명일 고덕 상일 길 둔촌 암사 성내 천호 강일",
};

/** 구별 읍·면. 읍으로 승격한 곳은 예전 면 이름도 함께 둔다. */
const TOWNS: Record<string, string> = {
  "용인시 처인구": "포곡읍 모현읍 이동읍 남사읍 양지읍 원삼면 백암면 포곡면 모현면 이동면 남사면 양지면",
  "화성시 효행구": "봉담읍 매송면 비봉면 정남면",
  "화성시 만세구": "우정읍 향남읍 남양읍 마도면 송산면 서신면 팔탄면 장안면 양감면",
};

/** 표에 없는 다른 시·구에도 있는 동·읍·면. 시 이름이 함께 적혀 있을 때만 구를 정한다. */
const SHARED = new Set(
  "은행 신천 청계 오산 탑 갈현 부림 갈산 율현 고덕 목 장지 중앙 반월 장안 시흥 신사 논현 신원".split(" ").map((n) => `${n}동`).concat("이동면", "비봉면", "장안면")
);

const DISTRICTS_BY_DONG = new Map<string, string[]>();
for (const [district, names] of Object.entries(DONGS)) {
  for (const name of names.split(" ")) {
    const dong = `${name}동`;
    DISTRICTS_BY_DONG.set(dong, [...(DISTRICTS_BY_DONG.get(dong) ?? []), district]);
  }
}

for (const [district, names] of Object.entries(TOWNS)) {
  for (const town of names.split(" ")) DISTRICTS_BY_DONG.set(town, [district]);
}

/** 글에 적힌 읍·면. "바닥면", "벽면" 같은 일반 단어와 섞이지 않도록 표에 있는 이름만 찾는다. */
const TOWN = new RegExp(`(?<![가-힣\\d])(?:${Object.values(TOWNS).join(" ").split(" ").join("|")})(?=$|[^가-힣]|에서|에|의)`);
export const findTown = (text: string) => text.match(TOWN)?.[0] ?? "";

const withoutNumber = (dong: string) => dong.replace(/\d+동$/, "동");

export const isKnownDong = (dong: string) => DISTRICTS_BY_DONG.has(withoutNumber(dong));

/** 동·읍·면 이름으로 구를 찾는다. 후보가 하나로 좁혀지지 않으면 추측하지 않고 null */
export function districtOfDong(dong: string, city: string): string | null {
  const name = withoutNumber(dong);
  const prefix = city.replace(/시$/, "");
  const found = (DISTRICTS_BY_DONG.get(name) ?? []).filter((d) => d.startsWith(prefix));
  return found.length === 1 && (prefix || !SHARED.has(name)) ? found[0] : null;
}
