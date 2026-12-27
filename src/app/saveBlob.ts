/** 브라우저 다운로드로 파일을 저장한다. keepMs는 브라우저가 파일을 가져갈 때까지 주소를 살려 두는 시간 */
export function saveBlob(blob: Blob, fileName: string, keepMs = 1000) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), keepMs);
}
