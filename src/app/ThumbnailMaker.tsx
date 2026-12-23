"use client";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import type { Brand } from "@/config/brands";
import { getVisualPreset } from "@/config/brandVisualPresets";
import type { ImageIssue } from "@/lib/imageText";
import { drawPresetThumbnail, presetPhotoRect, presetSize } from "@/lib/presetThumbnail";
import { thumbnailFields, type Thumbnail, type ThumbnailDesign } from "@/lib/thumbnail";
import {
  DEFAULT_ADJUST,
  PHOTO_RECTS,
  THUMBNAIL_SIZE,
  drawThumbnail,
  loadThumbnailFont,
  photoSlack,
  randomTone,
  thumbnailFileName,
  trimPhoto,
  type PhotoAdjust,
  type PhotoSource,
} from "@/lib/thumbnailCanvas";
import { FONT_FAMILY } from "./canvasFont";
import ImageIssues from "./ImageIssues";
import { saveBlob } from "./saveBlob";

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal";

type Photo = PhotoSource & { url: string };

const DESIGNS: [ThumbnailDesign, string][] = [["preset", "브랜드 프리셋"], ["classic", "기존 기본형"]];

const allText = (brand: Brand, text: Thumbnail) =>
  [brand.name, ...text.tags, text.titleLine1, text.titleLine2, text.category, text.title, text.subtitle, "|·…"].join(" ");

type Props = {
  brand: Brand;
  text: Thumbnail;
  onText: (text: Thumbnail) => void;
  design: ThumbnailDesign;
  onDesign: (design: ThumbnailDesign) => void;
  issues: ImageIssue[];
  showBrand: boolean;
  /** 사진 없이 브랜드 배경만으로 만들 수 있는 글인지 (정보성 글) */
  allowSolid: boolean;
};

