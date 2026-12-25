"use client";
import { useEffect, useRef, useState } from "react";
import type { VisualPreset } from "@/config/brandVisualPresets";
import { infoFileName, type InfoNaming } from "@/lib/infoFileName";
import { cardSize, drawInfoCard } from "@/lib/infoCardCanvas";
import {
  CARD_ICONS,
  CARD_MAX,
  CARD_TEMPLATES,
  ROW_MAX,
  addRow,
  buildArtPrompt,
  cardTexts,
  itemCount,
  switchTemplate,
  type CardIcon,
  type CardItem,
  type CardRow,
  type CardTemplate,
  type InfoCard,
} from "@/lib/infoCards";
import type { ImageIssue } from "@/lib/imageText";
import { cardSlot } from "@/lib/slotTags";
import { loadThumbnailFont } from "@/lib/thumbnailCanvas";
import { FONT_FAMILY } from "./canvasFont";
import ImageIssues from "./ImageIssues";
import { saveBlob } from "./saveBlob";

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-normal";
const buttonClass =
  "rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed";

type Props = {
  preset: VisualPreset;
  cards: InfoCard[];
  naming: InfoNaming;
  /** 카드별 문구 경고. cards와 순서가 같다. */
  issues: ImageIssue[][];
  /** 자동 검수 중에는 본문 태그가 바뀌면 안 되므로 카드 추가·삭제를 막는다. */
  busy: boolean;
  onChange: (index: number, card: InfoCard) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
};

export default function InfoCardMaker({ preset, cards, naming, issues, busy, onChange, onAdd, onRemove }: Props) {
  if (!cards.length) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
        <h2 className="text-sm font-semibold">설명 카드 (인포그래픽) 만들기</h2>
        <button type="button" onClick={onAdd} disabled={busy} className={buttonClass}>+ 카드 직접 추가</button>
      </section>
    );
  }
  return (
    <section className="space-y-3 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold">설명 카드 (인포그래픽) 만들기</h2>
      {cards.map((card, i) => (
        <CardEditor
          key={card.id}
          preset={preset}
          card={card}
          naming={naming}
          number={i + 1}
          issues={issues[i] ?? []}
          busy={busy}
          onChange={(next) => onChange(i, next)}
          onRemove={() => onRemove(i)}
        />
      ))}
      <button type="button" onClick={onAdd} disabled={busy || cards.length >= CARD_MAX} className={`${buttonClass} w-full py-2.5`}>
        {cards.length >= CARD_MAX ? `카드는 ${CARD_MAX}장까지 만들 수 있습니다` : "+ 카드 직접 추가"}
      </button>
    </section>
  );
}

