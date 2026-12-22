import { useState } from "react";
import { Check } from "lucide-react";
import { cleanOfferingAccounts } from "../../utils/churchSiteContent";

// 교회 홈페이지 맨 아래(footer) 헌금 계좌(2026-12-21)
// 빌더 > 기본 정보 > 헌금 계좌에 넣은 것(최대 3개). 계좌번호가 없으면 아무것도 안 그림 → 다른 교회는 예전과 같음
// [복사]를 누르면 계좌번호만 복사(휴대폰에서 바로 이체 앱에 붙여 넣기)
async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* 아래 예전 방식 */ }
  try {
    const el = document.createElement("textarea");
    el.value = t; el.setAttribute("readonly", ""); el.style.position = "fixed"; el.style.opacity = "0";
    document.body.appendChild(el); el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch { return false; }
}

export function SiteOfferingAccounts({ accounts, align = "left" }: { accounts: unknown; align?: "left" | "center" }) {
  const list = cleanOfferingAccounts(accounts);
  const [copied, setCopied] = useState<number | null>(null);
  if (!list.length) return null;
  return (
    <div className={`mt-2 flex flex-col gap-1 ${align === "center" ? "items-center sm:items-start" : ""}`}>
      {list.map((a, i) => (
        <p key={i} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-white/70 break-keep">
          <span className="font-bold text-white/90">{a.label || "헌금 계좌"}</span>
          <span>·</span>
          <span>{[a.bank, a.number].filter(Boolean).join(" ")}</span>
          {a.holder && <span>(예금주 {a.holder})</span>}
          <button
            type="button"
            onClick={async () => { if (await copyText(a.number)) { setCopied(i); setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500); } }}
            className="ml-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-white/60 underline underline-offset-2 transition-colors hover:text-white" // (2026-12-21) 테두리 버튼 → 글자만(심플하게)
          >
            {copied === i ? <><Check className="h-3 w-3" /> 복사됨</> : "복사"}
          </button>
        </p>
      ))}
    </div>
  );
}
