// 콘티온 웹(2026-12-16) — 악보 한 장 + 바뀐 코드 표시. 앱 lib/widgets/sheet_view.dart 의 코드 표시 규칙을 옮김
//  - 원래 코드 자리를 흰 칸으로 덮고 바뀐 코드를 파랗게 크게, 옆에 원래 코드를 작은 회색(자리가 되면)
//  - 글자 크기는 한 장 안에서 같게(코드 높이 가운데 값 기준), 다음 코드 앞까지만 씀
import { useEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from "react";
import { watchSetlistInk, watchSheetInk, watchSetlistNotes, PEN_COLOR, NOTE_BG, NOTE_SIZES, type Ink, type Note, type SheetPage } from "./data";
import { keyAfter, transposeChord, useFlats } from "./transpose";

export type ChordMode = "original" | "both" | "changed";

// 필기 도구(2026-12-18): 흐름도 "악보 보기 · 필기" — 펜(마우스로 긋기) · 형광펜 · 지우개
// (2026-12-19) 송폼 글자(text): 악보를 눌러 글자를 넣고, 끌어서 옮기고, 두 번 눌러 고치고, 지우개로 눌러 지움
export type InkTool = "pen" | "hl" | "eraser" | "text";
export interface InkDraw {
  tool: InkTool | null;
  color?: number; // (2026-12-26) 앱 펜 색 고르기(빨강·파랑·검정)
  onAdd: (x: { hl: boolean; pts: number[] }) => void;
  onErase: (k: Ink) => void;
  canErase: (k: Ink) => boolean;
  onNoteAdd?: (x: { x: number; y: number; text: string; bg: string; size: number }) => void;
  onNoteChange?: (n: Note, patch: { x?: number; y?: number; text?: string; bg?: string; size?: number }) => void;
  onNoteDelete?: (n: Note) => void;
  canEditNote?: (n: Note) => boolean;
}

export function SheetPageView({ page, origKey, semi, mode = "both", overlay, ink, notes, draw, chordScale = 1, className }: {
  page: SheetPage; origKey: string; semi: number; mode?: ChordMode; overlay?: (scale: number) => ReactNode; ink?: Ink[]; notes?: Note[]; draw?: InkDraw;
  chordScale?: number; // (2026-12-19) 바꾼 코드 글자 크기 배율(코드 글자 크기 조절)
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [loaded, setLoaded] = useState(() => LOADED.has(page.url)); // (2026-12-19) 이미 받은 악보는 바로 보여 줌
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const s = w / (page.width || 1000);
  const flats = useFlats(keyAfter(origKey, semi));
  const known = page.chords.filter((c) => c.name !== "?");
  const hs = known.map((c) => c.h).sort((a, b) => a - b);
  const baseH = hs.length ? hs[Math.floor(hs.length / 2)] : 20;
  const readFont = Math.min(28, Math.max(13, baseH * 1.05 * s)) * chordScale;
  const origFont = Math.max(readFont * 0.6, 10);
  const show = semi !== 0 && mode !== "original" && w > 0;

  // ── 마우스 · 펜 · 손가락으로 긋기(2026-12-18). 좌표는 앱처럼 악보 그림 원래 크기 기준, 0.1 단위, 1.5 이하 간격은 버림(live.dart addStroke)
  const [cur, setCur] = useState<number[] | null>(null);
  const drawing = useRef<{ id: number; pts: number[] } | null>(null);
  const tool = draw?.tool || null;
  const toImg = (e: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const k = (page.width || 1000) / (r.width || 1);
    return [Math.round((e.clientX - r.left) * k * 10) / 10, Math.round((e.clientY - r.top) * k * 10) / 10] as const;
  };
  const eraseAt = (x: number, y: number) => {
    if (!draw || !ink) return;
    const rad = 12 / (s || 1); // 앱 _erase(p, 12 / sx)
    for (const k of ink) {
      if (!draw.canErase(k)) continue;
      for (let j = 0; j + 1 < k.pts.length; j += 2) {
        if (Math.hypot(k.pts[j] - x, k.pts[j + 1] - y) < rad) { draw.onErase(k); break; }
      }
    }
  };
  const down = (e: RPointerEvent) => {
    if (!tool || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const [x, y] = toImg(e);
    if (tool === "text") { openEdit({ id: null, x, y, text: "" }); return; }
    if (tool === "eraser") { drawing.current = { id: e.pointerId, pts: [] }; eraseAt(x, y); return; }
    drawing.current = { id: e.pointerId, pts: [x, y] };
    setCur([x, y]);
  };
  const move = (e: RPointerEvent) => {
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = toImg(e);
    if (tool === "eraser") { eraseAt(x, y); return; }
    const n = d.pts.length;
    if (Math.hypot(d.pts[n - 2] - x, d.pts[n - 1] - y) < 1.5) return;
    d.pts.push(x, y);
    setCur([...d.pts]);
  };
  const up = (e: RPointerEvent) => {
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    drawing.current = null;
    setCur(null);
    if (tool !== "eraser" && d.pts.length >= 4) draw?.onAdd({ hl: tool === "hl", pts: d.pts });
  };
  // ── 송폼 글자(2026-12-19)
  const PW = page.width || 1000, PH = page.height || 1000;
  const noteFont = Math.max(11, Math.min(18, w * 0.022));
  const [edit, setEdit] = useState<{ id: string | null; x: number; y: number; text: string; bg: string; size: number } | null>(null);
  const editDone = useRef(false);
  const openEdit = (v: { id: string | null; x: number; y: number; text: string; bg?: string; size?: number }) => { editDone.current = false; setEdit({ ...v, bg: v.bg || lastNoteBg, size: v.size || lastNoteSize }); };
  const commit = (cancel = false) => {
    if (!edit || editDone.current) return;
    editDone.current = true;
    const t = edit.text.trim();
    const n = edit.id ? notes?.find((o) => o.id === edit.id) : null;
    setEdit(null);
    if (cancel) return;
    if (!n) { if (t) draw?.onNoteAdd?.({ x: edit.x, y: edit.y, text: t, bg: edit.bg, size: edit.size }); return; }
    if (!t) draw?.onNoteDelete?.(n);
    else if (t !== n.text || edit.bg !== (n.bg || "white") || edit.size !== (n.size || 1)) draw?.onNoteChange?.(n, { text: t, bg: edit.bg, size: edit.size });
  };
  const drag = useRef<{ id: string; pid: number; cx: number; cy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const noteDown = (e: RPointerEvent, n: Note) => {
    if (!draw || !(draw.canEditNote?.(n) ?? false)) return;
    e.stopPropagation();
    if (tool === "eraser") { draw.onNoteDelete?.(n); return; }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: n.id, pid: e.pointerId, cx: e.clientX, cy: e.clientY, ox: n.x, oy: n.y, moved: false };
  };
  const noteMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    const dx = (e.clientX - d.cx) / (s || 1), dy = (e.clientY - d.cy) / (s || 1);
    if (!d.moved && Math.hypot(dx * s, dy * s) < 3) return;
    d.moved = true;
    setDragPos({ id: d.id, x: Math.max(0, Math.min(PW - 10, d.ox + dx)), y: Math.max(0, Math.min(PH - 10, d.oy + dy)) });
  };
  const noteUp = (e: RPointerEvent, n: Note) => {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    drag.current = null;
    if (d.moved && dragPos && dragPos.id === n.id) {
      const r = { x: Math.round(dragPos.x * 10) / 10, y: Math.round(dragPos.y * 10) / 10 };
      draw?.onNoteChange?.(n, r);
      setTimeout(() => setDragPos(null), 400); // 서버 값이 들어올 때까지 옮긴 자리 유지
    } else setDragPos(null);
  };
  const path = (pts: number[]) => {
    let d = `M${pts[0]} ${pts[1]}`;
    for (let j = 2; j + 1 < pts.length; j += 2) d += `L${pts[j]} ${pts[j + 1]}`;
    return d;
  };

  return (
    <div ref={box} className={`relative w-full overflow-hidden bg-white ${className || ""}`} style={{ aspectRatio: `${page.width} / ${page.height}` }}>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-[#F2F4F6]" />}
      <img src={page.url} alt="" draggable={false} decoding="async" onLoad={() => { LOADED.add(page.url); setLoaded(true); }}
        className={`absolute inset-0 h-full w-full select-none object-contain ${LOADED.has(page.url) ? "" : "transition-opacity duration-200"}`} style={{ opacity: loaded ? 1 : 0 }} />
      {show && known.map((c, i) => {
        const name = transposeChord(c.name, semi, flats);
        let nextX = page.width;
        for (const o of known) if (o !== c && Math.abs(o.y - c.y) < baseH * 1.6 && o.x0 > c.x0 && o.x0 < nextX) nextX = o.x0;
        const origW0 = (c.x1 - c.x0 + c.h * 0.3) * s;
        const gap = (nextX - c.x0 - baseH * 0.35) * s;
        const est = (t: string, f: number) => t.length * f * 0.62;
        // (2026-12-19) 글자를 키웠으면 바꾼 코드 이름은 잘리지 않게(다음 코드 쪽으로 조금 넘어갈 수 있음)
        const maxW = Math.max(gap > 8 ? gap : origW0, chordScale > 1 ? est(name, readFont) + 6 : 0);
        const coverH = c.h * 1.3 * s;
        const boxH = Math.max(coverH, readFont * 1.3);
        const showOrig = mode === "both" && est(name, readFont) + est(` ${c.name}`, origFont) + 4 <= maxW;
        return (
          <div key={i} className="pointer-events-none absolute flex items-center overflow-hidden whitespace-nowrap rounded-[3px] bg-white px-0.5"
            style={{ left: (c.x0 - c.h * 0.15) * s, top: (c.y - c.h * 0.15) * s - (boxH - coverH) / 2, height: boxH, minWidth: Math.min(origW0, maxW), maxWidth: maxW }}>
            <span style={{ fontSize: readFont, fontWeight: 800, color: "#1C64F2", lineHeight: 1 }}>{name}</span>
            {showOrig && <span style={{ fontSize: origFont, fontWeight: 600, color: "#8B95A1", lineHeight: 1 }}>&nbsp;{c.name}</span>}
          </div>
        );
      })}
      {/* 앱에서 쓴 필기(2026-12-18): 앱 _StrokePainter와 같은 굵기·색(펜 2.6, 형광펜 12 · 노랑 45%) — 코드 위에 그림 */}
      {((ink && ink.length > 0) || cur) && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${page.width || 1000} ${page.height || 1000}`} preserveAspectRatio="none">
          {ink?.map((k) => k.pts.length < 4 ? null : (
            <path key={k.id} d={path(k.pts)} fill="none" stroke={k.hl ? "#FFD43B" : argb(k.color)} strokeOpacity={k.hl ? 0.45 : argbAlpha(k.color)}
              strokeWidth={k.hl ? 12 : 2.6} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {cur && cur.length >= 2 && (
            <path d={cur.length >= 4 ? path(cur) : `M${cur[0]} ${cur[1]}l0.01 0`} fill="none" stroke={tool === "hl" ? "#FFD43B" : argb(draw?.color ?? PEN_COLOR)} strokeOpacity={tool === "hl" ? 0.45 : 1}
              strokeWidth={tool === "hl" ? 12 : 2.6} strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
      )}
      {/* 도구를 고르면 악보 위에서 긋기(스크롤 대신) — 도구를 끄면 다시 스크롤 */}
      {tool && (
        <div className="absolute inset-0 touch-none" style={{ cursor: tool === "eraser" ? "cell" : tool === "text" ? "text" : "crosshair" }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      )}
      {/* 송폼 글자(2026-12-19): 끌어서 옮기기 · 두 번 눌러 고치기 · 지우개로 누르면 지우기 */}
      {w > 0 && notes?.map((n) => {
        if (edit?.id === n.id) return null;
        const pos = dragPos?.id === n.id ? dragPos : n;
        const can = !!draw && (draw.canEditNote?.(n) ?? false);
        const passive = tool === "pen" || tool === "hl";
        return (
          <div key={n.id} title={can ? "끌어서 옮기기 · 두 번 눌러 고치기" : n.name ? `${n.name}님이 쓴 글자` : undefined}
            onPointerDown={(e) => noteDown(e, n)} onPointerMove={noteMove} onPointerUp={(e) => noteUp(e, n)} onPointerCancel={(e) => noteUp(e, n)}
            onDoubleClick={() => { if (can && tool !== "eraser") openEdit({ id: n.id, x: n.x, y: n.y, text: n.text, bg: n.bg, size: n.size }); }}
            className={`absolute z-10 select-none whitespace-pre rounded-md border px-1.5 py-0.5 font-bold leading-tight shadow-sm ${passive ? "pointer-events-none" : can ? "touch-none" : ""} ${dragPos?.id === n.id ? "scale-105 shadow-md" : ""}`}
            style={{ left: pos.x * s, top: pos.y * s, fontSize: noteFont * (n.size || 1), background: (NOTE_BG[n.bg || "white"] || NOTE_BG.white)[0], color: (NOTE_BG[n.bg || "white"] || NOTE_BG.white)[1], borderColor: (NOTE_BG[n.bg || "white"] || NOTE_BG.white)[2],
              cursor: !can || passive ? "default" : tool === "eraser" ? "cell" : "grab", transition: "transform 120ms, box-shadow 120ms" }}>
            {n.text}
          </div>
        );
      })}
      {edit && w > 0 && (() => {
        const [bg, fg, bd] = NOTE_BG[edit.bg] || NOTE_BG.white;
        const left = Math.min(edit.x * s, Math.max(0, w - 230));
        return (
          <div className="absolute z-20 animate-in fade-in zoom-in-95 duration-150" style={{ left, top: edit.y * s }} onPointerDown={(e) => e.stopPropagation()}>
            <input autoFocus value={edit.text} placeholder="예) Intro → A → B ×2 → C"
              onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); commit(true); } }}
              onBlur={() => commit()}
              className="block rounded-md border-2 px-1.5 py-0.5 font-bold leading-tight shadow-lg outline-none placeholder:font-medium placeholder:opacity-50"
              style={{ fontSize: noteFont * edit.size, width: Math.max(230, (edit.text.length + 2) * noteFont * edit.size * 0.62), maxWidth: w, background: bg, color: fg, borderColor: bd }} />
            {/* 배경색(2026-12-19) — 눌러도 입력칸이 닫히지 않게 pointerdown 기본 동작 막음 */}
            <div className="mt-1.5 flex w-fit items-center gap-1.5 rounded-full bg-white px-2 py-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.14)]">
              {Object.entries(NOTE_BG).map(([k, [b2, , d2]]) => (
                <button key={k} type="button" aria-label={`배경색 ${k}`} onPointerDown={(e) => e.preventDefault()}
                  onClick={() => { lastNoteBg = k; setEdit({ ...edit, bg: k }); }}
                  className="h-5 w-5 rounded-full border transition-transform hover:scale-110"
                  style={{ background: b2, borderColor: k === "white" ? "#D1D6DB" : d2, boxShadow: edit.bg === k ? `0 0 0 2px #fff, 0 0 0 4px ${d2}` : undefined }} />
              ))}
              {/* 크기(2026-12-19): 가 가 가 가 — 작게 · 보통 · 크게 · 아주 크게 */}
              <span className="mx-1 h-4 w-px bg-[#E5E8EB]" />
              {NOTE_SIZES.map((z, zi) => (
                <button key={z} type="button" aria-label={["작게", "보통", "크게", "아주 크게"][zi]} title={["작게", "보통", "크게", "아주 크게"][zi]}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => { lastNoteSize = z; setEdit({ ...edit, size: z }); }}
                  className="flex h-6 min-w-6 items-center justify-center rounded-md px-1 font-extrabold leading-none transition-colors"
                  style={{ fontSize: 9 + zi * 2.5, background: edit.size === z ? "#191F28" : "transparent", color: edit.size === z ? "#fff" : "#4E5968" }}>가</button>
              ))}
            </div>
          </div>
        );
      })()}
      {w > 0 && overlay?.(s)}
    </div>
  );
}

