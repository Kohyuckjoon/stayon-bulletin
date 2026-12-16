// QR 포스터 저장(2026-12-11) — 대시보드 부서 고정 QR 옆 [QR 포스터 저장]
// public/qr-poster/online_bulletin_QR_A4.png(A4, 2480×3508) 위에
//  · 맨 위: 교회(부서) 이름
//  · 가운데 흰 칸: 이 계정의 부서 고정 QR
//  · 맨 아래: 예배 시간 | 예배 장소
// 를 그려 A4 PNG로 저장. 적은 이름·시간·장소는 users/{uid}.qrPoster에 기억해 다음에 그대로 채움.
import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { X, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

const TEMPLATE = "/qr-poster/online_bulletin_QR_A4.png";
const W = 2480, H = 3508;
// 템플릿 흰 칸(재어 둔 값): x 747~1732, y 1343~2329 → 안쪽 여백을 두고 QR
const QR_BOX = { x: 747, y: 1343, size: 986 };
const QR_PAD = 86;
const FONT_URL = "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/";
const FAMILY = "PretendardPoster";
const FALLBACK = `"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;

let fontsReady: Promise<void> | null = null;
const loadFonts = () => {
  if (!fontsReady) {
    fontsReady = Promise.all(
      [["Bold", "700"], ["SemiBold", "600"]].map(async ([n, w]) => {
        const f = new FontFace(FAMILY, `url(${FONT_URL}Pretendard-${n}.woff2)`, { weight: w });
        await f.load();
        document.fonts.add(f);
      })
    ).then(() => undefined).catch(() => undefined); // 실패하면 기본 글꼴로
  }
  return fontsReady;
};

let tplImg: Promise<HTMLImageElement> | null = null;
const loadTemplate = () => {
  if (!tplImg) {
    tplImg = new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => { tplImg = null; fail(new Error("template")); };
      im.src = TEMPLATE;
    });
  }
  return tplImg;
};

// 글자가 maxW보다 길면 글자 크기를 줄여서 한 줄에 맞춤
const fitFont = (ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxW: number, min = 40) => {
  let s = size;
  for (; s > min; s -= 2) {
    ctx.font = `${weight} ${s}px ${FAMILY}, ${FALLBACK}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  return s;
};

export type QrPosterInfo = { name: string; time: string; place: string };

function drawPoster(canvas: HTMLCanvasElement, tpl: HTMLImageElement, qr: HTMLCanvasElement, info: QrPosterInfo) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(tpl, 0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // 맨 위 교회(부서) 이름
  const name = info.name.trim();
  if (name) {
    fitFont(ctx, name, 700, 92, 1900);
    ctx.fillStyle = "#26302C";
    ctx.fillText(name, W / 2, 245);
  }

  // 가운데 QR
  const inner = QR_BOX.size - QR_PAD * 2;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, QR_BOX.x + QR_PAD, QR_BOX.y + QR_PAD, inner, inner);
  ctx.imageSmoothingEnabled = true;

  // 맨 아래 예배 시간 | 장소
  const time = info.time.trim();
  const place = info.place.trim();
  if (time || place) {
    ctx.strokeStyle = "#E4DED3";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(200, 3262);
    ctx.lineTo(W - 200, 3262);
    ctx.stroke();

    const y = 3362;
    const gap = 70; // 구분선 양옆 여백
    let size = 66;
    // 둘 다 있으면 "시간  |  장소" 전체 폭이 맞을 때까지 줄임
    for (; size > 40; size -= 2) {
      ctx.font = `700 ${size}px ${FAMILY}, ${FALLBACK}`;
      const tw = time ? ctx.measureText(time).width : 0;
      ctx.font = `600 ${size}px ${FAMILY}, ${FALLBACK}`;
      const pw = place ? ctx.measureText(place).width : 0;
      if (tw + pw + (time && place ? gap * 2 : 0) <= 2000) break;
    }
    ctx.font = `700 ${size}px ${FAMILY}, ${FALLBACK}`;
    const tw = time ? ctx.measureText(time).width : 0;
    ctx.font = `600 ${size}px ${FAMILY}, ${FALLBACK}`;
    const pw = place ? ctx.measureText(place).width : 0;
    const total = tw + pw + (time && place ? gap * 2 : 0);
    let x = W / 2 - total / 2;
    ctx.textAlign = "left";
    if (time) {
      ctx.font = `700 ${size}px ${FAMILY}, ${FALLBACK}`;
      ctx.fillStyle = "#2F5245";
      ctx.fillText(time, x, y);
      x += tw;
    }
    if (time && place) {
      ctx.fillStyle = "#D9D2C5";
      ctx.fillRect(x + gap - 2, y - size * 0.45, 4, size * 0.9);
      x += gap * 2;
    }
    if (place) {
      ctx.font = `600 ${size}px ${FAMILY}, ${FALLBACK}`;
      ctx.fillStyle = "#6B6862";
      ctx.fillText(place, x, y);
    }
  }
}

