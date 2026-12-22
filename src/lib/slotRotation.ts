import { SLOTS, type BrandId, type SlotA, type SlotB, type SlotC, type SlotCombo } from "../config/brands";
import { findRegion } from "./location";

const STORAGE_KEY = "writer_generation_logs";
const MAX_LOGS = 500;
const RECENT_COMBO_COUNT = 5;
const DUPLICATE_DAYS = 30;

export type GenerationLog = {
  /** 초안 id. 같은 초안을 여러 번 복사해도 로그는 하나만 남는다. */
  id: string;
  brandId: BrandId;
  region: string;
  /** 단지명·건물명. 이전 버전 로그에는 없다. */
  buildings?: string[];
  itemId: string;
  slots: SlotCombo;
  warmup: boolean;
  title: string;
  createdAt: string;
};

function isLog(value: unknown): value is GenerationLog {
  const log = value as GenerationLog | null;
  return (
    typeof log?.id === "string" &&
    typeof log.brandId === "string" &&
    typeof log.region === "string" &&
    typeof log.itemId === "string" &&
    typeof log.createdAt === "string" &&
    !!log.slots &&
    log.slots.a in SLOTS.A &&
    log.slots.b in SLOTS.B &&
    log.slots.c in SLOTS.C
  );
}

/** 오래된 순으로 정렬된 로그 */
export function loadLogs(): GenerationLog[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter(isLog) : [];
  } catch {
    return [];
  }
}

export function saveLog(log: GenerationLog): GenerationLog[] {
  const logs = loadLogs();
  const index = logs.findIndex((l) => l.id === log.id);
  if (index >= 0) logs[index] = { ...log, createdAt: logs[index].createdAt };
  else logs.push(log);
  const next = logs.slice(-MAX_LOGS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

const comboKey = (s: SlotCombo) => `${s.a}-${s.b}-${s.c}`;

/**
 * 직전 글과 A/B/C가 모두 다르고 최근 5회 조합에 없는 슬롯을 고른다.
 * 직전 값을 뺀 조합은 8개이고 최근 5회가 막는 것은 최대 4개라 후보는 항상 남는다.
 */
export function recommendSlots(
  logs: { brandId: BrandId; slots: SlotCombo }[],
  brandId: BrandId,
  hints: { first: SlotA; usedToday: SlotA[] },
  random: () => number = Math.random
): SlotCombo {
  const recent = logs.filter((l) => l.brandId === brandId).slice(-RECENT_COMBO_COUNT).map((l) => l.slots);
  const last = recent.at(-1);
  const recentKeys = new Set(recent.map(comboKey));

  const candidates: { slots: SlotCombo; used: number }[] = [];
  for (const a of Object.keys(SLOTS.A) as SlotA[]) {
    for (const b of Object.keys(SLOTS.B) as SlotB[]) {
      for (const c of Object.keys(SLOTS.C) as SlotC[]) {
        if (last && (last.a === a || last.b === b || last.c === c)) continue;
        const slots = { a, b, c };
        if (recentKeys.has(comboKey(slots))) continue;
        const used = recent.reduce(
          (sum, r) => sum + Number(r.a === a) + Number(r.b === b) + Number(r.c === c),
          0
        );
        candidates.push({ slots, used });
      }
    }
  }

  const least = Math.min(...candidates.map((c) => c.used));
  let pool = candidates.filter((c) => c.used === least);
  // 첫 글은 업체마다 다른 방식으로 시작하고, 그 뒤에는 오늘 다른 업체가 덜 쓴 방식을 먼저 고른다.
  const uses = (a: SlotA) => (last ? hints.usedToday.filter((u) => u === a).length : Number(a !== hints.first));
  const fewest = Math.min(...pool.map((c) => uses(c.slots.a)));
  pool = pool.filter((c) => uses(c.slots.a) === fewest);
  return pool[Math.floor(random() * pool.length)].slots;
}

/** 최근 30일 기록 중 같은 품목이면서 같은 동이나 같은 단지명인 글 (전체 업체) */
export function findSimilarLogs(
  logs: GenerationLog[],
  target: { region: string; buildings: string[]; itemId: string },
  now: Date = new Date()
): GenerationLog[] {
  const since = now.getTime() - DUPLICATE_DAYS * 24 * 60 * 60 * 1000;
  const here = findRegion(target.region, true);
  return logs.filter((l) => {
    if (l.itemId !== target.itemId || new Date(l.createdAt).getTime() < since) return false;
    const there = findRegion(l.region, true);
    // 수원 정자동과 성남 정자동처럼 이름만 같은 곳은 제외한다.
    if (here.district && there.district && here.district !== there.district) return false;
    const sameDong = here.dong !== "" && here.dong === there.dong;
    return sameDong || (l.buildings ?? []).some((b) => target.buildings.includes(b));
  });
}

const INFO_STORAGE_KEY = "writer_info_logs";

/** 정보성 글 로그. A/B/C 회전에 영향을 주지 않도록 현장 글 로그와 따로 저장한다. */
export type InfoLog = {
  id: string;
  brandId: BrandId;
  topic: string;
  title: string;
  warmup: boolean;
  createdAt: string;
};

export function loadInfoLogs(): InfoLog[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(INFO_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is InfoLog =>
        typeof l?.id === "string" &&
        typeof l.brandId === "string" &&
        typeof l.topic === "string" &&
        typeof l.createdAt === "string"
    );
  } catch {
    return [];
  }
}

/** 날짜와 무관하게 전체를 비교하므로 오래된 로그도 지우지 않는다. */
export function saveInfoLog(log: InfoLog): InfoLog[] {
  const logs = loadInfoLogs();
  const index = logs.findIndex((l) => l.id === log.id);
  if (index >= 0) logs[index] = { ...log, createdAt: logs[index].createdAt };
  else logs.push(log);
  localStorage.setItem(INFO_STORAGE_KEY, JSON.stringify(logs));
  return logs;
}

const topicKey = (topic: string) => topic.normalize("NFC").replace(/\s/g, "");

/** 공백을 뺀 주제가 같은 기존 로그 (전체 업체, 전체 기간) */
export function findDuplicateTopics(logs: InfoLog[], topic: string): InfoLog[] {
  const key = topicKey(topic);
  return key ? logs.filter((l) => topicKey(l.topic) === key) : [];
}
