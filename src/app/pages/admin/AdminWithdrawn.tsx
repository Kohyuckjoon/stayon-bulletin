import { useEffect, useMemo, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { Search, UserX } from "lucide-react";
import { toast } from "sonner";
import { auth } from "../../../firebase";

// /super > 회원 탈퇴 현황(2026-12-03)
// [회원 탈퇴]는 회원 정보(users)만 지우고 로그인 계정은 Firebase에 남김.
// 서버 기능 withdrawnMembers가 "로그인 계정은 있는데 회원 정보가 없는 계정"을 찾아 줌(운영자만, 읽기 전용)
type Removed = { uid: string; churchName: string; department: string; removedAt: string };
type Row = { uid: string; email: string; createdAt: string; lastSignIn: string; disabled: boolean; providers: string[]; sharedBy: string[] };

const fmt = (s: string) => {
  const d = s ? new Date(s) : null;
  if (!d || isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const AdminWithdrawn = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [removed, setRemoved] = useState<Removed[]>([]); // 운영자 강제 탈퇴 명단(2026-12-15)
  const [counts, setCounts] = useState<{ total: number; members: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false); // 서버 기능을 못 불렀을 때 "없어요" 대신 오류로 표시
  const [keyword, setKeyword] = useState("");

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "withdrawnMembers");
      const res = (await fn({})).data as { total: number; members: number; rows: Row[]; removed?: Removed[] };
      setRows(res.rows || []);
      setRemoved(res.removed || []);
      setCounts({ total: res.total, members: res.members });
    } catch (e) {
      console.error(e);
      setError(true);
      toast.error("탈퇴 현황을 불러오지 못했어요.");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const shown = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    if (!k) return rows;
    return rows.filter((r) => [r.email, r.uid, ...r.sharedBy].some((v) => v.toLowerCase().includes(k)));
  }, [rows, keyword]);

  return (
    <div className="p-3 md:px-5 md:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><UserX className="h-5 w-5 text-rose-500" /> 회원 탈퇴 현황</h1>
          <p className="text-xs text-slate-500">
            {error ? "불러오지 못했어요" : counts ? `로그인 계정 ${counts.total}개 · 회원 정보 ${counts.members}개 · 회원 정보 없는 계정 ${rows.length}개` : "불러오는 중…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="이메일 · 공유 부서 검색"
              className="h-9 w-64 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
          </div>
          <button type="button" onClick={() => void load()} disabled={loading}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">새로고침</button>
        </div>
      </div>

      {/* 운영자 강제 탈퇴(2026-12-15): 로그인 계정까지 지워져 아래 표엔 안 나옴 → 따로 보여 줌. 같은 이메일로 다시 가입 못 함 */}
      <div className="mb-5">
        <h2 className="mb-1.5 text-sm font-extrabold text-slate-800">운영자 강제 탈퇴 <span className="text-rose-500">{removed.length}</span>건</h2>
        <p className="mb-2 text-[12px] text-slate-500">회원 목록의 [회원 탈퇴]로 지운 계정이에요. 로그인 계정까지 지워졌고, 같은 이메일로는 다시 가입할 수 없어요. (이메일은 보관하지 않아요)</p>
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
              <tr>
                <th className="px-3 py-2 w-40">탈퇴 처리</th>
                <th className="px-3 py-2">교회명</th>
                <th className="px-3 py-2">부서</th>
                <th className="px-3 py-2 w-40">uid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={4} className="py-8 text-center text-slate-400">불러오는 중…</td></tr>
              ) : removed.length === 0 ? (
                <tr><td colSpan={4} className="py-8 text-center text-slate-400">강제 탈퇴한 계정이 없어요.</td></tr>
              ) : removed.map((r) => (
                <tr key={r.uid + r.removedAt}>
                  <td className="px-3 py-2 tabular-nums text-slate-500">{fmt(r.removedAt)}</td>
                  <td className="px-3 py-2 font-semibold text-slate-800">{r.churchName || <span className="text-slate-400">—</span>}</td>
                  <td className="px-3 py-2 text-slate-600">{r.department || <span className="text-slate-300">—</span>}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{r.uid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <h2 className="mb-1.5 text-sm font-extrabold text-slate-800">회원 정보 없는 로그인 계정</h2>
      <p className="mb-2 text-[12px] text-slate-500">
        [회원 탈퇴]는 회원 정보만 지우고 로그인 계정은 남겨요. 여기에는 탈퇴 처리된 계정과, 가입하다 중간에 멈춘 계정(회원 정보 저장 전)이 같이 나와요.
      </p>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
            <tr>
              <th className="px-3 py-2">이메일</th>
              <th className="px-3 py-2 w-36">가입</th>
              <th className="px-3 py-2 w-36">마지막 로그인</th>
              <th className="px-3 py-2">편집 공유 남아 있음</th>
              <th className="px-3 py-2 w-40">uid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="py-14 text-center text-slate-400">불러오는 중…</td></tr>
            ) : error ? (
              <tr><td colSpan={5} className="py-14 text-center text-rose-500">탈퇴 현황을 불러오지 못했어요. 서버 기능(withdrawnMembers)이 배포됐는지 확인해 주세요.</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={5} className="py-14 text-center text-slate-400">{rows.length ? "검색 결과가 없어요." : "회원 정보 없는 로그인 계정이 없어요."}</td></tr>
            ) : shown.map((r) => (
              <tr key={r.uid}>
                <td className="px-3 py-2 font-semibold text-slate-800">
                  {r.email || <span className="text-slate-400">(이메일 없음)</span>}
                  {r.disabled && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-500">로그인 막힘</span>}
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-500">{fmt(r.createdAt)}</td>
                <td className="px-3 py-2 tabular-nums text-slate-500">{fmt(r.lastSignIn)}</td>
                <td className="px-3 py-2">
                  {r.sharedBy.length
                    ? <span className="flex flex-wrap gap-1">{r.sharedBy.map((s) => <span key={s} className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{s}</span>)}</span>
                    : <span className="text-slate-300">—</span>}
                </td>
                <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{r.uid}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminWithdrawn;
