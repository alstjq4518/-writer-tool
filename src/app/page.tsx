"use client";
import { useEffect, useState } from "react";
import Workspace from "./Workspace";

const CODE_KEY = "writer_access_code";

type VerifyResult = { role: string } | { error: string };

async function verifyCode(accessCode: string): Promise<VerifyResult> {
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", accessCode }),
    });
    const data = await res.json();
    if (!res.ok || !data.valid) {
      localStorage.removeItem(CODE_KEY);
      return { error: data.error || "비밀번호가 일치하지 않습니다." };
    }
    localStorage.setItem(CODE_KEY, accessCode);
    return { role: data.role };
  } catch {
    return { error: "인증 확인 중 네트워크 오류가 발생했습니다." };
  }
}

export default function Page() {
  const [accessCode, setAccessCode] = useState("");
  const [role, setRole] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const applyResult = (code: string, result: VerifyResult) => {
    if ("error" in result) {
      setAuthError(result.error);
      return;
    }
    setAccessCode(code);
    setRole(result.role);
  };

  useEffect(() => {
    const saved = localStorage.getItem(CODE_KEY);
    if (saved) void verifyCode(saved).then((result) => applyResult(saved, result));
  }, []);

  const handleLogin = async () => {
    const code = accessCode.trim();
    if (!code || authLoading) return;
    setAuthLoading(true);
    setAuthError("");
    applyResult(code, await verifyCode(code));
    setAuthLoading(false);
  };

  const handleLogout = () => {
    localStorage.removeItem(CODE_KEY);
    setAccessCode("");
    setRole("");
  };

  if (role) return <Workspace accessCode={accessCode} role={role} onLogout={handleLogout} />;

  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center px-4 text-slate-900">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
        <h1 className="text-xl font-bold">블로그 기술 보고서 작성기</h1>
        <p className="mt-1 text-sm text-slate-600">
          발급받은 작가 전용 비밀번호를 입력해야 이용할 수 있습니다.
        </p>
        <input
          type="password"
          aria-label="비밀번호"
          value={accessCode}
          onChange={(e) => setAccessCode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          placeholder="비밀번호 입력"
          className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
        />
        <button
          type="button"
          onClick={handleLogin}
          disabled={authLoading || !accessCode.trim()}
          className="mt-3 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          {authLoading ? "확인 중..." : "접속하기"}
        </button>
        {authError && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {authError}
          </div>
        )}
      </div>
    </main>
  );
}
