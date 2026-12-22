// 콘티온 웹(2026-12-16) — 악보 한 장을 바뀐 코드까지 그려서 그림(png)으로 만듦 (사진으로 저장 · 내보내기)
// SheetView.tsx 화면 표시 규칙과 같게 그림
import type { SheetPage } from "./data";
import { keyAfter, transposeChord, useFlats } from "./transpose";

function loadLocal(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img); img.onerror = () => no(new Error("악보 그림을 불러오지 못했어요"));
    img.src = src;
  });
}
// (2026-12-19) Firebase Storage 악보는 다른 주소에서 그림으로 읽어 가는 걸 저장소가 허용하지 않음(CORS) →
//  주보 이미지 저장처럼 이미 있는 imageProxy 서버 기능(우리 저장소 주소만 허용)을 거쳐 받아 그림으로 씀
const PROXY = "https://asia-northeast3-stayonsbplatform.cloudfunctions.net/imageProxy?url=";
const NEED_PROXY = /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//;
async function loadImg(src: string): Promise<HTMLImageElement> {
  if (src.startsWith("blob:") || src.startsWith("data:")) return loadLocal(src);
  const r = await fetch(NEED_PROXY.test(src) ? PROXY + encodeURIComponent(src) : src).catch(() => null);
  if (!r || !r.ok) throw new Error("악보 그림을 불러오지 못했어요");
  const url = URL.createObjectURL(await r.blob());
  try { return await loadLocal(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/** 바뀐 코드를 얹은 악보 한 장 → canvas (원본 크기) */
// (2026-12-19) chordScale: 코드 글자 크기 배율(화면 "코드 글자 크기"와 같게) — 내보내기에서 씀
export async function renderPage(page: SheetPage, origKey: string, semi: number, withOrig = true, chordScale = 1): Promise<HTMLCanvasElement> {
  const img = await loadImg(page.url);
  const W = img.naturalWidth || page.width, H = img.naturalHeight || page.height;
  const s = W / (page.width || W);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H);
  if (semi === 0) return c;
  const flats = useFlats(keyAfter(origKey, semi));
  const known = page.chords.filter((x) => x.name !== "?");
  const hs = known.map((x) => x.h).sort((a, b) => a - b);
  const baseH = hs.length ? hs[Math.floor(hs.length / 2)] : 20;
  // 화면은 px 상한(28)이 있지만 그림은 원본 크기라 코드 높이 기준으로만
  const readFont = Math.max(13 * s, baseH * 1.05 * s) * chordScale;
  const origFont = Math.max(readFont * 0.6, 10 * s);
  const font = (px: number, wgt: number) => `${wgt} ${px}px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
  ctx.textBaseline = "middle";
  for (const ch of known) {
    const name = transposeChord(ch.name, semi, flats);
    let nextX = page.width;
    for (const o of known) if (o !== ch && Math.abs(o.y - ch.y) < baseH * 1.6 && o.x0 > ch.x0 && o.x0 < nextX) nextX = o.x0;
    const origW0 = (ch.x1 - ch.x0 + ch.h * 0.3) * s;
    const gap = (nextX - ch.x0 - baseH * 0.35) * s;
    const maxW0 = gap > 8 * s ? gap : origW0;
    let maxW = maxW0;
    const coverH = ch.h * 1.3 * s;
    const boxH = Math.max(coverH, readFont * 1.3);
    ctx.font = font(readFont, 800); const nw = ctx.measureText(name).width;
    if (chordScale > 1) maxW = Math.max(maxW, nw + 6 * s); // (2026-12-19) 크게 볼 땐 코드 이름이 잘리지 않게(화면과 같게)
    ctx.font = font(origFont, 600); const ow = ctx.measureText(` ${ch.name}`).width;
    const showOrig = withOrig && nw + ow + 4 * s <= maxW;
    const left = (ch.x0 - ch.h * 0.15) * s, top = (ch.y - ch.h * 0.15) * s - (boxH - coverH) / 2;
    const bw = Math.min(maxW, Math.max(Math.min(origW0, maxW), nw + (showOrig ? ow : 0) + 4 * s));
    ctx.fillStyle = "#fff"; ctx.fillRect(left, top, bw, boxH);
    ctx.save(); ctx.beginPath(); ctx.rect(left, top, bw, boxH); ctx.clip();
    ctx.fillStyle = "#1C64F2"; ctx.font = font(readFont, 800); ctx.fillText(name, left + 2 * s, top + boxH / 2);
    if (showOrig) { ctx.fillStyle = "#8B95A1"; ctx.font = font(origFont, 600); ctx.fillText(` ${ch.name}`, left + 2 * s + nw, top + boxH / 2); }
    ctx.restore();
  }
  return c;
}

export const canvasBlob = (c: HTMLCanvasElement, type = "image/png", q?: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("그림을 만들지 못했어요"))), type, q));

export function downloadBlob(b: Blob, name: string) {
  const url = URL.createObjectURL(b);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** 파일 이름에 못 쓰는 글자 빼기 */
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, "").trim() || "악보";
