// (2026-12-26) 앱 widgets/report.dart 와 같은 [신고하기]
//   서버 · Firestore 에는 아무것도 쓰지 않아요. 메일 앱에 받는 사람 · 제목 · 내용을 채워서 열기만 해요
import { useState } from "react";
import { toast } from "sonner";
import { Modal, W } from "./ui";

const REPORT_MAIL = "stayon.platform@gmail.com";
const REASONS = ["나쁜 말 · 괴롭힘", "야한 것 · 폭력", "광고 · 도배", "그 밖의 문제"];

export interface ReportTarget { kind: string; label: string; authorName: string; authorUid?: string; path: string }

export function useReport(teamId: string | null, myUid: string) {
  const [t, setT] = useState<ReportTarget | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [extra, setExtra] = useState("");
  const open = (x: ReportTarget) => { setT(x); setReason(REASONS[0]); setExtra(""); };
  const send = async () => {
    if (!t) return;
    const body = [
      "[콘티온 신고]", `대상 종류: ${t.kind}`, `대상: ${t.label}`, `팀 ID: ${teamId || "-"}`, `대상 문서: ${t.path}`,
      `작성자 uid: ${t.authorUid || "-"}`, `신고자 uid: ${myUid || "-"}`, `이유: ${reason}`, `적은 말: ${extra.trim() || "-"}`,
      "앱 버전: 웹", "", "이 메일을 그대로 보내 주세요. 스테이온이 확인할게요.",
    ].join("\n");
    const subject = `[콘티온 신고] ${reason}`;
    window.location.href = `mailto:${REPORT_MAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try { await navigator.clipboard.writeText(`${REPORT_MAIL}\n${subject}\n\n${body}`); toast("메일 앱이 안 열리면 복사된 내용을 메일로 보내 주세요"); } catch { /* 복사 못 해도 괜찮아요 */ }
    setT(null);
  };
  const ui = (
    <Modal open={!!t} onClose={() => setT(null)} className="w-full max-w-[420px]">
      {t && (
        <div className="rounded-3xl bg-white px-6 pb-4 pt-7">
          <p className="text-[21px] font-extrabold leading-snug">신고하기</p>
          <p className="mt-1 text-[15px]" style={{ color: W.sub }}>{t.label}</p>
          <p className="mt-1 text-[13px]" style={{ color: W.muted }}>{t.authorName} 님에게는 알리지 않아요</p>
          <div className="mt-4 grid gap-1.5">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className="h-12 rounded-xl px-4 text-left text-[15px] font-bold"
                style={reason === r ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.ink }}>{r}</button>
            ))}
          </div>
          <textarea value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="더 알려 주실 게 있으면 적어 주세요 (선택)" rows={3}
            className="mt-3 w-full resize-none rounded-xl px-4 py-3 text-[15px] outline-none" style={{ background: W.bg }} />
          <button type="button" onClick={() => void send()} className="mt-4 h-[52px] w-full rounded-2xl text-[16px] font-bold text-white" style={{ background: "#F04452" }}>메일로 신고하기</button>
          <button type="button" onClick={() => setT(null)} className="mt-1 h-11 w-full text-[15px]" style={{ color: W.muted }}>그만두기</button>
        </div>
      )}
    </Modal>
  );
  return { open, ui };
}
