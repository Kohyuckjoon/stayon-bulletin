import { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { LayoutDashboard, Search } from "lucide-react";
import { toast } from "sonner";
import { db } from "../../../firebase";
import { isOperatorEmail } from "../../../utils/operator";
import { getPlanTierMeta } from "../../../utils/subscriptionTier";

// /super > 대시보드 화면 현황(2026-12-11)
// 주보 관리자(/admin) 대시보드를 교회마다 구 버전 / 새 버전 중 어느 쪽으로 쓰는지.
//  - 고른 값은 users/{고른 사람 uid}.dashUiByAccount.{주보 계정 uid} = "new" | "old" (AdminDashboard.tsx pickUi)
//  - 주인 계정이 직접 고른 값 = users/{교회 uid}.dashUiByAccount.{교회 uid}
//  - 공유받은 계정(편집자)이 그 교회 주보에서 고른 값은 따로 셈. 운영자가 대신 편집하며 고른 값은 뺌
//  - 한 번도 고르지 않았으면 구 버전으로 보임("고른 적 없음")
//  - 고른 값을 서버에 남기기 시작한 날(2026-12-08) 전에 고른 것은 그 브라우저에만 있어서 여기 안 잡힘
type Choice = "new" | "old" | "none";
type Row = { uid: string; name: string; email: string; plan: string; own: Choice; sharedNew: number; sharedOld: number };

const LABEL: Record<Choice, [string, string]> = {
  new: ["새 버전", "bg-blue-50 text-blue-700 ring-blue-200"],
  old: ["구 버전", "bg-slate-100 text-slate-700 ring-slate-200"],
  none: ["고른 적 없음", "bg-white text-slate-400 ring-slate-200"],
};

export const AdminDashUi = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState<"all" | Choice>("all");

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDocs(collection(db, "users"));
        const shared: Record<string, { n: number; o: number }> = {};
        snap.docs.forEach((d) => {
          const u = d.data();
          if (isOperatorEmail(u.email)) return;
          const m = (u.dashUiByAccount || {}) as Record<string, string>;
          Object.entries(m).forEach(([acct, v]) => {
            if (acct === d.id) return;
            const s = (shared[acct] ||= { n: 0, o: 0 });
            if (v === "new") s.n++; else if (v === "old") s.o++;
          });
        });
        const list: Row[] = snap.docs
          .filter((d) => { const u = d.data(); return u.accountType !== "editor" && String(u.churchName || "").trim() !== ""; })
          .map((d) => {
            const u = d.data();
            const v = (u.dashUiByAccount || {})[d.id];
            return {
              uid: d.id,
              name: [u.churchName, u.department].filter(Boolean).join(" "),
              email: String(u.email || ""),
              plan: u.status ? getPlanTierMeta(u.status).label : "",
              own: v === "new" ? "new" : v === "old" ? "old" : "none",
              sharedNew: shared[d.id]?.n || 0,
              sharedOld: shared[d.id]?.o || 0,
            };
          })
          .sort((a, b) => ({ new: 0, old: 1, none: 2 }[a.own] - { new: 0, old: 1, none: 2 }[b.own]) || a.name.localeCompare(b.name, "ko"));
        setRows(list);
      } catch (e) {
        console.error(e);
        toast.error("현황을 불러오지 못했어요.");
      } finally { setLoading(false); }
    })();
  }, []);

  const count = (c: Choice) => rows.filter((r) => r.own === c).length;
  const shown = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    return rows.filter((r) => (filter === "all" || r.own === filter) && (!k || [r.name, r.email].some((v) => v.toLowerCase().includes(k))));
  }, [rows, keyword, filter]);
  const chosen = count("new") + count("old");

  return (
    <div className="p-3 md:px-5 md:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><LayoutDashboard className="h-5 w-5 text-blue-600" /> 대시보드 화면 현황</h1>
          <p className="text-xs text-slate-500">주보 관리자 대시보드를 구 버전 / 새 버전 중 어느 쪽으로 쓰는지</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="교회 · 부서 · 이메일 검색"
            className="h-9 w-64 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
        </div>
      </div>

      {/* 요약 + 거르기 */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["all", "전체 교회 · 부서", rows.length, ""], ["new", "새 버전", count("new"), chosen ? `직접 고른 곳 중 ${Math.round((count("new") / chosen) * 100)}%` : ""], ["old", "구 버전 (직접 고름)", count("old"), ""], ["none", "고른 적 없음", count("none"), "구 버전으로 보이는 중"]] as const).map(([k, l, n, sub]) => (
          <button key={k} type="button" onClick={() => setFilter(k)}
            className={`rounded-xl border bg-white px-3.5 py-2.5 text-left transition-colors ${filter === k ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200 hover:border-slate-300"}`}>
            <p className="text-[11.5px] font-bold text-slate-500">{l}</p>
            <p className={`mt-0.5 text-xl font-black tabular-nums ${k === "new" ? "text-blue-600" : "text-slate-900"}`}>{loading ? "–" : n}</p>
            {sub && <p className="text-[10.5px] font-medium text-slate-400">{sub}</p>}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
            <tr><th className="px-3 py-2">교회 · 부서</th><th className="px-3 py-2">이메일</th><th className="px-3 py-2">요금제</th><th className="px-3 py-2 w-32">주인 계정 화면</th><th className="px-3 py-2 w-44">공유받은 계정이 고른 화면</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="py-14 text-center text-slate-400">불러오는 중…</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={5} className="py-14 text-center text-slate-400">해당하는 교회가 없어요.</td></tr>
            ) : shown.map((r) => {
              const [l, cls] = LABEL[r.own];
              return (
                <tr key={r.uid}>
                  <td className="px-3 py-2 font-bold text-slate-800">{r.name}</td>
                  <td className="px-3 py-2 text-slate-600">{r.email || <span className="text-slate-400">—</span>}</td>
                  <td className="px-3 py-2 text-slate-500">{r.plan || <span className="text-slate-300">—</span>}</td>
                  <td className="px-3 py-2"><span className={`inline-block rounded-full px-2 py-0.5 text-[11.5px] font-bold ring-1 ${cls}`}>{l}</span></td>
                  <td className="px-3 py-2 text-[12.5px] text-slate-500">
                    {r.sharedNew + r.sharedOld === 0 ? <span className="text-slate-300">—</span> : (
                      <>{r.sharedNew > 0 && <span className="mr-2 font-bold text-blue-600">새 {r.sharedNew}</span>}{r.sharedOld > 0 && <span className="font-bold text-slate-600">구 {r.sharedOld}</span>}</>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">· 2026-12-08부터 고른 값만 잡혀요. 그 전에 한 브라우저에서만 고른 것은 "고른 적 없음"으로 보일 수 있어요. · 운영자가 대신 편집하며 고른 값은 세지 않아요.</p>
    </div>
  );
};
