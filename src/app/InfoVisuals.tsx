"use client";
import { useEffect, useRef, useState } from "react";
import type { Brand } from "@/config/brands";
import type { ImageIssue } from "@/lib/imageText";
import type { InfoNaming } from "@/lib/infoFileName";
import type { Target } from "@/lib/infoThumbnail";
import type { PhotoSlot } from "@/lib/slotTags";
import type { Thumbnail } from "@/lib/thumbnail";
import { DEFAULT_ADJUST, type PhotoAdjust } from "@/lib/thumbnailCanvas";
import InfoImageMaker from "./InfoImageMaker";
import InfoThumbnailMaker, { type ThumbnailExporter } from "./InfoThumbnailMaker";
import { useInfoImages } from "./useInfoImages";

/** 썸네일 배경으로 고른 이미지. shot은 AI 이미지의 키라서 다시 만들면 썸네일도 함께 바뀐다. */
export type Pick = { kind: "shot"; key: string } | { kind: "file"; url: string };

const TARGET_LABEL: Record<Target, string> = { main: "썸네일 배경", left: "썸네일 왼쪽 배경", right: "썸네일 오른쪽 배경" };

/** detail은 AI 이미지 전용 상세 묘사. 없으면 빈 문자열 */
export type DetailedSlot = PhotoSlot & { detail: string };

type Props = {
  accessCode: string;
  /** 지금 선택한 업체가 아니라 이 글의 업체 */
  brand: Brand;
  topic: string;
  /** 이 글의 저장 이름 형식 */
  naming: InfoNaming;
  slots: DetailedSlot[];
  thumbnailDesc: string;
  busy: boolean;
  text: Thumbnail;
  onText: (text: Thumbnail) => void;
  issues: ImageIssue[];
  /** 워밍업 정보성 글이라 지역명까지 숨기는지. 업체명은 항상 숨긴다. */
  hidesRegion: boolean;
};

/** 정보성 글의 썸네일과 본문 사진. 만든 사진을 썸네일 배경으로 바로 넘긴다. */
export default function InfoVisuals({ accessCode, brand, topic, naming, slots, thumbnailDesc, busy, text, onText, issues, hidesRegion }: Props) {
  const images = useInfoImages({ accessCode, brandId: brand.id, topic });
  const [picks, setPicks] = useState<Partial<Record<Target, Pick>>>({});
  const [adjusts, setAdjusts] = useState<Partial<Record<Target, PhotoAdjust>>>({});
  const [side, setSide] = useState<"left" | "right">("left");
  const thumbnail = useRef<ThumbnailExporter>(null);
  const [hasThumbnail, setHasThumbnail] = useState(false);
  const files = useRef(new Set<string>());

  useEffect(() => {
    const opened = files.current;
    return () => opened.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const isCompare = text.info?.layout === "overlay" && text.info.isCompare;
  const target: Target = isCompare ? side : "main";

  const choose = (to: Target, pick: Pick) => {
    if (pick.kind === "file") files.current.add(pick.url);
    setPicks((now) => ({ ...now, [to]: pick }));
    setAdjusts((now) => ({ ...now, [to]: DEFAULT_ADJUST }));
  };

  /** 본문 사진을 넣는다. 비교형이면 비어 있는 쪽부터 채운다. */
  const sendToThumbnail = (key: string) => {
    const to: Target = !isCompare ? "main" : !picks.left ? "left" : !picks.right ? "right" : side;
    choose(to, { kind: "shot", key });
    if (to !== "main") setSide(to);
    images.update(key, { note: `${TARGET_LABEL[to]}에 넣었습니다.` });
  };

  return (
    <>
      <InfoThumbnailMaker
        exporter={thumbnail}
        onReady={setHasThumbnail}
        brand={brand}
        topic={topic}
        naming={naming}
        text={text}
        onText={onText}
        issues={issues}
        hidesRegion={hidesRegion}
        busy={busy}
        slots={slots}
        thumbnailDesc={thumbnailDesc}
        images={images}
        picks={picks}
        onPick={choose}
        target={target}
        onSide={setSide}
        adjusts={adjusts}
        onAdjust={(to, adjust) => setAdjusts((now) => ({ ...now, [to]: adjust }))}
      />
      <InfoImageMaker
        brand={brand}
        topic={topic}
        naming={naming}
        slots={slots}
        busy={busy}
        images={images}
        onUse={sendToThumbnail}
        hasThumbnail={hasThumbnail}
        getThumbnail={async () => (await thumbnail.current?.toJpeg()) ?? null}
      />
    </>
  );
}
