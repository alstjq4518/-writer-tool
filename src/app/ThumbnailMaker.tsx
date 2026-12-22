"use client";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Noto_Sans_KR } from "next/font/google";
import type { Brand } from "@/config/brands";
import { THUMBNAIL_SPECS, findThumbnailProblem, type Thumbnail } from "@/lib/thumbnail";
import { THUMBNAIL_SIZE, drawThumbnail, loadThumbnailFont, thumbnailFileName } from "@/lib/thumbnailCanvas";

const notoSansKr = Noto_Sans_KR({ preload: false });
const FONT_FAMILY = notoSansKr.style.fontFamily;

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal";

type Photo = { image: HTMLImageElement; url: string };

const allText = (brand: Brand, text: Thumbnail) =>
  [brand.name, ...text.tags, text.titleLine1, text.titleLine2, text.category, text.title, text.subtitle, "|"].join(" ");

export default function ThumbnailMaker({ brand, initial, showBrand }: {
  brand: Brand;
  initial: Thumbnail;
  showBrand: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [text, setText] = useState(initial);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const spec = THUMBNAIL_SPECS[brand.id];

  const problems = [...text.tags, ...spec.fields.map((f) => text[f.key])]
    .map(findThumbnailProblem)
    .filter((p): p is string => p !== null);

  useEffect(() => {
    let cancelled = false;
    void loadThumbnailFont(FONT_FAMILY, allText(brand, text)).then(() => {
      if (!cancelled && canvasRef.current) {
        drawThumbnail(canvasRef.current, brand.id, text, photo?.image ?? null, FONT_FAMILY, showBrand);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [brand, text, photo, showBrand]);

  // 사진을 바꾸거나 화면을 떠날 때 이전 객체 URL을 해제한다.
  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  const loadPhoto = (file: File | undefined) => {
    if (!file) return;
    setError("");
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setPhoto({ image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setError("이미지를 열지 못했습니다. JPG, PNG, WebP 파일을 사용하세요. (아이폰 HEIC는 JPG로 변환 필요)");
    };
    image.src = url;
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    loadPhoto(e.dataTransfer.files[0]);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !photo || problems.length) return;
    setError("");
    // 방금 고친 문구까지 확실히 담기도록 저장 직전에 다시 그린다.
    await loadThumbnailFont(FONT_FAMILY, allText(brand, text));
    drawThumbnail(canvas, brand.id, text, photo.image, FONT_FAMILY, showBrand);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("이미지를 저장하지 못했습니다. 다시 시도해 주세요.");
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = thumbnailFileName(brand.name, text);
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      "image/jpeg",
      0.92
    );
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold">썸네일 만들기</h2>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`block cursor-pointer rounded-lg border border-dashed p-4 text-center text-sm focus-within:ring-2 focus-within:ring-slate-900 ${
          dragging ? "border-slate-900 bg-slate-100" : "border-slate-400 hover:bg-slate-50"
        }`}
      >
        {photo ? "다른 사진으로 바꾸기" : "현장 사진 1장을 선택하거나 여기로 끌어다 놓으세요"}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            loadPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>

      <canvas
        ref={canvasRef}
        width={THUMBNAIL_SIZE}
        height={THUMBNAIL_SIZE}
        role="img"
        aria-label={`${brand.name} 썸네일 미리보기`}
        className="mx-auto block aspect-square w-full max-w-md rounded-lg border border-slate-200 bg-slate-100"
      />

      {text.tags.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {text.tags.map((tag, i) => (
            <label key={i} className="text-xs font-medium">
              <span className="mb-1 block">태그 {i + 1}</span>
              <input
                value={tag}
                maxLength={12}
                onChange={(e) => setText({ ...text, tags: text.tags.map((t, n) => (n === i ? e.target.value : t)) })}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      )}
      {spec.fields.map((f) => (
        <label key={f.key} className="block text-xs font-medium">
          <span className="mb-1 block">{f.label}</span>
          <input
            value={text[f.key]}
            maxLength={60}
            onChange={(e) => setText({ ...text, [f.key]: e.target.value })}
            className={inputClass}
          />
        </label>
      ))}

      {(error || problems.length > 0) && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {error || `썸네일에 쓸 수 없는 문구: ${problems.join(", ")}`}
        </p>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={!photo || problems.length > 0}
        className="w-full rounded-lg bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
      >
        {photo ? "썸네일 이미지 저장 (JPG)" : "사진을 올리면 저장할 수 있습니다"}
      </button>
    </div>
  );
}