export default function ThumbnailMaker({ brand, text, onText, design, onDesign, issues, showBrand, allowSolid }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [adjust, setAdjust] = useState<PhotoAdjust>(DEFAULT_ADJUST);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [wantsSolid, setWantsSolid] = useState(false);
  // 기존 기본형에는 단색 배경 구도가 없다.
  const solid = allowSolid && wantsSolid && design === "preset";
  const preset = getVisualPreset(brand.name);
  const { hasTags, fields } = thumbnailFields(brand.id, design);
  const size = design === "preset" ? presetSize(preset) : { w: THUMBNAIL_SIZE, h: THUMBNAIL_SIZE };
  const usesPhoto = photo !== null && !solid;
  const blocked = issues.some((i) => i.severity === "ERROR");
  const canSave = (usesPhoto || solid) && !blocked;

  const slack = photo ? photoSlack(photo, design === "preset" ? presetPhotoRect(preset) : PHOTO_RECTS[brand.id], adjust.photoZoom) : { x: 0, y: 0 };
  const sliders = [
    {
      key: "photoPosX", label: "좌우 위치", min: 0, max: 100, step: 1,
      value: `${adjust.photoPosX}%`, enabled: usesPhoto && slack.x >= 1,
    },
    {
      key: "photoPosY", label: "상하 위치", min: 0, max: 100, step: 1,
      value: `${adjust.photoPosY}%`, enabled: usesPhoto && slack.y >= 1,
    },
    {
      key: "photoZoom", label: "확대", min: 1, max: 2.5, step: 0.05,
      value: `${adjust.photoZoom.toFixed(2)}배`, enabled: usesPhoto,
    },
    {
      key: "photoBrightness", label: "밝기", min: 85, max: 115, step: 1,
      value: `${adjust.photoBrightness}%`, enabled: usesPhoto,
    },
    {
      key: "photoContrast", label: "대비", min: 85, max: 115, step: 1,
      value: `${adjust.photoContrast}%`, enabled: usesPhoto,
    },
    {
      key: "photoTemp", label: "색온도 (쿨톤 ↔ 웜톤)", min: -20, max: 20, step: 1,
      value: `${adjust.photoTemp > 0 ? "+" : ""}${adjust.photoTemp}`, enabled: usesPhoto,
    },
  ] as const;

  const draw = useCallback(async () => {
    await loadThumbnailFont(FONT_FAMILY, allText(brand, text));
    return (canvas: HTMLCanvasElement) => {
      if (design === "preset") {
        drawPresetThumbnail(canvas, getVisualPreset(brand.name), text, photo, { family: FONT_FAMILY, showBrand, adjust, solid });
      } else drawThumbnail(canvas, brand.id, text, photo, FONT_FAMILY, showBrand, adjust);
    };
  }, [brand, text, photo, showBrand, adjust, design, solid]);

  useEffect(() => {
    let cancelled = false;
    void draw().then((paint) => {
      if (!cancelled && canvasRef.current) paint(canvasRef.current);
    });
    return () => {
      cancelled = true;
    };
  }, [draw]);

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
    image.onload = () => {
      setPhoto({ ...trimPhoto(image), url });
      setAdjust(DEFAULT_ADJUST);
    };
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

  const handleSave = async (extension: "png" | "jpg") => {
    const canvas = canvasRef.current;
    if (!canvas || !canSave) return;
    setError("");
    // 방금 고친 문구까지 확실히 담기도록 저장 직전에 다시 그린다.
    (await draw())(canvas);
    const title = fields.some((f) => f.key === "title") ? text.title : `${text.titleLine1}${text.titleLine2}`;
    canvas.toBlob(
      (blob) => {
        if (blob) saveBlob(blob, thumbnailFileName(brand.name, title, extension));
        else setError("이미지를 저장하지 못했습니다. 다시 시도해 주세요.");
      },
      extension === "png" ? "image/png" : "image/jpeg",
      0.92
    );
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold">썸네일 만들기</h2>

      <div className="flex flex-wrap items-center gap-2">
        {DESIGNS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={design === value}
            onClick={() => onDesign(value)}
            className={`rounded-md border px-3 py-1 text-xs cursor-pointer ${
              design === value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
        <span className="text-xs text-slate-500">{brand.name} / {size.w}×{size.h}</span>
      </div>
      {allowSolid && (
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={solid}
            onChange={(e) => {
              setWantsSolid(e.target.checked);
              if (e.target.checked) onDesign("preset");
            }}
            className="accent-slate-900"
          />
          사진 없이 브랜드 배경으로 만들기
        </label>
      )}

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
        width={size.w}
        height={size.h}
        role="img"
        aria-label={`${brand.name} 썸네일 미리보기`}
        style={{ aspectRatio: `${size.w} / ${size.h}` }}
        className="mx-auto block w-full max-w-md border border-slate-200"
      />
      {usesPhoto && photo.trimmed && (
        <p className="text-center text-xs text-slate-600">사진 가장자리의 흰 여백을 자동으로 잘라 냈습니다.</p>
      )}

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-xs font-semibold">사진 구도·색감 조절</legend>
        {sliders.map((s) => (
          <label key={s.key} className="block text-xs font-medium">
            <span className="mb-1 flex justify-between">
              <span>{s.label}</span>
              <span className="tabular-nums text-slate-600">{s.value}</span>
            </span>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={adjust[s.key]}
              disabled={!s.enabled}
              onChange={(e) => setAdjust({ ...adjust, [s.key]: Number(e.target.value) })}
              className="w-full accent-slate-900 disabled:opacity-40"
            />
            {usesPhoto && !s.enabled && (
              <span className="block font-normal text-slate-500">
                이 방향은 사진이 꼭 맞습니다. 확대하면 움직일 수 있습니다.
              </span>
            )}
          </label>
        ))}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAdjust({ ...adjust, ...randomTone() })}
            disabled={!usesPhoto}
            className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            색감 미세 변주
          </button>
          <button
            type="button"
            onClick={() => setAdjust(DEFAULT_ADJUST)}
            disabled={!usesPhoto}
            className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            초기화
          </button>
        </div>
      </fieldset>

      {hasTags && text.tags.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {text.tags.map((tag, i) => (
            <label key={i} className="text-xs font-medium">
              <span className="mb-1 block">태그 {i + 1}</span>
              <input
                value={tag}
                maxLength={12}
                onChange={(e) => onText({ ...text, tags: text.tags.map((t, n) => (n === i ? e.target.value : t)) })}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      )}
      {fields.map((f) => (
        <label key={f.key} className="block text-xs font-medium">
          <span className="mb-1 block">{f.label}</span>
          <input
            value={text[f.key]}
            maxLength={60}
            onChange={(e) => onText({ ...text, [f.key]: e.target.value })}
            className={inputClass}
          />
        </label>
      ))}

      <ImageIssues issues={issues} />
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</p>
      )}

      {!usesPhoto && !solid && <p className="text-xs text-slate-600">사진을 올리면 저장할 수 있습니다.</p>}
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <button
          type="button"
          onClick={() => handleSave("png")}
          disabled={!canSave}
          className="rounded-lg bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
        >
          PNG 저장
        </button>
        <button
          type="button"
          onClick={() => handleSave("jpg")}
          disabled={!canSave}
          className="rounded-lg border border-slate-300 py-3 text-sm hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          JPG 저장
        </button>
      </div>
    </div>
  );
}
