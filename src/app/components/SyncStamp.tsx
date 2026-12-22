import { useState } from "react";
import { RefreshCw, Check, ChevronDown } from "lucide-react";
import { SHARED_KEYS, SIDE_LABEL, stampText, type SharedKey, type SyncDoc, type SyncSide } from "../../utils/infoSync";

// (2026-12-17) 모바일용 짧은 시각: 12/2 9:45
const shortAt = (at: { toDate?: () => Date }) => {
  const d = at?.toDate?.(); if (!d) return "";
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// 연결 항목 옆 작은 표시(2026-12-01) — "어디서 언제 고쳤는지"
//  여기서 고침: ✓ 여기(온라인 주보)에서 12월 1일 오후 2:32에 고쳤어요
//  반대쪽이 고침: 🔄 교회 홈페이지에서 12월 1일 오후 2:32에 고친 내용이 더 최근이에요
export function SyncStamp({ side, k, sync, className = "" }: { side: SyncSide; k: SharedKey | SharedKey[]; sync: SyncDoc | null; className?: string }) {
  const keys = Array.isArray(k) ? k : [k];
  // 여러 항목을 묶어 보여 줄 땐 가장 최근 것
  const latest = keys.map((x) => sync?.fields?.[x]).filter((f) => f?.at && f.by)
    .sort((a, b) => (b!.at!.toMillis?.() ?? 0) - (a!.at!.toMillis?.() ?? 0))[0];
  if (!latest?.at || !latest.by) return null;
  const mine = latest.by === side;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${mine ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-700"} ${className}`}>
      {mine ? <Check className="h-3 w-3" /> : <RefreshCw className="h-3 w-3" />}
      {/* (2026-12-17) 모바일은 짧게: "홈페이지에서 12/2 9:45 수정 · 최신" */}
      <span className="hidden sm:inline">{mine ? `여기(${SIDE_LABEL[side]})에서 ${stampText(latest.at)}에 고쳤어요` : `${SIDE_LABEL[latest.by]}에서 ${stampText(latest.at)}에 고친 내용이 더 최근이에요`}</span>
      <span className="sm:hidden">{mine ? `여기서 ${shortAt(latest.at)} 수정` : `${SIDE_LABEL[latest.by].replace(/^교회\s*/, "")}에서 ${shortAt(latest.at)} 수정 · 최신`}</span>
    </span>
  );
}

// 연결 현황 한눈에 보기(접었다 펴기) — 온라인 주보와 교회 홈페이지를 함께 쓰는 교회에만
export function SyncSummary({ side, sync }: { side: SyncSide; sync: SyncDoc | null }) {
  const [open, setOpen] = useState(false);
  const other: SyncSide = side === "bulletin" ? "site" : "bulletin";
  const rows = (Object.keys(SHARED_KEYS) as SharedKey[]).map((k) => ({ k, f: sync?.fields?.[k] }));
  const newerThere = rows.filter((r) => r.f?.at && r.f.by === other).length;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 text-left">
        <RefreshCw className="h-4 w-4 shrink-0 text-blue-500" />
        <span className="flex-1 text-[13.5px] font-bold text-slate-800">
          {SIDE_LABEL[other]}와(과) 연결된 교회 정보
          {newerThere > 0 && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{SIDE_LABEL[other]}에서 더 최근에 고친 항목 {newerThere}개</span>}
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
          {rows.map(({ k, f }) => (
            <div key={k} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12.5px]">
              <span className="font-semibold text-slate-700">{SHARED_KEYS[k]}</span>
              <span className={f?.at && f.by ? (f.by === side ? "text-slate-500" : "font-semibold text-amber-700") : "text-slate-300"}>
                {f?.at && f.by ? `${f.by === side ? "여기" : SIDE_LABEL[f.by]} · ${stampText(f.at)}` : "아직 고친 기록 없음"}
              </span>
            </div>
          ))}
          <p className="pt-2 text-[11.5px] text-slate-400 break-keep">
            양쪽에 다 있는 항목은 마지막에 고친 시각을 기록해요. 다음 단계에서 더 최근에 고친 내용을 반대쪽에도 보여 주고, 저장 전에 확인하는 창이 생겨요.
          </p>
        </div>
      )}
    </div>
  );
}