function CardEditor({ preset, card, naming, number, issues, busy, onChange, onRemove }: {
  preset: VisualPreset;
  card: InfoCard;
  naming: InfoNaming;
  number: number;
  issues: ImageIssue[];
  busy: boolean;
  onChange: (card: InfoCard) => void;
  onRemove: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [message, setMessage] = useState("");
  const { w, h } = cardSize(card.template);
  const blocked = issues.some((i) => i.severity === "ERROR");
  const artPrompt = buildArtPrompt(card, preset);

  useEffect(() => {
    let cancelled = false;
    void loadThumbnailFont(FONT_FAMILY, `${cardTexts(card).join(" ")} 구분0123456789`).then(() => {
      if (!cancelled && canvasRef.current) setOverflow(drawInfoCard(canvasRef.current, card, preset, FONT_FAMILY));
    });
    return () => {
      cancelled = true;
    };
  }, [card, preset]);

  const toPng = async (): Promise<Blob> => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("no canvas");
    // 방금 고친 문구까지 담기도록 저장 직전에 다시 그린다.
    await loadThumbnailFont(FONT_FAMILY, `${cardTexts(card).join(" ")} 구분0123456789`);
    drawInfoCard(canvas, card, preset, FONT_FAMILY);
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/png")
    );
  };

  const handleSave = async () => {
    setMessage("");
    try {
      saveBlob(await toPng(), infoFileName(naming, { kind: "card", n: number }, "png"));
    } catch {
      setMessage("이미지를 저장하지 못했습니다. 다시 시도해 주세요.");
    }
  };

  const handleCopyImage = async () => {
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      setMessage("이 브라우저는 이미지 복사를 지원하지 않습니다. PNG 저장을 이용해 주세요.");
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": toPng() })]);
      setMessage("이미지를 복사했습니다.");
    } catch {
      setMessage("이미지를 복사하지 못했습니다. PNG 저장을 이용해 주세요.");
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(artPrompt);
      setMessage("도식 프롬프트를 복사했습니다.");
    } catch {
      setMessage("클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.");
    }
  };

  const setItem = (index: number, patch: Partial<CardItem>) =>
    onChange({ ...card, items: card.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const setRow = (index: number, patch: Partial<CardRow>) =>
    onChange({ ...card, rows: card.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  const field = (label: string, value: string, set: (value: string) => void, maxLength: number) => (
    <label className="block text-xs font-medium">
      <span className="mb-1 block">{label}</span>
      <input value={value} maxLength={maxLength} onChange={(e) => set(e.target.value)} className={inputClass} />
    </label>
  );

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{cardSlot(number)}</h3>
        <button type="button" onClick={onRemove} disabled={busy} className={buttonClass}>카드 삭제</button>
      </div>

      <label className="block text-xs font-medium">
        <span className="mb-1 block">템플릿</span>
        <select
          value={card.template}
          onChange={(e) => onChange(switchTemplate(card, e.target.value as CardTemplate))}
          className={inputClass}
        >
          {Object.entries(CARD_TEMPLATES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>

      <canvas
        ref={canvasRef}
        width={w}
        height={h}
        role="img"
        aria-label={`설명 카드 ${number} 미리보기`}
        style={{ aspectRatio: `${w} / ${h}` }}
        className="mx-auto block w-full max-w-md border border-slate-200"
      />
      {overflow && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          글자가 길어 겹칠 수 있습니다
        </p>
      )}
      <ImageIssues issues={issues} />

      {field("제목 (18자 이내 권장)", card.title, (title) => onChange({ ...card, title }), 40)}
      {field("부제 (선택)", card.subtitle, (subtitle) => onChange({ ...card, subtitle }), 50)}

      {card.template === "compareTable" ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            {field("왼쪽 열 제목", card.leftHeader, (leftHeader) => onChange({ ...card, leftHeader }), 24)}
            {field("오른쪽 열 제목", card.rightHeader, (rightHeader) => onChange({ ...card, rightHeader }), 24)}
          </div>
          {card.rows.map((row, i) => (
            <fieldset key={i} className="grid grid-cols-3 gap-2">
              <legend className="sr-only">비교 {i + 1}행</legend>
              {field(`구분 ${i + 1}`, row.topic, (topic) => setRow(i, { topic }), 24)}
              {field("왼쪽", row.left, (left) => setRow(i, { left }), 60)}
              {field("오른쪽", row.right, (right) => setRow(i, { right }), 60)}
            </fieldset>
          ))}
          <p className="text-xs text-slate-500">비워 둔 행은 그리지 않습니다.</p>
          {card.rows.length < ROW_MAX && (
            <button type="button" onClick={() => onChange(addRow(card))} className={buttonClass}>+ 행 추가</button>
          )}
        </>
      ) : (
        <>
          {card.items.slice(0, itemCount(card.template)).map((item, i) => (
            <fieldset key={i} className="grid grid-cols-[1fr_6rem] gap-2 rounded-lg bg-slate-50 p-2">
              <legend className="sr-only">항목 {i + 1}</legend>
              {field(`${String(i + 1).padStart(2, "0")} 제목`, item.label, (label) => setItem(i, { label }), 24)}
              <label className="block text-xs font-medium">
                <span className="mb-1 block">아이콘</span>
                <select value={item.icon} onChange={(e) => setItem(i, { icon: e.target.value as CardIcon })} className={inputClass}>
                  {Object.entries(CARD_ICONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <div className="col-span-2">{field("설명", item.desc, (desc) => setItem(i, { desc }), 80)}</div>
            </fieldset>
          ))}
        </>
      )}
      {field("하단 한 줄 요약 (선택)", card.note, (note) => onChange({ ...card, note }), 60)}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={blocked}
          className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
        >
          PNG 저장
        </button>
        <button type="button" onClick={handleCopyImage} disabled={blocked} className={buttonClass}>이미지 복사</button>
      </div>
      {message && <p role="status" className="text-xs text-slate-600">{message}</p>}

      <details className="text-xs">
        <summary className="cursor-pointer font-medium">글자 없는 AI 도식 프롬프트 복사</summary>
        <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-2 text-slate-700">{artPrompt}</p>
        <button type="button" onClick={handleCopyPrompt} className={`${buttonClass} mt-2`}>프롬프트 복사</button>
      </details>
    </div>
  );
}
