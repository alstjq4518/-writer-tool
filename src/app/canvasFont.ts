import { Noto_Sans_KR } from "next/font/google";

const notoSansKr = Noto_Sans_KR({ preload: false });

/** 썸네일과 설명 카드에 함께 쓰는 글꼴 */
export const FONT_FAMILY = `${notoSansKr.style.fontFamily}, 'Pretendard', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`;
