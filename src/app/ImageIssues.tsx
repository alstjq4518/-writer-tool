import type { ImageIssue } from "@/lib/imageText";

/** 썸네일이나 카드 바로 아래에 붙는 작은 경고 */
export default function ImageIssues({ issues }: { issues: ImageIssue[] }) {
  if (!issues.length) return null;
  return (
    <ul role="alert" className="flex flex-wrap gap-1.5">
      {issues.map((i) => (
        <li
          key={i.message}
          className={`rounded-md border px-2 py-1 text-xs ${
            i.severity === "ERROR" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {i.severity === "ERROR" ? "저장 불가" : "주의"}: {i.message}
        </li>
      ))}
    </ul>
  );
}
