export type AreaTier = 1 | 2 | 3;

/**
 * 기준 지역별 인접 지역. 앞에 있을수록 우선한다.
 * 용인·수원·성남 밖의 지역은 메모에 적힌 현장 위치를 알아보고 거리를 따지는 데만 쓰고, 방문 안내에는 넣지 않는다.
 */
const TIERS: Record<AreaTier, Record<string, string[]>> = {
  1: {
    "용인시 기흥구": ["수지구", "처인구", "수원시 영통구", "성남시 분당구"],
    "용인시 수지구": ["기흥구", "성남시 분당구", "수원시 영통구", "수원시 장안구"],
    "용인시 처인구": ["기흥구", "수지구", "성남시 분당구"],
    용인시: ["수지구", "기흥구", "처인구", "수원시", "성남시"],
    "수원시 영통구": ["팔달구", "권선구", "용인시 기흥구", "용인시 수지구"],
    "수원시 팔달구": ["영통구", "장안구", "권선구"],
    "수원시 장안구": ["팔달구", "권선구", "영통구", "용인시 수지구"],
    "수원시 권선구": ["팔달구", "영통구", "장안구", "용인시 기흥구"],
    수원시: ["영통구", "팔달구", "장안구", "권선구", "용인시", "성남시"],
    "성남시 분당구": ["수정구", "중원구", "용인시 수지구", "용인시 기흥구"],
    "성남시 수정구": ["중원구", "분당구", "용인시 수지구"],
    "성남시 중원구": ["수정구", "분당구", "용인시 수지구"],
    성남시: ["분당구", "수정구", "중원구", "용인시", "수원시"],
    "화성시 동탄구": ["화성시 병점구", "용인시 기흥구", "수원시 영통구", "오산시"],
    "화성시 병점구": ["화성시 동탄구", "화성시 효행구", "수원시 권선구", "오산시"],
    의왕시: ["수원시 장안구", "안양시 동안구", "군포시", "과천시"],
  },
  2: {
    "안양시 동안구": ["의왕시", "군포시", "과천시", "안양시 만안구"],
    안양시: ["의왕시", "군포시", "과천시"],
    "화성시 효행구": ["화성시 병점구", "수원시 권선구", "오산시"],
    군포시: ["의왕시", "안양시 동안구", "수원시 장안구"],
    과천시: ["의왕시", "안양시 동안구", "서울 서초구"],
    오산시: ["화성시 동탄구", "화성시 병점구", "화성시 효행구"],
    "경기 광주시": ["성남시 분당구", "성남시 중원구", "용인시 처인구"],
    "서울 서초구": ["서울 강남구", "과천시", "서울 동작구"],
    "서울 강남구": ["서울 서초구", "서울 송파구", "성남시 수정구"],
    "서울 송파구": ["서울 강남구", "성남시 수정구", "하남시"],
  },
  3: {
    "안양시 만안구": ["안양시 동안구", "군포시", "광명시"],
    하남시: ["서울 송파구", "경기 광주시", "서울 강동구"],
    광명시: ["안양시 만안구", "시흥시"],
    시흥시: ["광명시", "안산시", "안양시 만안구"],
    안산시: ["시흥시", "군포시", "의왕시"],
    이천시: ["용인시 처인구", "경기 광주시"],
    평택시: ["오산시", "화성시 동탄구"],
    "서울 동작구": ["서울 서초구", "서울 관악구"],
    "서울 관악구": ["서울 동작구", "서울 서초구", "안양시 만안구"],
    "서울 강동구": ["서울 송파구", "하남시"],
  },
};

export const SERVICE_AREAS = ([1, 2, 3] as const).flatMap((tier) =>
  Object.entries(TIERS[tier]).map(([key, near]) => ({ key, near, tier }))
);

/** 방문 안내에는 가까운 1~2곳만 쓰므로 후보도 짧게 둔다. */
const NEAR_POOL_MAX = 3;
/** 방문 안내에 적는 시 */
const VISIT_CITY = /^(?:용인|수원|성남)시/;

/**
 * 기준 지역에서 가까운 순서로 용인·수원·성남의 주변 지역을 최대 3곳까지 모은다.
 * 매핑표의 인접 지역을 먼저 넣고, 모자라면 그 지역의 인접 지역으로 넓혀 간다.
 */
export function expandNear(baseKey: string): string[] {
  const cityOf = (key: string) => key.split(" ")[0];
  const toKey = (name: string, from: string) =>
    SERVICE_AREAS.some((a) => a.key === name) ? name : `${cityOf(from)} ${name}`;
  const contains = (a: string, b: string) => b.startsWith(`${a} `);
  const found: string[] = [];
  const queue = [baseKey];
  const visited = new Set(queue);
  for (let from = queue.shift(); from && found.length < NEAR_POOL_MAX; from = queue.shift()) {
    for (const name of SERVICE_AREAS.find((a) => a.key === from)?.near ?? []) {
      const key = toKey(name, from);
      if (!visited.has(key)) queue.push(key);
      visited.add(key);
      if (!VISIT_CITY.test(key)) continue;
      const isDuplicate =
        key === baseKey || contains(key, baseKey) || found.some((f) => f === key || contains(f, key) || contains(key, f));
      if (isDuplicate || found.length >= NEAR_POOL_MAX) continue;
      found.push(key);
    }
  }
  // 기준 지역과 같은 시의 구는 시 이름을 뺀다.
  return found.map((key) => (cityOf(key) === cityOf(baseKey) ? key.split(" ").at(-1) ?? key : key));
}

/** 글 1편에 쓸 방문 안내 지역 */
export type ServiceArea = {
  /** 제목에 적힌 기준 지역 (시·구·동) */
  base: string;
  /** 가까운 순서의 주변 지역 후보. 글에는 이 가운데 2곳까지만 쓴다. 매핑에 없는 지역이면 비어 있다. */
  near: string[];
  tier: AreaTier | null;
};
