// 성도 화면 ≡ 메뉴 [주보 이미지로 저장](2026-12-11)
// 지금 보이는 주보를 그림으로 저장한다. 두 가지 중 고름:
//  - 긴 이미지 한 장(PNG)
//  - 카드뉴스(2026-12-11): 인스타 피드 4:5(1080×1350) 여러 장(JPG). 글자 줄·사진 한가운데는 자르지 않고
//    칸 사이 빈 곳에서 나눔. 한 장보다 긴 덩어리(맨 위 큰 사진 등)는 조금 줄여서 한 장에 담음.
// - Firebase Storage 사진은 브라우저에서 바로 못 읽어서(CORS) imageProxy 서버 기능을 거쳐 받는다.
// - 휴대폰: 공유 창(사진에 저장)을 띄우고, 안 되면 그림을 길게 눌러 저장하도록 안내.
import { useEffect, useMemo, useState } from "react";
import { X, Download, Loader2, ChevronLeft, ChevronRight } from "lucide-react";

const PROXY = "https://asia-northeast3-stayonsbplatform.cloudfunctions.net/imageProxy?url=";
const NEED_PROXY = /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com|i\.ytimg\.com|img\.youtube\.com)\//;

// 카드 크기(인스타 피드 4:5) — 아래 64px 띠에 쪽 번호
const CARD_W = 1080;
const CARD_H = 1350;
const FOOT = 64;
const AREA_H = CARD_H - FOOT;

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = fail;
    r.readAsDataURL(b);
  });

const canvasToBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("no blob"))), type, q));

// 자르면 안 되는 세로 구간(글자 줄 · 사진 · 배경 그림이 있는 칸)을 모음. 단위: 주보 위에서부터 CSS px
function blockedRanges(target: HTMLElement): [number, number][] {
  const top0 = target.getBoundingClientRect().top;
  const out: [number, number][] = [];
  const add = (r: DOMRect) => { if (r.height > 0 && r.width > 0) out.push([r.top - top0, r.bottom - top0]); };
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    Array.from(range.getClientRects()).forEach(add);
  }
  target.querySelectorAll<HTMLElement>("img, svg, video, canvas, iframe").forEach((el) => add(el.getBoundingClientRect()));
  target.querySelectorAll<HTMLElement>("*").forEach((el) => {
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg !== "none" && bg.includes("url(")) add(el.getBoundingClientRect());
  });
  // 겹치는 구간 합치기
  out.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of out) {
    const last = merged[merged.length - 1];
    if (last && a < last[1]) last[1] = Math.max(last[1], b); // 겹칠 때만 합침(맞닿은 줄 사이는 자를 수 있게)
    else merged.push([a, b]);
  }
  return merged;
}

