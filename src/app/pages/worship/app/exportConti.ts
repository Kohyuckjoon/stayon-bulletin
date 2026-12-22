// 콘티온 웹(2026-12-19) — 콘티 · 악보 내보내기 (앱 setlist.dart _ExportSheet 를 옮김)
//  - 파일 종류: PDF(한 파일) · PNG · JPG(악보 한 장마다 한 파일)
//  - 콘티 표지: 곡 순서 · 키 · 송폼 · 파트
//  - 필기도 같이: 필기(펜 · 형광펜) + 송폼 글자를 악보 위에 그려 넣음
//  - 코드는 지금 화면에서 고른 대로(원래 코드 / 둘 다 보기 / 바꾼 코드만 · 코드 글자 크기)
import type { Ink, Note, Sheet } from "./data";
import { NOTE_BG } from "./data";
import type { ChordMode } from "./SheetView";
import { renderPage, canvasBlob, downloadBlob, safeName } from "./render";
import { semitoneBetween } from "./transpose";

export type ExportFormat = "pdf" | "png" | "jpg";
export interface ExportSong { title: string; sheet: Sheet | null; orig: string; key: string; ink: Ink[]; notes: Note[] }
export interface ExportCover { heading: string; sub: string; rows: { title: string; key: string; form: string; note: string }[]; parts: string[] }
export interface ExportJob {
  fileBase: string;
  songs: ExportSong[];
  cover?: ExportCover | null;
  mode: ChordMode;
  chordScale: number;
  withInk: boolean;
}

const FONT = `Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
const argb = (c: number) => `#${((c >>> 0) & 0xFFFFFF).toString(16).padStart(6, "0")}`;
const argbAlpha = (c: number) => (((c >>> 0) >>> 24) & 255) / 255;

/** 필기 · 송폼 글자를 악보 그림 위에 그림 (좌표는 악보 원래 크기 기준 → 그림 크기로 맞춤) */
function drawInk(c: HTMLCanvasElement, pageW: number, ink: Ink[], notes: Note[]) {
  const ctx = c.getContext("2d")!;
  const s = c.width / (pageW || c.width);
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const k of ink) {
    if (k.pts.length < 2) continue;
    ctx.beginPath();
    ctx.strokeStyle = k.hl ? "#FFD43B" : argb(k.color);
    ctx.globalAlpha = k.hl ? 0.45 : argbAlpha(k.color) || 1;
    ctx.lineWidth = (k.hl ? 12 : 2.6) * s;
    ctx.moveTo(k.pts[0] * s, k.pts[1] * s);
    if (k.pts.length < 4) ctx.lineTo(k.pts[0] * s + 0.01, k.pts[1] * s);
    for (let i = 2; i + 1 < k.pts.length; i += 2) ctx.lineTo(k.pts[i] * s, k.pts[i + 1] * s);
    ctx.stroke();
  }
  ctx.restore();
  // 송폼 글자: 화면(악보 폭 760px 기준) 글자 크기와 같은 비율
  const base = Math.max(11, Math.min(18, 760 * 0.022)) * (c.width / 760);
  for (const n of notes) {
    if (!n.text.trim()) continue;
    const [bg, fg, bd] = NOTE_BG[n.bg || "white"] || NOTE_BG.white;
    const fs = base * (n.size || 1);
    const lines = n.text.split("\n");
    ctx.save();
    ctx.font = `700 ${fs}px ${FONT}`;
    const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const lh = fs * 1.25, px = fs * 0.4, py = fs * 0.15;
    const x = n.x * s, y = n.y * s, w = tw + px * 2, h = lh * lines.length + py * 2, r = fs * 0.35;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = Math.max(1, fs * 0.07); ctx.strokeStyle = bd; ctx.stroke();
    ctx.fillStyle = fg; ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, x + px, y + py + lh * i + lh / 2));
    ctx.restore();
  }
}

