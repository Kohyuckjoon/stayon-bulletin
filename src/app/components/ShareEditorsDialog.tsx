import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Copy, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { auth, db } from "../../firebase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { createEditorInvite, fetchShareStatus, normEmail, updateShare, type ShareState, SHARE_LIMIT } from "../../utils/actingAccount";

// 주보 편집 공유 설정 창(2026-11-29) — 대시보드 ▾ 메뉴 [편집 공유 설정]
// 이메일(로그인 아이디)을 넣으면 그 계정도 이 부서의 주보를 만들고·고치고·게시할 수 있음
export function ShareEditorsDialog({ open, onOpenChange, churchName, department }: {
  open: boolean; onOpenChange: (v: boolean) => void; churchName: string; department: string;
}) {
  const [emails, setEmails] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // 가입 여부(2026-12-02): true 가입됨 / false 초대 대기(아직 STAYON 가입 전). 모르면 표시 안 함
  const [status, setStatus] = useState<Record<string, ShareState>>({});
  // 2026-12-03: 확인 전에는 [초대 링크 복사]를 숨기고 "확인 중…" 표시. 서버 확인이 실패했을 때만 링크를 보여 줌
  const [statusFailed, setStatusFailed] = useState(false);

  useEffect(() => {
    if (!open || !auth.currentUser) return;
    getDoc(doc(db, "users", auth.currentUser.uid))
      .then((s) => {
        const list = ((s.data()?.sharedEditors as string[]) || []).filter(Boolean);
        setEmails(list);
        setStatus({}); setStatusFailed(false);
        // 2026-12-03: 덮어쓰지 않고 합침 — 이 답이 늦게 오는 사이 새로 넣은 이메일 결과가 지워지지 않게
        fetchShareStatus(list).then((st) => { setStatus((p) => ({ ...st, ...p })); setStatusFailed(list.length > 0 && Object.keys(st).length === 0); });
      })
      .catch(() => setEmails([]));
  }, [open]);

  const copyInvite = async (e: string) => {
    let url = "";
    try { url = await createEditorInvite(e, { churchName, department }); }
    catch { toast.error("초대 링크를 만들지 못했어요. 잠시 후 다시 해 주세요."); return; }
    try { await navigator.clipboard.writeText(url); toast.success("초대 링크를 복사했어요. 카톡이나 문자로 보내 주세요."); }
    catch { window.prompt("아래 초대 링크를 복사해 보내 주세요.", url); }
  };

  const add = async () => {
    const e = normEmail(input);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { toast.error("이메일 주소를 확인해 주세요."); return; }
    if (e === normEmail(auth.currentUser?.email || "")) { toast.error("내 계정은 넣지 않아도 돼요."); return; }
    if (emails.includes(e)) { toast.error("이미 공유된 계정이에요."); return; }
    if (emails.length >= SHARE_LIMIT) { toast.error(`편집 공유는 최대 ${SHARE_LIMIT}명까지예요. 다른 분을 넣으려면 먼저 한 분을 해제해 주세요.`); return; }
    setBusy(true);
    try {
      await updateShare("add", e, { churchName, department });
      setEmails((p) => [...p, e]); setInput("");
      const st = await fetchShareStatus([e]);
      setStatus((p) => ({ ...p, ...st }));
      if (!(e in st)) setStatusFailed(true); // 확인 실패 → "확인 중…"에 멈추지 않고 초대 링크를 보여 줌
      if (st[e] === "withdrawn") toast.error("탈퇴 처리된 이메일이라 지금은 편집할 수 없어요. 다시 쓰시려면 1:1 문의로 알려 주세요.", { duration: 7000 });
      else if (st[e] === false) toast.success("아직 STAYON에 가입하지 않은 이메일이라 '초대 대기'로 넣었어요. [초대 링크 복사]로 보내 주시면, 그 링크로 가입하는 즉시 편집할 수 있어요.", { duration: 7000 });
      else toast.success("공유했어요. 그 계정으로 로그인하면 대시보드 ▾ 메뉴에서 이 부서로 전환할 수 있어요.");
    } catch { toast.error("공유하지 못했어요. 잠시 후 다시 해 주세요."); } finally { setBusy(false); }
  };
  const remove = async (e: string) => {
    setBusy(true);
    try { await updateShare("remove", e, { churchName, department }); setEmails((p) => p.filter((x) => x !== e)); toast.success("공유를 해제했어요."); }
    catch { toast.error("해제하지 못했어요."); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-[1.5rem]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">주보 편집 공유</DialogTitle>
          <p className="text-[13px] leading-relaxed text-gray-500">
            다른 계정(이메일)을 넣으면, 그 계정도 <b className="text-gray-700">{[churchName, department].filter(Boolean).join(" ") || "이 부서"}</b>의 주보를 만들고 · 고치고 · 게시할 수 있어요.
          </p>
        </DialogHeader>
        <div className="flex gap-2">
          <Input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }}
            placeholder="공유할 계정 이메일" className="h-11 rounded-xl" />
          <Button type="button" onClick={add} disabled={busy || !input.trim() || emails.length >= SHARE_LIMIT} className="h-11 rounded-xl bg-blue-600 px-4 font-bold text-white hover:bg-blue-700">
            <UserPlus className="mr-1 h-4 w-4" /> 공유
          </Button>
        </div>
        <p className="text-right text-[12px] font-bold text-gray-400">공유 <span className={emails.length >= SHARE_LIMIT ? "text-rose-500" : "text-gray-600"}>{emails.length}</span>/{SHARE_LIMIT}명 · 홈페이지 편집 공유와 같은 목록이에요</p>
        <div className="mt-1 space-y-1.5">
          {emails.length === 0 ? (
            <p className="rounded-xl bg-gray-50 py-5 text-center text-[13px] text-gray-400">아직 공유한 계정이 없어요.</p>
          ) : emails.map((e) => (
            <div key={e} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/60 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-gray-700">{e}</span>
                {status[e] === true && <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-600">가입됨</span>}
                {status[e] === false && <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-600">초대 대기</span>}
                {!(e in status) && !statusFailed && <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-400">확인 중…</span>}
                {/* 탈퇴함(2026-12-03): 로그인 계정만 남고 회원 정보가 없음 → 초대 링크로 다시 가입 못 함 */}
                {status[e] === "withdrawn" && <span className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-black text-rose-600" title="탈퇴 처리된 계정이에요. 같은 이메일로 다시 가입할 수 없어서 초대 링크도 쓸 수 없어요. 1:1 문의로 알려 주세요.">탈퇴함</span>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {/* 가입됨으로 확인된 이메일만 빼고 보여 줌(서버 확인이 안 돼도 링크는 복사할 수 있게) */}
                {(status[e] === false || (!(e in status) && statusFailed)) && (
                  <button type="button" onClick={() => copyInvite(e)} className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[11px] font-bold text-blue-600 ring-1 ring-blue-100 hover:bg-blue-50" title="이 이메일로 가입하는 초대 링크">
                    <Copy className="h-3 w-3" /> 초대 링크 복사
                  </button>
                )}
                <button type="button" onClick={() => remove(e)} disabled={busy} className="rounded-full p-1.5 text-gray-300 hover:text-red-500" title="공유 해제"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
        <p className="text-[12px] leading-relaxed text-gray-400">※ 공유받은 계정은 요금제·결제는 바꿀 수 없고, 주보만 편집할 수 있어요.<br />※ 아직 가입하지 않은 분은 '초대 대기'로 표시돼요. 초대 링크로 가입하면 교회·부서를 고르지 않고 바로 이 주보를 편집할 수 있어요.</p>
      </DialogContent>
    </Dialog>
  );
}