// 자를 자리 고르기(2026-12-11): 빈 틈 중에서
//  1) 한 장의 50~130% 안의 틈 중 점수가 가장 높은 곳(틈이 클수록·많이 채울수록 +, 넘치면 -). 넘치는 자리는 큰 틈(24px+)만
//  3) 조금 넘쳐도(최대 25%) 다음 틈 → 4) 앞쪽 틈 → 5) 큰 사진 덩어리는 많이 줄여서 한 장
// 돌려주는 값: 각 장의 [시작, 끝]과, 끝을 정한 틈의 범위(배경색 경계에 맞춰 다시 다듬을 때 씀)
type Gap = { y: number; a: number; b: number; size: number };
type Slice = { y0: number; y1: number; gap?: Gap };
const BIG_GAP = 24;
function pickCuts(fullH: number, pageH: number, blocked: [number, number][]): Slice[] {
  // 맨 아래 빈 공간은 빼고 계산(마지막 내용 + 32px)
  const total = blocked.length ? Math.min(fullH, blocked[blocked.length - 1][1] + 32) : fullH;
  const gaps: Gap[] = [];
  let prev = 0;
  for (const [a, b] of blocked) { if (a - prev >= 1) gaps.push({ y: (prev + a) / 2, a: prev, b: a, size: a - prev }); prev = Math.max(prev, b); }
  if (total - prev >= 1) gaps.push({ y: (prev + total) / 2, a: prev, b: total, size: total - prev });
  // 제목 바로 아래에서 자르지 않기: 바로 위 내용이 60px도 안 되고(= 칸 제목) 그 위 틈이 이 틈보다 훨씬 크면 후보에서 뺌
  // (목록 줄처럼 틈이 고르게 반복되는 곳은 그대로 자를 수 있음)
  const usable = gaps.filter((g, i) => {
    if (g.a < 60) return false;
    // 위로 70px 안(제목 두세 줄)에 이 틈보다 훨씬 큰 틈이 있으면 = 이 틈 바로 위는 칸 제목
    for (let j = i - 1; j >= 0 && g.a - gaps[j].b < 70; j--) {
      if (gaps[j].size > g.size * 1.5) return false;
    }
    return true;
  });
  const slices: Slice[] = [];
  let y = 0;
  while (total - y > 8) {
    if (total - y <= pageH * 1.08) { slices.push({ y0: y, y1: total }); break; }
    const inRange = (lo: number, hi: number) => usable.filter((g) => g.y > y + lo && g.y <= y + hi);
    // 점수: 틈이 클수록(칸 경계) + 한 장을 많이 채울수록 높고, 한 장을 넘치면(줄여서 담아야 하니) 크게 깎음
    const score = (x: Gap) => {
      const pos = (x.y - y) / pageH;
      return Math.min(x.size, 60) + 30 * Math.min(pos, 1) - (pos > 1 ? 120 * (pos - 1) : 0);
    };
    const cands = inRange(pageH * 0.5, pageH * 1.3).filter((x) => x.y - y <= pageH || x.size >= BIG_GAP);
    const g =
      (cands.length ? cands.reduce((b, x) => (score(x) > score(b) ? x : b)) : undefined) ??
      inRange(pageH, pageH * 1.25)[0] ??
      inRange(pageH * 0.2, pageH * 0.55).pop() ??
      inRange(pageH * 1.25, pageH * 2.2)[0];
    const cut = g ? g.y : y + pageH; // 틈이 전혀 없으면 그냥 자름
    slices.push({ y0: y, y1: cut, gap: g });
    y = cut;
  }
  // 마지막 장이 너무 짧으면(한 장의 40% 미만) 앞 장에 붙임(조금 줄여서 담음)
  if (slices.length > 1) {
    const last = slices[slices.length - 1], prevS = slices[slices.length - 2];
    if (last.y1 - last.y0 < pageH * 0.4 && last.y1 - prevS.y0 <= pageH * 1.4) {
      slices.splice(slices.length - 2, 2, { y0: prevS.y0, y1: last.y1, gap: last.gap });
    }
  }
  return slices;
}

type Captured = { canvas: HTMLCanvasElement; cssW: number; cssH: number; blocked: [number, number][] };

async function capture(target: HTMLElement): Promise<Captured> {
  const { domToCanvas } = await import("modern-screenshot");
  // 바깥 배경(주보 화면 배경색·그라데이션)을 그림에도 깔아 줌
  const outer = target.parentElement ? getComputedStyle(target.parentElement) : null;
  const w = target.offsetWidth;
  const h = target.scrollHeight;
  const blocked = blockedRanges(target);
  // 카드 폭 1080에 맞추되, 휴대폰 브라우저 그림 크기 한도(약 1600만 칸, 한 변 3만 2천 칸) 안에서
  const scale = Math.max(1, Math.min(CARD_W / w, Math.sqrt(16_000_000 / (w * h)), 32_000 / h));
  const canvas = await domToCanvas(target, {
    scale,
    backgroundColor: outer?.backgroundColor && outer.backgroundColor !== "rgba(0, 0, 0, 0)" ? outer.backgroundColor : "#ffffff",
    style: outer?.backgroundImage && outer.backgroundImage !== "none" ? { backgroundImage: outer.backgroundImage } : undefined,
    filter: (el) => !(el instanceof HTMLElement && (el.tagName === "IFRAME" || el.dataset.noCapture != null)),
    timeout: 20000,
    fetchFn: async (url) => {
      if (!NEED_PROXY.test(url)) return false; // 나머지는 기본 방식으로
      try {
        const r = await fetch(PROXY + encodeURIComponent(url));
        if (!r.ok) return false;
        return await blobToDataUrl(await r.blob());
      } catch {
        return false;
      }
    },
  });
  return { canvas, cssW: w, cssH: h, blocked };
}

