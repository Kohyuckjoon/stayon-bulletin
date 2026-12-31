// 콘티온 웹(2026-12-16) — 코드 바꾸기: AI 코드 읽기 + 픽셀 위치 맞춤 + 악보 저장
// 앱 stayon_worship/lib/core/chord_ocr.dart · ai_chords.dart · cloud.dart(saveSheet) 를 옮김
// AI 는 서버 함수 worshipReadChords(asia-northeast3)를 부름 — 웹에 AI 키를 두지 않음
import { getFunctions, httpsCallable } from "firebase/functions";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { doc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, storage } from "../../../../firebase";
import type { Chord, SheetPage } from "./data";
import { KEY_NAMES, noteIndex, guessKey } from "./transpose";

const CHORD_RE = /^[A-G](#|b)?(m|M|maj|min|dim|aug|sus|add|°|ø|\+)?[0-9]*((sus|add|maj|M|b|#|\+|-)?[0-9]+)*(\([^)]*\))?(\/[A-G](#|b)?)?$/;
export const normalizeChord = (raw: string) => raw.trim().replace(/♯|＃/g, "#").replace(/♭/g, "b").replace(/／/g, "/").replace(/ /g, "");
export const isChordText = (t: string) => t.length > 0 && t.length <= 12 && CHORD_RE.test(t);

export interface Picked { file: File; url: string; width: number; height: number }

/** 고른 파일 → 이미지 크기까지 */
export function loadPicked(file: File): Promise<Picked> {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => ok({ file, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => no(new Error("이미지를 열지 못했어요"));
    img.src = url;
  });
}

/** AI 로 보낼 이미지: 3.5MB 이하 jpg/png 는 그대로, 아니면 긴 변 2000px png */
async function prepareForAi(p: Picked): Promise<{ base64: string; mediaType: string }> {
  // (2026-12-19) 작은 사진(긴 변 1600px 미만)은 2000px로 키워서 보냄 — 코드 글씨가 작으면 AI가 빈 답([])을 줌
  const small = Math.max(p.width, p.height) < 1600;
  const ok = !small && (p.file.type === "image/png" || p.file.type === "image/jpeg") && p.file.size <= 3_500_000;
  let blob: Blob = p.file;
  if (!ok) {
    const scale = small ? 2000 / Math.max(p.width, p.height) : Math.min(1, 2000 / Math.max(p.width, p.height));
    const c = document.createElement("canvas");
    c.width = Math.round(p.width * scale); c.height = Math.round(p.height * scale);
    const img = await createImageBitmap(p.file);
    const cx = c.getContext("2d")!;
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high";
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height); // 투명 배경 PNG → 흰 바탕
    cx.drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
  }
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { base64: btoa(s), mediaType: ok ? p.file.type : "image/png" };
}

