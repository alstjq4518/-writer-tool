import { BRANDS, type BrandId } from "../config/brands";
import { hideNames } from "./thumbnail";

/** 정보성 글 한 편의 저장 이름 형식. 글을 만들 때 한 번 정해 그 글의 이미지가 모두 같은 형식을 쓴다. */
export type InfoNaming = {
  slug: string;
  pattern: 1 | 2 | 3 | 4;
  /** 형식 4의 앞자리. 같은 글의 파일이 이름순으로 모이도록 글마다 하나만 쓴다. */
  lead: string;
};

/** 0은 썸네일, 1부터는 본문 사진 번호 */
export type InfoFileSlot = { kind: "image"; n: number } | { kind: "card"; n: number };

/** 주제에 나오는 말과 파일 이름에 쓸 영문. 같은 자리에서 여러 개가 맞으면 위에 있는 것을 쓴다. */
const SLUGS: [RegExp, string[]][] = [
  [/벽\s*타일/, ["wall-tile", "tile"]],
  [/바닥\s*타일/, ["floor-tile", "tile"]],
  [/타일/, ["tile", "tile-check"]],
  [/줄눈|메지/, ["grout", "grout-line"]],
  [/실리콘/, ["silicone", "sealant"]],
  [/욕실장|경첩|상부장|수납장/, ["cabinet-hinge", "cabinet"]],
  [/안전\s*바|안전\s*손잡이/, ["grab-bar", "safety-bar"]],
  [/가스\s*레인지|가스\s*쿡탑/, ["gas-stove", "stove"]],
  [/인덕션|하이라이트|전기\s*레인지|쿡탑/, ["induction", "cooktop"]],
  [/후드/, ["range-hood", "kitchen-hood"]],
  [/싱크|배수관|배수구|하수구/, ["sink-drain", "drain"]],
  [/변기/, ["toilet", "toilet-check"]],
  [/샤워/, ["shower", "shower-head"]],
  [/수전|수도꼭지/, ["faucet", "water-tap"]],
  [/LED|조명|전등|형광등|센서등|(?:거실|주방|욕실|현관|방)등|(?<![가-힣])등\s*(?:교체|기구)/i, ["led-light", "light"]],
  [/건조대/, ["drying-rack", "laundry-rack"]],
  [/액자\s*레일/, ["picture-rail", "wall-rail"]],
  [/도어락|도어록/, ["doorlock", "entry-lock"]],
  [/방화문|스트라이커|문틀|현관문/, ["door-frame", "front-door"]],
  [/건전지|배터리/, ["battery", "battery-check"]],
];
const COMMON_SLUGS = ["home-note", "check-guide", "living-tip", "care-memo", "repair-note"];
/** 제목에 단서가 없을 때 본문에서 이만큼 나와야 글의 주제로 본다. */
const BODY_MIN = 3;

/** 파일 이름에 나오면 안 되는 영문. 무작위 글자가 우연히 이 말이 되는 경우까지 막는다. */
const BANNED = [
  ...BRANDS.map((b) => b.id),
  "danil", "chaeum", "kevin", "hero", "homesol", "homefix",
  "yongin", "suwon", "seongnam", "suji", "giheung", "cheoin", "paldal", "yeongtong", "jangan", "gwonseon", "bundang", "sujeong", "jungwon",
];
const hasBanned = (name: string) => {
  const joined = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return BANNED.some((word) => joined.includes(word));
};

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const code = (length: number) => Array.from({ length }, () => pick([..."abcdefghijklmnopqrstuvwxyz0123456789"])).join("");

function slugOf(topic: string, body: string): string {
  // "도어락히어로"의 "도어락"이 주제로 잡히지 않게 업체명과 지역명을 먼저 뺀다.
  const title = hideNames(topic, true);
  const first = SLUGS.map(([words, slugs]) => ({ slugs, at: title.search(words) }))
    .filter((s) => s.at >= 0)
    .sort((a, b) => a.at - b.at)[0];
  if (first) return pick(first.slugs);
  const text = hideNames(body, true);
  const most = SLUGS.map(([words, slugs]) => ({ slugs, count: text.match(new RegExp(words.source, `${words.flags}g`))?.length ?? 0 }))
    .sort((a, b) => b.count - a.count)[0];
  return pick(most.count >= BODY_MIN ? most.slugs : COMMON_SLUGS);
}

export function createInfoNaming(topic: string, body: string): InfoNaming {
  return { slug: slugOf(topic, body), pattern: pick([1, 2, 3, 4] as const), lead: code(3) };
}

/** 이번에 화면을 연 뒤로 쓴 이름. 무작위 값이 우연히 같아도 다시 뽑는다. */
const used = new Set<string>();

/** 저장할 때마다 끝자리가 새로 정해진다. 예: wall-tile-cover-a3f2.jpg, k2x-doorlock-03-9qd.jpg */
export function infoFileName({ slug, pattern, lead }: InfoNaming, slot: InfoFileSlot, extension: "png" | "jpg"): string {
  const { kind, n } = slot;
  const isCard = kind === "card";
  const build = () => {
    if (pattern === 1) return `${slug}-${isCard ? `card${n}` : n === 0 ? "cover" : n}-${code(4)}`;
    if (pattern === 2) return `${slug}_${isCard ? `c${n}` : n}_${code(5)}`;
    if (pattern === 3) return `${slug}_${isCard ? `c${n}` : n === 0 ? "main" : `p${n}`}_${code(4)}`;
    return `${lead}-${slug}-${isCard ? `c${n}` : String(n).padStart(2, "0")}-${code(3)}`;
  };
  let name = build();
  for (let i = 0; i < 50 && (hasBanned(name) || used.has(name)); i += 1) name = build();
  // 앞자리나 주제어 자체가 걸리면 다시 뽑아도 남으므로 중립 이름으로 바꾼다.
  if (hasBanned(name)) name = `home-note-${isCard ? `c${n}` : n}-${Date.now().toString(36)}`;
  used.add(name);
  return `${name.toLowerCase().replace(/[^a-z0-9_-]/g, "")}.${extension}`;
}

/** 한꺼번에 저장할 때 쓰는 업체별 접두어 */
const BULK_PREFIX: Record<BrandId, string> = { danil: "danil", chaeum: "chf", kevin: "kv", doorlockhero: "dlh" };

/** 한꺼번에 저장하는 이미지의 이름. n은 본문의 사진 번호이고 썸네일은 0이다. 예: danil_01.jpg, danil_thumbnail.jpg */
export const bulkFileName = (brandId: BrandId, n: number) =>
  `${BULK_PREFIX[brandId]}_${n === 0 ? "thumbnail" : String(n).padStart(2, "0")}.jpg`;
