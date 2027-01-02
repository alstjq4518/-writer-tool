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
  type InfoInput,
  type SlotCombo,
} from "@/config/brands";
import { AUTO_FOCUS, EMPHASES, HOOKS, type FocusPick } from "@/config/postFocus";
import { chipsFor, findTip } from "@/config/extraTips";
import { MEMO_MAX, parseMemo, resolveMemo, sanitizeText, withChips } from "@/lib/memoParser";
import {
  findDuplicateTopics,
  findSimilarLogs,
  loadInfoLogs,
  loadLogs,
  recommendSlots,
  repeatsLast,
  saveInfoLog,
  saveLog,
  type GenerationLog,
} from "@/lib/slotRotation";
import { getVisualPreset } from "@/config/brandVisualPresets";
import { checkCardSlots, checkImageText, type ImageIssue } from "@/lib/imageText";
import { photoDetail, type ImageDescs } from "@/lib/imageDescs";
import { createInfoNaming, type InfoNaming } from "@/lib/infoFileName";
import { CARD_MAX, cardTexts, emptyCard, type InfoCard } from "@/lib/infoCards";
import { addCardSlot, photoSlots, removeCardSlot, slotsIn, type PhotoGuide } from "@/lib/slotTags";
import { hideThumbnailNames, hidesBrandName, infoThumbnailTexts, thumbnailTexts, type Thumbnail, type ThumbnailDesign } from "@/lib/thumbnail";
import { farewell, memoPhotos } from "@/lib/bodyRules";
import { pickFocus, recentPhrases, savePhrases } from "@/lib/recentPhrases";
import { toPlainText } from "@/lib/plainText";
import { comboCode, focusAngle, loadGenerated, openingsUsedToday, pickFarewell, pickStyle, pickTip, saveGenerated, updateFarewell, visitSummary, type GeneratedRecord } from "@/lib/variation";
import { NO_PINS, WARMUP_CLOSING, brandKeyOf, comboLabel, comboOptions, pickCombo, type ComboPins } from "@/lib/dynamicCombo";
import { commitDynamicCombo } from "@/lib/dynamicPrompts";
import { autoReview, recheck, type Call } from "@/lib/pipeline";
import { countBodyChars, hasError, validateDraft, type Severity } from "@/lib/validator";
import InfoCardMaker from "./InfoCardMaker";
import InfoVisuals from "./InfoVisuals";
import ThumbnailMaker from "./ThumbnailMaker";

const WARMUP_KEY = "writer_warmup_brands";
const COPY_SLOTS_KEY = "writer_copy_slots";
const WARMUP_POSTS = 10;
const MEMO_PLACEHOLDER = `제목 / 핵심키워드: 기흥 언남동 거실 주방 바닥 타일 교체
작업 시간: 5시간
작업 인원: 2명
작업 위치: 용인 기흥구 언남동 아파트
작업 내용: 고객님집 주방 600각 바닥 타일이 들떠서 교체...
업체명: 단일홈솔루션`;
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
  title: "제목",
  body: "본문",
  ctaLine: "유도 멘트",
  farewell: "끝인사",
  hashtags: "해시태그",
};

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

type Busy = "" | "draft" | "review" | "final" | "recheck";

const BUSY_LABEL: Record<Exclude<Busy, "">, string> = {
  draft: "1/3 초안 작성 중...",
  review: "2/3 자동 검수·교정 중...",
  final: "3/3 최종 검증·보완 중...",
  recheck: "AI 검수 중...",
};

const REJECTED_LABEL = "검수본 미적용(제외됨)";

const CARD_COUNTS: [InfoInput["cardCount"], string][] = [[0, "0장 (썸네일 + 사진만)"], [1, "1장"], [2, "2장"]];

const newResultId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** 생성 당시의 입력을 함께 보관해 이후 폼을 바꿔도 검수 기준이 흔들리지 않게 한다. */
type Result = {
  id: string;
  input: GenerateInput;
  draft: Draft;
  thumbnail: Thumbnail;
  /** 정보성 글의 설명 카드. 순서가 [설명 카드 n]의 번호다. */
  cards: InfoCard[];
  guides: PhotoGuide[];
  /** 정보성 글의 AI 이미지 전용 묘사. 본문과 복사본에는 넣지 않는다. */
  imageDescs?: ImageDescs;
  /** 정보성 글 이미지의 저장 이름 형식. 현장 글에는 없다. */
  naming?: InfoNaming;
  /** 정보성 글에서 직접 고정한 유형·구조·마무리. 다시 뽑을 때도 지킨다. */
  pins: ComboPins;
  /** 현장 글에서 직접 고른 후킹 유형·강조 포인트. 다시 뽑을 때도 지킨다. */
  focusPick: FocusPick;
  /** 중복 비교용 단지명·건물명 */
  buildings: string[];
  /** 검수 완료 배지 문구. 아직 끝나지 않았으면 빈 문자열 */
  review: string;
  /** 검수본이 제외돼 이전 본문이 그대로 남았는지 */
  isReviewRejected?: boolean;
};

function loadWarmup(): Partial<Record<BrandId, boolean>> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(WARMUP_KEY) || "{}");
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

/** 위치 태그를 포함해 복사할지. 저장한 적이 없으면 포함한다. */
function loadCopySlots(): boolean {
  try {
    return localStorage.getItem(COPY_SLOTS_KEY) !== "false";
  } catch {
    return true;
  }
}

