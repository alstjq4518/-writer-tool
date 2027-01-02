import { getBrand, type BrandId, type Draft, type GenerateInput } from "../config/brands";
import { EMPHASES, HOOKS, LEADS, toPostFocus, type EmphasisId, type FocusPick, type HookId, type LeadId, type PostFocus } from "../config/postFocus";
import { splitSentences, unwrapMobile } from "./mobileFormat";
import { stripPhotoTags } from "./validator";
import { withoutProgramTags } from "./fieldTags";

/**
 * 최근 글의 첫 문장과 마무리 문장. AI는 앞서 쓴 글을 모르므로, 피해야 할 문장을 직접 넘겨준다.
 * 이 브라우저에서 만든 글만 안다.
 */
const STORAGE_KEY = "writer_recent_phrases";
/** 업체·글 종류마다 남겨 두는 글 수 */
const KEEP = 3;
const PHRASE_MAX = 100;
/** 한 번에 넘기는 문장 수. 서버도 같은 수로 자른다. */
export const RECENT_MAX = 16;

type Mode = GenerateInput["mode"];
type PhraseRecord = { brandId: BrandId; mode: Mode; phrases: string[]; focus?: PostFocus | null; site?: string };

function load(): PhraseRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((r): r is PhraseRecord => !!getBrand(r?.brandId) && Array.isArray(r.phrases) && r.phrases.every((p: unknown) => typeof p === "string"))
      : [];
  } catch {
    return [];
  }
}

/** 첫 문장, 마지막 두 문장, 유도 멘트 */
export function keyPhrases(draft: Draft, mode: Mode): string[] {
  const body = stripPhotoTags(unwrapMobile(mode === "field" ? withoutProgramTags(draft.body) : draft.body));
  // 소제목처럼 문장 부호 없이 끝나는 줄은 뺀다.
  const sentences = body.split("\n").flatMap((l) => splitSentences(l.trim())).filter((s) => /[.!?…]["'”’)]*$/.test(s));
  const picked = [sentences[0], ...sentences.slice(1).slice(-2), draft.ctaLine.trim()];
  return picked.filter(Boolean).map((s) => s.replace(/\s+/g, " ").slice(0, PHRASE_MAX));
}

/** 이번 글에서 피할 문장. 같은 업체의 최근 글을 모두 넣고, 다른 업체는 마지막 글만 넣는다. */
export function recentPhrases(brandId: BrandId, mode: Mode): string[] {
  const records = load().filter((r) => r.mode === mode);
  const own = records.filter((r) => r.brandId === brandId).reverse();
  const others = [...new Set(records.map((r) => r.brandId))].filter((id) => id !== brandId).flatMap((id) => records.findLast((r) => r.brandId === id) ?? []);
  // 최근 글 하나에 최대 4문장이라, 같은 업체 3편 다음에 다른 업체의 첫 문장이 들어갈 자리가 남는다.
  return [...own.flatMap((r) => r.phrases), ...others.flatMap((r) => r.phrases.slice(0, 1))].slice(0, RECENT_MAX);
}

type Site = { location: string; itemId: string; memo: string };

/** 같은 현장인지 견주는 값. 업체마다 제목을 다르게 붙여도 맞도록 위치와 품목으로 보고, 위치가 없으면 메모로 본다. */
const siteKey = ({ location, itemId, memo }: Site) => (location ? `${location}|${itemId}` : memo.slice(0, 200)).replace(/\s/g, "");

/** 메모에 부분 작업이나 점검 이야기가 있을 때만 '비용·범위 안심형'을 자동으로 고른다. */
const PARTIAL = /부분|일부|\d\s*장(?!소)|수리|점검/;

/**
 * 이번 글의 후킹 유형, 강조 포인트, 첫 문장 패턴을 정한다. 직접 고른 값은 그대로 쓴다.
 * 자동이면 같은 업체의 직전 글과 다른 것 가운데, 같은 현장을 쓴 다른 업체의 글과 최근 글에 덜 나온 것을 무작위로 고른다.
 */
export function pickFocus(brandId: BrandId, site: Site, picked: FocusPick, random: () => number = Math.random): PostFocus {
  const records = load().filter((r) => r.mode === "field").map((r) => ({ ...r, focus: toPostFocus(r.focus) }));
  const own = records.filter((r) => r.brandId === brandId);
  const last = own.at(-1)?.focus;
  const key = siteKey(site);
  const pick = <K extends keyof PostFocus>(axis: K, ids: PostFocus[K][]): PostFocus[K] => {
    const cost = (id: PostFocus[K]) =>
      records.reduce((sum, r) => {
        if (r.focus?.[axis] !== id) return sum;
        return sum + 1 + (key && r.site === key ? 20 : 0);
      }, last?.[axis] === id ? 1000 : 0);
    const least = Math.min(...ids.map(cost));
    const pool = ids.filter((id) => cost(id) === least);
    return pool[Math.floor(random() * pool.length)];
  };

  const hooks = (Object.keys(HOOKS) as HookId[]).filter((id) => id !== "cost" || PARTIAL.test(site.memo));
  // 호환·보안·작동은 타일 글에서 쓸 내용이 거의 없어 자동으로는 고르지 않는다.
  const emphases = (Object.keys(EMPHASES) as EmphasisId[]).filter((id) => id !== "compat" || site.itemId !== "tile");
  const hook = picked.hook || pick("hook", hooks);
  return {
    hook,
    emphasis: picked.emphasis || pick("emphasis", emphases),
    lead: hook === "faq" ? "question" : pick("lead", (Object.keys(LEADS) as LeadId[]).filter((id) => id !== "question")),
  };
}

export function savePhrases(input: GenerateInput, draft: Draft): void {
  const all = [...load(), { brandId: input.brandId, mode: input.mode, phrases: keyPhrases(draft, input.mode), ...(input.mode === "field" ? { focus: input.focus, site: siteKey(input) } : {}) }];
  const isSame = (a: PhraseRecord, b: PhraseRecord) => a.brandId === b.brandId && a.mode === b.mode;
  const next = all.filter((r, i) => all.slice(i).filter((l) => isSame(l, r)).length <= KEEP);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장하지 못해도 글 생성은 계속한다.
  }
}
