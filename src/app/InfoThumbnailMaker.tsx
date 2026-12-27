"use client";
import Image from "next/image";
import { useEffect, useImperativeHandle, useRef, useState, type DragEvent, type Ref } from "react";
import type { Brand } from "@/config/brands";
import { checkImageText, type ImageIssue } from "@/lib/imageText";
import { DESCRIPTION_MAX, IMAGE_NOTICE } from "@/lib/imageStyles";
import { infoFileName, type InfoNaming } from "@/lib/infoFileName";
import { backgroundRect, drawInfoThumbnail, emphasisMarks, loadInfoFont, type Backgrounds, type Target } from "@/lib/infoThumbnail";
import {
  INFO_LAYOUTS,
  PRESET_FIELDS,
  defaultInfoLayout,
  hideThumbnailNames,
  infoThumbnailTexts,
  type InfoThumbnail,
  type Thumbnail,
} from "@/lib/thumbnail";
import {
  DEFAULT_ADJUST,
  THUMBNAIL_SIZE,
  photoSlack,
  randomTone,
  trimPhoto,
  type PhotoAdjust,
  type PhotoSource,
} from "@/lib/thumbnailCanvas";
import { FONT_FAMILY } from "./canvasFont";
import ImageIssues from "./ImageIssues";
import type { DetailedSlot, Pick } from "./InfoVisuals";
import { saveBlob } from "./saveBlob";
import type { InfoImages } from "./useInfoImages";

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal";
const smallButton =
  "rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed";
const toggleClass = (on: boolean) =>
  `rounded-md border px-3 py-1 text-xs cursor-pointer ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-50"}`;

const TARGET_NAME: Record<Target, string> = { main: "배경", left: "왼쪽 배경", right: "오른쪽 배경" };
/** 본문 사진 번호와 겹치지 않는 썸네일 전용 이미지의 키 */
const shotKey = (target: Target) => `thumbnail-${target}`;

/** 완성된 썸네일을 JPG로 돌려준다. 저장할 수 없는 상태면 null */
export type ThumbnailExporter = { toJpeg: () => Promise<Blob | null> };

type Props = {
  exporter: Ref<ThumbnailExporter>;
  /** 지금 저장할 수 있는 썸네일이 있는지 알린다. */
  onReady: (isReady: boolean) => void;
  brand: Brand;
  topic: string;
  naming: InfoNaming;
  text: Thumbnail;
  onText: (text: Thumbnail) => void;
  issues: ImageIssue[];
  hidesRegion: boolean;
  busy: boolean;
  slots: DetailedSlot[];
  thumbnailDesc: string;
  images: InfoImages;
  picks: Partial<Record<Target, Pick>>;
  onPick: (target: Target, pick: Pick) => void;
  /** 지금 사진을 넣고 조절하는 자리 */
  target: Target;
  onSide: (side: "left" | "right") => void;
  adjusts: Partial<Record<Target, PhotoAdjust>>;
  onAdjust: (target: Target, adjust: PhotoAdjust) => void;
};

const emptyInfo = (brand: Brand): InfoThumbnail => ({
  layout: defaultInfoLayout(brand.id), badge: "", emphasis: "", leftLabel: "", rightLabel: "", isCompare: false, showLabels: true,
});

type Scene = {
  brand: Brand;
  text: Thumbnail;
  hidesRegion: boolean;
  backgrounds: Backgrounds;
  adjusts: Partial<Record<Target, PhotoAdjust>>;
  solid: boolean;
};

/** 글꼴을 먼저 받고, 업체명과 숨길 지역명을 뺀 문구로 그릴 준비를 한다. */
async function prepare({ brand, text, hidesRegion, backgrounds, adjusts, solid }: Scene) {
  const shown = hideThumbnailNames(text, hidesRegion);
  const isLoaded = await loadInfoFont(FONT_FAMILY, infoThumbnailTexts(shown).join(" "));
  const paint = (canvas: HTMLCanvasElement) =>
    drawInfoThumbnail(canvas, brand.id, shown, shown.info ?? emptyInfo(brand), backgrounds, {
      family: FONT_FAMILY, adjusts, solid,
    });
  return { isLoaded, paint };
}

