import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, doc, getDoc, setDoc, arrayRemove } from "firebase/firestore";
import { Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { db } from "../../../firebase";
import { emailHash, fetchShareStatus, type ShareState } from "../../../utils/actingAccount";

// /super > 편집 공유 현황(2026-11-29)
// 어느 부서(계정)가 누구에게 주보 편집을 공유했는지 보고, 운영자가 대신 해제할 수 있음
//  - bulletinShares/{주인 uid}: 교회·부서 이름, 마지막 변경
//  - users/{주인 uid}.sharedEditors: 공유받은 이메일 원문(운영자만 읽기 가능)
type Row = { ownerUid: string; churchName: string; department: string; ownerEmail: string; editors: string[]; updatedAt: string };

export const AdminShares = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // 가입 여부(2026-12-02): true 가입됨 / false 가입 대기(초대만 받고 아직 가입 전)
  const [joined, setJoined] = useState<Record<string, ShareState>>({});

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "bulletinShares"));
      const list = await Promise.all(snap.docs.map(async (d) => {
        const x = d.data();
        const ownerUid = String(x.ownerUid || d.id);
        let editors: string[] = [];
        let ownerEmail = "";
        try {
          const u = (await getDoc(doc(db, "users", ownerUid))).data() || {};
          editors = ((u.sharedEditors as string[]) || []).filter(Boolean);
          ownerEmail = String(u.email || "");
        } catch { /* 계정 문서를 못 읽으면 빈 목록 */ }
        const ts = x.updatedAt?.toDate?.() as Date | undefined;
        return {
          ownerUid, churchName: String(x.churchName || ""), department: String(x.department || ""), ownerEmail, editors,
          updatedAt: ts ? `${ts.getFullYear()}-${String(ts.getMonth() + 1).padStart(2, "0")}-${String(ts.getDate()).padStart(2, "0")}` : "",
        };
      }));
      const shown = list.filter((r) => r.editors.length > 0).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setRows(shown);
      fetchShareStatus(Array.from(new Set(shown.flatMap((r) => r.editors)))).then(setJoined);
    } catch (e) {
      console.error(e);
      toast.error("공유 현황을 불러오지 못했어요.");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const revoke = async (r: Row, email: string) => {
    if (!window.confirm(`${[r.churchName, r.department].filter(Boolean).join(" ")}에서 ${email}의 편집 공유를 해제할까요?`)) return;
    setBusy(`${r.ownerUid}:${email}`);
    try {
      const h = await emailHash(email);
      await setDoc(doc(db, "users", r.ownerUid), { sharedEditors: arrayRemove(email) }, { merge: true });
      await setDoc(doc(db, "bulletinShares", r.ownerUid), { editorHashes: arrayRemove(h) }, { merge: true });
      setRows((p) => p.map((x) => x.ownerUid === r.ownerUid ? { ...x, editors: x.editors.filter((e) => e !== email) } : x).filter((x) => x.editors.length > 0));
      toast.success("공유를 해제했어요.");
    } catch (e) {
      console.error(e);
      toast.error("해제하지 못했어요.");
    } finally { setBusy(null); }
  };

  const shown = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    if (!k) return rows;
    return rows.filter((r) => [r.churchName, r.department, r.ownerEmail, ...r.editors].some((v) => v.toLowerCase().includes(k)));
  }, [rows, keyword]);
  const total = rows.reduce((n, r) => n + r.editors.length, 0);

  return (
    <div className="p-3 md:px-5 md:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Users className="h-5 w-5 text-blue-600" /> 편집 공유 현황</h1>
          <p className="text-xs text-slate-500">공유한 부서 {rows.length}곳 · 공유받은 계정 {total}개</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="교회 · 부서 · 이메일 검색"
            className="h-9 w-64 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
            <tr><th className="px-3 py-2">교회 · 부서</th><th className="px-3 py-2">주인 계정</th><th className="px-3 py-2">공유받은 계정</th><th className="px-3 py-2 w-28">마지막 변경</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={4} className="py-14 text-center text-slate-400">불러오는 중…</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={4} className="py-14 text-center text-slate-400">{rows.length ? "검색 결과가 없어요." : "아직 편집을 공유한 부서가 없어요."}</td></tr>
            ) : shown.map((r) => (
              <tr key={r.ownerUid} className="align-top">
                <td className="px-3 py-2 font-bold text-slate-800">{[r.churchName, r.department].filter(Boolean).join(" ") || "(이름 없음)"}</td>
                <td className="px-3 py-2 text-slate-600">{r.ownerEmail || <span className="text-slate-400">—</span>}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-col gap-1">
                    {r.editors.map((e) => (
                      <div key={e} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-slate-700">{e}</span>
                          {joined[e] === false && <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-600" title="초대만 받고 아직 STAYON에 가입하지 않았어요">가입 대기</span>}
                          {joined[e] === "withdrawn" && <span className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-black text-rose-600" title="탈퇴 처리된 계정(로그인 계정만 남고 회원 정보 없음) — /super 회원 탈퇴 현황 참고">탈퇴함</span>}
                        </span>
                        <button type="button" onClick={() => revoke(r, e)} disabled={busy === `${r.ownerUid}:${e}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-red-500 hover:bg-red-50 disabled:opacity-40">
                          <Trash2 className="h-3.5 w-3.5" /> 해제
                        </button>
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-500">{r.updatedAt || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
