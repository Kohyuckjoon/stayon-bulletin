import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { useSearchParams } from "react-router";
import { useSmoothNavigate as useNavigate } from "../../../utils/smoothNavigate";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Pause, Play, RotateCcw, Copy, Plus, Trash2, Check, Download, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { auth, db } from "../../../firebase";
import { ComingSoonGate } from "../../components/ComingSoonGate";
import { SidebarItem } from "../../components/EditorSidebar";

// 설교 쇼츠 만들기(2026-11-29) — /admin/shorts
// 흐름: 1. 유튜브 링크 넣기 → [AI로 쇼츠 자동 만들기] (서버가 유튜브 자막을 가져와 AI가 최대 10개 완성)
//       2. 만들어진 쇼츠 중 올릴 것 고르기(직접 구간 추가도 가능)
//       3. 고른 쇼츠 다듬기(제목 · 자막 · 썸네일 · 올릴 문구 · 설교 화면 자리) — 자동으로 채워져 있고 고칠 수 있음
//       4. 내려받기(썸네일 · 문구 복사 · 영상 파일)
// 만든 내용은 이 컴퓨터(localStorage)에 자동 저장. 아직 "준비중" 잠금(운영자만 풀어서 사용)

type Caption = { id: string; start: number; end: number; style: "normal" | "key"; text: string; key?: string };
type Seg = { t: number; text: string };
type Hook = { start: number; end: number; title1: string; title2: string; hookLine: string; keyword: string; keyLabel: string; reason: string };
type ThumbPick = "mq1" | "mq2" | "mq3" | "maxresdefault";
type Short = {
  id: string; start: number; end: number; title1: string; title2: string; captions: Caption[];
  hookLine: string; reason: string; manual?: boolean; picked: boolean;
  thumb: ThumbPick; ytTitle: string | null; ytDesc: string | null; // null이면 자동 문구
};
type Draft = {
  url: string; videoId: string; videoTitle: string;
  sermonTitle: string; scripture: string; preacher: string; bandSub: string;
  zoom: number; fx: number; fy: number; // 설교 화면 자리(모든 쇼츠 공통): 확대 배율, 가로·세로 위치(0~1)
  segs: Seg[]; shorts: Short[]; cur: string | null;
};
const MAX_LEN = 60;
const EMPTY: Draft = {
  url: "", videoId: "", videoTitle: "", sermonTitle: "", scripture: "", preacher: "", bandSub: "주일예배",
  zoom: 1, fx: 0.5, fy: 0.3, segs: [], shorts: [], cur: null,
};
type Step = "video" | "pick" | "edit" | "export";
const STEPS: { key: Step; label: string; sub: string }[] = [
  { key: "video", label: "1. 영상 넣기", sub: "유튜브 링크 → 자동 만들기" },
  { key: "pick", label: "2. 쇼츠 고르기", sub: "AI가 만든 쇼츠 최대 10개" },
  { key: "edit", label: "3. 다듬기", sub: "제목 · 자막 · 썸네일 · 문구" },
  { key: "export", label: "4. 내려받기", sub: "썸네일 · 문구 · 영상" },
];
const THUMBS: { key: ThumbPick; label: string }[] = [
  { key: "mq1", label: "장면 1" }, { key: "mq2", label: "장면 2" }, { key: "mq3", label: "장면 3" }, { key: "maxresdefault", label: "대표 이미지" },
];

// 화면 비율(9:16)은 360×640 기준으로 그리고 폭에 맞춰 늘림. 영상 파일·썸네일은 3배(1080×1920)
const BASE_W = 360, BASE_H = 640, TOP_H = 134, BOTTOM_H = 72;
const VID_H = BASE_H - TOP_H - BOTTOM_H;
const VID_ASPECT = BASE_W / VID_H;
const YELLOW = "#FFD54A";

export const ytIdFrom = (input: string): string => {
  const m = input.trim().match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/);
  if (m) return m[1];
  return /^[a-zA-Z0-9_-]{11}$/.test(input.trim()) ? input.trim() : "";
};
const fmt = (sec: number) => {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
};
const parseTime = (v: string): number | null => {
  const parts = v.trim().split(":").map((x) => x.trim());
  if (!parts.length || parts.some((x) => x === "" || isNaN(Number(x)))) return null;
  return parts.reduce((acc, x) => acc * 60 + Number(x), 0);
};
const scriptureTag = (s: string) => {
  const m = s.trim().match(/^([가-힣A-Za-z]+)\s*(\d+)/);
  if (!m) return "";
  return `#${m[1]}${m[2]}${m[1] === "시편" ? "편" : "장"}`;
};
const uidKey = (uid: string) => `stayon_shorts_v2_${uid}`;
const HOOKS_URL = "https://asia-northeast3-stayonsbplatform.cloudfunctions.net/suggestShortsHooks";
const thumbUrl = (id: string, k: ThumbPick) => `https://i.ytimg.com/vi/${id}/${k}.jpg`;

// 유튜브 [스크립트 표시]에서 복사한 글 → [{초, 글}] (자동으로 못 가져왔을 때만 씀)
export function parseTranscript(raw: string): Seg[] {
  const out: Seg[] = [];
  let cur: Seg | null = null;
  const ts = /^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*(.*)$/;
  for (const line0 of raw.split(/\r?\n/)) {
    const line = line0.trim();
    if (!line) continue;
    if (/^(\d+\s*시간\s*)?(\d+\s*분\s*)?(\d+\s*초)?$/.test(line.replace(/,/g, "")) && /[분초]/.test(line)) continue;
    const m = line.match(ts);
    if (m) {
      if (cur && cur.text) out.push(cur);
      cur = { t: m[1].split(":").reduce((a, x) => a * 60 + Number(x), 0), text: m[2].trim() };
    } else if (cur) {
      cur.text = cur.text ? `${cur.text} ${line}` : line;
    }
  }
  if (cur && cur.text) out.push(cur);
  return out.filter((x, i) => i === 0 || x.t >= out[i - 1].t);
}
const segsFromLines = (lines: string[]): Seg[] => lines.map((l) => { const m = l.match(/^\[(\d+)\]\s*(.*)$/); return m ? { t: Number(m[1]), text: m[2] } : null; }).filter((x): x is Seg => !!x && !!x.text);

