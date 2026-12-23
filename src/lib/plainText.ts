import type { Draft } from "../config/brands";
import { stripSlots } from "./slotTags";
import { splitSentences, wrapLine } from "./mobileFormat";

const wrapSentences = (text: string) => splitSentences(text).flatMap(wrapLine).join("\n");

/**
 * 네이버 에디터에 붙여 넣을 순수 텍스트. 제목 → 본문 → 유도 멘트 → 끝인사 → 해시태그 순서로 놓고,
 * keepSlots가 false면 [썸네일], [사진1: 설명] 같은 이미지 위치 태그를 뺀다. 각 부분 사이에는 반드시 빈 줄을 하나 둔다. 끝인사는 화면에 적힌 줄바꿈 그대로 붙인다.
 */
export function toPlainText(draft: Draft, keepSlots = true): string {
  return [draft.title, keepSlots ? draft.body : stripSlots(draft.body), wrapSentences(draft.ctaLine), draft.farewell, draft.hashtags.join(" ")]
    .map((part) =>
      part
        .replace(/<\/?[a-z][^>]*>/gi, "")
        .replace(/\*\*|__|`/g, "")
        .replace(/^[^\S\n]*#{1,6}[^\S\n]+/gm, "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\u00A0/g, " ")
        .replace(/[ \t]+$/gm, "")
        .trim()
    )
    .filter(Boolean)
    .join("\n\n");
}
