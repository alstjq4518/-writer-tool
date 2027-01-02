import { NextRequest, NextResponse } from "next/server";
import {
  FACT_FIELDS,
  LIMITS,
  SLOTS,
  getBrand,
  getBrandByRole,
  type Draft,
  type Facts,
  type FieldInput,
  type GenerateInput,
} from "@/config/brands";
import { findTip } from "@/config/extraTips";
import { toPostFocus } from "@/config/postFocus";
import { verifyAccessCode } from "@/lib/accessCode";
import { MEMO_SENT_MAX, sanitizeText } from "@/lib/memoParser";
import { RECENT_MAX } from "@/lib/recentPhrases";
import { resolveServiceArea } from "@/lib/serviceArea";
import { formatForMobile } from "@/lib/mobileFormat";
import { omitsCta, toCombo } from "@/lib/dynamicCombo";
import { buildDraftPrompt, buildReviewPrompt, type Prompt } from "@/lib/promptBuilder";
import { toStyle } from "@/lib/variation";
import { INFO_CARD_SCHEMA, parseCards } from "@/lib/infoCards";
import { cleanInfoBody, fixInfoTerms, isPromoTag } from "@/lib/infoRules";
import { keepSlots, normalizeSlots, photoSlots } from "@/lib/slotTags";
import { IMAGE_DESC_SCHEMA, resolveImageDescs } from "@/lib/imageDescs";
import { resolveThumbnail, thumbnailSchema } from "@/lib/thumbnail";
import { TYPOS, farewell, fixTileTerms, replaceRepairTags, stripTail } from "@/lib/bodyRules";
import { fieldTagsIn, newFieldTags, placeFieldTags, withoutVideoTags } from "@/lib/fieldTags";
import { findRegression, fixableIssues, redactPhoneNumbers, validateDraft } from "@/lib/validator";

export const maxDuration = 60;

const DEFAULT_MODEL = "gemini-3.8-flash";
const DEFAULT_FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"];

const DEFAULT_REVIEW_MODEL = "gemini-flash-latest";
const DEFAULT_REVIEW_FALLBACK_MODELS = ["gemini-flash-lite-latest"];

type Stage = "draft" | "review";

/**
 * 호출 순서대로 정리한 모델 목록. 환경변수가 기본값보다 우선한다.
 * 초안: GEMINI_MODEL / 검수: GEMINI_REVIEW_MODEL, GEMINI_MODEL / 예비: GEMINI_FALLBACK_MODELS(쉼표 구분)
 */