/** 콘티 표지 (A4 세로 비율) */
function drawCover(cv: ExportCover): HTMLCanvasElement {
  const W = 1240, H = 1754, M = 110;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  const fit = (t: string, max: number) => { let x = t; while (x.length > 1 && ctx.measureText(x).width > max) x = x.slice(0, -1); return x === t ? t : `${x.slice(0, -1)}…`; };
  ctx.fillStyle = "#3182F6"; ctx.font = `700 30px ${FONT}`; ctx.fillText("콘티", M, M + 30);
  ctx.fillStyle = "#191F28"; ctx.font = `800 58px ${FONT}`; ctx.fillText(fit(cv.heading, W - M * 2), M, M + 110);
  ctx.fillStyle = "#8B95A1"; ctx.font = `500 30px ${FONT}`; ctx.fillText(fit(cv.sub, W - M * 2), M, M + 165);
  let y = M + 240;
  ctx.fillStyle = "#E5E8EB"; ctx.fillRect(M, y, W - M * 2, 3); y += 30;
  const rowH = cv.rows.length > 8 ? 96 : 118;
  cv.rows.forEach((r, i) => {
    if (y + rowH > H - 260) return;
    ctx.fillStyle = "#191F28"; ctx.beginPath(); ctx.arc(M + 26, y + 42, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = `700 26px ${FONT}`; ctx.textAlign = "center"; ctx.fillText(String(i + 1), M + 26, y + 51); ctx.textAlign = "left";
    ctx.fillStyle = "#3182F6"; ctx.font = `800 38px ${FONT}`; ctx.textAlign = "right"; ctx.fillText(r.key ? `${r.key}키` : "키 미정", W - M, y + 56); ctx.textAlign = "left";
    ctx.fillStyle = "#191F28"; ctx.font = `700 38px ${FONT}`; ctx.fillText(fit(r.title, W - M * 2 - 300), M + 76, y + 56);
    const sub = [r.form ? `송폼 · ${r.form}` : "", r.note].filter(Boolean).join(" · ");
    if (sub) { ctx.fillStyle = "#8B95A1"; ctx.font = `500 26px ${FONT}`; ctx.fillText(fit(sub, W - M * 2 - 76), M + 76, y + 96); }
    y += rowH;
  });
  if (cv.parts.length) {
    y = Math.max(y + 30, H - 120 - cv.parts.length * 48 - 70);
    ctx.fillStyle = "#E5E8EB"; ctx.fillRect(M, y, W - M * 2, 3); y += 60;
    ctx.fillStyle = "#191F28"; ctx.font = `800 32px ${FONT}`; ctx.fillText("파트", M, y); y += 52;
    ctx.fillStyle = "#4E5968"; ctx.font = `500 28px ${FONT}`;
    for (const p of cv.parts) { ctx.fillText(fit(p, W - M * 2), M, y); y += 48; }
  }
  return c;
}

export interface Built { name: string; canvas: HTMLCanvasElement }

/** 내보낼 그림들을 만듦 — 표지 + 곡마다 악보 쪽마다 한 장 */
export async function buildPages(job: ExportJob, onProgress: (t: string) => void): Promise<Built[]> {
  const out: Built[] = [];
  if (job.cover) out.push({ name: `${safeName(job.fileBase)}_0_콘티`, canvas: drawCover(job.cover) });
  const withSheet = job.songs.filter((g) => g.sheet && g.sheet.pages.length);
  let d = 0;
  for (const g of job.songs) {
    if (!g.sheet || !g.sheet.pages.length) continue;
    d += 1;
    onProgress(`${d} / ${withSheet.length}곡 악보 받는 중`);
    const semi = job.mode === "original" ? 0 : semitoneBetween(g.orig, g.key);
    for (let i = 0; i < g.sheet.pages.length; i++) {
      const p = g.sheet.pages[i];
      const c = await renderPage(p, g.orig, semi, job.mode === "both", job.chordScale);
      if (job.withInk) drawInk(c, p.width, g.ink.filter((k) => k.page === i), g.notes.filter((n) => n.page === i));
      const no = job.songs.indexOf(g) + 1;
      const many = g.sheet.pages.length > 1 ? `_${i + 1}쪽` : "";
      out.push({ name: job.songs.length > 1 ? `${safeName(job.fileBase)}_${no}_${safeName(g.title)}${many}` : `${safeName(job.fileBase)}${many}`, canvas: c });
    }
  }
  return out;
}

/** PDF 한 파일 — 쪽마다 A4 세로에 맞춰 넣음 */
export async function toPdf(pages: Built[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  const PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight(), M = 18;
  pages.forEach((p, i) => {
    if (i > 0) pdf.addPage();
    const r = Math.min((PW - M * 2) / p.canvas.width, (PH - M * 2) / p.canvas.height);
    const w = p.canvas.width * r, h = p.canvas.height * r;
    pdf.addImage(p.canvas.toDataURL("image/jpeg", 0.92), "JPEG", (PW - w) / 2, (PH - h) / 2, w, h, undefined, "FAST");
  });
  return pdf.output("blob");
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** 파일로 저장: PDF는 한 파일, PNG · JPG는 한 장마다 한 파일 */
export async function saveFiles(pages: Built[], fmt: ExportFormat, fileBase: string) {
  if (fmt === "pdf") { downloadBlob(await toPdf(pages), `${safeName(fileBase)}.pdf`); return; }
  for (let i = 0; i < pages.length; i++) {
    const b = fmt === "png" ? await canvasBlob(pages[i].canvas, "image/png") : await canvasBlob(pages[i].canvas, "image/jpeg", 0.92);
    downloadBlob(b, `${pages[i].name}.${fmt}`);
    if (i < pages.length - 1) await wait(350); // 여러 파일을 한꺼번에 받으면 브라우저가 막을 수 있어 조금씩 띄움
  }
}

/** 바로 인쇄 — 숨은 화면에 그림을 쪽마다 한 장씩 놓고 인쇄 창을 띄움 */
export async function printPages(pages: Built[]) {
  const urls = await Promise.all(pages.map(async (p) => URL.createObjectURL(await canvasBlob(p.canvas, "image/jpeg", 0.92))));
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(f);
  const d = f.contentDocument!;
  d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:8mm}html,body{margin:0}div{page-break-after:always;break-after:page;height:calc(297mm - 16mm);display:flex;align-items:center;justify-content:center}div:last-child{page-break-after:auto;break-after:auto}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body>${urls.map((u) => `<div><img src="${u}"></div>`).join("")}</body></html>`);
  d.close();
  await Promise.all(Array.from(d.images).map((im) => (im.complete ? Promise.resolve() : new Promise((ok) => { im.onload = ok; im.onerror = ok; }))));
  f.contentWindow!.focus();
  f.contentWindow!.print();
  setTimeout(() => { f.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); }, 60_000);
}