// ── 악보 사진 미리 받기(2026-12-19) — 콘티를 열면 곡마다 악보를 미리 받아 둬서, 곡을 넘길 때 바로 뜨게
//  LOADED: 이 화면에서 이미 다 받은 악보 주소(다시 그릴 때 회색 깜빡임 · 서서히 나타나기 없이 바로)
const LOADED = new Set<string>();
// (2026-12-23) 받은 뒤에도 사진을 계속 잡아 둠 — 예전엔 받자마자 놓아서 브라우저가 메모리에서 버리면
//  악보 서버 설정(max-age=0) 때문에 곡을 넘길 때마다 서버에 다시 물어봐서(약 0.5~2초) 늦게 떴음.
//  잡아 두는 동안은 같은 주소를 다시 받지 않고 바로 그림. 너무 많아지면 오래된 것부터 놓음(최근 120장)
const KEEP = new Map<string, HTMLImageElement>();
const KEEP_MAX = 120;
export function preloadSheetUrls(urls: string[]) {
  for (const u of urls) {
    if (!u) continue;
    if (KEEP.has(u)) { const im = KEEP.get(u)!; KEEP.delete(u); KEEP.set(u, im); continue; } // 최근에 쓴 것으로
    const im = new Image();
    im.decoding = "async";
    im.onload = () => { LOADED.add(u); im.decode?.().catch(() => {}); };
    im.onerror = () => KEEP.delete(u);
    im.src = u;
    KEEP.set(u, im);
    while (KEEP.size > KEEP_MAX) { const old = KEEP.keys().next().value as string; KEEP.delete(old); LOADED.delete(old); }
  }
}
export function usePreloadSheets(urls: string[]) {
  const key = urls.join("|");
  useEffect(() => { preloadSheetUrls(urls); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

// 새 송폼 글자는 마지막에 고른 배경색으로(2026-12-19, 새로고침 전까지 기억)
let lastNoteBg = "white";
let lastNoteSize = 1;

// 앱 색(ARGB 숫자) → 웹 색(2026-12-18)
const argb = (c: number) => `#${((c >>> 0) & 0xFFFFFF).toString(16).padStart(6, "0")}`;
const argbAlpha = (c: number) => (((c >>> 0) >>> 24) & 255) / 255;

// 앱 필기 불러오기(2026-12-18) — 콘티 화면: 팀에 보이는 필기 + 내 필기 / 보관함 악보: 내 악보 필기
export function useSetlistInk(teamId: string | null, uid: string | undefined, setlistId: string | undefined) {
  const [ink, setInk] = useState<Ink[]>([]);
  useEffect(() => {
    setInk([]);
    if (!uid || !setlistId) return;
    return watchSetlistInk(teamId, uid, setlistId, setInk);
  }, [teamId, uid, setlistId]);
  return ink;
}
export function useSheetInk(uid: string | undefined, sheetId: string | undefined) {
  const [ink, setInk] = useState<Ink[]>([]);
  useEffect(() => {
    setInk([]);
    if (!uid || !sheetId) return;
    return watchSheetInk(uid, sheetId, setInk);
  }, [uid, sheetId]);
  return ink;
}
export const inkFor = (ink: Ink[], song: string, page: number) => ink.filter((k) => k.song === song && k.page === page);

// 송폼 글자 불러오기(2026-12-19)
export function useSetlistNotes(teamId: string | null, uid: string | undefined, setlistId: string | undefined) {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    setNotes([]);
    if (!uid || !setlistId) return;
    return watchSetlistNotes(teamId, uid, setlistId, setNotes);
  }, [teamId, uid, setlistId]);
  return notes;
}
export const notesFor = (notes: Note[], song: string, page: number) => notes.filter((n) => n.song === song && n.page === page);

// ── 코드 보는 방법(2026-12-19) — 앱 ChordModeToggle(sheet_view.dart) · 내 정보 "코드 보는 방법"(appState.chordView, 기본 둘 다 보기)과 같음
//  웹은 이 브라우저에 기억(localStorage). 한 화면에서 바꾸면 다른 악보 화면도 같이 바뀜
const CV_KEY = "kontion_chord_view";
const CV_EVENT = "kontion-chord-view";
const readCv = (): ChordMode => {
  try { const v = localStorage.getItem(CV_KEY); return v === "original" || v === "changed" ? v : "both"; } catch { return "both"; }
};
export function useChordView(): [ChordMode, (m: ChordMode) => void] {
  const [m, setM] = useState<ChordMode>(readCv);
  useEffect(() => {
    const on = () => setM(readCv());
    window.addEventListener(CV_EVENT, on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener(CV_EVENT, on); window.removeEventListener("storage", on); };
  }, []);
  const set = (v: ChordMode) => {
    try { localStorage.setItem(CV_KEY, v); } catch { /* 저장 못 해도 이번 화면은 바뀜 */ }
    setM(v);
    window.dispatchEvent(new Event(CV_EVENT));
  };
  return [m, set];
}
export const CHORD_MODES: { v: ChordMode; label: string }[] = [
  { v: "original", label: "원래 코드" }, { v: "both", label: "둘 다 보기" }, { v: "changed", label: "바꾼 코드만" },
];
// 3칸 토글: 고른 칸(검은색)이 스르륵 옮겨 감 — (2026-12-19) 흰 칸 → 검은 칸 · 글자 흰색, 움직임을 더 또렷하게
// onGray: 회색 바탕 화면(악보 보기 등)에서는 칸 바탕을 한 단계 진하게
export function ChordModeToggle({ mode, onChange, className = "", onGray }: { mode: ChordMode; onChange: (m: ChordMode) => void; className?: string; onGray?: boolean }) {
  const i = CHORD_MODES.findIndex((x) => x.v === mode);
  return (
    <div role="radiogroup" aria-label="코드 보는 방법" className={`relative grid h-10 grid-cols-3 rounded-xl p-1 ${className}`} style={{ background: onGray ? "#E5E8EB" : "#F2F4F6" }}>
      <span aria-hidden className="absolute bottom-1 left-1 top-1 rounded-lg shadow-[0_2px_8px_rgba(25,31,40,0.25)] transition-transform duration-[450ms] motion-reduce:transition-none"
        style={{ width: "calc((100% - 8px) / 3)", background: "#191F28", transform: `translateX(${Math.max(0, i) * 100}%)`, transitionTimingFunction: "cubic-bezier(0.34,1.25,0.5,1)" }} />
      {CHORD_MODES.map((x) => (
        <button key={x.v} type="button" role="radio" aria-checked={mode === x.v} onClick={() => onChange(x.v)}
          className="relative z-10 whitespace-nowrap px-3 text-[13px] transition-[color,transform] duration-300 active:scale-[0.94]"
          style={{ fontWeight: mode === x.v ? 700 : 500, color: mode === x.v ? "#FFFFFF" : "#8B95A1" }}>{x.label}</button>
      ))}
    </div>
  );
}

// ── 코드 글자 크기(2026-12-19) — 바꾼 코드가 너무 크거나 작을 때 직접 조절. 이 브라우저에 기억, 모든 악보 화면에 같이 적용
export const CHORD_SIZES = [0.7, 0.85, 1, 1.15, 1.3, 1.5];
const CS_KEY = "kontion_chord_size";
const CS_EVENT = "kontion-chord-size";
const readCs = () => { try { const v = Number(localStorage.getItem(CS_KEY)); return CHORD_SIZES.includes(v) ? v : 1; } catch { return 1; } };
export function useChordSize(): [number, (v: number) => void] {
  const [v, setV] = useState(readCs);
  useEffect(() => {
    const on = () => setV(readCs());
    window.addEventListener(CS_EVENT, on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener(CS_EVENT, on); window.removeEventListener("storage", on); };
  }, []);
  const set = (n: number) => {
    try { localStorage.setItem(CS_KEY, String(n)); } catch { /* 이번 화면만 */ }
    setV(n);
    window.dispatchEvent(new Event(CS_EVENT));
  };
  return [v, set];
}
// [작은 가] 100% [큰 가] — 가운데 숫자를 누르면 100%로
export function ChordSizeStepper({ value, onChange, onGray, className = "" }: { value: number; onChange: (v: number) => void; onGray?: boolean; className?: string }) {
  const i = Math.max(0, CHORD_SIZES.indexOf(value));
  const btn = "flex h-8 w-8 items-center justify-center rounded-lg font-extrabold transition active:scale-[0.92] disabled:opacity-30 hover:bg-white/70";
  return (
    <div className={`flex h-10 items-center rounded-xl p-1 ${className}`} style={{ background: onGray ? "#E5E8EB" : "#F2F4F6" }} role="group" aria-label="코드 글자 크기">
      <button type="button" className={btn} disabled={i === 0} onClick={() => onChange(CHORD_SIZES[i - 1])} aria-label="코드 글자 작게" title="코드 글자 작게"><span className="text-[11px]">가</span></button>
      <button type="button" onClick={() => onChange(1)} title="원래 크기로" className="w-11 text-center text-[12px] font-bold tabular-nums" style={{ color: value === 1 ? "#8B95A1" : "#191F28" }}>{Math.round(value * 100)}%</button>
      <button type="button" className={btn} disabled={i === CHORD_SIZES.length - 1} onClick={() => onChange(CHORD_SIZES[i + 1])} aria-label="코드 글자 크게" title="코드 글자 크게"><span className="text-[16px]">가</span></button>
    </div>
  );
}