// 구간 안의 자막 줄로 쇼츠 자막을 만듦. 핵심 단어가 처음 나오는 줄은 [핵심 단어] 자막으로
function captionsFromSegs(segs: Seg[], start: number, end: number, keyword = "", keyLabel = ""): Caption[] {
  const inRange = segs.filter((x) => x.t >= start && x.t < end);
  let keyUsed = false;
  return inRange.map((x, i) => {
    const next = inRange[i + 1]?.t ?? end;
    const base = { id: `${x.t}-${i}`, start: x.t, end: Math.max(x.t + 0.5, Math.min(next, end)) };
    if (!keyUsed && keyword && x.text.includes(keyword)) {
      keyUsed = true;
      return { ...base, style: "key" as const, text: keyLabel, key: keyword };
    }
    return { ...base, style: "normal" as const, text: x.text };
  });
}

declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }
let ytLoading: Promise<any> | null = null;
function loadYT(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!ytLoading) {
    ytLoading = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    });
  }
  return ytLoading;
}

function Highlighted({ text, color }: { text: string; color: string }) {
  const parts = text.split(/(\*[^*]+\*)/g);
  return <>{parts.map((p, i) => p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <span key={i} style={{ color }}>{p.slice(1, -1)}</span> : <span key={i}>{p}</span>)}</>;
}

// 9:16 화면(제목 띠 · 영상 · 자막 · 교회 띠). video 자리에 플레이어나 사진을 끼움
function ShortsFrame({ width, d, s, t, churchName, video }: { width: number; d: Draft; s: Short | null; t: number; churchName: string; video: ReactNode }) {
  const k = width / BASE_W;
  const cap = s?.captions.find((c) => t >= c.start && t < c.end);
  const vw = BASE_W * k, vh = VID_H * k;
  const ph = vh * d.zoom, pw = ph * 16 / 9;
  return (
    <div style={{ position: "relative", width, height: BASE_H * k, background: "#000", overflow: "hidden", fontFamily: "'Pretendard', 'Noto Sans KR', sans-serif" }}>
      <div style={{ position: "absolute", left: 0, top: TOP_H * k, width: vw, height: vh, overflow: "hidden", background: "linear-gradient(160deg,#3a3a3a,#111)" }}>
        <div style={{ position: "absolute", width: pw, height: ph, left: -(pw - vw) * d.fx, top: -(ph - vh) * d.fy, pointerEvents: "none" }}>{video}</div>
        {cap && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 22 * k, display: "flex", flexDirection: "column", alignItems: "center", padding: `0 ${16 * k}px`, textAlign: "center" }}>
            {cap.style === "key" ? (
              <>
                {cap.text && <span style={{ background: "rgba(0,0,0,.82)", color: "white", fontWeight: 800, fontSize: 15 * k, padding: `${4 * k}px ${10 * k}px`, borderRadius: 6 * k, lineHeight: 1.35 }}>{cap.text}</span>}
                <span style={{ marginTop: 4 * k, color: "#F0524F", fontWeight: 900, fontSize: 46 * k, lineHeight: 1.1, WebkitTextStroke: `${2 * k}px #FFE3E0`, paintOrder: "stroke fill", textShadow: `0 ${3 * k}px ${6 * k}px rgba(0,0,0,.45)` } as CSSProperties}>{cap.key}</span>
              </>
            ) : (
              <span style={{ background: "rgba(0,0,0,.85)", color: "white", fontWeight: 800, fontSize: 18 * k, padding: `${6 * k}px ${12 * k}px`, borderRadius: 8 * k, lineHeight: 1.4, whiteSpace: "pre-line" }}>
                <Highlighted text={cap.text} color={YELLOW} />
              </span>
            )}
          </div>
        )}
      </div>
      <div style={{ position: "absolute", left: 0, top: 0, width: vw, height: TOP_H * k, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: `0 ${14 * k}px`, lineHeight: 1.18, fontWeight: 900, fontSize: 29 * k, letterSpacing: "-0.02em" }}>
        <span style={{ color: "white" }}>{s?.title1 || ""}</span>
        <span style={{ color: YELLOW }}>{s?.title2 || ""}</span>
      </div>
      <div style={{ position: "absolute", left: 0, bottom: 0, width: vw, height: BOTTOM_H * k, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 * k }}>
        <span style={{ color: YELLOW, fontWeight: 700, fontSize: 18 * k }}>✝</span>
        <span style={{ color: YELLOW, fontWeight: 900, fontSize: 18 * k }}>{churchName || "교회 이름"}</span>
        {d.bandSub && <span style={{ color: "#BDBDBD", fontWeight: 600, fontSize: 12 * k }}>{d.bandSub}</span>}
      </div>
    </div>
  );
}