/** 복사한 글과 생성만 한 글을 모두 반영해 다음 A/B/C를 추천한다. */
const nextSlots = (logs: GenerationLog[], generated: GeneratedRecord[], brandId: BrandId) =>
  recommendSlots([...logs, ...generated], brandId, openingsUsedToday(generated, brandId));

type Props = { accessCode: string; role: string; onLogout: () => void };

export default function Workspace({ accessCode, role, onLogout }: Props) {
  const brands = role === "admin" ? BRANDS : BRANDS.filter((b) => b.id === role);
  const [logs, setLogs] = useState(loadLogs);
  const [generated, setGenerated] = useState(loadGenerated);
  const [infoLogs, setInfoLogs] = useState(loadInfoLogs);
  const [warmupByBrand, setWarmupByBrand] = useState(loadWarmup);

  const [mode, setMode] = useState<GenerateInput["mode"]>("field");
  const [brand, setBrand] = useState<Brand>(brands[0]);
  const [itemId, setItemId] = useState("");
  const [keyword, setKeyword] = useState("");
  const [memo, setMemo] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const [region, setRegion] = useState("");
  const [slots, setSlots] = useState<SlotCombo>(() => nextSlots(logs, generated, brands[0].id));
  const [slotsPicked, setSlotsPicked] = useState(false);
  const [facts, setFacts] = useState<Facts>(EMPTY_FACTS);
  /** 직접 고른 사진 수. 고르지 않았으면 null */
  const [photoPick, setPhotoPick] = useState<number | null>(null);
  const [videoSlots, setVideoSlots] = useState(true);
  const [focusPick, setFocusPick] = useState<FocusPick>(AUTO_FOCUS);

  const [topic, setTopic] = useState("");
  const [infoItemId, setInfoItemId] = useState("");
  const [infoKeyword, setInfoKeyword] = useState("");
  const [infoRegion, setInfoRegion] = useState("");
  const [tip, setTip] = useState("");
  const [cardCount, setCardCount] = useState<InfoInput["cardCount"]>(0);
  const [siteFact, setSiteFact] = useState("");
  const [pins, setPins] = useState<ComboPins>(NO_PINS);

  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<Busy>("");
  const [checkNote, setCheckNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [mobileView, setMobileView] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copySlots, setCopySlots] = useState(loadCopySlots);
  const [design, setDesign] = useState<ThumbnailDesign>("preset");

  const warmup = warmupByBrand[brand.id] ?? false;
  const brandLogCount = [...logs, ...infoLogs].filter((l) => l.brandId === brand.id).length;
  const guessedItem = guessItem(brand, topic);
  const excludedInTopic = EXCLUDED_ITEMS.filter((e) => topic.search(e.pattern) >= 0);
  // 방금 복사한 글 자신은 빼되, 업체를 바꿔 같은 주제를 다시 쓰려 하면 경고한다.
  const topicDuplicates = findDuplicateTopics(infoLogs, topic).filter(
    (l) => !(l.id === result?.id && l.brandId === brand.id)
  );
  const parsedMemo = parseMemo(memo);
  const resolved = resolveMemo(parsedMemo, brand, { itemId, region, keyword });
  // 메모에 사진 순서가 적혀 있으면 그 수를 사진 수로 쓴다.
  const listedPhotos = memoPhotos(resolved.memo).length;
  const photoCount = listedPhotos || (photoPick ?? LIMITS.photoDefault);
  const isPickIgnored = listedPhotos > 0 && photoPick !== null && photoPick !== listedPhotos;
  const chipOptions = chipsFor(brand.id, resolved.item?.id ?? "");
  // 품목이나 업체를 바꾸면 그 품목에 있는 칩만 반영한다.
  const activeChips = chipOptions.filter((c) => chips.includes(c));
  // 방금 복사한 글 자신은 빼되, 업체를 바꿔 같은 현장을 다시 쓰려 하면 알린다.
  const duplicates = resolved.item
    ? findSimilarLogs(logs, { region: resolved.region, buildings: resolved.buildings, itemId: resolved.item.id }).filter(
        (l) => !(l.id === result?.id && l.brandId === brand.id)
      )
    : [];
  const outsideTarget = resolved.region !== "" && !TARGET_REGIONS.some(
    (r) => resolved.region.includes(r.city) || r.districts.some((d) => resolved.region.includes(d))
  );
  const canGenerate =
    mode === "info"
      ? topic.trim() !== ""
      : parsedMemo.cleaned !== "" || facts.symptom.trim() !== "";
  const issues = result ? validateDraft(result.draft, result.input) : [];
  const resultTip = result?.input.mode === "field" ? findTip(result.input.brandId, result.input.itemId, result.input.tipId) : undefined;
  const blocked = hasError(issues);
  // 현장 사실은 AI가 고치지 못하게 하고, 사용자에게 확인만 받는다.
  const factChecks = issues.filter((i) => i.manual);
  const listed = issues.filter((i) => !i.manual);

  // 위치 태그 안내, 단색 배경, 설명 카드는 정보성 글 탭에서 정보성 글을 볼 때만 보인다.
  const infoResult = mode === "info" && result?.input.mode === "info" ? { ...result, input: result.input } : null;
  const imageContext = {
    brandId: brand.id,
    topic: result ? `${result.draft.title}\n${result.input.mode === "info" ? result.input.topic : result.input.memo}` : "",
    hidesBrand: result ? hidesBrandName(result.input) : false,
    isInfo: result?.input.mode === "info",
  };
  // 정보성 글 썸네일은 글의 업체로 그리고, 업체명과 숨길 지역명을 뺀 뒤 실제로 찍히는 글자만 본다.
  const thumbnailIssues = !result
    ? []
    : result.input.mode === "info"
      ? checkImageText(infoThumbnailTexts(hideThumbnailNames(result.thumbnail, imageContext.hidesBrand)), { ...imageContext, brandId: result.input.brandId })
      : checkImageText(thumbnailTexts(result.thumbnail, brand.id, design), imageContext);
  const cardIssues = infoResult?.cards.map((c) => checkImageText(cardTexts(c), imageContext)) ?? [];
  const slotIssues = infoResult ? checkCardSlots(infoResult.draft.body, infoResult.cards.length, infoResult.input.cardCount) : [];
  const imageIssues: (ImageIssue & { where: string })[] = [
    ...thumbnailIssues.map((i) => ({ ...i, where: "썸네일" })),
    ...cardIssues.flatMap((list, n) => list.map((i) => ({ ...i, where: `설명 카드 ${n + 1}` }))),
    ...slotIssues.map((i) => ({ ...i, where: "설명 카드" })),
  ];
  const pinOptions = comboOptions(brand.id);
  // 세 축을 모두 고정했으면 다시 뽑아도 같은 조합이다.
  const allPinned = !!result && !!result.pins.typeCode && !!result.pins.structureId && (!!result.pins.closingId || result.input.warmup);
  const guides = infoResult?.guides.filter((g) => slotsIn(infoResult.draft.body).includes(g.slot)) ?? [];

  const recommend = (records: GeneratedRecord[], brandId: BrandId, copied = logs) => {
    setSlots(nextSlots(copied, records, brandId));
    setSlotsPicked(false);
  };

  const pickSlots = (patch: Partial<SlotCombo>) => {
    setSlots({ ...slots, ...patch });
    setSlotsPicked(true);
  };

  const selectBrand = (next: Brand) => {
    if (next.id === brand.id) return;
    setBrand(next);
    setItemId("");
    setKeyword("");
    recommend(generated, next.id);
    setInfoItemId("");
    // 유형 코드는 업체마다 다르다.
    setPins({ ...pins, typeCode: "" });
  };

  const changeMemo = (value: string) => {
    setMemo(value);
    // 칩은 실제 현장 사실로 들어가므로, 다른 현장의 메모로 바뀌면 고른 것을 지운다.
    const parsed = parseMemo(value);
    if (parsed.title !== parsedMemo.title || parsed.locationText !== parsedMemo.locationText || !parsed.cleaned) setChips([]);
    // 메모의 업체명이 새로 바뀐 순간에만 따라간다. 그 뒤 직접 고른 업체는 되돌리지 않는다.
    const next = brands.find((b) => b.id === parsed.brand?.id);
    if (next && next.id !== parsedMemo.brand?.id) selectBrand(next);
  };

  const toggleWarmup = (on: boolean) => {
    const next = { ...warmupByBrand, [brand.id]: on };
    setWarmupByBrand(next);
    localStorage.setItem(WARMUP_KEY, JSON.stringify(next));
  };

  const request: Call = async (payload) => {
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode, ...payload }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.draft) return { ok: true, ...data };
      const error = data?.error || `서버가 응답을 끝내지 못했습니다(${res.status}). 잠시 후 다시 시도해 주세요.`;
      return { ok: false, error, detail: data?.detail };
    } catch {
      return { ok: false, error: "네트워크 오류가 발생했습니다." };
    }
  };

  /** 다른 탭에서 만든 글까지 반영한 최근 기록. 저장소를 못 쓰면 화면이 기억하는 기록을 쓴다. */
  const latestRecords = () => {
    const stored = loadGenerated();
    return stored.length ? stored : generated;
  };

  const handleGenerate = async () => {
    let input: GenerateInput;
    if (mode === "info") {
      input = {
        mode, brandId: brand.id, topic: topic.trim().replace(/\s+/g, " "), itemId: infoItemId,
        keyword: infoKeyword.trim(), region: warmup ? "" : infoRegion.trim(), tip: tip.trim(), cardCount,
        siteFact: siteFact.trim(), combo: pickCombo(brand.id, pins, warmup), warmup, recent: recentPhrases(brand.id, mode),
      };
      if (!input.topic) {
        setErrorMsg("정보성 제목이나 주제를 붙여넣어 주세요.");
        return;
      }
    } else {
      const records = latestRecords();
      // 직접 고른 구성은 그대로 쓰고, 추천 구성은 직전 글과 겹치면 다시 뽑는다.
      const isStale = !slotsPicked && repeatsLast(records, brand.id, slots);
      input = {
        mode, brandId: brand.id, memo: withChips(resolved.memo, activeChips), itemId: resolved.item?.id ?? "",
        title: resolved.title, keyword: resolved.keyword, region: resolved.region, location: resolved.location, area: resolved.area,
        facts: Object.fromEntries(FACT_FIELDS.map((f) => [f.key, sanitizeText(facts[f.key])])) as Facts,
        focus: pickFocus(brand.id, { location: resolved.location, itemId: resolved.item?.id ?? "", memo: withChips(resolved.memo, activeChips) }, focusPick),
        photoCount, videoSlots, slots: isStale ? nextSlots(logs, records, brand.id) : slots, style: pickStyle(records, brand.id),
        // 직접 고른 현장 상황이 있으면 그 사실을 쓰고, 없으면 일반 실무 포인트를 넣는다.
        tipId: activeChips.length ? "" : pickTip(records, { brandId: brand.id, itemId: resolved.item?.id ?? "", text: `${resolved.title}\n${resolved.memo}` }),
        warmup, recent: recentPhrases(brand.id, mode),
      };
    }
    await runPipeline(input, resolved.buildings, pins, focusPick);
  };

  /** 화면에 있는 글과 같은 메모로, 직전 조합을 뺀 새 조합을 뽑아 처음부터 다시 만든다. */
  const handleReroll = async () => {
    if (result?.input.mode !== "field") return;
    const { input, buildings, focusPick: fixed } = result;
    const records = latestRecords();
    await runPipeline(
      {
        ...input,
        slots: nextSlots(logs, records, input.brandId),
        style: pickStyle(records, input.brandId),
        tipId: input.tipId && pickTip(records, { brandId: input.brandId, itemId: input.itemId, text: `${input.title}\n${input.memo}` }),
        focus: pickFocus(input.brandId, input, fixed),
        recent: recentPhrases(input.brandId, input.mode),
      },
      buildings,
      NO_PINS,
      fixed
    );
  };

  /** 같은 주제로, 직전 글들과 겹치지 않는 조합을 새로 뽑아 처음부터 다시 만든다. */
  const handleComboReroll = async () => {
    if (result?.input.mode !== "info") return;
    const { input, buildings, pins: fixed } = result;
    await runPipeline({ ...input, combo: pickCombo(input.brandId, fixed, input.warmup), recent: recentPhrases(input.brandId, input.mode) }, buildings, fixed);
  };

  /** 초안 → 자동 검수 → 재보완. 세 단계에 같은 input을 넘겨 조합이 바뀌지 않게 한다. */
  const runPipeline = async (input: GenerateInput, buildings: string[], usedPins: ComboPins = NO_PINS, usedFocus: FocusPick = AUTO_FOCUS) => {
    setErrorMsg("");
    setCheckNote("");
    setBusy("draft");
    const reply = await request({ action: "generate", input });
    if (!reply.ok || !reply.thumbnail) {
      // 둘째 줄부터는 화면에 작게 표시한다.
      setErrorMsg(reply.ok ? "AI 응답을 글로 읽지 못했습니다. 다시 시도해 주세요." : [reply.error, reply.detail].filter(Boolean).join("\n"));
      setBusy("");
      return;
    }
    if (input.mode === "field") {
      const records = saveGenerated(latestRecords(), input);
      setGenerated(records);
      if (input.brandId === brand.id) recommend(records, brand.id);
    }
    // 초안을 정상으로 받았을 때만 조합 이력에 남긴다.
    if (input.mode === "info" && input.combo) commitDynamicCombo(brandKeyOf(input.brandId), input.combo);
    // 뒤 단계가 실패해도 초안이 남도록 먼저 화면에 띄운다.
    const base: Result = {
      id: newResultId(), input, draft: reply.draft, thumbnail: reply.thumbnail,
      cards: reply.infoCards ?? [], guides: reply.photoGuides ?? [], imageDescs: reply.imageDescs,
      naming: input.mode === "info" ? createInfoNaming(input.topic, reply.draft.body) : undefined, pins: usedPins, focusPick: usedFocus, buildings, review: "",
    };
    setResult(base);
    setCopied(false);
    setBusy("review");
    // 검수하는 동안 고친 썸네일·카드 문구가 사라지지 않게 글과 배지만 바꾼다.
    const update = (patch: Partial<Result>) => setResult((now) => (now?.id === base.id ? { ...now, ...patch } : now));
    const reviewed = await autoReview(request, input, reply.draft, (draft) => {
      update({ draft });
      setBusy("final");
    });
    update({ draft: reviewed.draft, review: reviewed.isRejected ? REJECTED_LABEL : reviewed.ok ? `자동 검수 완료(재보완 ${reviewed.retries}회)` : "", isReviewRejected: reviewed.isRejected });
    savePhrases(input, reviewed.draft);
    setErrorMsg([reply.notice, reviewed.message].filter(Boolean).join("\n"));
    setBusy("");
  };

  const handleReview = async () => {
    if (!result) return;
    setErrorMsg("");
    setCheckNote("");
    setBusy("recheck");
    const { draft, ok, isRejected, message } = await recheck(request, result.input, result.draft);
    setResult((now) => now && { ...now, draft, review: isRejected ? REJECTED_LABEL : ok ? "AI 다시 검수 완료" : now.review, isReviewRejected: ok ? isRejected : now.isReviewRejected });
    setErrorMsg(message);
    setCopied(false);
    setBusy("");
  };

  /** 검수 결과는 글을 고칠 때마다 다시 계산되므로, 지금 원고 기준의 건수를 알려 준다. */
  const handleCheck = () => {
    if (!result) return;
    const count = validateDraft(result.draft, result.input).filter((i) => i.severity !== "INFO").length
      + imageIssues.filter((i) => i.severity !== "INFO").length;
    setCheckNote(`${new Date().toLocaleTimeString("ko-KR")} 기준: ${count ? `확인할 항목 ${count}건` : "경고 없음"}`);
  };

  const editDraft = (patch: Partial<Draft>) => {
    if (!result) return;
    setResult({ ...result, draft: { ...result.draft, ...patch } });
    setCheckNote("");
    setCopied(false);
  };

  const editCards = (cards: InfoCard[], body?: string) => {
    if (!result) return;
    setResult({ ...result, cards, draft: body === undefined ? result.draft : { ...result.draft, body } });
    setCheckNote("");
    if (body !== undefined) setCopied(false);
  };

  const addCard = () => {
    if (!result || result.cards.length >= CARD_MAX) return;
    const cards = [...result.cards, emptyCard(newResultId())];
    editCards(cards, addCardSlot(result.draft.body, cards.length));
  };

  const removeCard = (index: number) => {
    if (!result) return;
    editCards(result.cards.filter((_, i) => i !== index), removeCardSlot(result.draft.body, index + 1));
  };

  const toggleCopySlots = (on: boolean) => {
    setCopySlots(on);
    setCopied(false);
    try {
      localStorage.setItem(COPY_SLOTS_KEY, String(on));
    } catch {
      // 저장하지 못해도 이번 화면에서는 고른 대로 복사한다.
    }
  };

  /** API를 부르지 않고 끝인사만 바꾼다. */
  const changeFarewell = () => {
    if (result?.input.mode !== "field") return;
    const { input } = result;
    const records = latestRecords();
    const index = pickFarewell(records, input);
    const next: GenerateInput = { ...input, style: { ...input.style, farewell: index } };
    setGenerated(updateFarewell(records, input, index));
    setResult({ ...result, input: next, draft: { ...result.draft, farewell: farewell(next) } });
    setCheckNote("");
    setCopied(false);
  };

  const handleCopyTitle = async () => {
    if (!result || blocked) return;
    setErrorMsg("");
    try {
      await navigator.clipboard.writeText(result.draft.title.trim());
    } catch {
      setErrorMsg("클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.");
    }
  };

  const handleCopy = async () => {
    if (!result || blocked) return;
    setErrorMsg("");
    try {
      await navigator.clipboard.writeText(toPlainText(result.draft, result.input.mode === "field" || copySlots));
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
        title: result.draft.title,
        createdAt: new Date().toISOString(),
      };
      if (input.mode === "info") {
        setInfoLogs(saveInfoLog({ ...common, topic: input.topic }));
      } else {
        const nextLogs = saveLog({ ...common, region: input.region, buildings: result.buildings, itemId: input.itemId, slots: input.slots });
        setLogs(nextLogs);
        if (input.brandId === brand.id) recommend(generated, brand.id, nextLogs);
      }
    } catch {
      setErrorMsg("복사는 됐지만 생성 로그를 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.");
    }
  };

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
            <span className="text-slate-600"> (초반 5~10개 글: 링크 유도 멘트 자동 제외. 정보성 글은 항상 제외)</span>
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
                    제외 품목({excludedInTopic.map((e) => e.label).join(", ")})이 들어 있습니다. 본문에서는 이 표현을 빼고 쓰지만 제목은 원문 그대로 들어갑니다. &quot;철거&quot;가 아닌 품목은 제목에서 직접 고쳐야 복사할 수 있습니다.
                  </p>
                )}

                <label className="block text-sm font-semibold">
                  <span className="mb-2 block">
                    이번 현장 고유 사실(1~2줄) <span className="font-normal text-slate-500">(선택)</span>
                  </span>
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={siteFact}
                    onChange={(e) => setSiteFact(e.target.value)}
                    placeholder="예: 20년 된 아파트라 상판 타공이 요즘 규격보다 10mm 좁았음"
                    className={`${inputClass} font-normal`}
                  />
                </label>

                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">
                    글 조합 <span className="font-normal text-slate-500">(자동이면 직전 2편과 덜 겹치게 뽑음)</span>
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {([["typeCode", "유형"], ["structureId", "구조"], ["closingId", "마무리"]] as const).map(([key, label]) => {
                      const locked = warmup && key === "closingId";
                      return (
                        <label key={key} className="text-sm font-medium">
                          <span className="mb-1 block">{label}</span>
                          <select
                            value={locked ? WARMUP_CLOSING : pins[key]}
                            disabled={locked}
                            onChange={(e) => setPins({ ...pins, [key]: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">자동 추천</option>
                            {pinOptions[key].map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                          </select>
                          {locked && <span className="mt-1 block text-xs font-normal text-slate-500">워밍업 모드에서는 ④로 고정됩니다</span>}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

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
                    <label className="text-sm font-medium">
                      <span className="mb-1 block">설명 카드 수</span>
                      <select
                        value={cardCount}
                        onChange={(e) => setCardCount(Number(e.target.value) as InfoInput["cardCount"])}
                        className={inputClass}
                      >
                        {CARD_COUNTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                  </div>
                </details>
              </>
            ) : (
              <>
                <label className="block text-sm font-semibold">
                  <span className="mb-2 block">메모 통째로 붙여넣기</span>
                  <textarea
                    rows={9}
                    maxLength={MEMO_MAX}
                    value={memo}
                    onChange={(e) => changeMemo(e.target.value)}
                    placeholder={MEMO_PLACEHOLDER}
                    className={`${inputClass} font-normal leading-relaxed`}
                  />
                </label>

                {chipOptions.length > 0 && (
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-semibold text-slate-700">
                      현장 상황{" "}
                      <span className="font-normal text-slate-500">
                        (선택. 실제로 맞는 것만 누르세요. 안 고르면 일반 실무 포인트가 들어갑니다)
                      </span>
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {chipOptions.map((chip) => {
                        const active = activeChips.includes(chip);
                        return (
                          <button
                            key={chip}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setChips(active ? chips.filter((c) => c !== chip) : [...chips, chip])}
                            className={`rounded-full border px-2.5 py-1 text-xs cursor-pointer ${
                              active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {chip}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  본문 사진 수 (썸네일·전후 비교 별도)
                  <select
                    value={photoPick ?? photoCount}
                    onChange={(e) => setPhotoPick(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-normal"
                  >
                    {PHOTO_OPTIONS.map((n) => <option key={n} value={n}>{n}장</option>)}
                  </select>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-semibold">
                    <span className="mb-1 block">도입부 후킹 유형</span>
                    <select
                      value={focusPick.hook}
                      onChange={(e) => setFocusPick({ ...focusPick, hook: e.target.value as FocusPick["hook"] })}
                      className={`${inputClass} font-normal`}
                    >
                      <option value="">자동</option>
                      {Object.entries(HOOKS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    <span className="mb-1 block">핵심 강조 포인트</span>
                    <select
                      value={focusPick.emphasis}
                      onChange={(e) => setFocusPick({ ...focusPick, emphasis: e.target.value as FocusPick["emphasis"] })}
                      className={`${inputClass} font-normal`}
                    >
                      <option value="">자동</option>
                      {Object.entries(EMPHASES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={videoSlots}
                    onChange={(e) => setVideoSlots(e.target.checked)}
                    className="accent-slate-900"
                  />
                  전후 동영상 위치 포함
                </label>

                {parsedMemo.cleaned && (
                  <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    <p>지역: {resolved.region || "찾지 못함 (지역명 없이 작성)"}</p>
                    <p>제목: {resolved.title || "없음 (결과 화면에서 직접 입력하세요)"}</p>
                    <p>
                      방문 안내:{" "}
                      {visitSummary(resolved.area)}
                    </p>
                    <p>품목: {resolved.item?.label ?? `${brand.name} 취급 품목을 찾지 못함`}</p>
                    <p>사진: {listedPhotos ? `${listedPhotos}장 (메모에 적힌 사진1~${listedPhotos} 순서 그대로)` : `${photoCount}장 (메모에 "사진1: ..."처럼 적으면 그 순서를 따릅니다)`}</p>
                    {isPickIgnored && (
                      <p className="text-amber-800">위에서 고른 {photoPick}장 대신 메모에 적힌 {listedPhotos}장을 따릅니다. {photoPick}장으로 쓰려면 메모의 사진 번호를 고치세요.</p>
                    )}
                    <p>핵심 키워드: {resolved.keyword || "찾지 못함 (AI가 메모에서 정합니다)"}</p>
                    {outsideTarget && (
                      <p className="mt-1 text-amber-800">타겟 지역(용인·수원·성남) 밖이거나 시·구 이름이 빠져 있습니다.</p>
                    )}
                    {parsedMemo.foreignCompany && (
                      <p className="mt-1 text-amber-800">
                        메모의 업체명 &quot;{parsedMemo.foreignCompany}&quot; 표기는 빼고 씁니다. 작성 업체: {brand.name}
                      </p>
                    )}
                    {parsedMemo.brand && parsedMemo.brand.id !== brand.id && (
                      <p className="mt-1 text-amber-800">
                        메모의 업체명({parsedMemo.brand.name})과 선택한 업체가 다릅니다. 작성 업체: {brand.name}
                      </p>
                    )}
                  </div>
                )}

                {duplicates.length > 0 && (
                  <div role="status" className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-700">
                    <p className="font-semibold">참고: 최근 30일 안에 같은 동 또는 단지에서 같은 품목으로 쓴 글이 있습니다.</p>
                    {duplicates.map((d) => (
                      <p key={d.id} className="mt-1 text-xs">
                        {getBrand(d.brandId)?.name}: {[d.region, ...(d.buildings ?? [])].join(" ")}, {resolved.item?.label} ({new Date(d.createdAt).toLocaleDateString("ko-KR")})
                      </p>
                    ))}
                  </div>
                )}

                <details className="rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">세부 항목 직접 입력 (선택)</summary>
                  <div className="mt-3 space-y-5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="text-sm font-medium">
                        <span className="mb-1 block">품목</span>
                        <select value={itemId} onChange={(e) => setItemId(e.target.value)} className={inputClass}>
                          <option value="">자동{!itemId && resolved.item ? ` (${resolved.item.label})` : ""}</option>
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
                          placeholder={resolved.keyword || "비우면 메모에서 자동으로 정합니다"}
                          maxLength={50}
                          className={inputClass}
                        />
                        <datalist id="keyword-options">
                          {resolved.item?.keywords.map((k) => <option key={k} value={k} />)}
                        </datalist>
                      </label>
                      <label className="text-sm font-medium sm:col-span-2">
                        <span className="mb-1 block">지역</span>
                        <input
                          value={region}
                          onChange={(e) => setRegion(e.target.value)}
                          list="region-options"
                          maxLength={100}
                          placeholder={resolved.region || "예: 용인 수지구 풍덕천동"}
                          className={inputClass}
                        />
                        <datalist id="region-options">
                          {REGION_OPTIONS.map((r) => <option key={r} value={r} />)}
                        </datalist>
                      </label>
                    </div>

                    <fieldset>
                      <legend className="mb-2 text-sm font-semibold">
                        글 구성 <span className="font-normal text-slate-500">(최근 글과 겹치지 않게 추천)</span>
                      </legend>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <SlotSelect label="도입 A" options={SLOTS.A} value={slots.a} onChange={(a) => pickSlots({ a })} />
                        <SlotSelect label="전개 B" options={SLOTS.B} value={slots.b} onChange={(b) => pickSlots({ b })} />
                        <SlotSelect label="마무리 C" options={SLOTS.C} value={slots.c} onChange={(c) => pickSlots({ c })} />
                      </div>
                      <button
                        type="button"
                        onClick={() => recommend(generated, brand.id)}
                        className="mt-2 text-xs text-slate-600 underline cursor-pointer"
                      >
                        다시 추천
                      </button>
                    </fieldset>

                    <fieldset>
                      <legend className="text-sm font-semibold">현장 팩트</legend>
                      <p className="mb-2 text-xs text-slate-500">
                        메모에 없는 내용만 보태면 됩니다. 비워 둔 칸은 언급하지 않습니다.
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {FACT_FIELDS.map((f) => (
                          <label key={f.key} className="text-sm font-medium">
                            <span className="mb-1 block">
                              {f.label}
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
                      </div>
                    </fieldset>
                  </div>
                </details>
              </>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={busy !== "" || !canGenerate}
              className="w-full rounded-lg bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {busy && busy !== "recheck" ? BUSY_LABEL[busy] : "초안 생성"}
            </button>
          </section>

          <section className={`${cardClass} space-y-4`} aria-live="polite">
            {errorMsg && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {errorMsg.split("\n")[0]}
                {errorMsg.includes("\n") && (
                  <span className="mt-1 block break-all text-xs text-red-600">{errorMsg.split("\n").slice(1).join(" ")}</span>
                )}
              </div>
            )}

            {busy && (
              <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-semibold">
                {BUSY_LABEL[busy]}
              </p>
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
                    : `${result.input.region || "지역명 없음"} / `}
                  {result.input.mode === "field" && (
                    <>
                      <span title={`강조 관점: ${focusAngle(result.input).label}`} className="font-semibold text-slate-700">
                        {comboCode(result.input)}
                      </span>
                      {result.input.focus && ` / ${HOOKS[result.input.focus.hook].label} · ${EMPHASES[result.input.focus.emphasis].label}`}
                      <button
                        type="button"
                        onClick={handleReroll}
                        disabled={busy !== ""}
                        className="ml-1.5 rounded border border-slate-300 px-1.5 py-0.5 text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        다른 구성으로
                      </button>
                    </>
                  )}
                  {result.input.warmup && " / 워밍업"}
                  {result.review && (
                    <span className={`ml-2 rounded-full px-2 py-0.5 font-semibold ${result.isReviewRejected ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>{result.review}</span>
                  )}
                </p>

                {result.input.mode === "info" && result.input.combo && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-slate-900 px-2.5 py-1 font-semibold text-white">
                      이번 조합: {result.input.combo.code} ({comboLabel(result.input.brandId, result.input.combo)})
                    </span>
                    <button
                      type="button"
                      onClick={handleComboReroll}
                      disabled={busy !== "" || allPinned}
                      title={allPinned ? "유형·구조·마무리를 모두 고정해 다른 조합이 없습니다" : undefined}
                      className="rounded border border-slate-300 px-2 py-1 text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      다른 조합으로 다시 뽑기
                    </button>
                  </div>
                )}

                {resultTip && (
                  <p className="text-xs text-slate-500">이번 글의 실무 포인트: {resultTip.label}</p>
                )}

                {factChecks.map((issue) => (
                  <p key={issue.message} className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    {issue.message}
                  </p>
                ))}

                <div>
                  <label htmlFor="post-title" className="mb-2 block text-sm font-semibold">제목</label>
                  <div className="flex gap-2">
                    <input
                      id="post-title"
                      value={result.draft.title}
                      disabled={busy !== ""}
                      onChange={(e) => editDraft({ title: e.target.value })}
                      maxLength={200}
                      placeholder="메모에 제목이 없습니다. 직접 입력하세요"
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={handleCopyTitle}
                      disabled={blocked || !result.draft.title.trim()}
                      className="shrink-0 rounded-lg border border-slate-300 px-3 text-sm hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      제목 복사
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="mb-2 text-sm font-semibold">검수 결과</h2>
                  {listed.length + imageIssues.length === 0 ? (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                      위반 항목이 없습니다.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {listed.map((issue, i) => (
                        <li key={i} className={`rounded-lg border px-3 py-2 text-xs ${SEVERITY_STYLE[issue.severity]}`}>
                          <span className="font-bold">{issue.severity}</span> {FIELD_LABEL[issue.field]}: {issue.message}
                        </li>
                      ))}
                      {imageIssues.map((issue, i) => (
                        <li key={`image-${i}`} className={`rounded-lg border px-3 py-2 text-xs ${SEVERITY_STYLE[issue.severity]}`}>
                          <span className="font-bold">{issue.severity}</span> {issue.where}: {issue.message}
                          {issue.severity === "ERROR" && " (이 이미지만 저장이 막힙니다)"}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCheck}
                      disabled={busy !== ""}
                      className="rounded-lg border border-slate-300 py-2 text-sm hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      경고 다시 확인
                    </button>
                    <button
                      type="button"
                      onClick={handleReview}
                      disabled={busy !== ""}
                      className="rounded-lg border border-slate-900 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {busy === "recheck" ? BUSY_LABEL.recheck : "AI 다시 검수"}
                    </button>
                  </div>
                  {checkNote && <p role="status" className="mt-1 text-xs text-slate-600">{checkNote}</p>}
                </div>

                <fieldset disabled={busy !== ""} className="space-y-4">
                  <label className="block text-sm font-semibold">
                    <span className="mb-2 block">
                      본문{" "}
                      <span className="font-normal text-slate-500">
                        ({result.input.mode === "field" ? "공백 포함, 사진 태그 제외" : "공백·위치 태그 제외"}{" "}
                        {countBodyChars(result.draft.body, result.input.mode).toLocaleString()}자)
                      </span>
                    </span>
                    <textarea
                      rows={22}
                      value={result.draft.body}
                      onChange={(e) => editDraft({ body: e.target.value })}
                      className={`${inputClass} font-normal leading-relaxed ${mobileView ? "mx-auto block max-w-[22rem] text-center" : ""}`}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={mobileView}
                      onChange={(e) => setMobileView(e.target.checked)}
                      className="accent-slate-900"
                    />
                    모바일 폭·가운데 정렬로 보기 (정렬은 복사되지 않습니다)
                  </label>
                  {infoResult && (
                    <div className="space-y-2 text-xs text-slate-600">
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="checkbox"
                          checked={copySlots}
                          onChange={(e) => toggleCopySlots(e.target.checked)}
                          className="mt-0.5 accent-slate-900"
                        />
                        <span>
                          {"복사 시 위치 태그([썸네일]/[사진1: ...]/[설명 카드]) 포함"}
                          {copySlots && <span className="block text-amber-800">발행 전 대괄호 위치 태그를 실제 사진으로 교체하세요</span>}
                        </span>
                      </label>
                      {guides.length > 0 && (
                        <ul className="rounded-lg bg-slate-50 p-3">
                          {guides.map((g) => (
                            <li key={g.slot}><span className="font-semibold">{g.slot}</span> {g.guide}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {result.input.mode === "field" && (
                    <label className="block text-sm font-semibold">
                      <span className="mb-2 block">링크 카드용 유도 멘트</span>
                      <input
                        value={result.draft.ctaLine}
                        onChange={(e) => editDraft({ ctaLine: e.target.value })}
                        placeholder={result.input.warmup ? "워밍업 모드라 비워 둡니다" : ""}
                        className={`${inputClass} font-normal`}
                      />
                    </label>
                  )}
                  {result.input.mode === "field" && (
                    <div>
                      <div className="mb-2 flex items-center gap-2">
                        <label htmlFor="post-farewell" className="text-sm font-semibold">
                          끝인사 <span className="font-normal text-slate-500">(복사할 때 유도 멘트 뒤에 붙음)</span>
                        </label>
                        <button
                          type="button"
                          onClick={changeFarewell}
                          className="rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        >
                          다른 문구
                        </button>
                      </div>
                      <textarea
                        id="post-farewell"
                        rows={2}
                        maxLength={300}
                        value={result.draft.farewell}
                        onChange={(e) => editDraft({ farewell: e.target.value })}
                        className={`${inputClass} leading-relaxed`}
                      />
                    </div>
                  )}

                  <div>
                    <h2 className="mb-2 text-sm font-semibold">해시태그 (맨 마지막 줄)</h2>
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

                {brand.id !== result.input.brandId && (result.input.mode === "field" || result.cards.length > 0) && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    이 글은 {getBrand(result.input.brandId)?.name} 글인데 아래 {result.input.mode === "field" ? "이미지는" : "설명 카드는"} 지금 선택한 {brand.name} 디자인입니다. 저장하기 전에 업체를 확인하세요.
                  </p>
                )}
                {/* 정보성 글은 전용 썸네일과 사진을 쓴다. 탭을 잠깐 바꿔도 만든 이미지가 사라지지 않게 숨기기만 한다. */}
                {result.input.mode === "info" && result.naming ? (
                  <div hidden={!infoResult} className="space-y-4">
                    <InfoVisuals
                      key={result.id}
                      accessCode={accessCode}
                      brand={getBrand(result.input.brandId) ?? brand}
                      topic={result.input.topic}
                      naming={result.naming}
                      slots={photoSlots(result.draft.body).map((slot) => ({ ...slot, detail: photoDetail(result.imageDescs, slot) }))}
                      thumbnailDesc={result.imageDescs?.thumbnail ?? ""}
                      busy={busy !== ""}
                      text={result.thumbnail}
                      onText={(thumbnail) => setResult((now) => now && { ...now, thumbnail })}
                      issues={thumbnailIssues}
                      hidesRegion={hidesBrandName(result.input)}
                    />
                  </div>
                ) : (
                  <ThumbnailMaker
                    key={result.id}
                    brand={brand}
                    text={result.thumbnail}
                    onText={(thumbnail) => setResult({ ...result, thumbnail })}
                    design={design}
                    onDesign={setDesign}
                    issues={thumbnailIssues}
                    showBrand
                    allowSolid={false}
                  />
                )}
                {infoResult?.naming && (
                  <InfoCardMaker
                    key={`cards-${result.id}`}
                    preset={getVisualPreset(brand.name)}
                    cards={infoResult.cards}
                    naming={infoResult.naming}
                    issues={cardIssues}
                    busy={busy !== ""}
                    onChange={(index, card) => editCards(infoResult.cards.map((c, i) => (i === index ? card : c)))}
                    onAdd={addCard}
                    onRemove={removeCard}
                  />
                )}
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
