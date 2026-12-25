/** 접속 코드를 확인한다. WRITER_PASSWORDS는 "역할:비밀번호"를 쉼표로 이은 값이다. */
export function verifyAccessCode(code: string): { valid: boolean; role: string } {
  const raw = process.env.WRITER_PASSWORDS || "";
  const input = (code || "").trim();
  if (!raw || !input) return { valid: false, role: "" };

  const pairs = raw.split(",").map((item) => item.trim()).filter(Boolean);
  for (const pair of pairs) {
    const idx = pair.indexOf(":");
    if (idx === -1) continue;
    const role = pair.slice(0, idx).trim();
    const pw = pair.slice(idx + 1).trim();
    if (pw && pw === input) {
      return { valid: true, role };
    }
  }
  return { valid: false, role: "" };
}