// ── 픽셀 도구 (chord_ocr.dart 그대로) ──
interface Gray { lum: Uint8Array; w: number; h: number }
async function toGray(p: Picked): Promise<Gray> {
  const img = await createImageBitmap(p.file);
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const lum = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = ((d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000) | 0;
  return { lum, w: c.width, h: c.height };
}
interface Comp { x0: number; y0: number; x1: number; y1: number }
function components(g: Gray, x0: number, y0: number, x1: number, y1: number): Comp[] {
  const cl = (v: number, m: number) => Math.max(0, Math.min(m - 1, v));
  x0 = cl(x0, g.w); x1 = cl(x1, g.w); y0 = cl(y0, g.h); y1 = cl(y1, g.h);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if (bw <= 0 || bh <= 0) return [];
  const dark = (x: number, y: number) => g.lum[(y0 + y) * g.w + x0 + x] < 150;
  const seen = new Uint8Array(bw * bh); const out: Comp[] = []; const st: number[] = [];
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const idx = y * bw + x;
    if (seen[idx] || !dark(x, y)) continue;
    const c = { x0: x, y0: y, x1: x, y1: y }; seen[idx] = 1; st.push(idx);
    while (st.length) {
      const p = st.pop()!; const px = p % bw, py = (p / bw) | 0;
      if (px < c.x0) c.x0 = px; if (px > c.x1) c.x1 = px; if (py < c.y0) c.y0 = py; if (py > c.y1) c.y1 = py;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const ni = ny * bw + nx; if (seen[ni] || !dark(nx, ny)) continue;
        seen[ni] = 1; st.push(ni);
      }
    }
    if ((c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1) >= 4) out.push({ x0: c.x0 + x0, y0: c.y0 + y0, x1: c.x1 + x0, y1: c.y1 + y0 });
  }
  return out;
}
function snapBox(g: Gray, b: number[]): number[] {
  const ax0 = b[0] / 1000 * g.w, ay0 = b[1] / 1000 * g.h, ax1 = b[2] / 1000 * g.w, ay1 = b[3] / 1000 * g.h;
  const bw = Math.max(4, ax1 - ax0), bh = Math.max(4, ay1 - ay0);
  const ex0 = ax0 - bw * 0.35, ex1 = ax1 + bw * 0.35, ey0 = ay0 - bh * 0.6, ey1 = ay1 + bh * 0.6;
  const picked = components(g, Math.floor(ex0), Math.floor(ey0), Math.ceil(ex1), Math.ceil(ey1)).filter((c) => {
    const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1, cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
    if (w > bw * 2 || h > bh * 2.2) return false;
    if (c.x0 <= Math.floor(ex0) || c.x1 >= Math.ceil(ex1) - 1) return false;
    return cx >= ex0 && cx <= ex1 && cy >= ey0 && cy <= ey1;
  });
  if (!picked.length) return [ax0, ay0, ax1, ay1];
  let x0 = picked[0].x0, y0 = picked[0].y0, x1 = picked[0].x1, y1 = picked[0].y1;
  for (const c of picked) { x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1); }
  if (x1 - x0 > bw * 2.2 || y1 - y0 > bh * 2.2) return [ax0, ay0, ax1, ay1];
  return [x0, y0, x1, y1];
}

export class AiError extends Error {}
export const NO_CHORDS = "이 사진에서 코드를 찾지 못했어요. 코드 글씨가 잘 보이게 크고 선명한 악보로 올려 주세요";