// 썸네일(1080×1920): 고른 장면 + 제목 띠 + 교회 띠
function loadImg(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function drawThumb(cv: HTMLCanvasElement, img: HTMLImageElement | null, d: Draft, s: Short, churchName: string) {
  const W = 1080, H = 1920, k = 3;
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d"); if (!g) return;
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const vy = TOP_H * k, vh = VID_H * k;
  if (img) {
    g.save(); g.beginPath(); g.rect(0, vy, W, vh); g.clip();
    const ph = vh * d.zoom, pw = ph * 16 / 9;
    g.drawImage(img, -(pw - W) * d.fx, vy - (ph - vh) * d.fy, pw, ph);
    g.restore();
  }
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `900 ${29 * k}px Pretendard, 'Noto Sans KR', sans-serif`;
  const lh = 29 * k * 1.18, cy = (TOP_H * k) / 2;
  g.fillStyle = "#fff"; g.fillText(s.title1, W / 2, cy - lh / 2, W - 60);
  g.fillStyle = YELLOW; g.fillText(s.title2, W / 2, cy + lh / 2, W - 60);
  const by = H - (BOTTOM_H * k) / 2;
  g.font = `900 ${18 * k}px Pretendard, 'Noto Sans KR', sans-serif`;
  const name = `✝  ${churchName || "교회 이름"}`;
  g.font = `600 ${12 * k}px Pretendard, 'Noto Sans KR', sans-serif`;
  const subW = d.bandSub ? g.measureText(d.bandSub).width + 24 : 0;
  g.font = `900 ${18 * k}px Pretendard, 'Noto Sans KR', sans-serif`;
  const nameW = g.measureText(name).width;
  const x0 = (W - nameW - subW) / 2;
  g.textAlign = "left"; g.fillStyle = YELLOW; g.fillText(name, x0, by);
  if (d.bandSub) { g.font = `600 ${12 * k}px Pretendard, 'Noto Sans KR', sans-serif`; g.fillStyle = "#BDBDBD"; g.fillText(d.bandSub, x0 + nameW + 24, by); }
}
function ThumbCanvas({ d, s, churchName, width }: { d: Draft; s: Short; churchName: string; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ d, s, churchName });
  latest.current = { d, s, churchName };
  // 미리보기 시간이 흐를 때마다 다시 그리지 않게, 그림에 들어가는 값이 바뀔 때만 다시 그림
  const sig = [d.videoId, s.thumb, s.title1, s.title2, d.zoom, d.fx, d.fy, d.bandSub, churchName].join("|");
  useEffect(() => {
    let dead = false;
    const { d: dd, s: ss, churchName: cn } = latest.current;
    const src = thumbUrl(dd.videoId, ss.thumb);
    loadImg(src, true).catch(() => loadImg(src, false)).catch(() => null).then((img) => { if (!dead && ref.current) drawThumb(ref.current, img, dd, ss, cn); });
    return () => { dead = true; };
  }, [sig]);
  return <canvas ref={ref} style={{ width, height: width * 16 / 9, display: "block", borderRadius: 10, background: "#000" }} />;
}
async function downloadThumb(d: Draft, s: Short, churchName: string, name: string) {
  try {
    const img = await loadImg(thumbUrl(d.videoId, s.thumb), true);
    const cv = document.createElement("canvas");
    drawThumb(cv, img, d, s, churchName);
    const blob: Blob | null = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92));
    if (!blob) throw new Error();
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch { toast.error("썸네일을 저장하지 못했어요."); }
}

