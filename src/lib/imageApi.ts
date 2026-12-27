/** 이미지 생성 응답을 읽고 실패 사유를 나누는 함수. 서버의 이미지 전용 API에서만 쓴다. */

/** IMAGE_MODEL이 없을 때 쓰는 모델. 정식 모델 가운데 가장 빠르고 저렴하다. */
export const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

export type ImageFailure = { error: string; status: number; detail?: string };

type ApiError = { message?: string; status?: string };
type Part = { text?: string; thought?: boolean; inlineData?: { mimeType?: string; data?: string } };
type ApiReply = {
  error?: ApiError;
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: Part[] } }[];
} | null;

/** 구글 오류 원문을 한 줄로 줄이고 API 키로 보이는 값은 가린다. */
const reasonOf = (error: ApiError | undefined) =>
  [error?.status, error?.message].filter(Boolean).join(": ").replace(/(?:AIza|AQ\.)[\w.-]+/g, "(키 숨김)").replace(/\s+/g, " ").slice(0, 500) || undefined;

export function classifyImageError(status: number, error: ApiError | undefined, model: string): ImageFailure {
  const message = error?.message ?? "";
  const detail = reasonOf(error);
  // 원문에 API key라는 말이 있어도 키 오류로 읽지 않게 먼저 본다.
  if (status === 402) {
    return { error: "Gemini 선불 크레딧이 소진됐습니다(402). Google AI Studio의 Billing에서 잔액을 확인하고 충전해 주세요.", status, detail: `HTTP 402 ${detail ?? "내용 없음"}` };
  }
  if (status === 401 || /api key|API_KEY/i.test(message)) {
    return { error: "Gemini API 키가 올바르지 않습니다. 서버의 GEMINI_API_KEY 설정을 확인하세요.", status: 502, detail };
  }
  if (/billing|FAILED_PRECONDITION/i.test(`${error?.status} ${message}`) && status !== 429) {
    return { error: "결제 설정이 필요합니다. Google AI Studio에서 이 키의 결제 상태를 확인하세요.", status: 502, detail };
  }
  if (status === 403) {
    return { error: "이 키에는 이미지 모델을 쓸 권한이 없습니다(403). 결제 설정과 키 권한을 확인하세요.", status: 502, detail };
  }
  if (status === 429) {
    // 무료 요금제에 이미지 모델이 없으면 한도가 0으로 온다. 기다려도 풀리지 않는다.
    return /limit:\s*0(?!\d)/.test(message)
      ? { error: "이 키의 요금제에서는 이미지 모델을 쓸 수 없습니다(429, 한도 0). 유료 결제를 연결해야 합니다.", status: 429, detail }
      : { error: "이미지 생성 한도를 넘었습니다(429). 잠시 후 다시 시도하거나 사용 한도를 확인하세요.", status: 429, detail };
  }
  if (status === 404 || /not found|not supported/i.test(message)) {
    return { error: `이미지 모델 "${model}"을(를) 찾을 수 없습니다. 서버의 IMAGE_MODEL 값을 확인하세요.`, status: 502, detail };
  }
  if (status === 400) return { error: "이미지 요청 형식을 모델이 받아들이지 않았습니다(400). IMAGE_MODEL이 이미지 모델인지 확인하세요.", status: 502, detail };
  return { error: `이미지 서버가 혼잡하거나 오류가 났습니다(${status}). 잠시 후 다시 시도해 주세요.`, status: 503, detail };
}

const BLOCKED = /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII|OTHER/;

/** 완성된 이미지의 base64를 꺼낸다. 중간 생각 이미지는 건너뛴다. */
export function readImage(reply: ApiReply): { data: string } | ImageFailure {
  const candidate = reply?.candidates?.[0];
  const image = candidate?.content?.parts?.findLast((p) => !p.thought && p.inlineData?.data && /^image\//.test(p.inlineData.mimeType ?? "image/"));
  if (image?.inlineData?.data) return { data: image.inlineData.data };
  const reason = reply?.promptFeedback?.blockReason ?? candidate?.finishReason ?? "";
  if (BLOCKED.test(reason)) {
    return { error: "안전 필터에 막혀 이미지를 만들지 못했습니다. 설명을 더 단순하게 바꿔 다시 시도해 주세요.", status: 422, detail: reason };
  }
  return { error: "AI가 이미지를 돌려주지 않았습니다. 설명을 조금 바꿔 다시 시도해 주세요.", status: 502, detail: reason || undefined };
}
