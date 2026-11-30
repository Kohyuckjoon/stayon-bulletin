import { useEffect, useState } from "react";
import { listRetreatsByOwner, retreatApplyState, retreatDateText, type Retreat } from "../../utils/retreat";

// 성도 주보 화면 "수련회 신청" 배너(2026-11-30) — 교회 소식 바로 위.
// 그 교회의 지금 수련회가 "성도 화면 공개 중"이고 신청을 받을 수 있을 때만 보임(마감·정원·마감일 지나면 자동으로 숨김)
export function RetreatBanner({ ownerId, tone = "default" }: { ownerId?: string; tone?: "default" | "ivory" }) {
  const [r, setR] = useState<Retreat | null>(null);
  useEffect(() => {
    if (!ownerId) return;
    let dead = false;
    listRetreatsByOwner(ownerId)
      .then((list) => { if (!dead) setR(list[0] || null); })
      .catch(() => { /* 못 읽으면 배너 없음 */ });
    return () => { dead = true; };
  }, [ownerId]);
  if (!r || !r.enabled || !retreatApplyState(r).ok) return null;
  const date = retreatDateText(r);
  const ivory = tone === "ivory";
  return (
    <a href={`/retreat/${r.id}`} data-pv="retreat"
      className={`group flex items-center gap-3 rounded-[1.25rem] px-4 py-3.5 transition active:scale-[0.99] ${ivory ? "border" : "shadow-sm"}`}
      style={ivory ? { background: "#2F5C52", borderColor: "#2F5C52" } : { background: "linear-gradient(135deg,#1E3A5F,#2F5C52)" }}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-xl">🏕️</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold tracking-wide text-white/70">수련회 신청 받는 중</span>
        <span className="block truncate text-[15px] font-black text-white">{r.title || "수련회"}</span>
        {date && <span className="block truncate text-[12px] font-medium text-white/75">{date}{r.location ? ` · ${r.location}` : ""}</span>}
      </span>
      <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-extrabold text-[#2F5C52] group-hover:bg-white/90">신청하기 →</span>
    </a>
  );
}
