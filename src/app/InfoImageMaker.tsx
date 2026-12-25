"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Brand } from "@/config/brands";
import { checkImageText } from "@/lib/imageText";
import {
  DEFAULT_IMAGE_STYLE,
  DESCRIPTION_MAX,
  IMAGE_NOTICE,
  IMAGE_OUTPUTS,
  IMAGE_STYLES,
  type ImageStyle,
} from "@/lib/imageStyles";
import type { PhotoSlot } from "@/lib/slotTags";
import ImageIssues from "./ImageIssues";
import { saveBlob } from "./saveBlob";

const buttonClass =
  "rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed";

type Shot = {
  /** 직접 고친 설명. 고치지 않았으면 본문 태그의 설명을 따라간다. */
  description?: string;
  image?: { blob: Blob; url: string; model: string };
  error?: string;
  note?: string;
};

type Props = {
  accessCode: string;
  /** 지금 선택한 업체가 아니라 이 글의 업체 */
  brand: Brand;
  topic: string;
  slots: PhotoSlot[];
  /** 자동 검수 중에는 사진 설명이 바뀔 수 있어 생성을 막는다. */
  busy: boolean;
};

export default function InfoImageMaker({ accessCode, brand, topic, slots, busy }: Props) {
  const { w, h } = IMAGE_OUTPUTS[brand.id];
  const [style, setStyle] = useState<ImageStyle>(DEFAULT_IMAGE_STYLE);
  const [shots, setShots] = useState<Record<number, Shot>>({});
  const [loading, setLoading] = useState(0);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const update = (n: number, patch: Shot) => setShots((now) => ({ ...now, [n]: { ...now[n], ...patch } }));

  const generate = async (n: number, description: string) => {
    setLoading(n);
    update(n, { error: undefined, note: undefined });
    try {
      const res = await fetch("/api/generate-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode, mode: "info", brandId: brand.id, topic, description, style }),
      });
      if (!res.ok || !res.headers.get("Content-Type")?.startsWith("image/")) {
        const data = await res.json().catch(() => null);
        const error = data?.error || `서버가 응답을 끝내지 못했습니다(${res.status}). 잠시 후 다시 시도해 주세요.`;
        update(n, { error: [error, data?.detail].filter(Boolean).join("\n") });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      urls.current.add(url);
      const old = shots[n]?.image?.url;
      if (old) {
        URL.revokeObjectURL(old);
        urls.current.delete(old);
      }
      update(n, { image: { blob, url, model: res.headers.get("X-Image-Model") ?? "" } });
    } catch {
      update(n, { error: "네트워크 오류로 이미지를 받지 못했습니다. 연결을 확인하고 다시 시도해 주세요." });
    } finally {
      setLoading(0);
    }
  };

  const copyNotice = async (n: number) => {
    try {
      await navigator.clipboard.writeText(IMAGE_NOTICE);
      update(n, { note: "안내 문구를 복사했습니다." });
    } catch {
      update(n, { note: "클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요." });
    }
  };

  const save = (n: number, blob: Blob) => {
    const slug = Array.from(topic.replace(/[^\p{L}\p{N}]/gu, "")).slice(0, 10).join("");
    saveBlob(blob, `${brand.name}_${slug || "정보글"}_사진${n}.jpg`);
  };

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold">사진 1~3 이미지 만들기</h2>
      <p className="text-xs text-slate-600">
        {busy ? "자동 검수가 끝나면 만들 수 있습니다. 검수 중에는 사진 설명이 바뀔 수 있습니다." : "버튼을 누를 때마다 1장씩 만들고, 누를 때마다 API 요금이 듭니다."}
      </p>
      <p className="text-xs text-amber-800">새로고침하거나 새 글을 만들면 이미지가 사라집니다. 마음에 드는 이미지는 바로 저장하세요.</p>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="이미지 스타일">
        {(Object.keys(IMAGE_STYLES) as ImageStyle[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={style === value}
            disabled={loading !== 0}
            onClick={() => setStyle(value)}
            className={`rounded-md border px-3 py-1 text-xs cursor-pointer disabled:cursor-not-allowed ${
              style === value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-50"
            }`}
          >
            {IMAGE_STYLES[value]}
          </button>
        ))}
        <span className="text-xs text-slate-500">{brand.name} / {w}×{h}</span>
      </div>

      {!slots.length && <p className="text-xs text-slate-500">본문에 [사진1: 설명] 태그가 없습니다.</p>}
      {slots.map(({ n, caption }) => {
        const shot = shots[n] ?? {};
        const description = shot.description ?? caption;
        const issues = checkImageText([description], { brandId: brand.id, topic, hidesBrand: false });
        const blocked = issues.some((i) => i.severity === "ERROR");
        const isLoading = loading === n;
        const [error, ...detail] = (shot.error ?? "").split("\n");
        return (
          <div key={n} className="space-y-2 rounded-lg border border-slate-200 p-3">
            <label className="block text-xs font-medium">
              <span className="mb-1 block text-sm font-semibold">사진 {n}</span>
              <textarea
                rows={2}
                maxLength={DESCRIPTION_MAX}
                value={description}
                disabled={busy || isLoading}
                onChange={(e) => update(n, { description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-normal"
              />
              <span className="mt-1 block font-normal text-slate-500">여기서 고친 설명은 이미지에만 쓰이고 본문은 바뀌지 않습니다.</span>
            </label>
            <ImageIssues issues={issues} />

            {shot.image && (
              <Image
                src={shot.image.url}
                alt={`사진 ${n} 미리보기: ${description}`}
                width={w}
                height={h}
                unoptimized
                className="mx-auto block h-auto w-full max-w-md border border-slate-200"
              />
            )}
            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                {error}
                {detail.length > 0 && <span className="mt-1 block break-all text-red-600">{detail.join(" ")}</span>}
                {shot.image && <span className="mt-1 block">위 이미지는 이전에 만든 것입니다.</span>}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || loading !== 0 || blocked || !description.trim()}
                onClick={() => generate(n, description)}
                className={buttonClass}
              >
                {isLoading ? "만드는 중... (최대 1분)" : shot.image || shot.error ? "재생성" : "이미지 1장 생성"}
              </button>
              <button
                type="button"
                disabled={!shot.image || isLoading || blocked || !!shot.error}
                onClick={() => shot.image && save(n, shot.image.blob)}
                className={buttonClass}
              >
                JPG 저장
              </button>
              <button type="button" onClick={() => copyNotice(n)} className={buttonClass}>
                예시 이미지 안내 문구 복사
              </button>
            </div>
            <p className="text-xs text-slate-600">{IMAGE_NOTICE}</p>
            {shot.image?.model && <p className="text-xs text-slate-500">사용 모델: {shot.image.model}</p>}
            {shot.note && <p role="status" className="text-xs text-slate-600">{shot.note}</p>}
          </div>
        );
      })}
    </section>
  );
}
