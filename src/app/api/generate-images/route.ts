import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getBrand, getBrandByRole } from "@/config/brands";
import { verifyAccessCode } from "@/lib/accessCode";
import { DEFAULT_IMAGE_MODEL, classifyImageError, readImage, type ImageFailure } from "@/lib/imageApi";
import { DEFAULT_IMAGE_STYLES, DESCRIPTION_MAX, IMAGE_OUTPUTS, buildImagePrompt, cleanImageText, isImageStyle, type ImageOutput } from "@/lib/imageStyles";

export const maxDuration = 60;

/** 60초 안에 크기 조절과 응답까지 끝나도록 남겨 둔 시간을 뺀 값 */
const REQUEST_TIMEOUT = 50000;
/** Vercel 응답 한도 4.5MB보다 넉넉히 작게 잡는다. */
const MAX_BYTES = 3 * 1024 * 1024;
/** 업체별 기본 품질로도 용량을 넘을 때 차례로 낮추는 품질 */
const FALLBACK_QUALITIES = [74, 60];

const fail = ({ error, status, detail }: ImageFailure) => NextResponse.json({ error, detail }, { status });

/** 업체별 크기의 JPEG로 맞춘다. base64로 감싸지 않고 파일 그대로 돌려주므로 용량이 늘지 않는다. */
async function toJpeg(source: Buffer, output: ImageOutput): Promise<Buffer | null> {
  const resized = sharp(source).rotate().flatten({ background: "#ffffff" }).resize(output.w, output.h, { fit: "cover" });
  for (const quality of [output.quality, ...FALLBACK_QUALITIES]) {
    const jpeg = await resized.clone().jpeg({ quality, mozjpeg: true }).toBuffer();
    if (jpeg.length <= MAX_BYTES) return jpeg;
  }
  return null;
}

/** 정보성 글의 사진 1장을 만든다. 재시도하지 않으므로 한 번 누르면 한 번만 과금된다. */
export async function POST(req: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    payload = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return fail({ error: "요청 형식이 올바르지 않습니다.", status: 400 });
  }

  const auth = verifyAccessCode(typeof payload.accessCode === "string" ? payload.accessCode : "");
  if (!auth.valid) return fail({ error: "접속 비밀번호가 올바르지 않습니다. 다시 로그인해 주세요.", status: 401 });
  if (payload.mode !== "info") return fail({ error: "이미지 생성은 정보성 글에서만 쓸 수 있습니다.", status: 403 });

  const brand = getBrand(payload.brandId);
  if (!brand) return fail({ error: "업체를 선택하세요.", status: 400 });
  if (auth.role !== "admin" && getBrandByRole(auth.role)?.id !== brand.id) {
    return fail({ error: "배정된 업체의 이미지만 만들 수 있습니다.", status: 403 });
  }
  const description = cleanImageText(payload.description, DESCRIPTION_MAX);
  if (!description) return fail({ error: "사진 설명을 입력하세요.", status: 400 });

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return fail({ error: "서버에 GEMINI_API_KEY가 설정되지 않았습니다.", status: 500 });
  const model = (process.env.IMAGE_MODEL || "").trim().replace(/^models\//, "") || DEFAULT_IMAGE_MODEL;
  if (!/^[\w.-]+$/.test(model)) return fail({ error: "서버의 IMAGE_MODEL 값이 올바르지 않습니다.", status: 500 });

  const output = IMAGE_OUTPUTS[brand.id];
  const prompt = buildImagePrompt({
    brandId: brand.id,
    topic: cleanImageText(payload.topic, 200),
    description,
    style: isImageStyle(payload.style) ? payload.style : DEFAULT_IMAGE_STYLES[brand.id],
    slot: Number.isInteger(payload.slot) ? Number(payload.slot) : 0,
  });

  let data;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: output.aspect } },
      }),
    });
    const raw = await res.text();
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
    if (!res.ok) {
      const failure = classifyImageError(res.status, data?.error, model);
      console.error("이미지 생성 실패", model, res.status, failure.detail ?? "");
      return fail(failure);
    }
  } catch (e) {
    const isTimeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return fail(
      isTimeout
        ? { error: `이미지 생성이 ${REQUEST_TIMEOUT / 1000}초를 넘어 멈췄습니다. 다시 시도해 주세요.`, status: 504 }
        : { error: "이미지 서버에 연결하지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.", status: 502 }
    );
  }

  const image = readImage(data);
  if ("error" in image) return fail(image);
  try {
    const jpeg = await toJpeg(Buffer.from(image.data, "base64"), output);
    if (!jpeg) return fail({ error: "이미지 용량이 너무 커서 돌려주지 못했습니다. 다시 만들어 주세요.", status: 502 });
    return new Response(new Uint8Array(jpeg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Image-Model": model },
    });
  } catch {
    return fail({ error: "받은 이미지를 변환하지 못했습니다. 다시 만들어 주세요.", status: 502 });
  }
}
