import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { auth, db } from "../../firebase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { normEmail, updateShare } from "../../utils/actingAccount";

// 주보 편집 공유 설정 창(2026-11-29) — 대시보드 ▾ 메뉴 [편집 공유 설정]
// 이메일(로그인 아이디)을 넣으면 그 계정도 이 부서의 주보를 만들고·고치고·게시할 수 있음
export function ShareEditorsDialog({ open, onOpenChange, churchName, department }: {
  open: boolean; onOpenChange: (v: boolean) => void; churchName: string; department: string;
}) {
  const [emails, setEmails] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !auth.currentUser) return;
    getDoc(doc(db, "users", auth.currentUser.uid))
      .then((s) => setEmails(((s.data()?.sharedEditors as string[]) || []).filter(Boolean)))
      .catch(() => setEmails([]));
  }, [open]);

  const add = async () => {
    const e = normEmail(input);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { toast.error("이메일 주소를 확인해 주세요."); return; }
    if (e === normEmail(auth.currentUser?.email || "")) { toast.error("내 계정은 넣지 않아도 돼요."); return; }
    if (emails.includes(e)) { toast.error("이미 공유된 계정이에요."); return; }
    setBusy(true);
    try {
      await updateShare("add", e, { churchName, department });
      setEmails((p) => [...p, e]); setInput("");
      toast.success("공유했어요. 그 계정으로 로그인하면 대시보드 ▾ 메뉴에서 이 부서로 전환할 수 있어요.");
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
          <Button type="button" onClick={add} disabled={busy || !input.trim()} className="h-11 rounded-xl bg-blue-600 px-4 font-bold text-white hover:bg-blue-700">
            <UserPlus className="mr-1 h-4 w-4" /> 공유
          </Button>
        </div>
        <div className="mt-1 space-y-1.5">
          {emails.length === 0 ? (
            <p className="rounded-xl bg-gray-50 py-5 text-center text-[13px] text-gray-400">아직 공유한 계정이 없어요.</p>
          ) : emails.map((e) => (
            <div key={e} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/60 px-3 py-2.5">
              <span className="truncate text-sm font-semibold text-gray-700">{e}</span>
              <button type="button" onClick={() => remove(e)} disabled={busy} className="rounded-full p-1.5 text-gray-300 hover:text-red-500" title="공유 해제"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <p className="text-[12px] leading-relaxed text-gray-400">※ 공유받은 계정은 요금제·결제는 바꿀 수 없고, 주보만 편집할 수 있어요.</p>
      </DialogContent>
    </Dialog>
  );
}