async function makeCards(cap: Captured): Promise<Blob[]> {
  const { canvas, cssW, cssH, blocked } = cap;
  const k = canvas.width / cssW; // CSS px → 큰 그림 px
  const pageH = cssW * (AREA_H / CARD_W);
  const slices = pickCuts(cssH, pageH, blocked);
  const src = canvas.getContext("2d", { willReadFrequently: true })!;
  const colorAt = (y: number) => { const d = src.getImageData(2, Math.max(0, Math.min(canvas.height - 1, Math.round(y))), 1, 1).data; return [d[0], d[1], d[2]]; };
  const diff = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
  // 자른 자리를 틈 안의 배경색 경계(예: 어두운 칸 → 밝은 칸)로 옮김 — 한쪽에 다른 색 띠가 남지 않게
  const cuts = slices.map((sl) => {
    if (!sl.gap) return Math.round(sl.y1 * k);
    const a = Math.round(sl.gap.a * k), b = Math.round(sl.gap.b * k);
    const c0 = colorAt(a);
    for (let yy = a + 1; yy < b; yy++) if (diff(colorAt(yy), c0) > 40) return yy;
    return Math.round(sl.y1 * k);
  });
  const out: Blob[] = [];
  for (let i = 0; i < slices.length; i++) {
    const sy = i === 0 ? 0 : cuts[i - 1];
    const ey = i === slices.length - 1 ? Math.min(canvas.height, Math.round(slices[i].y1 * k)) : cuts[i];
    const sh = Math.max(1, ey - sy);
    const c = document.createElement("canvas");
    c.width = CARD_W;
    c.height = CARD_H;
    const ctx = c.getContext("2d")!;
    // 바탕: 잘라 낸 부분 맨 아래 왼쪽 색(남는 아래 공간·쪽 번호 띠가 이어져 보이게)
    const px = colorAt(ey - 2);
    ctx.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    // 폭을 1080에 맞추고, 길면 줄여서 가운데
    const s = Math.min(CARD_W / canvas.width, AREA_H / sh);
    const dw = canvas.width * s;
    const dh = sh * s;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, sy, canvas.width, sh, (CARD_W - dw) / 2, 0, dw, dh);
    // 아래 띠 쪽 번호(바탕이 어두우면 밝은 글씨)
    const lum = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2];
    ctx.fillStyle = lum < 120 ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.42)";
    ctx.font = `600 26px -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${i + 1} / ${slices.length}`, CARD_W / 2, CARD_H - FOOT / 2);
    out.push(await canvasToBlob(c, "image/jpeg", 0.92));
  }
  return out;
}

const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

const downloadBlob = (b: Blob, name: string) => {
  const u = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
};

// 휴대폰은 공유 창(여러 장 한 번에), 안 되면 하나씩 내려받기
async function saveFiles(files: File[]) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (isMobile() && nav.canShare?.({ files })) {
    try { await nav.share({ files }); return; } catch (e) { if ((e as Error)?.name === "AbortError") return; }
  }
  for (let i = 0; i < files.length; i++) {
    downloadBlob(files[i], files[i].name);
    if (i < files.length - 1) await new Promise((r) => setTimeout(r, 350));
  }
}

