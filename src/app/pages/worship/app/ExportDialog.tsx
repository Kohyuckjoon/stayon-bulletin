// 콘티온 웹(2026-12-19) — 내보내기 창 (앱 setlist.dart _ExportSheet "콘티 내보내기"를 옮김)
//  - 콘티 전체(콘티 화면) · 악보 한 곡(악보 보기 화면마다 있는 [내보내기])에서 같이 씀
import { useState } from "react";
import { X } from "lucide-react";
import { Modal, PrimaryBtn, W } from "./ui";
import { CHORD_MODES, useChordView, useChordSize } from "./SheetView";
import { buildPages, saveFiles, printPages, type ExportFormat, type ExportSong, type ExportCover } from "./exportConti";

const FORMATS: { v: ExportFormat; label: string; hint: string }[] = [
  { v: "pdf", label: "PDF", hint: "인쇄할 때 추천" },
  { v: "png", label: "PNG", hint: "선명한 그림" },
  { v: "jpg", label: "JPG", hint: "가벼운 그림" },
];
let lastFmt: ExportFormat = "pdf"; // 마지막에 고른 파일 종류 기억
let lastCover = true;
let lastInk = true;

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
      <span className="min-w-0">
        <span className="block text-[16px] font-bold" style={{ color: W.ink }}>{label}</span>
        <span className="mt-0.5 block text-[13px]" style={{ color: W.muted }}>{hint}</span>
      </span>
      <span className="relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200" style={{ background: on ? W.ink : "#D1D6DB" }}>
        <span className="absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200" style={{ transform: on ? "translateX(20px)" : "none" }} />
      </span>
    </button>
  );
}

export function ExportDialog({ open, onClose, kind, title, sub, fileBase, songs, cover }: {
  open: boolean; onClose: () => void;
  kind: "conti" | "sheet";
  title?: string; sub?: string; fileBase: string;
  songs: ExportSong[];
  cover?: ExportCover | null; // 콘티 내보내기만
}) {
  const [cv] = useChordView();
  const [cs] = useChordSize();
  const [fmt, setFmt] = useState<ExportFormat>(lastFmt);
  const [withCover, setWithCover] = useState(lastCover);
  const [withInk, setWithInk] = useState(lastInk);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const hasInk = songs.some((g) => g.ink.length || g.notes.length);
  const sheetCount = songs.reduce((a, g) => a + (g.sheet?.pages.length || 0), 0);
  const fileCount = sheetCount + (kind === "conti" && cover && withCover ? 1 : 0);
  const none = sheetCount === 0 && !(kind === "conti" && cover && withCover);

  const close = () => { if (busy) return; setErr(""); onClose(); };
  const run = async (print: boolean) => {
    setErr("");
    lastFmt = fmt; lastCover = withCover; lastInk = withInk;
    setBusy(print ? "인쇄할 악보를 만들고 있어요" : fmt === "pdf" ? "PDF로 만들고 있어요" : "그림으로 만들고 있어요");
    try {
      const pages = await buildPages({ fileBase, songs, cover: kind === "conti" && withCover ? cover : null, mode: cv, chordScale: cs, withInk: withInk && hasInk }, (t) => setBusy(t));
      if (!pages.length) throw new Error("내보낼 악보가 없어요");
      setBusy(print ? "인쇄 창을 여는 중" : "파일로 합치는 중");
      if (print) await printPages(pages); else await saveFiles(pages, fmt, fileBase);
      setBusy(""); onClose();
    } catch (e) {
      console.error("[내보내기] 실패", e);
      setBusy("");
      setErr("파일을 만들지 못했어요. 인터넷을 확인하고 다시 해주세요");
    }
  };

  return (
    <Modal open={open} onClose={close} className="w-full max-w-[460px] rounded-3xl bg-white p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[20px] font-extrabold" style={{ color: W.ink }}>{kind === "conti" ? "콘티 내보내기" : "악보 내보내기"}</p>
          {(title || sub) && <p className="mt-1 truncate text-[14px]" style={{ color: W.muted }}>{[title, sub].filter(Boolean).join(" · ")}</p>}
        </div>
        <button type="button" aria-label="닫기" onClick={close} className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-[#F2F4F6]"><X className="h-5 w-5" style={{ color: W.sub }} /></button>
      </div>

      <p className="mt-6 text-[13px] font-bold" style={{ color: W.sub }}>파일 종류</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {FORMATS.map((f) => (
          <button key={f.v} type="button" onClick={() => setFmt(f.v)} aria-pressed={fmt === f.v}
            className="rounded-xl border-2 px-2 py-3 text-center transition active:scale-[0.97]"
            style={{ borderColor: fmt === f.v ? W.ink : W.line, background: fmt === f.v ? "#fff" : W.bg }}>
            <span className="block text-[16px] font-extrabold" style={{ color: fmt === f.v ? W.ink : W.sub }}>{f.label}</span>
            <span className="mt-0.5 block text-[12px]" style={{ color: W.muted }}>{f.hint}</span>
          </button>
        ))}
      </div>
      {fmt !== "pdf" && fileCount > 1 && <p className="mt-2 text-[13px]" style={{ color: W.muted }}>악보 한 장마다 파일 하나씩, {fileCount}개가 받아져요</p>}

      <div className="mt-4 divide-y" style={{ borderColor: W.line }}>
        {kind === "conti" && cover && <Switch on={withCover} onChange={setWithCover} label="콘티 표지" hint="곡 순서 · 키 · 송폼 · 파트" />}
        <Switch on={withInk && hasInk} onChange={(v) => hasInk && setWithInk(v)} label="필기도 같이" hint={hasInk ? (kind === "conti" ? "모두에게 보이는 필기 · 송폼 글자" : "악보에 쓴 필기 · 송폼 글자") : "아직 쓴 필기가 없어요"} />
      </div>

      <p className="mt-3 rounded-xl px-4 py-3 text-[13px]" style={{ background: W.bg, color: W.sub }}>
        코드는 지금 화면에서 고른 대로 나와요 · <b>{CHORD_MODES.find((m) => m.v === cv)?.label}</b> · 글자 {Math.round(cs * 100)}%
      </p>
      {sheetCount === 0 && <p className="mt-2 text-[13px]" style={{ color: "#F04452" }}>{kind === "conti" ? "악보가 연결된 곡이 없어요. 표지만 내보낼 수 있어요" : "이 곡은 아직 악보가 없어요"}</p>}
      {err && <p className="mt-2 text-[13px] font-bold" style={{ color: "#F04452" }}>{err}</p>}

      {busy ? (
        <div className="mt-5 flex h-14 items-center justify-center gap-3 rounded-xl" style={{ background: W.bg }}>
          <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-gray-300" style={{ borderTopColor: W.ink }} />
          <span className="text-[15px] font-bold" style={{ color: W.sub }}>{busy}</span>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-[1fr_1.4fr] gap-2">
          <button type="button" disabled={none} onClick={() => void run(true)} className="h-14 rounded-xl text-[15px] font-bold transition active:scale-[0.97] disabled:opacity-40" style={{ background: W.bg, color: W.ink }}>바로 인쇄</button>
          <PrimaryBtn className="h-14" disabled={none} onClick={() => void run(false)}>{fmt.toUpperCase()}로 저장</PrimaryBtn>
        </div>
      )}
    </Modal>
  );
}
