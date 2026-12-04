import { useState, type ReactNode } from "react";
import { auth } from "../../firebase";
import { isOperatorEmail } from "../../utils/operator";

// 요금제 잠금(2026-12-04) — 주보 편집 화면에서 지금 요금제로 쓸 수 없는 칸·탭.
// 잠기면: 안의 화면은 보이되 흐리게 + 누르기·입력 막고, 위에 "○○ 요금제부터 사용할 수 있어요" 안내 + [요금제 보기].
// 운영자에게만 "운영자로 계속 편집" 버튼(그 화면에서만 풀림, 새로고침하면 다시 잠김).
// 성도 화면에서 숨기는 건 따로(src/utils/planGate.ts) — 여기는 편집 화면 안내만.
export function TierGate({ ok, tierLabel, compact = false, children }: {
  ok: boolean;
  tierLabel: string; // "스탠다드" · "프로"
  compact?: boolean; // 카드 하나만 잠글 때(안내 상자를 작게, 위쪽 여백 작게)
  children: ReactNode;
}) {
  const isOp = isOperatorEmail(auth.currentUser?.email);
  const [opUnlocked, setOpUnlocked] = useState(false);
  const locked = !ok && !(isOp && opUnlocked);
  if (!locked) return <>{children}</>;
  return (
    <div className="relative">
      <div className={`absolute inset-0 z-[5] flex justify-center ${compact ? "items-center" : "items-start pt-24"}`}>
        <div className={`${compact ? "" : "sticky top-36"} mx-4 max-w-[340px] rounded-2xl bg-white px-6 py-5 text-center shadow-[0_12px_40px_rgba(15,23,42,0.16)] ring-1 ring-slate-100`}>
          <p className="text-[26px] leading-none">🔒</p>
          <p className="mt-2.5 text-[16px] font-extrabold tracking-[-0.02em] text-slate-900">{tierLabel} 요금제부터 사용할 수 있어요</p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">지금 요금제에서는 이 기능이 성도 화면에 보이지 않아요.</p>
          <div className="mt-4 flex flex-col items-center gap-2">
            <button type="button" onClick={() => window.open("/pricing", "_blank")}
              className="rounded-xl bg-[#3182F6] px-5 py-2.5 text-[13px] font-bold text-white transition-colors hover:bg-[#1B64DA]">요금제 보기</button>
            {isOp && (
              <button type="button" onClick={() => setOpUnlocked(true)}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-slate-50">운영자로 계속 편집</button>
            )}
          </div>
        </div>
      </div>
      <div aria-hidden
        ref={(el) => { if (el) el.setAttribute("inert", ""); }}
        className={`pointer-events-none select-none opacity-40 grayscale-[0.4] ${compact ? "min-h-[260px]" : "min-h-[420px]"}`}>
        {children}
      </div>
    </div>
  );
}
