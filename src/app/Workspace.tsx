"use client";
import { useState } from "react";
import {
  BRANDS,
  EXCLUDED_ITEMS,
  FACT_FIELDS,
  LIMITS,
  SLOTS,
  TARGET_REGIONS,
  getBrand,
  guessItem,
  type Brand,
  type BrandId,
  type Draft,
  type Facts,
  type GenerateInput,
  type SlotCombo,
} from "@/config/brands";
import {
  findDuplicateTopics,
  findSameDayDuplicates,
  loadInfoLogs,
  loadLogs,
  recommendSlots,
  saveInfoLog,
  saveLog,
} from "@/lib/slotRotation";
import { hidesBrandName, type Thumbnail } from "@/lib/thumbnail";
import { countBodyChars, fixableIssues, hasError, validateDraft, type Severity } from "@/lib/validator";
import ThumbnailMaker from "./ThumbnailMaker";

const WARMUP_KEY = "writer_warmup_brands";
const WARMUP_POSTS = 10;
const EMPTY_FACTS = Object.fromEntries(FACT_FIELDS.map((f) => [f.key, ""])) as Facts;
const REGION_OPTIONS = TARGET_REGIONS.flatMap((r) => r.districts.map((d) => `${r.city} ${d}`));
const PHOTO_OPTIONS = Array.from(
  { length: LIMITS.photoMax - LIMITS.photoMin + 1 },
  (_, i) => LIMITS.photoMin + i
);
const PUBLISH_CHECKLIST = ["전용 크롬 프로필", "핫스팟 비행기 모드 IP 변경", "예약시간 불규칙 분산"];

const SEVERITY_STYLE: Record<Severity, string> = {
  ERROR: "border-red-200 bg-red-50 text-red-800",
  WARNING: "border-amber-200 bg-amber-50 text-amber-900",
  INFO: "border-slate-200 bg-slate-50 text-slate-700",
};

const FIELD_LABEL: Record<keyof Draft, string> = {
  titles: "제목",
  body: "본문",
  ctaLine: "유도 멘트",
  hashtags: "해시태그",
};

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

/** 생성 당시의 입력을 함께 보관해 이후 폼을 바꿔도 검수 기준이 흔들리지 않게 한다. */
type Result = { id: string; input: GenerateInput; draft: Draft; thumbnail: Thumbnail };

function loadWarmup(): Partial<Record<BrandId, boolean>> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(WARMUP_KEY) || "{}");
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

