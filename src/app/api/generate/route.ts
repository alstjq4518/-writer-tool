import { NextRequest, NextResponse } from "next/server";
import {
  FACT_FIELDS,
  LIMITS,
  SLOTS,
  getBrand,
  getBrandByRole,
  type BrandId,
  type Draft,
  type Facts,
  type FieldInput,
  type GenerateInput,
} from "@/config/brands";
import { MEMO_MAX, sanitizeText } from "@/lib/memoParser";
import { buildDraftPrompt, buildFixPrompt, type Prompt } from "@/lib/promptBuilder";
import { resolveThumbnail, thumbnailSchema } from "@/lib/thumbnail";
import { fixableIssues, validateDraft } from "@/lib/validator";

export const maxDuration = 60;

type GeminiModelInfo = {
  name?: string;
  supportedGenerationMethods?: string[];
};

let cachedFlashModels: { list: string[]; expiresAt: number } | null = null;

function parseFlashScore(modelId: string): number {
  const match = modelId.match(/gemini-(\d+)(?:\.(\d+))?-flash/i);
  if (!match) return 0;
  const major = Number(match[1] || 0);
  const minor = Number(match[2] || 0);
  let score = major * 100 + minor;
  if (/lite/i.test(modelId)) score -= 5;
  return score;
}

