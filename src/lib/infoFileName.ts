/**
 * 정보성 글 이미지의 저장 이름. 예: info-thumb-1226-a3f2.jpg, info-photo-01-1226-a3f2.jpg
 * 업체명, 지역명, 글 주제를 넣지 않는다. 저장할 때마다 끝 네 글자가 바뀌어 다른 글의 파일과 겹치지 않는다.
 */
export function infoFileName(kind: "thumb" | "photo" | "card", extension: "png" | "jpg", number?: number, now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const code = Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, "0");
  return `${["info", kind, ...(number === undefined ? [] : [pad(number)]), `${pad(now.getMonth() + 1)}${pad(now.getDate())}`, code].join("-")}.${extension}`;
}