/** 네이버 에디터에 붙여 넣을 순수 텍스트. 맨 마지막 줄이 ctaLine이다. */
function toPlainText(draft: Draft, titleIndex: number): string {
  return [draft.titles[titleIndex] ?? "", draft.body, draft.hashtags.join(" "), draft.ctaLine]
    .map((part) =>
      part
        .replace(/<\/?[a-z][^>]*>/gi, "")
        .replace(/\*\*|__|`/g, "")
        .replace(/^\s*#{1,6}\s+/gm, "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\u00A0/g, " ")
        .replace(/[ \t]+$/gm, "")
        .trim()
    )
    .filter(Boolean)
    .join("\n\n");
}

type Props = { accessCode: string; role: string; onLogout: () => void };

export default function Workspace({ accessCode, role, onLogout }: Props) {
  const brands = role === "admin" ? BRANDS : BRANDS.filter((b) => b.id === role);
  const [logs, setLogs] = useState(loadLogs);
  const [infoLogs, setInfoLogs] = useState(loadInfoLogs);
  const [warmupByBrand, setWarmupByBrand] = useState(loadWarmup);

  const [mode, setMode] = useState<GenerateInput["mode"]>("field");
  const [brand, setBrand] = useState<Brand>(brands[0]);
  const [itemId, setItemId] = useState(brands[0].items[0].id);
  const [keyword, setKeyword] = useState(brands[0].items[0].keywords[0]);
  const [region, setRegion] = useState("");
  const [slots, setSlots] = useState<SlotCombo>(() => recommendSlots(logs, brands[0].id));
  const [facts, setFacts] = useState<Facts>(EMPTY_FACTS);
  const [photoCount, setPhotoCount] = useState(10);

  const [topic, setTopic] = useState("");
  const [infoItemId, setInfoItemId] = useState("");
  const [infoKeyword, setInfoKeyword] = useState("");
  const [infoRegion, setInfoRegion] = useState("");
  const [tip, setTip] = useState("");

  const [result, setResult] = useState<Result | null>(null);
  const [titleIndex, setTitleIndex] = useState(0);
  const [busy, setBusy] = useState<"" | "generate" | "fix">("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  const warmup = warmupByBrand[brand.id] ?? false;
  const brandLogCount = [...logs, ...infoLogs].filter((l) => l.brandId === brand.id).length;
  const guessedItem = guessItem(brand, topic);
  const excludedInTopic = EXCLUDED_ITEMS.filter((e) => topic.search(e.pattern) >= 0);
  // 방금 복사한 글 자신은 빼되, 업체를 바꿔 같은 주제를 다시 쓰려 하면 경고한다.
  const topicDuplicates = findDuplicateTopics(infoLogs, topic).filter(
    (l) => !(l.id === result?.id && l.brandId === brand.id)
  );
  const duplicates = findSameDayDuplicates(logs, { brandId: brand.id, region, itemId });
  const outsideTarget = region.trim() !== "" && !TARGET_REGIONS.some(
    (r) => region.includes(r.city) || r.districts.some((d) => region.includes(d))
  );
  const issues = result ? validateDraft(result.draft, result.input) : [];
  const blocked = hasError(issues);
  const fixable = fixableIssues(issues);

  const selectItem = (nextBrand: Brand, id: string) => {
    const item = nextBrand.items.find((i) => i.id === id) ?? nextBrand.items[0];
    setItemId(item.id);
    setKeyword(item.keywords[0]);
  };

  const selectBrand = (next: Brand) => {
    if (next.id === brand.id) return;
    setBrand(next);
    selectItem(next, next.items[0].id);
    setSlots(recommendSlots(logs, next.id));
    setInfoItemId("");
  };

  const toggleWarmup = (on: boolean) => {
    const next = { ...warmupByBrand, [brand.id]: on };
    setWarmupByBrand(next);
    localStorage.setItem(WARMUP_KEY, JSON.stringify(next));
  };

  const request = async (payload: object): Promise<{ draft: Draft; thumbnail: Thumbnail } | null> => {
    setErrorMsg("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode, ...payload }),
      });
      const data = await res.json();
      if (res.ok && data.draft) return data;
      setErrorMsg(data.error || "오류가 발생했습니다.");
    } catch {
      setErrorMsg("네트워크 오류가 발생했습니다.");
    }
    return null;
  };

  const handleGenerate = async () => {
    let input: GenerateInput;
    if (mode === "info") {
      input = {
        mode, brandId: brand.id, topic: topic.trim().replace(/\s+/g, " "), itemId: infoItemId,
        keyword: infoKeyword.trim(), region: warmup ? "" : infoRegion.trim(), tip: tip.trim(), warmup,
      };
      if (!input.topic) {
        setErrorMsg("정보성 제목이나 주제를 붙여넣어 주세요.");
        return;
      }
    } else {
      input = {
        mode, brandId: brand.id, itemId, keyword: keyword.trim(), region: region.trim(), facts, photoCount, slots, warmup,
      };
      if (!input.region || !input.keyword || !facts.symptom.trim()) {
        setErrorMsg("지역, 핵심 키워드, 고장 증상은 꼭 입력해야 합니다.");
        return;
      }
    }
    setBusy("generate");
    const data = await request({ action: "generate", input });
    if (data) {
      setResult({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, input, draft: data.draft, thumbnail: data.thumbnail });
      setTitleIndex(0);
      setCopied(false);
    }
    setBusy("");
  };

  const handleFix = async () => {
    if (!result) return;
    setBusy("fix");
    const data = await request({ action: "fix", input: result.input, draft: result.draft });
    if (data) {
      const { draft } = data;
      setResult({ ...result, draft });
      setTitleIndex((i) => (i < draft.titles.length ? i : 0));
      setCopied(false);
    }
    setBusy("");
  };

  const editDraft = (patch: Partial<Draft>) => {
    if (!result) return;
    setResult({ ...result, draft: { ...result.draft, ...patch } });
    setCopied(false);
  };

  const handleCopy = async () => {
    if (!result || blocked) return;
    setErrorMsg("");
    try {
      await navigator.clipboard.writeText(toPlainText(result.draft, titleIndex));
    } catch {
      setErrorMsg("클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.");
      return;
    }
    setCopied(true);
    try {
      const { input } = result;
      const common = {
        id: result.id,
        brandId: input.brandId,
        warmup: input.warmup,
        title: result.draft.titles[titleIndex] ?? "",
        createdAt: new Date().toISOString(),
      };
      if (input.mode === "info") {
        setInfoLogs(saveInfoLog({ ...common, topic: input.topic }));
      } else {
        const nextLogs = saveLog({ ...common, region: input.region, itemId: input.itemId, slots: input.slots });
        setLogs(nextLogs);
        if (input.brandId === brand.id) setSlots(recommendSlots(nextLogs, brand.id));
      }
    } catch {
      setErrorMsg("복사는 됐지만 생성 로그를 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.");
    }
  };

  const item = brand.items.find((i) => i.id === itemId) ?? brand.items[0];

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">블로그 기술 보고서 작성기</h1>
            <p className="mt-1 text-sm text-slate-600">한 번에 업체 1곳, 글 1편을 만듭니다.</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            코드 변경
          </button>
        </header>

        <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <input
            type="checkbox"
            checked={warmup}
            onChange={(e) => toggleWarmup(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-slate-900"
          />
          <span className="text-sm">
            <span className="font-semibold">신규 블로그 워밍업 모드</span>
            <span className="text-slate-600"> (초반 5~10개 글: 링크 유도 멘트 자동 제외)</span>
            <span className="block text-xs text-slate-500">
              {brand.name} 기록 {brandLogCount}개
              {warmup && brandLogCount >= WARMUP_POSTS && ". 10개를 채웠으니 워밍업을 꺼도 됩니다."}
            </span>
          </span>
        </label>

        <div className="mt-4 flex gap-2">
          {([["field", "현장 글"], ["info", "정보성 글"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold cursor-pointer ${
                mode === value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <section className={`${cardClass} space-y-5`}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">업체</legend>
              <div className="grid grid-cols-2 gap-2">
                {brands.map((b) => {
                  const active = b.id === brand.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectBrand(b)}
                      className={`rounded-xl border p-3 text-left cursor-pointer ${
                        active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <span className="block text-sm font-bold">{b.name}</span>
                      <span className={`block text-xs ${active ? "text-slate-300" : "text-slate-500"}`}>
                        {b.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {mode === "info" ? (
              <>
                <label className="block text-sm font-semibold">
                  <span className="mb-2 block">정보성 제목/주제</span>
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="예: 화장실 벽타일 모서리 깨짐과 크랙 발생 원인"
                    className={`${inputClass} font-normal`}
                  />
                </label>

                {topicDuplicates.length > 0 && (
                  <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-semibold">이미 다른 업체(또는 이전)에서 사용한 제목입니다</p>
                    {topicDuplicates.map((d) => (
                      <p key={d.id} className="mt-1 text-xs">
                        {getBrand(d.brandId)?.name}, {new Date(d.createdAt).toLocaleDateString("ko-KR")}
                      </p>
                    ))}
                  </div>
                )}
                {excludedInTopic.length > 0 && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    제외 품목({excludedInTopic.map((e) => e.label).join(", ")})이 들어 있습니다. 글에서는 이 표현을 빼고 씁니다.
                  </p>
                )}

                <details className="rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">
                    선택 입력 <span className="font-normal text-slate-500">(비워 둬도 됩니다)</span>
                  </summary>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium">
                      <span className="mb-1 block">품목</span>
                      <select value={infoItemId} onChange={(e) => setInfoItemId(e.target.value)} className={inputClass}>
                        <option value="">자동{guessedItem ? ` (${guessedItem.label})` : ""}</option>
                        {brand.items.map((i) => (
                          <option key={i.id} value={i.id}>{i.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-medium">
                      <span className="mb-1 block">핵심 키워드</span>
                      <input
                        value={infoKeyword}
                        onChange={(e) => setInfoKeyword(e.target.value)}
                        maxLength={50}
                        className={inputClass}
                      />
                    </label>
                    <label className="text-sm font-medium sm:col-span-2">
                      <span className="mb-1 block">세부 지역명</span>
                      <input
                        value={warmup ? "" : infoRegion}
                        disabled={warmup}
                        placeholder={warmup ? "워밍업 모드에서는 지역명을 넣지 않습니다" : ""}
                        onChange={(e) => setInfoRegion(e.target.value)}
                        maxLength={100}
                        className={inputClass}
                      />
                    </label>
                    <label className="text-sm font-medium sm:col-span-2">
                      <span className="mb-1 block">현장 팁·주의사항</span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={tip}
                        onChange={(e) => setTip(e.target.value)}
                        className={inputClass}
                      />
                    </label>
                  </div>
                </details>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium">
                    <span className="mb-1 block">품목</span>
                    <select value={itemId} onChange={(e) => selectItem(brand, e.target.value)} className={inputClass}>
                      {brand.items.map((i) => (
                        <option key={i.id} value={i.id}>{i.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    <span className="mb-1 block">핵심 키워드</span>
                    <input
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      list="keyword-options"
                      maxLength={50}
                      className={inputClass}
                    />
                    <datalist id="keyword-options">
                      {item.keywords.map((k) => <option key={k} value={k} />)}
                    </datalist>
                  </label>
                  <label className="text-sm font-medium sm:col-span-2">
                    <span className="mb-1 block">지역</span>
                    <input
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      list="region-options"
                      maxLength={100}
                      placeholder="예: 용인 수지구 풍덕천동"
                      className={inputClass}
                    />
                    <datalist id="region-options">
                      {REGION_OPTIONS.map((r) => <option key={r} value={r} />)}
                    </datalist>
                    {outsideTarget && (
                      <span className="mt-1 block text-xs font-normal text-slate-500">
                        타겟 지역(용인·수원·성남) 밖이거나 시·구 이름이 빠져 있습니다.
                      </span>
                    )}
                  </label>
                </div>

                {duplicates.length > 0 && (
                  <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-semibold">오늘 다른 업체에서 같은 지역·품목으로 쓴 글이 있습니다.</p>
                    {duplicates.map((d) => (
                      <p key={d.id} className="mt-1 text-xs">
                        {getBrand(d.brandId)?.name}: {d.region}, {item.label}
                      </p>
                    ))}
                  </div>
                )}

                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">
                    글 구성 <span className="font-normal text-slate-500">(최근 글과 겹치지 않게 추천)</span>
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <SlotSelect label="도입 A" options={SLOTS.A} value={slots.a} onChange={(a) => setSlots({ ...slots, a })} />
                    <SlotSelect label="전개 B" options={SLOTS.B} value={slots.b} onChange={(b) => setSlots({ ...slots, b })} />
                    <SlotSelect label="마무리 C" options={SLOTS.C} value={slots.c} onChange={(c) => setSlots({ ...slots, c })} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSlots(recommendSlots(logs, brand.id))}
                    className="mt-2 text-xs text-slate-600 underline cursor-pointer"
                  >
                    다시 추천
                  </button>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-semibold">현장 팩트</legend>
                  <p className="mb-2 text-xs text-slate-500">
                    적은 내용만 글에 쓰입니다. 비워 둔 칸은 언급하지 않습니다.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {FACT_FIELDS.map((f) => (
                      <label key={f.key} className="text-sm font-medium">
                        <span className="mb-1 block">
                          {f.label}{f.key === "symptom" && <span className="text-red-600"> (필수)</span>}
                        </span>
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={facts[f.key]}
                          onChange={(e) => setFacts({ ...facts, [f.key]: e.target.value })}
                          placeholder={f.placeholder}
                          className={inputClass}
                        />
                      </label>
                    ))}
                    <label className="text-sm font-medium">
                      <span className="mb-1 block">사진 수</span>
                      <select value={photoCount} onChange={(e) => setPhotoCount(Number(e.target.value))} className={inputClass}>
                        {PHOTO_OPTIONS.map((n) => <option key={n} value={n}>{n}장</option>)}
                      </select>
                    </label>
                  </div>
                </fieldset>
              </>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={busy !== ""}
              className="w-full rounded-lg bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {busy === "generate" ? "작성 중..." : `${brand.name} 초안 생성`}
            </button>
          </section>

          <section className={`${cardClass} space-y-4`} aria-live="polite">
            {errorMsg && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {errorMsg}
              </div>
            )}

            {!result ? (
              <p className="py-16 text-center text-sm text-slate-500">
                왼쪽을 채우고 초안을 생성하면 글과 검수 결과가 여기에 나옵니다.
              </p>
            ) : (
              <>
                <p className="text-xs text-slate-500">
                  {getBrand(result.input.brandId)?.name} /{" "}
                  {result.input.mode === "info"
                    ? `정보성 / ${result.input.topic}`
                    : `${result.input.region} / ${Object.values(result.input.slots).join("·")}`}
                  {result.input.warmup && " / 워밍업"}
                </p>

                <div>
                  <h2 className="mb-2 text-sm font-semibold">검수 결과</h2>
                  {issues.length === 0 ? (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                      위반 항목이 없습니다.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {issues.map((issue, i) => (
                        <li key={i} className={`rounded-lg border px-3 py-2 text-xs ${SEVERITY_STYLE[issue.severity]}`}>
                          <span className="font-bold">{issue.severity}</span> {FIELD_LABEL[issue.field]}: {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  {fixable.length > 0 && (
                    <button
                      type="button"
                      onClick={handleFix}
                      disabled={busy !== ""}
                      className="mt-2 w-full rounded-lg border border-slate-900 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      {busy === "fix" ? "교정 중..." : `위반 항목 자동 교정 (${fixable.length}건)`}
                    </button>
                  )}
                </div>

                <fieldset disabled={busy !== ""} className="space-y-4">
                  <div>
                    <h2 className="mb-2 text-sm font-semibold">제목 후보</h2>
                    <div className="space-y-2">
                      {result.draft.titles.map((title, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="title"
                            aria-label={`제목 ${i + 1} 선택`}
                            checked={titleIndex === i}
                            onChange={() => { setTitleIndex(i); setCopied(false); }}
                            className="accent-slate-900"
                          />
                          <input
                            aria-label={`제목 ${i + 1}`}
                            value={title}
                            onChange={(e) =>
                              editDraft({ titles: result.draft.titles.map((t, n) => (n === i ? e.target.value : t)) })
                            }
                            className={inputClass}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <label className="block text-sm font-semibold">
                    <span className="mb-2 block">
                      본문{" "}
                      <span className="font-normal text-slate-500">
                        (공백·사진 태그 제외 {countBodyChars(result.draft.body).toLocaleString()}자)
                      </span>
                    </span>
                    <textarea
                      rows={22}
                      value={result.draft.body}
                      onChange={(e) => editDraft({ body: e.target.value })}
                      className={`${inputClass} font-normal leading-relaxed`}
                    />
                  </label>

                  <label className="block text-sm font-semibold">
                    <span className="mb-2 block">링크 카드용 유도 멘트</span>
                    <input
                      value={result.draft.ctaLine}
                      onChange={(e) => editDraft({ ctaLine: e.target.value })}
                      placeholder={result.input.warmup ? "워밍업 모드라 비워 둡니다" : ""}
                      className={`${inputClass} font-normal`}
                    />
                  </label>

                  <div>
                    <h2 className="mb-2 text-sm font-semibold">해시태그</h2>
                    <p className="text-sm text-slate-700">{result.draft.hashtags.join(" ")}</p>
                  </div>
                </fieldset>

                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={blocked || busy !== ""}
                  className="w-full rounded-lg bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                >
                  {blocked ? "ERROR를 해결하면 복사할 수 있습니다" : copied ? "복사 완료" : "네이버 에디터용 서식 제거 복사"}
                </button>

                {copied && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <h2 className="mb-2 text-sm font-semibold">발행 전 체크리스트</h2>
                    {PUBLISH_CHECKLIST.map((text) => (
                      <label key={text} className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                        <input type="checkbox" className="accent-slate-900" /> {text}
                      </label>
                    ))}
                  </div>
                )}

                <ThumbnailMaker
                  key={result.id}
                  brand={getBrand(result.input.brandId) ?? brand}
                  initial={result.thumbnail}
                  showBrand={!hidesBrandName(result.input)}
                />
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function SlotSelect<K extends string>({ label, options, value, onChange }: {
  label: string;
  options: Record<K, { label: string; guide: string }>;
  value: K;
  onChange: (value: K) => void;
}) {
  return (
    <label className="text-sm font-medium">
      <span className="mb-1 block">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as K)} className={inputClass}>
        {(Object.keys(options) as K[]).map((k) => (
          <option key={k} value={k}>{k}. {options[k].label}</option>
        ))}
      </select>
      <span className="mt-1 block text-xs font-normal text-slate-500">{options[value].guide}</span>
    </label>
  );
}
