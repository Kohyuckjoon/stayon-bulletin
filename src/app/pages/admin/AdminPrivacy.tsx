import { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "../../../firebase";

// 운영자 /super/privacy — 개인정보 점검(2026-12-01)
// 수련회 신청서에 이미 저장된 "원래 주민번호"를 찾아(점검) 암호화 보관 + 가린 값으로 바꿈(정리).
// 실제 처리는 서버 retreatRrnMigrate(운영자만). 점검은 아무것도 안 바꾸고 목록만 보여 줌
type Row = { retreat: string; church: string; count: number };
type Res = { found: Row[]; total: number; applied: boolean };

export function AdminPrivacy() {
  const [res, setRes] = useState<Res | null>(null);
  const [busy, setBusy] = useState<"" | "check" | "apply">("");
  const [err, setErr] = useState("");
  const run = async (apply: boolean) => {
    if (apply && !window.confirm(`신청서 ${res?.total ?? 0}건의 주민번호를 암호화하고 가린 값으로 바꿀까요?\n\n원래 번호는 암호화되어 보관되고, 교회는 신청자 표의 [보기]로만 볼 수 있어요. 되돌릴 수 없어요.`)) return;
    setBusy(apply ? "apply" : "check"); setErr("");
    try {
      const fn = httpsCallable<{ apply: boolean }, Res>(getFunctions(auth.app, "asia-northeast3"), "retreatRrnMigrate");
      setRes((await fn({ apply })).data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "처리하지 못했어요.");
    } finally { setBusy(""); }
  };
  return (
    <div className="p-4 sm:p-6 max-w-3xl">
      <h1 className="text-lg font-black text-slate-900">개인정보 점검</h1>
      <p className="mt-1 text-[13px] text-slate-500 break-keep">
        수련회 신청서에 암호화되지 않은 주민등록번호가 남아 있는지 찾아요. [점검하기]는 목록만 보여 주고 아무것도 바꾸지 않아요.
        [암호화하기]를 누르면 원래 번호를 암호화해 보관하고, 신청자 표·엑셀·구글 시트에는 가린 값(900101-1******)만 남아요.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={!!busy} onClick={() => run(false)} className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50">{busy === "check" ? "점검하는 중…" : "점검하기"}</button>
        {res && !res.applied && res.total > 0 && (
          <button type="button" disabled={!!busy} onClick={() => run(true)} className="h-10 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50">{busy === "apply" ? "암호화하는 중…" : `${res.total}건 암호화하기`}</button>
        )}
      </div>
      {err && <p className="mt-3 text-sm font-bold text-red-500">{err}</p>}
      {res && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white">
          <p className="border-b border-slate-100 px-4 py-2.5 text-sm font-bold text-slate-800">
            {res.applied ? `✓ ${res.total}건을 암호화했어요` : res.total ? `원래 주민번호가 남은 신청서 ${res.total}건` : "✓ 암호화되지 않은 주민번호가 없어요"}
          </p>
          {res.found.length > 0 && (
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-slate-500"><th className="px-4 py-2 font-semibold">교회</th><th className="px-4 py-2 font-semibold">수련회</th><th className="px-4 py-2 font-semibold text-right">신청서</th></tr></thead>
              <tbody>{res.found.map((r, i) => (
                <tr key={i} className="border-t border-slate-100"><td className="px-4 py-2">{r.church || "-"}</td><td className="px-4 py-2">{r.retreat}</td><td className="px-4 py-2 text-right font-bold">{r.count}건</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