export function QrPosterDialog({ open, onClose, url, saveUid, initial }: {
  open: boolean;
  onClose: () => void;
  url: string;
  saveUid?: string; // 적은 값을 기억할 계정(users/{uid}.qrPoster)
  initial: QrPosterInfo;
}) {
  const [info, setInfo] = useState<QrPosterInfo>(initial);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const qrRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const tplRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => { if (open) setInfo(initial); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    let dead = false;
    Promise.all([loadTemplate(), loadFonts()]).then(([im]) => { if (!dead) { tplRef.current = im; setReady(true); } })
      .catch(() => { if (!dead) toast.error("포스터 그림을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요."); });
    return () => { dead = true; };
  }, [open]);

  // 입력할 때마다 미리보기 다시 그림
  useEffect(() => {
    if (!open || !ready || !tplRef.current || !qrRef.current || !previewRef.current) return;
    drawPoster(previewRef.current, tplRef.current, qrRef.current, info);
  }, [open, ready, info, url]);

  useEffect(() => {
    if (!open) return;
    const b = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = b; window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  if (!open) return null;

  const save = async () => {
    if (!previewRef.current || !ready) return;
    setSaving(true);
    try {
      const blob: Blob | null = await new Promise((ok) => previewRef.current!.toBlob(ok, "image/png"));
      if (!blob) throw new Error("blob");
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `${(info.name.trim() || "온라인주보").replace(/[\\/:*?"<>|\s]+/g, "_")}_QR포스터_A4.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 5000);
      if (saveUid) {
        setDoc(doc(db, "users", saveUid), { qrPoster: { name: info.name.trim().slice(0, 40), time: info.time.trim().slice(0, 40), place: info.place.trim().slice(0, 40) } }, { merge: true }).catch(() => { /* 기억 못 해도 저장은 됨 */ });
      }
      toast.success("A4 포스터를 저장했어요.");
    } catch (e) {
      console.error("QR 포스터 저장 실패:", e);
      toast.error("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof QrPosterInfo, label: string, placeholder: string, hint?: string) => (
    <label className="block">
      <span className="text-[13px] font-bold text-slate-600">{label}</span>
      <input value={info[key]} maxLength={40} placeholder={placeholder} onChange={(e) => setInfo((p) => ({ ...p, [key]: e.target.value }))}
        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] font-semibold text-slate-900 outline-none focus:border-blue-500" />
      {hint && <span className="mt-1 block text-[11.5px] text-slate-400">{hint}</span>}
    </label>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="flex max-h-[94vh] w-full sm:max-w-3xl flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-[17px] font-black text-slate-900">QR 포스터 저장</p>
            <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">A4 크기로 인쇄해서 로비·게시판에 붙여 두세요</p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_260px]">
            <div className="order-2 sm:order-1 space-y-4">
              {field("name", "맨 위 교회 · 부서 이름", "예: 스테이온교회 청년부")}
              {field("time", "예배 시간", "예: 주일 오전 11:00")}
              {field("place", "예배 장소", "예: 스테이온홀 (본당)", "시간·장소를 비우면 맨 아래 줄이 빠져요.")}
              <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-[12px] leading-relaxed text-slate-500">
                가운데 QR은 이 부서의 <b className="text-slate-700">고정 QR</b>이에요. 매주 새 주보를 게시하면 같은 QR로 새 주보가 열리니, 한 번 인쇄해서 계속 쓰시면 돼요.
              </div>
              <button type="button" onClick={save} disabled={!ready || saving}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-[15px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-50">
                {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />} A4 포스터 저장 (PNG)
              </button>
            </div>
            <div className="order-1 sm:order-2">
              <div className="relative mx-auto w-[190px] sm:w-full overflow-hidden rounded-xl border border-slate-200 bg-[#FAF7F1] shadow-sm" style={{ aspectRatio: `${W} / ${H}` }}>
                <canvas ref={previewRef} className="absolute inset-0 h-full w-full" />
                {!ready && <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}
              </div>
              <p className="mt-2 text-center text-[11px] text-slate-400">미리보기 · 실제 저장은 2480×3508 (A4 300dpi)</p>
            </div>
          </div>
        </div>
        {/* 그릴 때 쓰는 QR(화면에는 안 보임) */}
        <div className="hidden"><QRCodeCanvas ref={qrRef} value={url} size={814} level="M" marginSize={0} fgColor="#1E2B27" bgColor="#FFFFFF" /></div>
      </div>
    </div>
  );
}
