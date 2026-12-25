"use client";
import Image from "next/image";
import type { Brand } from "@/config/brands";
import { checkImageText } from "@/lib/imageText";
import {
  DESCRIPTION_MAX,
  IMAGE_NOTICE,
  IMAGE_OUTPUTS,
  IMAGE_STYLES,
  type ImageStyle,
} from "@/lib/imageStyles";
import { infoFileName, type InfoNaming } from "@/lib/infoFileName";
import ImageIssues from "./ImageIssues";
import type { DetailedSlot } from "./InfoVisuals";
import { saveBlob } from "./saveBlob";
import type { InfoImages } from "./useInfoImages";

const buttonClass =
  "rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed";

type Props = {
  /** 지금 선택한 업체가 아니라 이 글의 업체 */
  brand: Brand;
  topic: string;
  naming: InfoNaming;
  slots: DetailedSlot[];
  /** 자동 검수 중에는 사진 설명이 바뀔 수 있어 생성을 막는다. */
  busy: boolean;
  images: InfoImages;
  /** 만든 사진을 썸네일 배경으로 보낸다. */
  onUse: (key: string) => void;
};

export default function InfoImageMaker({ brand, topic, naming, slots, busy, images, onUse }: Props) {
  const { w, h } = IMAGE_OUTPUTS[brand.id];
  const { style, setStyle, shots, loading, isQueued, isWorking, update, generate, stop } = images;

  const read = ({ n, caption, detail }: DetailedSlot) => {
    const description = shots[n]?.description ?? (detail || caption);
    const issues = checkImageText([description], { brandId: brand.id, topic, hidesBrand: false });
    return { description, issues, blocked: issues.some((i) => i.severity === "ERROR") };
  };
  /** 아직 만들지 않았고 설명에 문제가 없는 사진 */
  const rest = slots.flatMap((slot) => {
    const { n } = slot;
    const { description, blocked } = read(slot);
    return shots[n]?.image || blocked || !description.trim() ? [] : [{ key: String(n), description }];
  });

  const copyNotice = async (n: number) => {
    try {
      await navigator.clipboard.writeText(IMAGE_NOTICE);
      update(String(n), { note: "안내 문구를 복사했습니다." });
    } catch {
      update(String(n), { note: "클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요." });
    }
  };

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold">사진 {slots.length > 1 ? `1~${slots.length} ` : ""}이미지 만들기</h2>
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
            disabled={isWorking}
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

      {slots.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || isWorking || !rest.length}
            onClick={() => generate(rest)}
            className={buttonClass}
          >
            {isQueued ? "순서대로 만드는 중..." : `남은 사진 순서대로 생성 (${rest.length}장)`}
          </button>
          {isQueued && <button type="button" onClick={stop} className={buttonClass}>이번 장까지만 만들고 멈추기</button>}
          <span className="text-xs text-slate-600">1장씩 차례로 요청하고, 실패하면 거기서 멈춥니다. 장수만큼 요금이 듭니다.</span>
        </div>
      )}

      {!slots.length && <p className="text-xs text-slate-500">본문에 [사진1: 설명] 태그가 없습니다.</p>}
      {slots.map((slot) => {
        const { n, caption, detail: imageDetail } = slot;
        const shot = shots[n] ?? {};
        const { description, issues, blocked } = read(slot);
        const isLoading = loading === String(n);
        const [error, ...detail] = (shot.error ?? "").split("\n");
        return (
          <div key={n} className="space-y-2 rounded-lg border border-slate-200 p-3">
            <label className="block text-xs font-medium">
              <span className="mb-1 block text-sm font-semibold">사진 {n}</span>
              <textarea
                rows={4}
                maxLength={DESCRIPTION_MAX}
                value={description}
                disabled={busy || isLoading || isQueued}
                onChange={(e) => update(String(n), { description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-normal"
              />
              <span className="mt-1 block font-normal text-slate-500">여기서 고친 설명은 이미지에만 쓰이고 본문은 바뀌지 않습니다.
                {imageDetail && description === imageDetail && <span className="ml-1 text-emerald-700">AI용 상세 묘사 자동 적용됨</span>}
              </span>
            </label>
            <ImageIssues issues={issues} />

            {shot.image && (
              <Image
                src={shot.image.url}
                alt={`사진 ${n} 미리보기: ${caption}`}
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
                disabled={busy || isWorking || blocked || !description.trim()}
                onClick={() => generate([{ key: String(n), description }])}
                className={buttonClass}
              >
                {isLoading ? "만드는 중... (최대 1분)" : shot.image || shot.error ? "재생성" : "이미지 1장 생성"}
              </button>
              <button
                type="button"
                disabled={!shot.image || isLoading || blocked || !!shot.error}
                onClick={() => shot.image && saveBlob(shot.image.blob, infoFileName(naming, { kind: "image", n }, "jpg"))}
                className={buttonClass}
              >
                JPG 저장
              </button>
              <button type="button" disabled={!shot.image} onClick={() => onUse(String(n))} className={buttonClass}>
                썸네일에 넣기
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
