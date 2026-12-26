import type { Draft, GenerateInput } from "../config/brands";
import { fixTileTerms, lockBody } from "./bodyRules";
import { placeFieldTags } from "./fieldTags";
import type { ImageDescs } from "./imageDescs";
import type { InfoCard } from "./infoCards";
import type { PhotoGuide } from "./slotTags";
import type { Thumbnail } from "./thumbnail";
import { fixableIssues, hasError, validateDraft, type Issue } from "./validator";

export type ApiReply =
  | { ok: true; draft: Draft; thumbnail?: Thumbnail; infoCards?: InfoCard[]; photoGuides?: PhotoGuide[]; imageDescs?: ImageDescs; notice?: string; isBodyRejected?: boolean }
  | { ok: false; error: string; detail?: string };

/** full: 전체 기준으로 검수, issues: 검증에 걸린 항목만 보완 */
export type ReviewScope = "full" | "issues";

export type Call = (payload: object) => Promise<ApiReply>;

export type ReviewResult = {
  draft: Draft;
  /** 검수 API가 끝까지 성공했는지 */
  ok: boolean;
  /** 검수본이 제외돼 이전 본문이 그대로 남았는지 */
  isRejected: boolean;
  /** 추가로 부른 재보완 횟수 */
  retries: 0 | 1;
  /** 화면에 띄울 안내. 둘째 줄부터는 작게 표시한다. */
  message: string;
};

export const REVIEW_FAILED = "자동 검수 단계 실패 — 아래 AI 다시 검수를 눌러 주세요";

const failure = (reply: { error: string; detail?: string }) =>
  [REVIEW_FAILED, [reply.error, reply.detail].filter(Boolean).join(" ")].join("\n");

const score = (issues: Issue[]) =>
  fixableIssues(issues).reduce((sum, i) => sum + (i.severity === "ERROR" ? 100 : 1), 0);

const finish = (draft: Draft, input: GenerateInput): Draft => ({
  ...draft,
  body: placeFieldTags(fixTileTerms(draft.body, input), input),
  ctaLine: fixTileTerms(draft.ctaLine, input),
});

/** 재작성으로도 남은 어미 쏠림과 명사형 종결을 직접 고친 최종 원고 */
const lock = (draft: Draft, input: GenerateInput): Draft => finish({ ...draft, body: lockBody(draft.body, input) }, input);

/** AI 검수를 한 번 부른다. 실패하거나 결과가 나빠지면 받은 원고를 그대로 돌려준다. */
export async function reviewOnce(
  call: Call,
  input: GenerateInput,
  draft: Draft,
  scope: ReviewScope
): Promise<Omit<ReviewResult, "retries">> {
  const reply = await call({ action: "review", scope, input, draft });
  if (!reply.ok) return { draft, ok: false, isRejected: false, message: failure(reply) };
  const reviewed = finish(reply.draft, input);
  const [before, after] = [validateDraft(draft, input), validateDraft(reviewed, input)];
  const isWorse = (hasError(after) && !hasError(before)) || (scope === "issues" && score(after) > score(before));
  if (isWorse) return { draft, ok: true, isRejected: true, message: "검수본이 원고보다 나빠져 적용하지 않았습니다." };
  return { draft: reviewed, ok: true, isRejected: reply.isBodyRejected === true, message: reply.notice ?? "" };
}

/** 화면의 'AI 다시 검수'. 검수본이 적용됐으면 자동 검수와 똑같이 마지막 고침까지 한다. */
export async function recheck(call: Call, input: GenerateInput, draft: Draft): Promise<Omit<ReviewResult, "retries">> {
  const result = await reviewOnce(call, input, draft, "full");
  return result.ok && !result.isRejected ? { ...result, draft: lock(result.draft, input) } : result;
}

/** 초안을 검수하고, 고칠 수 있는 항목이 남았을 때만 한 번 더 보완한다. */
export async function autoReview(
  call: Call,
  input: GenerateInput,
  draft: Draft,
  onFinal: (reviewed: Draft) => void
): Promise<ReviewResult> {
  const first = await reviewOnce(call, input, draft, "full");
  if (!first.ok) return { ...first, draft: lock(first.draft, input), retries: 0 };
  onFinal(first.draft);
  if (!fixableIssues(validateDraft(first.draft, input)).length) return { ...first, draft: lock(first.draft, input), retries: 0 };
  const second = await reviewOnce(call, input, first.draft, "issues");
  // 한 번이라도 적용됐으면 본문은 검수를 거친 것이다.
  return { ...second, isRejected: first.isRejected && second.isRejected, draft: lock(second.draft, input), retries: 1 };
}