function parseAiJson(text: string): { title?: unknown; key?: unknown; c?: unknown } | null {
  const t = text.replace(/```(?:json)?/gi, "").trim();
  const tries: string[] = [];
  const o0 = t.indexOf("{"), o1 = t.lastIndexOf("}");
  if (o0 >= 0 && o1 > o0) tries.push(t.slice(o0, o1 + 1));
  const a0 = t.indexOf("["), a1 = t.lastIndexOf("]");
  if (a0 >= 0 && a1 > a0 && (o0 < 0 || a0 < o0)) tries.push(t.slice(a0, a1 + 1));
  for (const raw of tries) {
    for (const s of [raw, raw.replace(/,\s*([\]}])/g, "$1")]) {
      try {
        const v = JSON.parse(s);
        if (Array.isArray(v)) return v.length && Array.isArray(v[0]) ? { c: v } : (v[0] && typeof v[0] === "object" ? v[0] : null);
        if (v && typeof v === "object") return v;
      } catch { /* 다음 방법 */ }
    }
  }
  return null;
}

/** 악보 사진 → 코드(픽셀 위치) · 원래 키 · 제목 */
// (2026-12-23) teamId: 팀 화면이면 팀 포인트에서 빠지게 서버에 팀을 알려 줌(앱 readChordsPaid 와 같음).
//  예전엔 안 보내서 팀 화면에서도 개인 포인트에서 빠졌음
export async function readChords(p: Picked, onStep?: (n: number) => void, teamId?: string | null): Promise<{ chords: Chord[]; key: string; title: string }> {
  onStep?.(1);
  const img = await prepareForAi(p);
  onStep?.(2);
  let text = "";
  try {
    const fn = httpsCallable<{ image: string; mediaType: string; teamId?: string }, { text: string }>(getFunctions(auth.app, "asia-northeast3"), "worshipReadChords", { timeout: 180_000 });
    text = (await fn({ image: img.base64, mediaType: img.mediaType, ...(teamId ? { teamId } : {}) })).data.text || "";
  } catch (e) {
    const code = (e as { code?: string }).code || "";
    console.error("[코드 찾기]", e);
    if (code.endsWith("failed-precondition")) throw new AiError("포인트를 다 썼어요"); // (2026-12-23) 서버: 포인트 모자람
    const msg = (e as Error).message || "";
    // 서버 함수가 아직 없으면 not-found 또는 메시지 없는 internal 로 옴
    if (code.endsWith("not-found") || /^internal$/i.test(msg)) throw new AiError("AI 코드 찾기가 아직 준비되지 않았어요");
    if (code.endsWith("unauthenticated")) throw new AiError("다시 로그인해 주세요");
    throw new AiError(/[가-힣]/.test(msg) ? msg : "코드를 읽지 못했어요. 다시 해 주세요");
  }
  onStep?.(3);
  // (2026-12-19) AI 답 읽기를 너그럽게: ```json 감싸기 · 끝 쉼표 · 배열만 온 답도 받음. 그래도 안 되면 답 앞부분을 콘솔에 남김(원인 확인용)
  // (2026-12-19) AI가 빈 답([] · {"c":[]})을 주면 = 이 사진에서 코드를 못 찾음 → 다시 해도 같으니 사진을 바꾸도록 안내
  if (/^\s*\[\s*\]\s*$/.test(text)) throw new AiError(NO_CHORDS);
  const data = parseAiJson(text);
  if (!data) {
    console.error("[코드 찾기] AI 답을 읽지 못함", text.length, text.slice(0, 600));
    throw new AiError("코드를 읽지 못했어요. 다시 해 주세요");
  }
  const g = await toGray(p);
  const chords: Chord[] = [];
  for (const e of Array.isArray(data.c) ? data.c : []) {
    if (!Array.isArray(e) || e.length < 5 || typeof e[0] !== "string") continue;
    const name = normalizeChord(e[0]);
    const box = e.slice(1, 5).filter((n: unknown) => typeof n === "number") as number[];
    if (!isChordText(name) || box.length !== 4) continue;
    const b = snapBox(g, box);
    const unsure = e.length > 5 && e[5] === 0;
    const alts = e.length > 6 && Array.isArray(e[6]) ? (e[6] as unknown[]).filter((a): a is string => typeof a === "string").map(normalizeChord).filter(isChordText) : [];
    chords.push({ name, x0: b[0], x1: b[2], y: b[1], h: Math.max(4, b[3] - b[1]), ...(unsure ? { unsure: true } : {}), ...(alts.length ? { alts } : {}) });
  }
  chords.sort((a, b) => { const dy = a.y - b.y; return Math.abs(dy) > a.h * 0.8 ? dy : a.x0 - b.x0; });
  if (!chords.length) throw new AiError(NO_CHORDS);
  const k = typeof data.key === "string" ? noteIndex(normalizeChord(data.key)) : -1;
  const key = k >= 0 ? KEY_NAMES[k] : guessKey(chords.map((c) => c.name));
  const title = typeof data.title === "string" ? data.title.trim() : "";
  return { chords, key, title };
}

/** 악보 저장: 사진은 Storage, 정보는 Firestore (앱 saveSheet 과 같은 모양) */
export async function saveSheet(space: [string, string], uid: string, p: Picked, page: Omit<SheetPage, "url">, title: string, origKey: string, key: string): Promise<string> {
  if (import.meta.env.DEV && /wrdemo/.test(window.location.search)) throw new Error("demo: 저장 안 함");
  const id = String(Date.now());
  // jpg·png 가 아니면(heic·webp 등) png 로 바꿔서 올림 — 앱이 jpg/png 만 읽음
  let blob: Blob = p.file;
  if (p.file.type !== "image/png" && p.file.type !== "image/jpeg") {
    const c = document.createElement("canvas"); c.width = p.width; c.height = p.height;
    c.getContext("2d")!.drawImage(await createImageBitmap(p.file), 0, 0);
    blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
  }
  const png = blob.type === "image/png";
  const r = ref(storage, `${space[0]}/${space[1]}/sheets/${id}/p0.${png ? "png" : "jpg"}`);
  await uploadBytes(r, blob, { contentType: png ? "image/png" : "image/jpeg" });
  const url = await getDownloadURL(r);
  const chords = page.chords.map((c) => ({ name: c.name, x0: c.x0, x1: c.x1, y: c.y, h: c.h, ...(c.unsure ? { unsure: true } : {}), ...(c.alts?.length ? { alts: c.alts } : {}) }));
  await setDoc(doc(db, ...space, "sheets", id), {
    title, by: uid, origKey, key,
    pages: [{ url, width: page.width, height: page.height, chords, analyzed: page.analyzed }],
    updatedAt: serverTimestamp(),
  });
  return id;
}

// (2026-12-23) 이미 올라간 악보 한 장(주소)의 코드 찾기 — 악보 보기 · 같이 넘기기에서 키를 바꿀 때(앱 _ensureChords · readChordsPaid)
//  악보 저장소가 콘티온 웹 주소에서 사진 읽기를 허용해야 함(저장소 CORS: worship.stayon-platform.com · localhost:5173)
export async function readSheetUrl(url: string, teamId?: string | null): Promise<{ chords: Chord[]; key: string }> {
  let blob: Blob;
  try { blob = await (await fetch(url)).blob(); }
  catch (e) { console.error("[코드 찾기] 악보 사진 받기 실패", e); throw new AiError("악보 사진을 받지 못했어요. 다시 해 주세요"); }
  const name = url.split("?")[0].toLowerCase().endsWith(".png") ? "p.png" : "p.jpg";
  const pic = await loadPicked(new File([blob], name, { type: blob.type || (name.endsWith("png") ? "image/png" : "image/jpeg") }));
  try { const r = await readChords(pic, undefined, teamId); return { chords: r.chords, key: r.key }; }
  finally { URL.revokeObjectURL(pic.url); }
}
// (2026-12-23) 찾은 코드를 보관함 악보에 저장(원래 악보 그림은 그대로, 코드 정보만 더함 — 앱 Cloud.saveSheet 와 같은 칸)
// (2026-12-23) key: 악보 키가 비어 있었으면 찾은 원래 키로(앱 Cloud.saveSheet key: sh.key.isEmpty ? newOrig : sh.key)
export async function saveSheetChords(space: [string, string], sheetId: string, pages: SheetPage[], origKey: string, key?: string) {
  if (import.meta.env.DEV && /wrdemo/.test(window.location.search)) throw new Error("demo: 저장 안 함");
  await updateDoc(doc(db, ...space, "sheets", sheetId), {
    origKey, ...(key ? { key } : {}),
    pages: pages.map((g) => ({
      url: g.url, width: g.width, height: g.height, analyzed: g.analyzed,
      chords: g.chords.map((c) => ({ name: c.name, x0: c.x0, x1: c.x1, y: c.y, h: c.h, ...(c.unsure ? { unsure: true } : {}), ...(c.alts?.length ? { alts: c.alts } : {}) })),
    })),
    updatedAt: serverTimestamp(),
  });
}

/** (2026-12-23) 남은 포인트(앱 Points.refresh → 서버 worshipPoints 그대로). 못 읽으면 null = 막지 않음(앱과 같음) */
export async function readPoints(teamId?: string | null): Promise<number | null> {
  try {
    const fn = httpsCallable<{ teamId?: string }, { points?: number }>(getFunctions(auth.app, "asia-northeast3"), "worshipPoints", { timeout: 10_000 });
    const v = (await fn(teamId ? { teamId } : {})).data.points;
    return typeof v === "number" ? v : null;
  } catch (e) {
    console.error("[포인트] 서버 읽기 실패", e);
    return null;
  }
}