function resolveModels(stage: Stage): string[] {
  const parse = (value: string | undefined) =>
    (value ?? "").split(",").map((m) => m.trim().replace(/^models\//, "")).filter(Boolean);
  const isReview = stage === "review";
  const [primary = isReview ? DEFAULT_REVIEW_MODEL : DEFAULT_MODEL] = [
    ...(isReview ? parse(process.env.GEMINI_REVIEW_MODEL).slice(0, 1) : []),
    ...parse(process.env.GEMINI_MODEL),
  ];
  const configured = parse(process.env.GEMINI_FALLBACK_MODELS);
  const defaults = isReview ? DEFAULT_REVIEW_FALLBACK_MODELS : DEFAULT_FALLBACK_MODELS;
  return Array.from(new Set([primary, ...(configured.length ? configured : defaults)]));
}

const DRAFT_SCHEMA = {
  type: "OBJECT",
  properties: {
    body: { type: "STRING" },
    ctaLine: { type: "STRING" },
    hashtags: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["body", "ctaLine", "hashtags"],
};

/** 초안에는 썸네일 문구를, 설명 카드를 고른 정보성 글에는 카드까지 함께 받는다. */
const generateSchema = (input: GenerateInput) => {
  const hasCards = input.mode === "info" && input.cardCount > 0;
  const visuals = { thumbnail: thumbnailSchema(input.brandId, input.mode === "info"), ...(hasCards ? INFO_CARD_SCHEMA : {}), ...(input.mode === "info" ? IMAGE_DESC_SCHEMA : {}) };
  return {
    ...DRAFT_SCHEMA,
    properties: { ...DRAFT_SCHEMA.properties, ...visuals },
    required: [...DRAFT_SCHEMA.required, ...Object.keys(visuals)],
  };
};

const str = (value: unknown, max = 500) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const strList = (value: unknown) =>
  Array.isArray(value) ? value.map((v) => str(v)).filter(Boolean) : [];

function toDraft(value: unknown): Draft | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const body = str(v.body, 20000);
  if (!body) return null;
  return {
    title: str(v.title, 200),
    body,
    ctaLine: str(v.ctaLine),
    farewell: str(v.farewell),
    hashtags: strList(v.hashtags).map((t) => `#${t.replace(/[#\s]/g, "")}`),
  };
}

const TEXT_FIXES: [RegExp, string][] = [
  [/가스렌지/g, "가스레인지"],
  [/셋팅/g, "세팅"],
  [/정성적으로/g, "정상적으로"],
  [/파오르는/g, "타오르는"],
  [/가스\s*검기/g, "가스누출탐지기"],
  [/수명\s*연주/g, "수명 연장"],
  [/이상징후/g, "이상 징후"],
  [/찌거기/g, "찌꺼기"],
  ...TYPOS.map(({ pattern, to }): [RegExp, string] => [pattern, to]),
  // 제외 표현이 섞여 나와도 순화된 말로 바꾼다.
  [/철거/g, "분리"],
];

/** raw는 AI 응답 원본이라 썸네일·카드로 쓰기 전에 정리해야 한다. salvaged는 형식이 깨져 본문만 건진 경우다. */
type Parsed = { draft: Draft; raw: Record<string, unknown>; salvaged?: boolean };

const polish = (draft: Draft, headings: string[]): Draft => ({
  ...draft,
  body: formatForMobile(stripTail(draft.body), headings),
  ctaLine: stripTail(draft.ctaLine),
});

function parseDraft(text: string, headings: string[]): Parsed | null {
  try {
    const json = TEXT_FIXES.reduce((t, [pattern, to]) => t.replace(pattern, to), text);
    const parsed = JSON.parse(json.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    const draft = toDraft(parsed);
    return draft && { draft: polish(draft, headings), raw: parsed };
  } catch {
    return null;
  }
}

/** JSON이 깨졌거나 예전처럼 글만 온 응답에서 본문만이라도 건진다. */
function salvageDraft(text: string): Parsed | null {
  const fixed = TEXT_FIXES.reduce((t, [pattern, to]) => t.replace(pattern, to), text);
  let body = fixed.trim();
  // "{썸네일}" 같은 예전 태그로 시작하는 일반 글과 구분하려고 여는 괄호 뒤의 따옴표까지 본다.
  if (/^(?:```(?:json)?\s*)?\{\s*"/.test(body)) {
    try {
      body = JSON.parse(`"${fixed.match(/"body"\s*:\s*"((?:[^"\\]|\\.)*)/)?.[1] ?? ""}"`);
    } catch {
      return null;
    }
  }
  // 너무 짧으면 오류 문구이거나 앞부분만 온 것이다.
  if (body.length < 300) return null;
  return { draft: polish({ title: "", body, ctaLine: "", farewell: "", hashtags: [] }, []), raw: {}, salvaged: true };
}

/** 요청 본문을 검증한다. 문제가 있으면 사용자에게 보여줄 메시지를 돌려준다. */
function parseInput(raw: unknown): GenerateInput | string {
  const v = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const brand = getBrand(v.brandId);
  if (!brand) return "업체를 선택하세요.";

  const recent = strList(v.recent).slice(0, RECENT_MAX).map((t) => redactPhoneNumbers(t).replace(/\s+/g, " ").slice(0, 120));

  if (v.mode === "info") {
    const topic = str(v.topic, 200).replace(/\s+/g, " ");
    if (!topic) return "정보성 제목이나 주제를 입력하세요.";
    return {
      mode: "info",
      brandId: brand.id,
      topic,
      itemId: brand.items.find((i) => i.id === v.itemId)?.id ?? "",
      keyword: str(v.keyword, 50),
      // 워밍업 정보성 글에는 지역명을 넣지 않는다.
      region: v.warmup === true ? "" : str(v.region, 100),
      tip: str(v.tip),
      cardCount: v.cardCount === 1 || v.cardCount === 2 ? v.cardCount : 0,
      siteFact: sanitizeText(redactPhoneNumbers(str(v.siteFact, 200))).replace(/\s+/g, " ").trim(),
      combo: toCombo(v.combo, brand.id, v.warmup === true),
      warmup: v.warmup === true,
      recent,
    };
  }

  const item = brand.items.find((i) => i.id === v.itemId);
  if (v.itemId && !item) return `${brand.name}에서 취급하지 않는 품목입니다.`;

  // 업체명과 금지 표현은 화면에서 지우고 보내지만, AI에 넘기기 전에 서버에서 한 번 더 걸러낸다.
  const safe = (value: unknown, max?: number) => sanitizeText(str(value, max));
  const memo = safe(v.memo, MEMO_SENT_MAX);
  const region = safe(v.region, 100);

  const rawFacts = (v.facts ?? {}) as Record<string, unknown>;
  const facts = Object.fromEntries(FACT_FIELDS.map((f) => [f.key, safe(rawFacts[f.key])])) as Facts;
  if (!memo && !facts.symptom) return "메모를 붙여넣거나 고장 증상을 입력하세요.";

  const photoCount = Number(v.photoCount);
  if (!Number.isInteger(photoCount) || photoCount < LIMITS.photoMin || photoCount > LIMITS.photoMax) {
    return `사진 수는 ${LIMITS.photoMin}~${LIMITS.photoMax}장이어야 합니다.`;
  }

  const slots = v.slots as FieldInput["slots"] | undefined;
  if (
    !slots ||
    !Object.hasOwn(SLOTS.A, slots.a) ||
    !Object.hasOwn(SLOTS.B, slots.b) ||
    !Object.hasOwn(SLOTS.C, slots.c)
  ) {
    return "A/B/C 슬롯을 선택하세요.";
  }

  const title = str(v.title, 200);
  const location = safe(v.location, 200);

  return {
    mode: "field",
    brandId: brand.id,
    memo,
    itemId: item?.id ?? "",
    title,
    keyword: safe(v.keyword, 50),
    region,
    location,
    area: resolveServiceArea(title, location, memo),
    facts,
    photoCount,
    videoSlots: v.videoSlots === true,
    focus: toPostFocus(v.focus),
    slots: { a: slots.a, b: slots.b, c: slots.c },
    style: toStyle(v.style, brand.id, `${title}\n${memo}`),
    // 문구가 아니라 id만 받아, 정해 둔 포인트 밖의 내용이 지시문에 들어가지 않게 한다.
    tipId: findTip(brand.id, item?.id ?? "", str(v.tipId, 50))?.id ?? "",
    warmup: v.warmup === true,
    recent,
  };
}

type GeminiResult = Parsed | { error: string; status: number; detail?: string };

// maxDuration(60초) 안에서 예비 모델까지 쓸 수 있도록 시간을 나눈다.
const TOTAL_BUDGET = 56000;
/** 단계별 설정. 추론 단계가 높을수록 지시를 잘 지키지만 느리므로, 규칙을 전수 확인하는 검수에만 MEDIUM을 쓴다. */
const STAGES: Record<Stage, { thinkingLevel: "LOW" | "MEDIUM"; attemptTimeout: number; maxOutputTokens: number }> = {
  draft: { thinkingLevel: "LOW", attemptTimeout: 34000, maxOutputTokens: 12288 },
  review: { thinkingLevel: "MEDIUM", attemptTimeout: 42000, maxOutputTokens: 16384 },
};
/** 뒤에 남은 예비 모델마다 남겨 둘 시간 (최대 2개분) */
const FALLBACK_RESERVE = 13000;
const MIN_ATTEMPT = 5000;

type GeminiErrorBody = {
  message?: string;
  status?: string;
  details?: { violations?: { quotaId?: string }[] }[];
};

type Failure = {
  error: string;
  status: number;
  /** 화면에 표시할 상태. 예: 503, 시간 초과 */
  label: string;
  /** fallback: 다음 예비 모델로 전환, stop: 모델을 바꿔도 소용없는 오류 */
  next: "fallback" | "stop";
  /** 구글이 돌려준 오류 원문. 키는 가린다. */
  origin?: string;
  /** 형식이 깨진 정보성 초안에서 건진 본문. 예비 모델까지 모두 실패했을 때만 쓴다. */
  salvaged?: Parsed | null;
};

/** 한 줄로 줄이고 API 키로 보이는 값은 가린다. */
const maskKeys = (text: string, max: number) => text.replace(/(?:AIza|AQ\.)[\w.-]+/g, "(키 숨김)").replace(/\s+/g, " ").trim().slice(0, max);

const shortReason = (body: GeminiErrorBody | undefined) =>
  maskKeys([body?.status, body?.message].filter(Boolean).join(": ") || "사유 없음", 160);

function classifyFailure(status: number, body: GeminiErrorBody | undefined): Failure {
  const message = body?.message ?? "";
  const reason = shortReason(body);
  const label = String(status);

  // 402도 RESOURCE_EXHAUSTED로 올 수 있어 429보다 먼저 본다. 같은 키로는 모델을 바꿔도 풀리지 않는다.
  if (status === 402) {
    return {
      error: "Gemini 선불 크레딧이 소진됐습니다(402). Google AI Studio의 Billing에서 잔액을 확인하고 충전해 주세요.",
      status,
      label,
      next: "stop",
    };
  }
  if (status === 429 || body?.status === "RESOURCE_EXHAUSTED") {
    const daily = body?.details?.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")));
    return {
      error: daily
        ? "API 일일 호출 한도(429)를 모두 사용했습니다. 한도가 초기화된 뒤 다시 시도해 주세요."
        : "API 호출 한도(429)를 초과했습니다. 잠시 후 다시 시도해 주세요.",
      status: 429,
      label,
      next: "fallback",
    };
  }
  if (status === 503 || /high demand|overloaded/i.test(message)) {
    return { error: "AI 서버 혼잡으로 실패했습니다. 잠시 후 다시 눌러주세요.", status: 503, label, next: "fallback" };
  }
  if (status === 401 || status === 403 || /api key/i.test(message)) {
    return { error: `API 키 인증·권한 오류(${status})입니다. ${reason}`, status, label, next: "stop" };
  }
  if (status === 404 || /not found|not supported/i.test(message)) {
    return { error: `AI 모델을 사용할 수 없습니다(${status}). ${reason}`, status, label, next: "fallback" };
  }
  if (status === 400) {
    return { error: `AI 요청 형식 오류(400)입니다. ${reason}`, status, label, next: "stop" };
  }
  return { error: `AI 서버 오류(${status})입니다. ${reason}`, status, label, next: "fallback" };
}

async function requestDraft(
  apiKey: string,
  model: string,
  timeout: number,
  stage: Stage,
  prompt: Prompt,
  responseSchema: object
): Promise<Parsed | Failure> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(timeout),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: "user", parts: [{ text: prompt.user }] }],
        generationConfig: {
          maxOutputTokens: STAGES[stage].maxOutputTokens,
          responseMimeType: "application/json",
          responseSchema,
          thinkingConfig: { thinkingLevel: STAGES[stage].thinkingLevel },
        },
      }),
    });

    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
    if (!res.ok) {
      console.error("Gemini 오류 원문", model, res.status, maskKeys(raw, 2000));
      const { status, message } = (data?.error ?? {}) as GeminiErrorBody;
      const origin = maskKeys([status, message].filter(Boolean).join(": ") || raw, 500) || "내용 없음";
      return { ...classifyFailure(res.status, data?.error), origin: `HTTP ${res.status} ${origin}` };
    }

    const candidate = data?.candidates?.[0];
    const text =
      candidate?.content?.parts
        ?.map((p: { text?: string }) => p.text || "")
        .join("")
        .trim() || "";
    const parsed = parseDraft(text, prompt.headings);
    if (parsed) return parsed;
    const finish = candidate?.finishReason ?? data?.promptFeedback?.blockReason ?? "내용 없음";
    return {
      error: `AI 응답을 글로 읽지 못했습니다(${finish}). 다시 시도해 주세요.`,
      status: 502,
      label: `형식 오류 ${finish}`,
      next: "fallback",
      salvaged: prompt.keepsPartial ? salvageDraft(text) : null,
    };
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
      const seconds = Math.round(timeout / 1000);
      return {
        error: "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.",
        status: 504,
        label: `시간 초과 ${seconds}초`,
        next: "fallback",
      };
    }
    return { error: "AI 서버에 연결하지 못했습니다.", status: 502, label: "연결 실패", next: "fallback" };
  }
}

/** 모델마다 한 번씩만 순서대로 호출한다. 같은 모델은 재시도하지 않는다. */
async function callGemini(
  apiKey: string,
  stage: Stage,
  prompt: Prompt,
  responseSchema: object
): Promise<GeminiResult> {
  const deadline = Date.now() + TOTAL_BUDGET;
  const models = resolveModels(stage);
  const tried: { model: string; label: string }[] = [];
  let failure: Failure | null = null;
  let salvaged: Parsed | null = null;

  for (const [index, model] of models.entries()) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_ATTEMPT) break;
    const reserve = FALLBACK_RESERVE * Math.min(2, models.length - 1 - index);
    const timeout = Math.max(MIN_ATTEMPT, Math.min(STAGES[stage].attemptTimeout, remaining - reserve));
    const result = await requestDraft(apiKey, model, timeout, stage, prompt, responseSchema);
    if (!("error" in result)) return result;
    failure = result;
    salvaged ??= result.salvaged ?? null;
    tried.push({ model, label: result.label });
    if (result.next === "stop") break;
  }

  if (salvaged) return salvaged;
  if (!failure) return { error: "호출할 AI 모델이 없습니다.", status: 500 };
  const detail = `[시도 모델: ${tried.map((t) => t.model).join(" → ")} / 상태: ${tried.map((t) => t.label).join(" → ")}]${failure.origin ? ` [구글 응답 원문: ${failure.origin}]` : ""}`;
  console.error("Gemini 호출 실패", detail, failure.error);
  return { error: failure.error, status: failure.status, detail };
}

const fail = (error: string, status: number, detail?: string) => NextResponse.json({ error, detail }, { status });

export async function POST(req: NextRequest) {
  try {
    const { accessCode, action, scope: rawScope, input: rawInput, draft: rawDraft } = await req.json();

    const auth = verifyAccessCode(accessCode);
    if (!auth.valid) {
      return fail("접속 비밀번호가 올바르지 않습니다. 관리자에게 발급받은 코드를 입력하세요.", 401);
    }

    const isAdmin = auth.role === "admin";
    const ownBrand = getBrandByRole(auth.role);
    if (!isAdmin && !ownBrand) {
      return fail(`"${auth.role}" 계정에 연결된 업체가 없습니다. 관리자에게 문의하세요.`, 403);
    }

    if (action === "verify") {
      return NextResponse.json({ valid: true, role: isAdmin ? "admin" : ownBrand?.id });
    }

    const input = parseInput(rawInput);
    if (typeof input === "string") return fail(input, 400);
    if (!isAdmin && input.brandId !== ownBrand?.id) {
      return fail("배정된 업체의 글만 생성할 수 있습니다.", 403);
    }

    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) return fail("GEMINI_API_KEY가 설정되지 않았습니다.", 500);

    // "fix"는 배포 전에 열어 둔 화면이 보내는 이전 이름이다.
    if (action === "review" || action === "fix") {
      const scope = rawScope === "full" ? "full" : "issues";
      const received = toDraft(rawDraft);
      if (!received) return fail("검수할 원고가 없습니다.", 400);
      // 배포 전에 열어 둔 화면은 끝인사를 보내지 않는다. 직접 비운 끝인사는 그대로 둔다.
      const draft: Draft = typeof rawDraft.farewell === "string" ? received : { ...received, farewell: farewell(input) };
      const issues = fixableIssues(validateDraft(draft, input));
      if (scope === "issues" && !issues.length) return NextResponse.json({ draft });

      const result = await callGemini(apiKey, "review", buildReviewPrompt(input, draft, issues, scope), DRAFT_SCHEMA);
      if ("error" in result) return fail(result.error, result.status, result.detail);

      // 걸린 항목만 보완할 때는 지적되지 않은 필드를 AI가 바꿨더라도 원본을 유지한다.
      const touched = new Set<keyof Draft>(scope === "full" ? ["body", "ctaLine", "hashtags"] : issues.map((i) => i.field));
      // 정보성 글의 이미지 위치 태그는 검수 과정에서 바뀌거나 사라져도 원래대로 되돌린다.
      const fixed = input.mode === "info" ? { ...result.draft, body: cleanInfoBody(keepSlots(draft.body, result.draft.body), input) } : { ...result.draft, body: placeFieldTags(result.draft.body, input, fieldTagsIn(draft.body)) };
      // 교정하면서 본문이 불어나거나 없던 사실이 붙으면 원래 본문을 지킨다.
      const regression = touched.has("body") ? findRegression(draft.body, fixed.body, input) : null;
      const merged: Draft = {
        title: draft.title,
        body: touched.has("body") && !regression ? fixed.body : draft.body,
        ctaLine: omitsCta(input) ? "" : touched.has("ctaLine") ? fixed.ctaLine : draft.ctaLine,
        farewell: draft.farewell,
        hashtags: replaceRepairTags(touched.has("hashtags") && fixed.hashtags.length ? fixed.hashtags : draft.hashtags, input.brandId),
      };
      if (input.mode === "field") merged.body = placeFieldTags(merged.body, input);
      else merged.hashtags = merged.hashtags.filter((t) => !isPromoTag(t)).map((t) => fixInfoTerms(t, input));
      return NextResponse.json({
        draft: merged,
        isBodyRejected: regression !== null,
        notice: regression ? `검수본의 본문은 적용하지 않고 이전 본문을 그대로 두었습니다. AI 다시 검수를 누르거나 직접 고쳐 주세요.\n[검수본 제외 사유: ${regression}]` : undefined,
      });
    }

    const result = await callGemini(apiKey, "draft", buildDraftPrompt(input), generateSchema(input));
    if ("error" in result) return fail(result.error, result.status, result.detail);
    const draft: Draft = { ...result.draft, title: input.mode === "info" ? input.topic : input.title, farewell: farewell(input) };
    draft.hashtags = replaceRepairTags(draft.hashtags, input.brandId);
    if (omitsCta(input)) draft.ctaLine = "";
    // AI가 태그를 빠뜨리거나 다른 곳에 두어도 [썸네일], [전후 비교 사진] 2개, [문의 링크]를 정해진 자리에 둔다.
    if (input.mode === "field") {
      const body = input.videoSlots ? draft.body : withoutVideoTags(draft.body);
      draft.body = placeFieldTags(fixTileTerms(body, input), input, newFieldTags(input));
      draft.ctaLine = fixTileTerms(draft.ctaLine, input);
    }
    if (input.mode === "info") draft.hashtags = draft.hashtags.filter((t) => !isPromoTag(t)).map((t) => fixInfoTerms(t, input));
    // 썸네일과 카드에 찍히는 글자도 본문과 같은 용어로 맞춘다.
    const visualText = (value: unknown): unknown =>
      input.mode === "info" && value !== undefined ? JSON.parse(fixInfoTerms(JSON.stringify(value), input)) : value;
    const thumbnail = resolveThumbnail(visualText(result.raw.thumbnail), input, draft);
    if (input.mode === "field") return NextResponse.json({ draft, thumbnail });

    const visuals = normalizeSlots(draft.body, parseCards(visualText(result.raw.infoCards), input.cardCount));
    const body = cleanInfoBody(visuals.body, input);
    const descs = visualText({ thumbnailDesc: result.raw.thumbnailDesc, photoDescs: result.raw.photoDescs }) as Record<string, unknown>;
    return NextResponse.json({
      draft: { ...draft, body },
      imageDescs: resolveImageDescs(descs, input, photoSlots(body), visuals.photoOrder),
      thumbnail,
      infoCards: visuals.cards,
      photoGuides: [],
      notice: result.salvaged ? "AI 응답 형식이 깨져 본문만 가져왔습니다. 해시태그를 확인해 주세요." : undefined,
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "서버 오류", 500);
  }
}