export default function InfoThumbnailMaker(props: Props) {
  const { exporter, onReady, brand, topic, naming, text, onText, issues, hidesRegion, busy, slots, thumbnailDesc, images, picks, onPick, target, onSide, adjusts, onAdjust } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requested = useRef(new Set<string>());
  /** 이미지 주소별로 캔버스에 그릴 준비가 끝난 사진 */
  const [loaded, setLoaded] = useState<Record<string, PhotoSource>>({});
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [fontFailed, setFontFailed] = useState(false);
  const [wantsSolid, setWantsSolid] = useState(false);
  const [prompts, setPrompts] = useState<Partial<Record<Target, string>>>({});

  const info = text.info ?? emptyInfo(brand);
  const isOverlay = info.layout === "overlay";
  const isCompare = isOverlay && info.isCompare;
  const solid = wantsSolid && !isCompare;
  const editInfo = (patch: Partial<InfoThumbnail>) => onText({ ...text, info: { ...info, ...patch } });

  const urlOf = (to: Target) => {
    const pick = picks[to];
    return pick?.kind === "file" ? pick.url : pick ? images.shots[pick.key]?.image?.url : undefined;
  };
  const [mainUrl, leftUrl, rightUrl] = [urlOf("main"), urlOf("left"), urlOf("right")];
  const photoOf = (url: string | undefined) => (url ? loaded[url] ?? null : null);
  const [main, left, right] = [photoOf(mainUrl), photoOf(leftUrl), photoOf(rightUrl)];
  const photo = { main, left, right }[target];
  const adjust = adjusts[target] ?? DEFAULT_ADJUST;
  const usesPhoto = photo !== null && !solid;
  const isReady = solid || (isCompare ? left !== null && right !== null : main !== null);
  const blocked = issues.some((i) => i.severity === "ERROR");
  const canSave = isReady && !blocked;

  useEffect(() => {
    for (const to of ["main", "left", "right"] as const) {
      const url = { main: mainUrl, left: leftUrl, right: rightUrl }[to];
      if (!url || requested.current.has(url)) continue;
      requested.current.add(url);
      const isFile = picks[to]?.kind === "file";
      const image = new window.Image();
      image.onload = () => {
        // AI 이미지는 화면을 꽉 채워 만들므로 밝은 벽을 여백으로 잘못 자르지 않게 그대로 쓴다.
        const whole: PhotoSource = { image, crop: { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight }, trimmed: false };
        const source = isFile ? trimPhoto(image) : whole;
        setLoaded((now) => ({ ...now, [url]: source }));
      };
      image.onerror = () => {
        if (isFile) setError("이미지를 열지 못했습니다. JPG, PNG, WebP 파일을 사용하세요. (아이폰 HEIC는 JPG로 변환 필요)");
      };
      image.src = url;
    }
  }, [mainUrl, leftUrl, rightUrl, picks]);

  useEffect(() => {
    let cancelled = false;
    void prepare({ brand, text, hidesRegion, backgrounds: { main, left, right }, adjusts, solid }).then(({ paint, isLoaded }) => {
      if (cancelled) return;
      if (canvasRef.current) paint(canvasRef.current);
      setFontFailed(!isLoaded);
    });
    return () => {
      cancelled = true;
    };
  }, [brand, text, hidesRegion, main, left, right, adjusts, solid]);

  const loadFile = (file: File | undefined) => {
    if (!file) return;
    setError("");
    setWantsSolid(false);
    onPick(target, { kind: "file", url: URL.createObjectURL(file) });
  };

  const pickShot = (key: string) => {
    setWantsSolid(false);
    onPick(target, { kind: "shot", key });
  };

  const label = target === "left" ? info.leftLabel : target === "right" ? info.rightLabel : "";
  const nearest = slots[target === "right" ? 1 : 0];
  // 비교형의 한쪽은 그 대상만 보여야 하므로 대표 장면 묘사를 쓰지 않는다.
  const detail = target === "main" ? thumbnailDesc : label ? "" : nearest?.detail ?? "";
  const suggested = detail || (label ? `${label} 전체 모습` : nearest?.caption || topic);
  const prompt = prompts[target] ?? suggested;
  const promptIssues = checkImageText([prompt], { brandId: brand.id, topic, hidesBrand: false });
  const key = shotKey(target);
  const [shotError, ...shotDetail] = (images.shots[key]?.error ?? "").split("\n");

  const generateBackground = async () => {
    // 만드는 동안 다른 쪽을 눌러도 처음 고른 자리에 넣는다.
    if (await images.generate([{ key, description: prompt }])) pickShot(key);
  };

  const render = async (extension: "png" | "jpg"): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas || !canSave) return null;
    // 방금 고친 문구까지 확실히 담기도록 저장 직전에 다시 그린다.
    (await prepare({ brand, text, hidesRegion, backgrounds: { main, left, right }, adjusts, solid })).paint(canvas);
    return new Promise((resolve) => canvas.toBlob(resolve, extension === "png" ? "image/png" : "image/jpeg", 0.92));
  };

  const save = async (extension: "png" | "jpg") => {
    if (!canSave) return;
    setError("");
    const blob = await render(extension);
    if (blob) saveBlob(blob, infoFileName(naming, { kind: "image", n: 0 }, extension));
    else setError("이미지를 저장하지 못했습니다. 다시 시도해 주세요.");
  };

  useImperativeHandle(exporter, () => ({ toJpeg: () => render("jpg") }));
  useEffect(() => onReady(canSave), [canSave, onReady]);

  const copyNotice = async () => {
    try {
      await navigator.clipboard.writeText(IMAGE_NOTICE);
      setNote("안내 문구를 복사했습니다.");
    } catch {
      setNote("클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.");
    }
  };

  const slack = photo ? photoSlack(photo, backgroundRect(info, target), adjust.photoZoom) : { x: 0, y: 0 };
  const sliders = [
    { key: "photoPosX", label: "좌우 위치", min: 0, max: 100, step: 1, value: `${adjust.photoPosX}%`, enabled: slack.x >= 1 },
    { key: "photoPosY", label: "상하 위치", min: 0, max: 100, step: 1, value: `${adjust.photoPosY}%`, enabled: slack.y >= 1 },
    { key: "photoZoom", label: "확대", min: 1, max: 2.5, step: 0.05, value: `${adjust.photoZoom.toFixed(2)}배`, enabled: true },
    { key: "photoBrightness", label: "밝기", min: 85, max: 115, step: 1, value: `${adjust.photoBrightness}%`, enabled: true },
    { key: "photoContrast", label: "대비", min: 85, max: 115, step: 1, value: `${adjust.photoContrast}%`, enabled: true },
    { key: "photoTemp", label: "색온도 (쿨톤 ↔ 웜톤)", min: -20, max: 20, step: 1, value: `${adjust.photoTemp > 0 ? "+" : ""}${adjust.photoTemp}`, enabled: true },
  ] as const;

  const hidden = infoThumbnailTexts(text).join() !== infoThumbnailTexts(hideThumbnailNames(text, hidesRegion)).join();
  const isEmphasized = emphasisMarks([text.titleLine1, text.titleLine2], info.emphasis).flat().some(Boolean);
  const made = slots.filter(({ n }) => images.shots[n]?.image);
  const field = (name: "badge" | "emphasis" | "leftLabel" | "rightLabel", title: string, max: number) => (
    <label className="block text-xs font-medium">
      <span className="mb-1 block">{title}</span>
      <input value={info[name]} maxLength={max} onChange={(e) => editInfo({ [name]: e.target.value })} className={inputClass} />
    </label>
  );

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold">썸네일 만들기</h2>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="썸네일 레이아웃">
        {INFO_LAYOUTS.map(([value, name]) => (
          <button key={value} type="button" aria-pressed={info.layout === value} onClick={() => editInfo({ layout: value })} className={toggleClass(info.layout === value)}>
            {name}
          </button>
        ))}
        <span className="text-xs text-slate-500">{brand.name} / {THUMBNAIL_SIZE}×{THUMBNAIL_SIZE}</span>
      </div>

      {isOverlay && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="배경 구성">
          <button type="button" aria-pressed={!isCompare} onClick={() => editInfo({ isCompare: false })} className={toggleClass(!isCompare)}>단일 배경</button>
          <button type="button" aria-pressed={isCompare} onClick={() => editInfo({ isCompare: true })} className={toggleClass(isCompare)}>비교형 2분할</button>
        </div>
      )}
      {!isCompare && (
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" checked={solid} onChange={(e) => setWantsSolid(e.target.checked)} className="accent-slate-900" />
          사진 없이 브랜드 배경으로 만들기
        </label>
      )}

      <canvas
        ref={canvasRef}
        width={THUMBNAIL_SIZE}
        height={THUMBNAIL_SIZE}
        role="img"
        aria-label={`${brand.name} 썸네일 미리보기`}
        className="mx-auto block aspect-square w-full max-w-md border border-slate-200"
      />
      {hidden && <p className="text-xs text-slate-600">{hidesRegion ? "업체명과 지역명은" : "업체명은"} 그림에서 자동으로 뺐습니다.</p>}
      {fontFailed && <p role="alert" className="text-xs text-amber-800">한글 글꼴을 받지 못해 다른 글꼴로 보일 수 있습니다. 저장하기 전에 새로고침해 주세요.</p>}

      <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-xs font-semibold">배경 사진</legend>
        {isCompare && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="고칠 쪽">
            {(["left", "right"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={target === s} onClick={() => onSide(s)} className={toggleClass(target === s)}>
                {TARGET_NAME[s]}{picks[s] ? " ✓" : " (비어 있음)"}
              </button>
            ))}
          </div>
        )}

        <p className="text-xs text-slate-600">
          {made.length ? `만든 본문 사진을 누르면 ${TARGET_NAME[target]}으로 들어갑니다.` : "아래에서 본문 사진을 만들면 여기서 눌러 바로 넣을 수 있습니다."}
        </p>
        {made.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {made.map(({ n, caption }) => {
              const pick = picks[target];
              const isOn = pick?.kind === "shot" && pick.key === String(n);
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={isOn}
                  title={caption}
                  onClick={() => pickShot(String(n))}
                  className={`rounded-md border-2 p-0.5 text-xs cursor-pointer ${isOn ? "border-slate-900" : "border-slate-200 hover:border-slate-400"}`}
                >
                  <Image src={images.shots[n].image!.url} alt="" width={80} height={60} unoptimized className="block h-[60px] w-20 object-cover" />
                  사진 {n}
                </button>
              );
            })}
          </div>
        )}

        <label className="block text-xs font-medium">
          <span className="mb-1 block">AI {TARGET_NAME[target]} 설명</span>
          <textarea
            rows={4}
            maxLength={DESCRIPTION_MAX}
            value={prompt}
            disabled={images.loading === key}
            onChange={(e) => setPrompts({ ...prompts, [target]: e.target.value })}
            className={inputClass}
          />
          {detail && prompt === detail && <span className="mt-1 block font-normal text-emerald-700">AI용 상세 묘사 자동 적용됨</span>}
        </label>
        <ImageIssues issues={promptIssues} />
        <button
          type="button"
          disabled={busy || images.isWorking || !prompt.trim() || promptIssues.some((i) => i.severity === "ERROR")}
          onClick={generateBackground}
          className={smallButton}
        >
          {images.loading === key ? "만드는 중... (최대 1분)" : `AI ${TARGET_NAME[target]} 1장 ${images.shots[key]?.image ? "다시 " : ""}생성`}
        </button>
        {images.shots[key]?.image && (
          <button type="button" onClick={() => pickShot(key)} className={`${smallButton} ml-2`}>만든 AI 배경 넣기</button>
        )}
        <p className="text-xs text-slate-500">글자 없는 사진만 만들고 문구는 이 화면에서 얹습니다. 누를 때마다 API 요금이 듭니다.</p>
        {shotError && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800">
            {shotError}
            {shotDetail.length > 0 && <span className="mt-1 block break-all text-red-600">{shotDetail.join(" ")}</span>}
          </div>
        )}

        <label
          onDragOver={(e: DragEvent) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            setDragging(false);
            loadFile(e.dataTransfer.files[0]);
          }}
          className={`block cursor-pointer rounded-lg border border-dashed p-3 text-center text-sm focus-within:ring-2 focus-within:ring-slate-900 ${
            dragging ? "border-slate-900 bg-slate-100" : "border-slate-400 hover:bg-slate-50"
          }`}
        >
          내 사진을 선택하거나 여기로 끌어다 놓으세요
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              loadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {usesPhoto && photo.trimmed && <p className="text-xs text-slate-600">사진 가장자리의 흰 여백을 자동으로 잘라 냈습니다.</p>}
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-xs font-semibold">사진 구도·색감 조절{isCompare ? ` (${TARGET_NAME[target]})` : ""}</legend>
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
              disabled={!usesPhoto || !s.enabled}
              onChange={(e) => onAdjust(target, { ...adjust, [s.key]: Number(e.target.value) })}
              className="w-full accent-slate-900 disabled:opacity-40"
            />
            {usesPhoto && !s.enabled && (
              <span className="block font-normal text-slate-500">이 방향은 사진이 꼭 맞습니다. 확대하면 움직일 수 있습니다.</span>
            )}
          </label>
        ))}
        <div className="flex gap-2">
          <button type="button" disabled={!usesPhoto} onClick={() => onAdjust(target, { ...adjust, ...randomTone() })} className={smallButton}>색감 미세 변주</button>
          <button type="button" disabled={!usesPhoto} onClick={() => onAdjust(target, DEFAULT_ADJUST)} className={smallButton}>초기화</button>
        </div>
      </fieldset>

      {!isOverlay && (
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
      {isOverlay && field("badge", "상단 배지 문구", 20)}
      {PRESET_FIELDS.map((f) => (
        <label key={f.key} className="block text-xs font-medium">
          <span className="mb-1 block">{f.label} (한 줄 7~9자 권장)</span>
          <input value={text[f.key]} maxLength={60} onChange={(e) => onText({ ...text, [f.key]: e.target.value })} className={inputClass} />
        </label>
      ))}
      {isOverlay && field("emphasis", "강조할 단어나 구절", 30)}
      {isOverlay && info.emphasis.trim() && !isEmphasized && (
        <p className="text-xs text-amber-800">제목에 없는 말이라 강조되지 않습니다. 제목에 있는 그대로 적어 주세요.</p>
      )}
      {isCompare && (
        <>
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input type="checkbox" checked={info.showLabels} onChange={(e) => editInfo({ showLabels: e.target.checked })} className="accent-slate-900" />
            하단 좌우 라벨 넣기
          </label>
          {info.showLabels && (
            <div className="grid grid-cols-2 gap-2">
              {field("leftLabel", "왼쪽 라벨", 12)}
              {field("rightLabel", "오른쪽 라벨", 12)}
            </div>
          )}
        </>
      )}

      <ImageIssues issues={issues} />
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</p>}
      {!isReady && <p className="text-xs text-slate-600">{isCompare ? "왼쪽과 오른쪽 배경을 모두 넣으면 저장할 수 있습니다." : "배경 사진을 넣으면 저장할 수 있습니다."}</p>}
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <button
          type="button"
          onClick={() => save("jpg")}
          disabled={!canSave}
          className="rounded-lg bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
        >
          썸네일 JPG 저장
        </button>
        <button
          type="button"
          onClick={() => save("png")}
          disabled={!canSave}
          className="rounded-lg border border-slate-300 py-3 text-sm hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          PNG 저장
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={copyNotice} className={smallButton}>예시 이미지 안내 문구 복사</button>
        <span className="text-xs text-slate-600">{IMAGE_NOTICE}</span>
      </div>
      {note && <p role="status" className="text-xs text-slate-600">{note}</p>}
    </section>
  );
}
