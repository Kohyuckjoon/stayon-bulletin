import { useEffect, useRef, useState } from "react";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "../../firebase";
import { ImageIcon, Monitor, Smartphone, X, Copy, ExternalLink } from "lucide-react";

// 소그룹 편성표 이미지(2026-11-30) — 교회가 직접 만든(캔바 등) 이미지를 편성표에 붙임
//  screenImage: 가로 1920×1080 → /cell-group/{id}/screen (큰 화면에 띄우는 별도 주소, 로그인 없이)
//  mobileImage: 세로 1080×1920 → 성도 주보 "반 · 셀 모임" 화면(/view/…/groups) 위쪽
// 저장: Storage cellGroupImages/{planId}/…, 주소는 cellGroupPlans/{planId}의 위 두 칸(편성표 편집 권한 그대로)

export type PlanImageKey = "screenImage" | "mobileImage";

// 긴 변 기준으로 줄이기(1920 넘으면) — 글자가 깨지지 않게 JPEG 0.92
async function resizeImage(file: File, maxW: number, maxH: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); // 투명 PNG는 흰 배경으로
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("변환 실패"))), "image/jpeg", 0.92));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Slot({ kind, url, planId, onSave }: { kind: PlanImageKey; url?: string; planId: string; onSave: (k: PlanImageKey, v: string | null) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<"" | "up" | "del">(""); // 저장 직후 잠깐 "✓ 저장됐어요"(자동 저장이라 눈으로 확인용)
  const flash = (k: "up" | "del") => { setSaved(k); window.setTimeout(() => setSaved(""), 2500); };
  const wide = kind === "screenImage";
  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) { alert("이미지 파일만 올릴 수 있어요."); return; }
    setBusy(true);
    try {
      const blob = await resizeImage(f, wide ? 1920 : 1080, wide ? 1080 : 1920);
      const r = storageRef(storage, `cellGroupImages/${planId}/${wide ? "screen" : "mobile"}-${Date.now()}.jpg`);
      await uploadBytes(r, blob, { contentType: "image/jpeg" });
      await onSave(kind, await getDownloadURL(r));
      flash("up");
    } catch (e) {
      console.error("[편성표 이미지] 올리기 실패", e);
      alert("이미지를 올리지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="rounded-2xl border border-[#E5E8EB] p-4">
      <div className="flex items-center gap-2">
        {wide ? <Monitor className="h-4 w-4 text-[#3182F6]" /> : <Smartphone className="h-4 w-4 text-[#3182F6]" />}
        <p className="text-[15px] font-bold text-[#191F28]">{wide ? "큰 화면용 (가로)" : "휴대폰용 (세로)"}</p>
        <span className="text-[12px] font-semibold text-[#8B95A1]">{wide ? "1920 × 1080" : "1080 × 1920"}</span>
      </div>
      <p className="mt-1 text-[12.5px] text-[#8B95A1] break-keep">
        {wide ? "셀 모임 때 TV·빔프로젝터에 띄우는 이미지예요. 아래 [화면용 주소]로 열어요." : "성도 주보의 \"반 · 셀 모임\" 화면 위쪽에 나와요. 주보에 이 편성표를 연결해 두세요."}
      </p>
      <button type="button" onClick={() => input.current?.click()} disabled={busy}
        className={`mt-3 flex w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[#D1D6DB] bg-[#F9FAFB] hover:border-[#3182F6] ${wide ? "aspect-video" : "mx-auto aspect-[9/16] max-h-[340px] max-w-[192px]"}`}>
        {busy ? <span className="text-[13px] font-semibold text-[#3182F6]">올리는 중…</span>
          : url ? <img src={url} alt="" className="h-full w-full object-contain bg-black" />
          : <span className="flex flex-col items-center gap-1 text-[#8B95A1]"><ImageIcon className="h-6 w-6" /><span className="text-[13px] font-semibold">이미지 올리기</span></span>}
      </button>
      {/* 저장 상태 계속 표시(2026-11-30): 이미지가 있으면 "✓ 저장됨", 방금 뺐으면 잠깐 "✓ 뺐어요" */}
      {!busy && (url ? <p className="mt-2 text-center text-[13px] font-bold text-[#00B386]">✓ 저장됨</p>
        : saved === "del" ? <p className="mt-2 text-center text-[13px] font-bold text-[#00B386]">✓ 뺐어요</p> : null)}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {url && !busy && (
        <div className="mt-2 flex justify-center gap-2">
          <button type="button" onClick={() => input.current?.click()} className="h-9 rounded-lg bg-[#F2F4F6] px-3 text-[13px] font-semibold text-[#191F28] hover:bg-[#E5E8EB]">바꾸기</button>
          <button type="button" onClick={() => { if (confirm("이 이미지를 뺄까요?")) onSave(kind, null).then(() => flash("del")).catch(() => alert("빼지 못했어요. 다시 시도해 주세요.")); }} className="h-9 rounded-lg px-3 text-[13px] font-semibold text-[#F04452] hover:bg-[#FFF0F0]">빼기</button>
        </div>
      )}
    </div>
  );
}

export function CellGroupImagesPanel({ planId, screenImage, mobileImage, canEdit, onSave, onClose, inline }: {
  planId: string; screenImage?: string; mobileImage?: string; canEdit: boolean;
  onSave: (k: PlanImageKey, v: string | null) => Promise<void>; onClose?: () => void; inline?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const screenUrl = `${window.location.origin}/cell-group/${planId}/screen`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(screenUrl); } catch { prompt("이 주소를 복사해 주세요", screenUrl); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  const inner = (
    <>
        <p className="mt-1 text-[13.5px] text-[#4E5968] break-keep">직접 만든 편성표 이미지를 올려 주세요. 크기가 조금 달라도 괜찮아요(자동으로 맞춰 저장).</p>

        {canEdit ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-[3fr_2fr]">
            <Slot kind="screenImage" url={screenImage} planId={planId} onSave={onSave} />
            <Slot kind="mobileImage" url={mobileImage} planId={planId} onSave={onSave} />
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-[#F9FAFB] p-4 text-[13.5px] text-[#4E5968]">이미지는 편성표를 만든 분과 편집 허락을 받은 분만 올릴 수 있어요.</p>
        )}

        <div className="mt-4 rounded-2xl bg-[#F2F8FF] p-4">
          <p className="text-[14px] font-bold text-[#191F28]">화면용 주소</p>
          <p className="mt-0.5 text-[12.5px] text-[#4E5968] break-keep">로그인 없이 열려요. TV·빔프로젝터에 연결된 컴퓨터에서 열고 [전체 화면]을 눌러 주세요.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2 text-[12.5px] text-[#191F28]">{screenUrl}</code>
            <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1 rounded-lg bg-white px-3 text-[13px] font-semibold text-[#1B64DA] ring-1 ring-[#D6E8FF]"><Copy className="h-3.5 w-3.5" />{copied ? "복사됨" : "복사"}</button>
            <a href={screenUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#3182F6] px-3 text-[13px] font-semibold text-white"><ExternalLink className="h-3.5 w-3.5" />열어 보기</a>
          </div>
          {!screenImage && <p className="mt-2 text-[12px] font-semibold text-[#F04452]">아직 큰 화면용 이미지가 없어서, 열면 안내 문구만 나와요.</p>}
        </div>
    </>
  );
  // inline: 이미지 방식 편성표 본문에 바로(창 없이)
  if (inline) return <section className="rounded-3xl bg-white p-5"><p className="text-[17px] font-bold text-[#191F28]">편성표 이미지</p>{inner}</section>;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-[20px] font-bold text-[#191F28]">편성표 이미지</p>
          <button type="button" onClick={onClose} aria-label="닫기" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F2F4F6]"><X className="h-5 w-5" /></button>
        </div>
        {inner}
      </div>
    </div>
  );
}


// 편성 방식(2026-11-30) — CellGroupPage.planMode와 같은 규칙(성도 화면·주보 연결 목록용)
export const planModeOf = (p: { mode?: string; people?: object; screenImage?: string; mobileImage?: string }): "names" | "image" =>
  p.mode === "image" || p.mode === "names" ? p.mode : Object.keys(p.people ?? {}).length === 0 && (p.screenImage || p.mobileImage) ? "image" : "names";

// 공개 시간(2026-12-06) — cellGroupPlans/{id}.revealAt(밀리초). 이 시간 전에는 성도 화면(/view/…/groups)·큰 화면(/screen)에 안 보임.
// 비어 있으면 바로 공개. 편집 화면(/cell-group/{id})은 그대로 보임
export const revealLabel = (ms: number) =>
  new Date(ms).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" });

// 공개 시간이 지났는지 — 열어 둔 화면도 그 시각이 되면 저절로 바뀜
export function useRevealed(revealAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!revealAt || revealAt <= Date.now()) return;
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [revealAt]);
  return !revealAt || revealAt <= now;
}