async function resolveFastFlashModels(apiKey: string): Promise<string[]> {
  const now = Date.now();
  if (cachedFlashModels && cachedFlashModels.expiresAt > now && cachedFlashModels.list.length > 0) {
    return cachedFlashModels.list;
  }

  const defaults = ["gemini-flash-latest", "gemini-3.8-flash"];

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models",
      {
        cache: "no-store",
        headers: { "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return defaults;

    const data = await res.json();
    const models: GeminiModelInfo[] = Array.isArray(data?.models) ? data.models : [];

    const stableFlash = models
      .filter(
        (m) =>
          typeof m.name === "string" &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent")
      )
      .map((m) => (m.name || "").replace(/^models\//, ""))
      .filter(
        (id) =>
          /^gemini-\d+(\.\d+)?-flash(-lite)?$/i.test(id) &&
          !/exp|preview|thinking|audio|live/i.test(id)
      );

    stableFlash.sort((a, b) => parseFlashScore(b) - parseFlashScore(a));

    const result = Array.from(
      new Set([...stableFlash, "gemini-flash-latest", "gemini-pro-latest"])
    ).slice(0, 5);
    cachedFlashModels = { list: result, expiresAt: now + 60 * 60 * 1000 };
    return result;
  } catch {
    return defaults;
  }
}

function verifyAccessCode(code: string): { valid: boolean; role: string } {
  const raw = process.env.WRITER_PASSWORDS || "";
  const input = (code || "").trim();
  if (!raw || !input) return { valid: false, role: "" };

  const pairs = raw.split(",").map((item) => item.trim()).filter(Boolean);
  for (const pair of pairs) {
    const idx = pair.indexOf(":");
    if (idx === -1) continue;
    const role = pair.slice(0, idx).trim();
    const pw = pair.slice(idx + 1).trim();
    if (pw && pw === input) {
      return { valid: true, role };
    }
  }
  return { valid: false, role: "" };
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

const withThumbnail = (brandId: BrandId) => ({
  ...DRAFT_SCHEMA,
  properties: { ...DRAFT_SCHEMA.properties, thumbnail: thumbnailSchema(brandId) },
  required: [...DRAFT_SCHEMA.required, "thumbnail"],
});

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
  [/깨끗히/g, "깨끗이"],
  [/진행후/g, "진행 후"],
  // 제외 표현이 섞여 나와도 순화된 말로 바꾼다.
  [/철거/g, "분리"],
];

function parseDraft(text: string): { draft: Draft; thumbnail: unknown } | null {
  try {
    const json = TEXT_FIXES.reduce((t, [pattern, to]) => t.replace(pattern, to), text);
    const parsed = JSON.parse(json.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    const draft = toDraft(parsed);
    return draft && { draft, thumbnail: parsed.thumbnail };
  } catch {
    return null;
  }
}

/** 요청 본문을 검증한다. 문제가 있으면 사용자에게 보여줄 메시지를 돌려준다. */
function parseInput(raw: unknown): GenerateInput | string {
  const v = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const brand = getBrand(v.brandId);
  if (!brand) return "업체를 선택하세요.";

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
      warmup: v.warmup === true,
    };
  }

  const item = brand.items.find((i) => i.id === v.itemId);
  if (v.itemId && !item) return `${brand.name}에서 취급하지 않는 품목입니다.`;

  // 업체명과 금지 표현은 화면에서 지우고 보내지만, AI에 넘기기 전에 서버에서 한 번 더 걸러낸다.
  const safe = (value: unknown, max?: number) => sanitizeText(str(value, max));
  const memo = safe(v.memo, MEMO_MAX);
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

  return {
    mode: "field",
    brandId: brand.id,
    memo,
    itemId: item?.id ?? "",
    title: str(v.title, 200),
    keyword: safe(v.keyword, 50),
    region,
    location: safe(v.location, 200),
    facts,
    photoCount,
    slots: { a: slots.a, b: slots.b, c: slots.c },
    warmup: v.warmup === true,
  };
}

/** thumbnail은 AI가 준 원본이라 resolveThumbnail로 정리해서 써야 한다. */
type GeminiResult = { draft: Draft; thumbnail: unknown } | { error: string; status: number; detail?: string };

// maxDuration(60초) 안에서 예비 모델까지 쓸 수 있도록 시간을 나눈다.
const TOTAL_BUDGET = 56000;
const ATTEMPT_TIMEOUT = 34000;
const FALLBACK_RESERVE = 20000;
const RETRY_DELAY = 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
  /** retry: 같은 모델로 1회 재시도, fallback: 예비 모델로 전환, stop: 다시 해도 소용없는 오류 */
  next: "retry" | "fallback" | "stop";
};

/** 구글 오류 메시지를 짧게 줄이고 API 키로 보이는 값은 가린다. */
function shortReason(body: GeminiErrorBody | undefined): string {
  const text = [body?.status, body?.message].filter(Boolean).join(": ") || "사유 없음";
  return text.replace(/AIza[\w-]+/g, "(키 숨김)").replace(/\s+/g, " ").slice(0, 160);
}

function classifyFailure(status: number, body: GeminiErrorBody | undefined): Failure {
  const message = body?.message ?? "";
  const reason = shortReason(body);
  const label = String(status);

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
    return { error: "AI 서버 혼잡으로 실패했습니다. 잠시 후 다시 눌러주세요.", status: 503, label, next: "retry" };
  }
  if (status === 401 || status === 403 || /api key/i.test(message)) {
    return { error: `API 키 인증·권한 오류(${status})입니다. ${reason}`, status, label, next: "stop" };
  }
  if (status === 404 || /not found|not supported/i.test(message)) {
    cachedFlashModels = null;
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
  prompt: Prompt,
  temperature: number,
  responseSchema: object
): Promise<{ draft: Draft; thumbnail: unknown } | Failure> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(timeout),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: "user", parts: [{ text: prompt.user }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: 8192,
          responseMimeType: "application/json",
          responseSchema,
          // 단계가 높을수록 응답이 느려져 시간 초과가 나기 쉽다.
          thinkingConfig: { thinkingLevel: "LOW" },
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
    if (!res.ok) return classifyFailure(res.status, data?.error);

    const candidate = data?.candidates?.[0];
    const text =
      candidate?.content?.parts
        ?.map((p: { text?: string }) => p.text || "")
        .join("")
        .trim() || "";
    const parsed = parseDraft(text);
    if (parsed) return parsed;
    const finish = candidate?.finishReason ?? data?.promptFeedback?.blockReason ?? "내용 없음";
    return {
      error: `AI 응답을 글로 읽지 못했습니다(${finish}). 다시 시도해 주세요.`,
      status: 502,
      label: `형식 오류 ${finish}`,
      next: "fallback",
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

/** 한 번 누를 때 최대 3회 호출한다: 기본 모델, 과부하일 때만 1회 재시도, 예비 모델 1회 */
async function callGemini(
  apiKey: string,
  prompt: Prompt,
  temperature: number,
  responseSchema: object
): Promise<GeminiResult> {
  const deadline = Date.now() + TOTAL_BUDGET;
  const [primary, ...others] = await resolveFastFlashModels(apiKey);
  // "-latest"는 기본 모델과 같은 모델을 가리킬 수 있어 버전이 적힌 모델을 먼저 고른다.
  const fallback = others.find((m) => !m.endsWith("-latest")) ?? others[0];

  const tried: { model: string; label: string }[] = [];
  const attempt = async (model: string, reserve: number) => {
    const timeout = Math.max(1000, Math.min(ATTEMPT_TIMEOUT, deadline - Date.now() - reserve));
    const result = await requestDraft(apiKey, model, timeout, prompt, temperature, responseSchema);
    if ("error" in result) tried.push({ model, label: result.label });
    return result;
  };

  let result = await attempt(primary, FALLBACK_RESERVE);
  if ("error" in result && result.next === "retry" && deadline - Date.now() > FALLBACK_RESERVE * 1.5) {
    await sleep(RETRY_DELAY);
    result = await attempt(primary, FALLBACK_RESERVE);
  }
  if ("error" in result && result.next !== "stop" && fallback) {
    result = await attempt(fallback, 0);
  }
  if (!("error" in result)) return result;

  const detail = `[시도 모델: ${tried.map((t) => t.model).join(" → ")} / 상태: ${tried.map((t) => t.label).join(" → ")}]`;
  console.error("Gemini 호출 실패", detail, result.error);
  return { error: result.error, status: result.status, detail };
}

const fail = (error: string, status: number, detail?: string) => NextResponse.json({ error, detail }, { status });

export async function POST(req: NextRequest) {
  try {
    const { accessCode, action, input: rawInput, draft: rawDraft } = await req.json();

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

    if (action === "fix") {
      const draft = toDraft(rawDraft);
      if (!draft) return fail("교정할 원고가 없습니다.", 400);
      const issues = fixableIssues(validateDraft(draft, input));
      if (!issues.length) return NextResponse.json({ draft });

      const result = await callGemini(apiKey, buildFixPrompt(input, draft, issues), 0.2, DRAFT_SCHEMA);
      if ("error" in result) return fail(result.error, result.status, result.detail);

      // 지적되지 않은 필드는 AI가 바꿨더라도 원본을 유지한다.
      const touched = new Set(issues.map((i) => i.field));
      const fixed = result.draft;
      const merged: Draft = {
        title: draft.title,
        body: touched.has("body") ? fixed.body : draft.body,
        ctaLine: input.warmup ? "" : touched.has("ctaLine") ? fixed.ctaLine : draft.ctaLine,
        hashtags: touched.has("hashtags") ? fixed.hashtags : draft.hashtags,
      };
      return NextResponse.json({ draft: merged });
    }

    const result = await callGemini(apiKey, buildDraftPrompt(input), 0.7, withThumbnail(input.brandId));
    if ("error" in result) return fail(result.error, result.status, result.detail);
    const draft: Draft = { ...result.draft, title: input.mode === "info" ? input.topic : input.title };
    return NextResponse.json({
      draft: input.warmup ? { ...draft, ctaLine: "" } : draft,
      thumbnail: resolveThumbnail(result.thumbnail, input, draft),
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "서버 오류", 500);
  }
}