function TimeInput({ value, onChange, className }: { value: number; onChange: (v: number) => void; className?: string }) {
  const [txt, setTxt] = useState(fmt(value));
  useEffect(() => { setTxt(fmt(value)); }, [value]);
  return (
    <input value={txt} onChange={(e) => setTxt(e.target.value)}
      onBlur={() => { const v = parseTime(txt); if (v === null) setTxt(fmt(value)); else onChange(v); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      className={`h-10 rounded-xl border border-slate-200 bg-white px-3 text-center text-[15px] font-bold tabular-nums outline-none focus:border-blue-400 ${className || "w-24"}`} />
  );
}

const card = "rounded-[1.5rem] border border-gray-200 bg-white p-5 shadow-sm";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const btnNavy = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B3A6B] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#15305a] disabled:opacity-40";
const inputCls = "h-10 rounded-xl border border-slate-200 px-3 text-[14px] outline-none focus:border-blue-400";

export function ShortsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [uid, setUid] = useState<string | null>(null);
  const [churchName, setChurchName] = useState("");
  const [d, setD] = useState<Draft>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState<Step>("video");
  const [urlInput, setUrlInput] = useState("");

  useEffect(() => { document.title = "설교 쇼츠 만들기 | 스테이온"; }, []);
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    if (!u) { navigate("/login"); return; }
    setUid(u.uid);
    try { const sn = await getDoc(doc(db, "users", u.uid)); setChurchName((sn.data()?.churchName as string) || ""); } catch { /* 이름 없이 */ }
    let saved: Draft = EMPTY;
    try { const raw = localStorage.getItem(uidKey(u.uid)); if (raw) saved = { ...EMPTY, ...JSON.parse(raw) }; } catch { /* 새로 */ }
    const pt = params.get("title"), ps = params.get("scripture"), pp = params.get("preacher");
    if (pt || ps || pp) saved = { ...saved, sermonTitle: pt || saved.sermonTitle, scripture: ps || saved.scripture, preacher: pp || saved.preacher };
    setD(saved); setUrlInput(saved.url); setLoaded(true);
  }), [navigate, params]);

  useEffect(() => {
    if (!uid || !loaded) return;
    const h = setTimeout(() => { try { localStorage.setItem(uidKey(uid), JSON.stringify(d)); } catch { /* 저장 못 해도 화면은 계속 */ } }, 400);
    return () => clearTimeout(h);
  }, [d, uid, loaded]);

  const up = useCallback((patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch })), []);
  const cur = d.shorts.find((x) => x.id === d.cur) || null;
  const picked = d.shorts.filter((x) => x.picked);
  const upShort = (id: string, patch: Partial<Short>) => setD((p) => ({ ...p, shorts: p.shorts.map((x) => x.id === id ? { ...x, ...patch } : x) }));

  // ── 플레이어(오른쪽 미리보기)
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [t, setT] = useState(0);
  const [duration, setDuration] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const rangeRef = useRef({ start: 0, end: 30, loop: true });
  rangeRef.current.start = cur?.start ?? 0; rangeRef.current.end = cur?.end ?? 30;
  rangeRef.current.loop = !!cur && !(step === "pick" && manualOpen);

  useEffect(() => {
    if (!d.videoId || !hostRef.current) return;
    let dead = false;
    setReady(false); setPlaying(false); setStarted(false);
    const host = hostRef.current;
    host.innerHTML = "";
    const el = document.createElement("div");
    host.appendChild(el);
    loadYT().then((YT) => {
      if (dead) return;
      playerRef.current = new YT.Player(el, {
        videoId: d.videoId, width: "100%", height: "100%",
        playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0, start: Math.floor(rangeRef.current.start) },
        events: {
          onReady: (e: any) => { if (dead) return; setReady(true); setDuration(e.target.getDuration() || 0); e.target.seekTo(rangeRef.current.start, true); e.target.pauseVideo(); },
          onStateChange: (e: any) => { setPlaying(e.data === 1); if (e.data === 1) { setStarted(true); setDuration(e.target.getDuration() || 0); } },
        },
      });
    });
    return () => { dead = true; try { playerRef.current?.destroy(); } catch { /* 이미 없음 */ } playerRef.current = null; host.innerHTML = ""; };
  }, [d.videoId]);

  useEffect(() => {
    if (!ready) return;
    const h = setInterval(() => {
      const p = playerRef.current; if (!p?.getCurrentTime) return;
      const now = p.getCurrentTime() as number;
      const { start, end, loop } = rangeRef.current;
      if (loop && p.getPlayerState?.() === 1 && (now >= end || now < start - 1)) p.seekTo(start, true);
      setT(now);
    }, 120);
    return () => clearInterval(h);
  }, [ready]);

  const seek = (sec: number) => { const p = playerRef.current; if (!p?.seekTo) return; p.seekTo(Math.max(0, sec), true); setT(Math.max(0, sec)); };
  const togglePlay = () => {
    const p = playerRef.current; if (!p) return;
    if (playing) { p.pauseVideo(); return; }
    const now = p.getCurrentTime?.() || 0;
    if (rangeRef.current.loop && (now < rangeRef.current.start || now >= rangeRef.current.end)) p.seekTo(rangeRef.current.start, true);
    p.playVideo();
  };
  const playShort = (s: Short) => { up({ cur: s.id }); rangeRef.current.start = s.start; rangeRef.current.end = s.end; seek(s.start); playerRef.current?.playVideo(); };

  // ── 1. 영상 넣기
  const loadVideo = async (): Promise<string> => {
    const id = ytIdFrom(urlInput);
    if (!id) { toast.error("유튜브 영상 링크를 확인해 주세요."); return ""; }
    if (id === d.videoId) return id;
    let title = "";
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`);
      if (r.ok) title = (await r.json()).title || "";
    } catch { /* 제목 없이 */ }
    up({ url: urlInput.trim(), videoId: id, videoTitle: title, segs: [], shorts: [], cur: null });
    return id;
  };

  const [busy, setBusy] = useState(false);
  const [needPaste, setNeedPaste] = useState(false);
  const [scriptRaw, setScriptRaw] = useState("");
  const makeShorts = async (pastedSegs?: Seg[]) => {
    const id = await loadVideo(); if (!id) return;
    if (d.shorts.length && !window.confirm("지금 만든 쇼츠를 지우고 다시 만들까요?")) return;
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const body = pastedSegs
        ? { transcript: pastedSegs.map((x) => `[${x.t}] ${x.text}`).join("\n"), title: d.sermonTitle }
        : { videoId: id, title: d.sermonTitle };
      const r = await fetch(HOOKS_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 422 && j.error === "NO_TRANSCRIPT") { setNeedPaste(true); toast.error("이 영상의 자막을 가져오지 못했어요. 아래 방법으로 자막을 붙여넣어 주세요."); return; }
      if (!r.ok) throw new Error(j.error || "쇼츠를 만들지 못했어요.");
      const segs = pastedSegs || segsFromLines(j.lines || []);
      const hooks: Hook[] = (j.result?.hooks || []).filter((h: Hook) => h.end > h.start).slice(0, 10);
      const shorts: Short[] = hooks.map((h, i) => {
        const end = Math.min(h.end, h.start + MAX_LEN);
        return {
          id: `ai-${Date.now()}-${i}`, start: h.start, end, title1: h.title1, title2: h.title2,
          captions: captionsFromSegs(segs, h.start, end, h.keyword, h.keyLabel), hookLine: h.hookLine, reason: h.reason,
          picked: false, thumb: "mq2", ytTitle: null, ytDesc: null,
        };
      });
      up({ segs, shorts, cur: shorts[0]?.id || null });
      setNeedPaste(false);
      if (!shorts.length) { toast.error("알맞은 구간을 찾지 못했어요. 직접 구간을 골라 주세요."); setManualOpen(true); }
      else toast.success(`쇼츠 ${shorts.length}개를 만들었어요. 올릴 것을 골라 주세요.`);
      setStep("pick");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "쇼츠를 만들지 못했어요.");
    } finally { setBusy(false); }
  };

  // ── 2. 직접 구간 추가
  const [mStart, setMStart] = useState(0);
  const [mEnd, setMEnd] = useState(30);
  const mLen = mEnd - mStart;
  const addManual = () => {
    if (mLen <= 0 || mLen > MAX_LEN) { toast.error(`구간은 1~${MAX_LEN}초로 골라 주세요.`); return; }
    const s: Short = {
      id: `m-${Date.now()}`, start: mStart, end: mEnd, title1: "", title2: "", captions: captionsFromSegs(d.segs, mStart, mEnd),
      hookLine: "", reason: "직접 고른 구간", manual: true, picked: true, thumb: "mq2", ytTitle: null, ytDesc: null,
    };
    up({ shorts: [...d.shorts, s], cur: s.id });
    setManualOpen(false);
    toast.success("쇼츠를 추가했어요. 3단계에서 제목을 넣어 주세요.");
  };

  // ── 자동 문구
  const autoTitle = useCallback((s: Short) => {
    const tags = [scriptureTag(d.scripture), churchName ? `#${churchName.replace(/\s+/g, "")}` : "", "#shorts"].filter(Boolean).join(" ");
    return `${[s.title1, s.title2].filter(Boolean).join(" ")} ${tags}`.trim();
  }, [d.scripture, churchName]);
  const autoDesc = useCallback((s: Short) => {
    const lines = [[churchName, d.bandSub, d.scripture ? `본문 ${d.scripture}` : ""].filter(Boolean).join(" · ")];
    if (d.sermonTitle) lines.push(`설교 「${d.sermonTitle.replace(/\n/g, " ")}」${d.preacher ? ` ${d.preacher}` : ""}`);
    if (d.videoId) lines.push(`전체 설교 보기: https://youtu.be/${d.videoId}?t=${Math.floor(s.start)}`);
    return lines.join("\n");
  }, [churchName, d.bandSub, d.scripture, d.sermonTitle, d.preacher, d.videoId]);
  const titleOf = (s: Short) => s.ytTitle ?? autoTitle(s);
  const descOf = (s: Short) => s.ytDesc ?? autoDesc(s);
  const copy = async (txt: string) => { try { await navigator.clipboard.writeText(txt); toast.success("복사했어요."); } catch { toast.error("복사하지 못했어요."); } };

  const back = () => { if (window.opener) window.close(); else navigate("/admin"); };
  const resetAll = () => {
    if (!window.confirm("지금 만든 내용을 지우고 새로 만들까요? (설교 화면 자리는 그대로 둬요)")) return;
    setD({ ...EMPTY, zoom: d.zoom, fx: d.fx, fy: d.fy, bandSub: d.bandSub }); setUrlInput(""); setStep("video"); setNeedPaste(false);
  };

  // ── 설교 화면 자리(모든 쇼츠 공통)
  const cropRef = useRef<HTMLDivElement>(null);
  const boxW = Math.min(1, (VID_ASPECT / (16 / 9)) / d.zoom), boxH = 1 / d.zoom;
  const dragCrop = (e: RPointerEvent) => {
    const el = cropRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const move = (cx: number, cy: number) => {
      const x = (cx - r.left) / r.width, y = (cy - r.top) / r.height;
      up({
        fx: boxW >= 1 ? 0.5 : Math.min(1, Math.max(0, (x - boxW / 2) / (1 - boxW))),
        fy: boxH >= 1 ? 0.5 : Math.min(1, Math.max(0, (y - boxH / 2) / (1 - boxH))),
      });
    };
    move(e.clientX, e.clientY);
    const mm = (ev: PointerEvent) => move(ev.clientX, ev.clientY);
    const uu = () => { window.removeEventListener("pointermove", mm); window.removeEventListener("pointerup", uu); };
    window.addEventListener("pointermove", mm); window.addEventListener("pointerup", uu);
  };

  const addCaption = (s: Short, style: Caption["style"]) => {
    const st = Math.max(s.start, Math.min(t, s.end - 0.5));
    const c: Caption = { id: `${Date.now()}`, start: Math.round(st * 10) / 10, end: Math.min(s.end, Math.round((st + 2.5) * 10) / 10), style, text: "", key: style === "key" ? "" : undefined };
    upShort(s.id, { captions: [...s.captions, c].sort((a, b) => a.start - b.start) });
  };
  const upCap = (s: Short, id: string, patch: Partial<Caption>) => upShort(s.id, { captions: s.captions.map((c) => c.id === id ? { ...c, ...patch } : c).sort((a, b) => a.start - b.start) });

  const noVideo = !d.videoId;
  const Need = ({ msg }: { msg: string }) => <p className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-700">{msg}</p>;
  const editTarget = cur && cur.picked ? cur : picked[0] || null;

  const center: Record<Step, ReactNode> = {
    video: (
      <div className="space-y-4">
        <div className={card}>
          <h2 className="text-lg font-bold text-slate-800">유튜브 설교 영상 넣기</h2>
          <p className="mt-1 text-[13px] text-slate-500">링크만 넣으면 AI가 설교를 읽고 쇼츠를 최대 10개까지 자동으로 만들어 드려요. 제목 · 자막 · 썸네일 · 올릴 문구까지 채워져요.</p>
          <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://www.youtube.com/watch?v=..."
            className="mt-4 h-11 w-full rounded-xl border border-slate-200 px-3 text-[15px] outline-none focus:border-blue-400" />
          {d.videoId && (
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <img src={thumbUrl(d.videoId, "mq2")} alt="" className="h-14 w-24 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold text-slate-800">{d.videoTitle || "제목을 불러오지 못했어요"}</p>
                <p className="text-[12px] text-slate-500">{duration ? `전체 길이 ${fmt(duration)}` : ""}</p>
              </div>
            </div>
          )}
          <div className="mt-4 grid gap-2 sm:grid-cols-4">
            <input value={d.sermonTitle} onChange={(e) => up({ sermonTitle: e.target.value })} placeholder="설교 제목" className={inputCls} />
            <input value={d.scripture} onChange={(e) => up({ scripture: e.target.value })} placeholder="본문 (예: 시편 71:1-12)" className={inputCls} />
            <input value={d.preacher} onChange={(e) => up({ preacher: e.target.value })} placeholder="설교자" className={inputCls} />
            <input value={d.bandSub} onChange={(e) => up({ bandSub: e.target.value })} placeholder="예배 이름 (예: 주일예배)" maxLength={14} className={inputCls} />
          </div>
          <button type="button" className={`${btnNavy} mt-4 h-12 w-full text-[15px]`} onClick={() => makeShorts()} disabled={busy || !urlInput.trim()}>
            <Sparkles className="h-4 w-4" />{busy ? "AI가 설교를 읽고 쇼츠를 만드는 중… (1~2분)" : "AI로 쇼츠 자동 만들기 (최대 10개)"}
          </button>
          <div className="mt-2 flex items-center justify-between text-[12px] text-slate-400">
            <span>※ 유튜브 자막(자동 자막 포함)이 있는 영상이면 돼요. 하루 10번까지.</span>
            <button type="button" className="font-bold text-slate-500 underline" onClick={async () => { if (await loadVideo()) { setManualOpen(true); setStep("pick"); } }}>직접 구간을 고를게요</button>
          </div>
        </div>

        {needPaste && (
          <div className={card}>
            <h2 className="text-base font-bold text-slate-800">자막을 붙여넣어 주세요</h2>
            <p className="mt-1 text-[13px] text-slate-500">이 영상은 자막을 자동으로 가져오지 못했어요. 유튜브 영상 아래 <b>…더보기 → [스크립트 표시]</b>의 내용을 시간까지 통째로 복사해 붙여넣어 주세요.</p>
            <textarea value={scriptRaw} onChange={(e) => setScriptRaw(e.target.value)} rows={6} placeholder={"0:00\n안녕하세요…"} className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-[14px] outline-none focus:border-blue-400" />
            <div className="mt-2 flex items-center gap-2">
              <button type="button" className={btnNavy} disabled={busy || !scriptRaw.trim()} onClick={() => { const segs = parseTranscript(scriptRaw); if (segs.length < 10) { toast.error("스크립트를 읽지 못했어요. 시간(0:00)까지 같이 복사해 주세요."); return; } makeShorts(segs); }}>이 자막으로 만들기</button>
              {scriptRaw.trim() && <span className="text-[12px] text-slate-400">읽은 줄 {parseTranscript(scriptRaw).length}개</span>}
            </div>
          </div>
        )}
      </div>
    ),

    pick: noVideo ? <Need msg="먼저 1단계에서 유튜브 링크를 넣어 주세요." /> : (
      <div className="space-y-4">
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-800">만들어진 쇼츠 <span className="text-[14px] font-semibold text-slate-400">{d.shorts.length}개 · 좋은 순서</span></h2>
            <span className="text-[13px] font-bold text-[#1B3A6B]">{picked.length}개 골랐어요</span>
          </div>
          <p className="mt-1 text-[13px] text-slate-500">눌러서 오른쪽에서 보고, 올릴 쇼츠를 골라 주세요.</p>
          {d.shorts.length === 0 && <p className="mt-4 rounded-xl bg-slate-50 py-8 text-center text-[13px] text-slate-400">아직 쇼츠가 없어요. 1단계에서 [AI로 쇼츠 자동 만들기]를 누르거나 아래에서 직접 구간을 추가해 주세요.</p>}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {d.shorts.map((s, i) => (
              <div key={s.id} className={`rounded-2xl border-2 p-2 transition ${s.picked ? "border-[#1B3A6B] bg-blue-50/40" : d.cur === s.id ? "border-slate-300" : "border-transparent bg-slate-50"}`}>
                <button type="button" onClick={() => playShort(s)} className="relative block w-full overflow-hidden rounded-xl">
                  <ShortsFrame width={150} d={d} s={s} t={(s.captions[0]?.start ?? s.start) + 0.01} churchName={churchName}
                    video={<img src={thumbUrl(d.videoId, s.thumb)} alt="" className="h-full w-full object-cover" />} />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white">{i + 1}</span>
                  <span className="absolute inset-0 flex items-center justify-center"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white"><Play className="ml-0.5 h-4 w-4" /></span></span>
                </button>
                <p className="mt-2 text-[12px] font-bold tabular-nums text-slate-500">{fmt(s.start)} ~ {fmt(s.end)} · {Math.round(s.end - s.start)}초</p>
                {s.reason && <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-slate-500">{s.reason}</p>}
                <div className="mt-2 flex gap-1.5">
                  <button type="button" onClick={() => upShort(s.id, { picked: !s.picked })} className={`flex-1 ${s.picked ? btnNavy : btn} px-2`}>{s.picked ? <><Check className="h-4 w-4" /> 골랐어요</> : "고르기"}</button>
                  {s.manual && <button type="button" onClick={() => up({ shorts: d.shorts.filter((x) => x.id !== s.id), cur: d.cur === s.id ? null : d.cur })} className="rounded-xl p-2 text-slate-300 hover:text-red-500" title="지우기"><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <button type="button" className={btn} onClick={() => setManualOpen((v) => !v)}><Plus className="h-4 w-4" /> 직접 구간 추가</button>
            <button type="button" className={`${btnNavy} ml-auto`} disabled={!picked.length} onClick={() => { if (!cur?.picked) up({ cur: picked[0].id }); setStep("edit"); }}>고른 {picked.length}개 다듬기 →</button>
          </div>
        </div>

        {manualOpen && (
          <div className={card}>
            <h2 className="text-base font-bold text-slate-800">직접 구간 추가</h2>
            <p className="mt-1 text-[13px] text-slate-500">오른쪽 화면으로 보면서 시작과 끝을 정해 주세요. 최대 {MAX_LEN}초예요.</p>
            <input type="range" min={0} max={Math.max(1, duration)} step={0.5} value={Math.min(t, duration || 0)} onChange={(e) => seek(Number(e.target.value))} className="mt-4 w-full accent-[#1B3A6B]" disabled={!ready} />
            <div className="mt-1 flex justify-between text-[12px] font-semibold tabular-nums text-slate-400"><span>0:00</span><span className="text-slate-700">지금 {fmt(t)}</span><span>{fmt(duration)}</span></div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className={btn} onClick={() => seek(t - 5)}>-5초</button>
              <button type="button" className={btnNavy} onClick={togglePlay} disabled={!ready}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? "멈춤" : "재생"}</button>
              <button type="button" className={btn} onClick={() => seek(t + 5)}>+5초</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3"><span className="text-[12px] font-bold text-slate-500">시작</span><TimeInput value={mStart} onChange={setMStart} /><button type="button" className={btn} onClick={() => setMStart(Math.floor(t))}>지금</button></div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3"><span className="text-[12px] font-bold text-slate-500">끝</span><TimeInput value={mEnd} onChange={setMEnd} /><button type="button" className={btn} onClick={() => setMEnd(Math.floor(t))}>지금</button></div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className={`text-[13px] font-bold ${mLen <= 0 || mLen > MAX_LEN ? "text-red-500" : "text-slate-600"}`}>{Math.round(mLen)}초</span>
              <button type="button" className={`${btnNavy} ml-auto`} onClick={addManual}>이 구간으로 쇼츠 추가</button>
            </div>
          </div>
        )}
      </div>
    ),

    edit: !editTarget ? <Need msg="2단계에서 올릴 쇼츠를 먼저 골라 주세요." /> : (() => {
      const s = editTarget;
      const len = s.end - s.start;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {picked.map((x, i) => (
              <button key={x.id} type="button" onClick={() => playShort(x)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold ${x.id === s.id ? "bg-[#1B3A6B] text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>쇼츠 {i + 1}</button>
            ))}
          </div>

          <div className={card}>
            <h2 className="text-lg font-bold text-slate-800">제목</h2>
            <p className="mt-1 text-[13px] text-slate-500">위쪽에 크게 나와요. 둘째 줄은 노란색이에요.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input value={s.title1} onChange={(e) => upShort(s.id, { title1: e.target.value })} placeholder="첫 줄 (흰색)" maxLength={16} className={`${inputCls} h-11 text-[15px] font-bold`} />
              <input value={s.title2} onChange={(e) => upShort(s.id, { title2: e.target.value })} placeholder="둘째 줄 (노란색)" maxLength={16} className={`${inputCls} h-11 text-[15px] font-bold`} />
            </div>
          </div>

          <div className={card}>
            <h2 className="text-lg font-bold text-slate-800">구간</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <TimeInput value={s.start} onChange={(v) => upShort(s.id, { start: Math.max(0, v), end: Math.max(s.end, v + 1) })} />
              <button type="button" className={btn} onClick={() => upShort(s.id, { start: Math.floor(t), end: Math.max(s.end, Math.floor(t) + 1) })}>지금을 시작으로</button>
              <span className="text-slate-400">~</span>
              <TimeInput value={s.end} onChange={(v) => upShort(s.id, { end: Math.max(v, s.start + 1) })} />
              <button type="button" className={btn} onClick={() => upShort(s.id, { end: Math.max(Math.floor(t), s.start + 1) })}>지금을 끝으로</button>
              <span className={`text-[13px] font-bold ${len > MAX_LEN ? "text-red-500" : "text-slate-600"}`}>{Math.round(len)}초{len > MAX_LEN ? ` · ${MAX_LEN}초를 넘었어요` : ""}</span>
            </div>
            {d.segs.length > 0 && <button type="button" className={`${btn} mt-3`} onClick={() => upShort(s.id, { captions: captionsFromSegs(d.segs, s.start, s.end) })}>바뀐 구간에 맞춰 자막 다시 채우기</button>}
          </div>

          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-800">자막</h2>
              <div className="flex gap-2">
                <button type="button" className={btn} onClick={() => addCaption(s, "normal")}><Plus className="h-4 w-4" /> 자막</button>
                <button type="button" className={btn} onClick={() => addCaption(s, "key")}><Plus className="h-4 w-4" /> 핵심 단어</button>
              </div>
            </div>
            <p className="mt-1 text-[13px] text-slate-500">설교 자막으로 자동으로 채워져 있어요. <b className="text-slate-700">*별표*</b>로 감싼 단어는 노란색, [핵심 단어]는 크게 빨간색으로 나와요.</p>
            <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto">
              {s.captions.length === 0 && <p className="rounded-xl bg-slate-50 py-6 text-center text-[13px] text-slate-400">자막이 없어요.</p>}
              {s.captions.map((c) => {
                const now = t >= c.start && t < c.end;
                return (
                  <div key={c.id} className={`rounded-xl border p-3 ${now ? "border-[#1B3A6B] bg-blue-50/40" : "border-slate-200 bg-slate-50/50"}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.style === "key" ? "bg-red-100 text-red-600" : "bg-slate-200 text-slate-600"}`}>{c.style === "key" ? "핵심 단어" : "자막"}</span>
                      <TimeInput value={c.start} onChange={(v) => upCap(s, c.id, { start: v, end: Math.max(c.end, v + 0.5) })} className="w-20" />
                      <span className="text-slate-400">~</span>
                      <TimeInput value={c.end} onChange={(v) => upCap(s, c.id, { end: Math.max(v, c.start + 0.5) })} className="w-20" />
                      <button type="button" className={btn} onClick={() => seek(c.start)}>여기로</button>
                      <button type="button" onClick={() => upShort(s.id, { captions: s.captions.filter((x) => x.id !== c.id) })} className="ml-auto rounded-full p-2 text-slate-300 hover:text-red-500" title="지우기"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    {c.style === "key" ? (
                      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_160px]">
                        <input value={c.text} onChange={(e) => upCap(s, c.id, { text: e.target.value })} placeholder="위의 작은 글" className={`${inputCls} bg-white`} />
                        <input value={c.key || ""} onChange={(e) => upCap(s, c.id, { key: e.target.value })} placeholder="핵심 단어" maxLength={8} className="h-10 rounded-xl border border-red-200 bg-white px-3 text-[15px] font-black text-red-500 outline-none focus:border-red-400" />
                      </div>
                    ) : (
                      <input value={c.text} onChange={(e) => upCap(s, c.id, { text: e.target.value })} className={`${inputCls} mt-2 w-full bg-white`} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={card}>
            <h2 className="text-lg font-bold text-slate-800">썸네일</h2>
            <p className="mt-1 text-[13px] text-slate-500">배경 장면을 골라 주세요. 제목과 교회 이름이 같이 들어가요.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {THUMBS.map((th) => (
                <button key={th.key} type="button" onClick={() => upShort(s.id, { thumb: th.key })} className={`rounded-xl p-1 ${s.thumb === th.key ? "ring-2 ring-[#1B3A6B]" : "ring-1 ring-slate-200"}`}>
                  <ThumbCanvas d={d} s={{ ...s, thumb: th.key }} churchName={churchName} width={90} />
                  <p className="mt-1 text-center text-[12px] font-bold text-slate-600">{th.label}</p>
                </button>
              ))}
            </div>
          </div>

          <div className={card}>
            <h2 className="text-lg font-bold text-slate-800">올릴 때 쓸 문구</h2>
            <p className="mt-1 text-[13px] text-slate-500">자동으로 채워져 있어요. 고치면 고친 대로 써요.</p>
            {([["유튜브 제목", titleOf(s), (v: string) => upShort(s.id, { ytTitle: v }), s.ytTitle !== null, () => upShort(s.id, { ytTitle: null }), 2],
               ["설명", descOf(s), (v: string) => upShort(s.id, { ytDesc: v }), s.ytDesc !== null, () => upShort(s.id, { ytDesc: null }), 4]] as const).map(([label, val, set, edited, reset, rows]) => (
              <div key={label} className="mt-3">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-bold text-slate-600">{label}</p>
                  {edited && <button type="button" onClick={reset} className="text-[12px] font-bold text-slate-400 underline">자동 문구로 되돌리기</button>}
                </div>
                <textarea value={val} onChange={(e) => set(e.target.value)} rows={rows} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-[14px] leading-relaxed outline-none focus:border-blue-400" />
              </div>
            ))}
          </div>

          <div className={card}>
            <h2 className="text-lg font-bold text-slate-800">설교 화면 자리 <span className="text-[13px] font-semibold text-slate-400">모든 쇼츠에 같이 적용</span></h2>
            <p className="mt-1 text-[13px] text-slate-500">가로(1920×1080) 영상에서 세로 쇼츠에 보일 부분이에요. 박스를 끌어 설교하시는 자리에 맞추고 확대를 조절해 주세요. 한 번 맞추면 다음에도 그대로 써요.</p>
            <div ref={cropRef} onPointerDown={dragCrop} className="relative mt-4 w-full touch-none select-none overflow-hidden rounded-xl bg-black" style={{ aspectRatio: "16 / 9", cursor: "grab" }}>
              <img src={thumbUrl(d.videoId, s.thumb)} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover opacity-60" />
              <div style={{ position: "absolute", left: `${(1 - boxW) * d.fx * 100}%`, top: `${(1 - boxH) * d.fy * 100}%`, width: `${boxW * 100}%`, height: `${boxH * 100}%`, boxShadow: "0 0 0 9999px rgba(0,0,0,.45)", border: `2px solid ${YELLOW}`, borderRadius: 6 }} />
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between text-[13px] font-bold text-slate-600"><span>확대</span><span className="tabular-nums text-[#1B3A6B]">{d.zoom.toFixed(2)}배</span></div>
              <input type="range" min={1} max={2.5} step={0.05} value={d.zoom} onChange={(e) => up({ zoom: Number(e.target.value) })} className="mt-1 w-full accent-[#1B3A6B]" />
            </div>
            <button type="button" className={`${btn} mt-3`} onClick={() => up({ zoom: 1, fx: 0.5, fy: 0.3 })}><RotateCcw className="h-4 w-4" /> 처음대로</button>
          </div>

          <div className="flex justify-end"><button type="button" className={btnNavy} onClick={() => setStep("export")}>내려받기 →</button></div>
        </div>
      );
    })(),

    export: !picked.length ? <Need msg="2단계에서 올릴 쇼츠를 먼저 골라 주세요." /> : (
      <div className="space-y-4">
        {picked.map((s, i) => (
          <div key={s.id} className={`${card} flex flex-col gap-4 sm:flex-row`}>
            <ThumbCanvas d={d} s={s} churchName={churchName} width={120} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-slate-400">쇼츠 {i + 1} · {fmt(s.start)} ~ {fmt(s.end)} · {Math.round(s.end - s.start)}초</p>
              <p className="mt-1 text-[16px] font-black text-slate-900">{s.title1} <span className="text-amber-500">{s.title2}</span></p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={btn} onClick={() => copy(titleOf(s))}><Copy className="h-4 w-4" /> 제목 복사</button>
                <button type="button" className={btn} onClick={() => copy(descOf(s))}><Copy className="h-4 w-4" /> 설명 복사</button>
                <button type="button" className={btn} onClick={() => downloadThumb(d, s, churchName, `쇼츠${i + 1}_썸네일.jpg`)}><Download className="h-4 w-4" /> 썸네일 받기</button>
                <button type="button" className={btnNavy} disabled title="서버 준비 후 열려요"><Download className="h-4 w-4" /> 영상 파일(mp4) · 준비중</button>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-[13px] leading-relaxed text-slate-700">{titleOf(s)}{"\n\n"}{descOf(s)}</pre>
            </div>
          </div>
        ))}
      </div>
    ),
  };

  const PREVIEW_W = 288;
  const pLen = cur ? cur.end - cur.start : 0;
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="sticky top-0 z-50 border-b bg-white/80 shadow-sm backdrop-blur-md">
        <div className="mx-auto grid max-w-[1400px] grid-cols-[auto_1fr_auto] items-center gap-2 px-3 py-3 sm:px-6">
          <button type="button" onClick={back} className="rounded-full p-2 hover:bg-slate-100" title="닫기"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="text-center text-base font-bold tracking-tight sm:text-xl">설교 쇼츠 만들기</h1>
          <button type="button" onClick={resetAll} className="rounded-full px-3 py-1.5 text-[13px] font-bold text-slate-500 hover:bg-slate-100">새로 만들기</button>
        </div>
      </div>

      <ComingSoonGate locked desc="주일 설교 영상으로 1분 쇼츠를 만드는 기능을 준비하고 있어요.">
        <div className="mx-auto grid max-w-[1400px] gap-5 px-3 py-5 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)_300px]">
          <aside className="lg:sticky lg:top-[84px] lg:self-start">
            <div className="flex gap-1 overflow-x-auto rounded-[18px] border border-slate-200 bg-[#EEF1F5] p-1.5 lg:flex-col lg:overflow-visible">
              {STEPS.map((st) => (
                <div key={st.key} className="min-w-[150px] lg:min-w-0">
                  <SidebarItem icon={null} label={st.label} sub={st.key === "pick" && d.shorts.length ? `${d.shorts.length}개 중 ${picked.length}개 고름` : st.sub} on={step === st.key} strong onClick={() => setStep(st.key)} />
                </div>
              ))}
            </div>
            <p className="mt-3 hidden px-2 text-[11.5px] leading-relaxed text-slate-400 lg:block">만든 내용은 이 컴퓨터에 자동으로 저장돼요.</p>
          </aside>

          <main className="min-w-0">{loaded ? center[step] : <p className="py-16 text-center text-sm text-slate-400">불러오는 중이에요…</p>}</main>

          <aside className="lg:sticky lg:top-[84px] lg:self-start">
            <p className="mb-2 text-[13px] font-bold text-slate-700">미리보기 <span className="font-medium text-slate-400">{cur ? `쇼츠 ${d.shorts.indexOf(cur) + 1}` : "9:16"}</span></p>
            <div className="mx-auto w-fit rounded-[34px] bg-[#111827] p-[8px] shadow-xl">
              <div className="relative cursor-pointer overflow-hidden rounded-[26px]" onClick={togglePlay}>
                <ShortsFrame width={PREVIEW_W} d={d} s={cur} t={t} churchName={churchName}
                  video={<div className="relative h-full w-full">
                    <div ref={hostRef} className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />
                    {d.videoId && !started && <img src={thumbUrl(d.videoId, cur?.thumb || "mq2")} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  </div>} />
                {d.videoId && !started && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-white"><Play className="ml-0.5 h-6 w-6" /></span>
                  </div>
                )}
              </div>
            </div>
            {cur && (
              <div className="mx-auto mt-3 flex w-[304px] items-center gap-2">
                <button type="button" onClick={togglePlay} disabled={!ready} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1B3A6B] text-white disabled:opacity-40">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                <div className="min-w-0 flex-1">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-[#1B3A6B]" style={{ width: `${pLen > 0 ? Math.min(100, Math.max(0, ((t - cur.start) / pLen) * 100)) : 0}%` }} /></div>
                  <p className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-500">{fmt(Math.max(0, t - cur.start))} / {fmt(pLen)} <span className="text-slate-400">· 원본 {fmt(t)}</span></p>
                </div>
                <button type="button" onClick={() => seek(cur.start)} disabled={!ready} className="rounded-full p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40" title="처음부터"><RotateCcw className="h-4 w-4" /></button>
              </div>
            )}
            {!d.videoId && <p className="mt-2 text-center text-[12px] text-slate-400">유튜브 링크를 넣으면 영상이 나와요.</p>}
          </aside>
        </div>
      </ComingSoonGate>
    </div>
  );
}