export function SaveBulletinImageSheet({ target, fileName, onClose }: { target: HTMLElement | null; fileName: string; onClose: () => void }) {
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [mode, setMode] = useState<"cards" | "long">("cards");
  const [longBlob, setLongBlob] = useState<Blob | null>(null);
  const [cards, setCards] = useState<Blob[]>([]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    let dead = false;
    if (!target) { setState("error"); return; }
    // 시트가 먼저 그려진 뒤 무거운 작업을 시작
    const t = setTimeout(async () => {
      try {
        const cap = await capture(target);
        const [lb, cs] = await Promise.all([canvasToBlob(cap.canvas, "image/png"), makeCards(cap)]);
        if (dead) return;
        setLongBlob(lb); setCards(cs); setState("done");
      } catch (e) {
        console.error("주보 이미지 저장 실패:", e);
        if (!dead) setState("error");
      }
    }, 80);
    return () => { dead = true; clearTimeout(t); };
  }, [target]);

  const longUrl = useMemo(() => (longBlob ? URL.createObjectURL(longBlob) : ""), [longBlob]);
  const cardUrls = useMemo(() => cards.map((b) => URL.createObjectURL(b)), [cards]);
  useEffect(() => () => { if (longUrl) URL.revokeObjectURL(longUrl); }, [longUrl]);
  useEffect(() => () => cardUrls.forEach((u) => URL.revokeObjectURL(u)), [cardUrls]);

  // 떠 있는 동안 뒤 화면 스크롤 잠금
  useEffect(() => {
    const b = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = b; };
  }, []);

  const base = fileName.replace(/\.png$/i, "");
  const save = async () => {
    if (mode === "long") {
      if (longBlob) await saveFiles([new File([longBlob], `${base}.png`, { type: "image/png" })]);
      return;
    }
    await saveFiles(cards.map((b, i) => new File([b], `${base}_${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" })));
  };

  const go = (d: number) => setIdx((i) => Math.max(0, Math.min(cards.length - 1, i + d)));

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <p className="text-base font-extrabold text-slate-900">주보 이미지로 저장</p>
          <button type="button" onClick={onClose} aria-label="닫기" className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {state === "done" && (
          <div className="px-5 pb-3">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-[13.5px] font-bold">
              {([["cards", `카드뉴스 (${cards.length}장)`], ["long", "긴 이미지 한 장"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setMode(k)}
                  className={`rounded-lg py-2 transition-colors ${mode === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{l}</button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-5">
          {state === "working" && (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <p className="mt-4 text-sm font-bold">주보를 그림으로 만들고 있어요…</p>
              <p className="mt-1 text-xs text-slate-400">사진이 많으면 10초쯤 걸려요</p>
            </div>
          )}
          {state === "error" && (
            <div className="py-14 text-center">
              <p className="text-sm font-bold text-slate-700">그림을 만들지 못했어요</p>
              <p className="mt-1 text-xs text-slate-400">잠시 후 다시 시도해 주세요. 계속 안 되면 화면 캡처를 이용해 주세요.</p>
            </div>
          )}
          {state === "done" && mode === "long" && longUrl && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
              <img src={longUrl} alt="주보 이미지" className="w-full h-auto rounded-xl" />
            </div>
          )}
          {state === "done" && mode === "cards" && cardUrls.length > 0 && (
            <div>
              <div className="relative">
                <img src={cardUrls[idx]} alt={`주보 카드 ${idx + 1}`} className="w-full h-auto rounded-xl border border-slate-200 shadow-sm" />
                {idx > 0 && (
                  <button type="button" onClick={() => go(-1)} aria-label="이전 장" className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/45 text-white flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></button>
                )}
                {idx < cardUrls.length - 1 && (
                  <button type="button" onClick={() => go(1)} aria-label="다음 장" className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/45 text-white flex items-center justify-center"><ChevronRight className="w-5 h-5" /></button>
                )}
              </div>
              {/* 작은 미리보기 줄 */}
              <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
                {cardUrls.map((u, i) => (
                  <button key={u} type="button" onClick={() => setIdx(i)} className={`shrink-0 w-12 rounded-md overflow-hidden ring-2 ${i === idx ? "ring-blue-500" : "ring-transparent opacity-70"}`}>
                    <img src={u} alt="" className="w-full h-auto" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 pt-3 pb-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}>
          {state === "done" && (
            <>
              <button type="button" onClick={save} className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
                <Download className="w-5 h-5" /> {mode === "cards" ? `카드 ${cards.length}장 모두 저장` : "저장하기"}
              </button>
              <p className="mt-2.5 text-center text-[11px] leading-relaxed text-slate-400">
                저장이 안 되면 위 그림을 <b className="text-slate-500">길게 눌러</b> "사진에 저장" 또는 "이미지 저장"을 눌러 주세요.
              </p>
            </>
          )}
          {state === "error" && (
            <button type="button" onClick={onClose} className="w-full py-3.5 rounded-2xl bg-slate-900 text-white text-[15px] font-bold">닫기</button>
          )}
        </div>
      </div>
    </div>
  );
}
