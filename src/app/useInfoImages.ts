import { useEffect, useRef, useState } from "react";
import type { BrandId } from "@/config/brands";
import { DEFAULT_IMAGE_STYLES, type ImageStyle } from "@/lib/imageStyles";

export type Shot = {
  /** 직접 고친 설명. 고치지 않았으면 본문 태그의 설명을 따라간다. */
  description?: string;
  image?: { blob: Blob; url: string; model: string };
  error?: string;
  note?: string;
};

export type ShotJob = { key: string; description: string };

/** 본문 사진과 썸네일 배경이 함께 쓰는 AI 이미지. 어떤 경우에도 한 번에 한 장씩만 요청한다. */
export function useInfoImages({ accessCode, brandId, topic }: { accessCode: string; brandId: BrandId; topic: string }) {
  const [style, setStyle] = useState<ImageStyle>(DEFAULT_IMAGE_STYLES[brandId]);
  const [shots, setShots] = useState<Record<string, Shot>>({});
  /** 지금 만들고 있는 이미지. 없으면 빈 문자열 */
  const [loading, setLoading] = useState("");
  const [isQueued, setIsQueued] = useState(false);
  const urls = useRef(new Map<string, string>());
  const isAlive = useRef(true);
  const isBusy = useRef(false);
  const wantsStop = useRef(false);

  useEffect(() => {
    const made = urls.current;
    isAlive.current = true;
    return () => {
      isAlive.current = false;
      made.forEach((url) => URL.revokeObjectURL(url));
      made.clear();
    };
  }, []);

  const update = (key: string, patch: Shot) => setShots((now) => ({ ...now, [key]: { ...now[key], ...patch } }));

  const request = async ({ key, description }: ShotJob): Promise<boolean> => {
    setLoading(key);
    update(key, { error: undefined, note: undefined });
    try {
      const res = await fetch("/api/generate-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 본문 사진의 key는 사진 번호이고, 썸네일의 key는 숫자가 아니다.
        body: JSON.stringify({ accessCode, mode: "info", brandId, topic, description, style, slot: Number(key) || 0 }),
      });
      if (!res.ok || !res.headers.get("Content-Type")?.startsWith("image/")) {
        const data = await res.json().catch(() => null);
        const error = data?.error || `서버가 응답을 끝내지 못했습니다(${res.status}). 잠시 후 다시 시도해 주세요.`;
        update(key, { error: [error, data?.detail].filter(Boolean).join("\n") });
        return false;
      }
      const blob = await res.blob();
      if (!isAlive.current) return false;
      const url = URL.createObjectURL(blob);
      const old = urls.current.get(key);
      if (old) URL.revokeObjectURL(old);
      urls.current.set(key, url);
      update(key, { image: { blob, url, model: res.headers.get("X-Image-Model") ?? "" } });
      return true;
    } catch {
      update(key, { error: "네트워크 오류로 이미지를 받지 못했습니다. 연결을 확인하고 다시 시도해 주세요." });
      return false;
    } finally {
      setLoading("");
    }
  };

  /** 받은 순서대로 한 장씩 만든다. 하나라도 실패하면 요금이 더 들지 않게 거기서 멈춘다. */
  const generate = async (jobs: ShotJob[]): Promise<boolean> => {
    if (isBusy.current) return false;
    isBusy.current = true;
    wantsStop.current = false;
    setIsQueued(jobs.length > 1);
    try {
      for (const job of jobs) {
        if (wantsStop.current || !isAlive.current || !(await request(job))) return false;
      }
      return true;
    } finally {
      isBusy.current = false;
      setIsQueued(false);
    }
  };

  /** 만들고 있는 장까지만 끝내고 멈춘다. */
  const stop = () => {
    wantsStop.current = true;
  };

  return { style, setStyle, shots, loading, isQueued, isWorking: loading !== "" || isQueued, update, generate, stop };
}

export type InfoImages = ReturnType<typeof useInfoImages>;
