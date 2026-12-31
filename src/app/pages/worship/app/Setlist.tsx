// 콘티온 웹(2026-12-16) — 콘티 상세 · 콘티 화면 · 콘티 만들기/고치기 · 악보 보기 (흐름도 1~2줄)
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, ArrowUpDown, ArrowRight, Upload, Maximize2, Minimize2, Plus, Trash2, GripVertical, X, Minus, Pen, Highlighter, Eraser, Undo2, Type, MessageCircle } from "lucide-react";
import { Page } from "./Screens";
import { useSpace } from "./Space";
import { Field, Modal, PrimaryBtn, Spinner, W } from "./ui";
import { readSheetUrl, saveSheetChords, readPoints } from "./chord"; // (2026-12-23) 키 바꿀 때 코드 찾기(포인트)
import { ContiBuddy } from "./ContiBuddy"; // (2026-12-23) 코드 찾는 동안 콘티온 친구(앱 withLoading buddy)
import { useAsk } from "./Account"; // (2026-12-26) 확인 창
import { ytKind, YoutubeButton, YtLinkDialog, SongYt } from "./Youtube"; // (2026-12-26) 유튜브 링크(앱 youtube_link.dart)
import { saveSetlist, removeSetlist, sheetForSong, memberTitle, saveSheetKey, addInk, removeInk, liveViewing, watchViewing, saveNote, removeNote, PEN_COLOR, type Setlist, type Song, type Sheet, type Ink, type Note } from "./data";
import { koDate, nextSunday, upcoming, mdLabel } from "./schedule";
import { KEY_NAMES, semitoneBetween, keyAfter } from "./transpose";
import { ExportDialog } from "./ExportDialog";
import { NotifySendSheet } from "./Notify";
import { useLive, LiveBar } from "./Live"; // 함께 넘기기(2026-12-21) // 콘티 저장 뒤 팀원에게 알리기(2026-12-21, 앱 setlist.dart _save)
import { toast } from "sonner";
import type { ExportSong } from "./exportConti";
import { SheetPageView, useSetlistInk, inkFor, useSetlistNotes, notesFor, useChordView, ChordModeToggle, useChordSize, ChordSizeStepper, usePreloadSheets, type InkTool, type InkDraw } from "./SheetView";

// (2026-12-26) 앱 song_form.dart songFormButtons와 같은 칸(코드, 한글 이름) — 앱과 같은 글자로 저장
const FORM_BTNS: [string, string][] = [["I", "전주"], ["V1", "1절"], ["V2", "2절"], ["PC", "후렴 앞"], ["C", "후렴"], ["B", "브릿지"], ["간주", ""], ["O", "후주"]];
const FORM_MAX = 30, FORM_PART_MAX = 10;
// 글로 쓴 송폼을 칸으로: '-' ',' '→' '>' 줄바꿈으로 나눔 · 빈 칸 빼기 · 최대 30칸(앱 parseSongForm)
const parseSongForm = (t: string) => t.split(/[-,→>\n]/).map((v) => v.trim().replace(/\s+/g, " ")).filter(Boolean).map((v) => v.slice(0, FORM_PART_MAX)).slice(0, FORM_MAX);
// 송폼 직접 입력 · 글로 쓰기(곡 한 칸 안에서)
function FormExtra({ form, onChange }: { form: string[]; onChange: (f: string[]) => void }) {
  const [mode, setMode] = useState<"" | "one" | "text">("");
  const [v, setV] = useState("");
  const ok = () => {
    if (mode === "one") { const x = v.trim().slice(0, FORM_PART_MAX); if (x) { if (form.length >= FORM_MAX) toast("송폼은 30칸까지 넣을 수 있어요"); else onChange([...form, x]); } }
    else if (mode === "text") onChange(parseSongForm(v));
    setMode(""); setV("");
  };
  if (!mode) return (
    <>
      <button type="button" onClick={() => { setMode("one"); setV(""); }} className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: W.bg, color: W.sub }}>+ 직접 입력</button>
      <button type="button" onClick={() => { setMode("text"); setV(form.join(" - ")); }} className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: W.bg, color: W.sub }}>글로 쓰기</button>
    </>
  );
  return (
    <form className="mt-1 flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); ok(); }}>
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} maxLength={mode === "one" ? FORM_PART_MAX : 400}
        placeholder={mode === "one" ? "예) 후렴2 (10글자까지)" : "예) I - V1 - C - B - C"} className="h-9 min-w-0 flex-1 rounded-lg px-3 text-[13px] outline-none" style={{ background: W.field }} />
      <button type="submit" className="h-9 rounded-lg px-3 text-[13px] font-bold text-white" style={{ background: W.ink }}>{mode === "one" ? "넣기" : "저장"}</button>
      <button type="button" onClick={() => setMode("")} className="h-9 px-2 text-[13px]" style={{ color: W.muted }}>취소</button>
    </form>
  );
}
// 원래 키: 악보 → 곡 순서 (worship.dart:28-33)
const origOf = (song: Song, sheet: Sheet | null) => (sheet?.origKey || song.origKey || "C");
const formText = (f: string[]) => f.join(" - ");
// 내보내기(2026-12-19): 곡 → 내보낼 악보 · 키 · 필기. 팀 콘티는 앱처럼 "모두에게 보이는 필기"만
const toExport = (g: Song, sheets: Sheet[], ink: Ink[], notes: Note[], teamId: string | null, key?: string): ExportSong => {
  const sheet = sheetForSong(g, sheets);
  const orig = origOf(g, sheet);
  return {
    title: g.title, sheet, orig, key: key || g.key || orig,
    ink: ink.filter((k) => k.song === g.title && (k.shared || !teamId)),
    notes: notes.filter((n) => n.song === g.title && (n.shared || !teamId)),
  };
};

// (2026-12-26) 콘티 지우기(앱 setlist.dart 휴지통): "이 콘티를 지울까요?" → 지우고 홈으로
const PEN_COLORS = [0xFFF03E3E, 0xFF3B82F6, 0xFF191F28]; // (2026-12-26) 앱 빨강·파랑·검정

function useRemoveSetlist() {
  const s = useSpace();
  const navigate = useNavigate();
  const { confirm, ui } = useAsk();
  const [busy, setBusy] = useState(false);
  const run = async (sl: Setlist) => {
    const ok = await confirm({ title: "이 콘티를 지울까요?", body: `${koDate(sl.when)} ${sl.title} 콘티가 ${s.teamId ? "팀 전체에서" : "내 콘티에서"} 지워져요. 되돌릴 수 없어요.`, ok: "지우기", danger: true });
    if (!ok) return;
    setBusy(true);
    try { await removeSetlist(s.space, sl.id); toast("콘티를 지웠어요"); navigate("/app"); }
    catch (e) { console.error("[콘티] 지우기 실패", e); toast("지우지 못했어요. 다시 해 주세요"); }
    finally { setBusy(false); }
  };
  return { run, ui, busy };
}
// (2026-12-26) 앱 setlist_share.dart: 콘티 → 카톡 글. 휴대폰은 공유 창(카톡 고르기), PC는 글 복사
const APP_LINK = "https://worship.stayon-platform.com/";
const shareText = (sl: Setlist) => {
  const p = (n: number) => String(n).padStart(2, "0");
  const t = sl.title.trim() || "예배";
  const lines = [`${sl.when.getFullYear()}.${p(sl.when.getMonth() + 1)}.${p(sl.when.getDate())} ${t.includes("예배") ? t : `${t} 예배`} 콘티`, ""];
  sl.songs.forEach((g, i) => lines.push(`${i + 1}. ${g.title}${g.key ? ` (${g.key}키)` : ""}`));
  const parts = Object.entries(sl.who || {}).filter(([, v]) => (v || "").trim()).map(([k, v]) => `${k} : ${v!.trim()}`);
  if (parts.length) lines.push("", ...parts);
  lines.push("", "콘티온에서 악보까지 볼 수 있어요");
  return lines.join("\n");
};
async function shareSetlist(sl: Setlist) {
  const text = shareText(sl);
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (mobile && navigator.share) {
    try { await navigator.share({ text: `${text}\n${APP_LINK}` }); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${APP_LINK}`); toast("글을 복사했어요. 카톡 대화방에 붙여넣어 주세요"); }
  catch { toast("복사하지 못했어요"); }
}
// (2026-12-26) 앱처럼 지난 예배 콘티는 고치기 버튼을 숨김(setlist.dart isPast)
const isPastDay = (d: Date) => d.getTime() < new Date(new Date().setHours(0, 0, 0, 0)).getTime();

function useSetlist(id: string | undefined) {
  const s = useSpace();
  return useMemo(() => (id === "this" ? s.thisWeek : s.setlists.find((x) => x.id === id) || (s.thisWeek?.id === id ? s.thisWeek : null)), [id, s.setlists, s.thisWeek]);
}
const heading = (sl: Setlist, thisWeek: Setlist | null) => `${thisWeek?.id === sl.id ? "이번 주 콘티" : "콘티"}`;

// (2026-12-26) 찬양 추가하기 창(앱 setlist.dart pickNewSongs): [보관함에서](여러 곡 골라 고른 순서대로) / [제목으로](한 줄에 한 곡) / [유튜브 링크로](제목 가져오기)
function AddSongs({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (songs: Song[]) => void }) {
  const s = useSpace();
  const [tab, setTab] = useState(0);
  const [q, setQ] = useState("");
  const [order, setOrder] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [ytTitle, setYtTitle] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (open) { setTab(0); setQ(""); setOrder([]); setText(""); setYtTitle(null); } }, [open]);
  if (!open) return null;
  const shelf = [...s.sheets].sort((a, b) => a.title.localeCompare(b.title, "ko")).filter((x) => !q.trim() || x.title.replace(/\s+/g, "").includes(q.replace(/\s+/g, "")));
  const titles = text.split("\n").map((t) => t.trim()).filter(Boolean);
  const fetchTitle = async () => {
    const t = text.trim();
    if (!t) return toast("유튜브 링크를 붙여넣어 주세요");
    if (ytKind(t) === "bad" || ytKind(t) === "empty") return toast("유튜브 링크를 다시 확인해주세요");
    setLoading(true); setYtTitle(null);
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(/^https?:/.test(t) ? t : `https://${t}`)}&format=json`);
      const m = r.ok ? await r.json() : null;
      const title = String(m?.title || "").trim();
      if (title) setYtTitle(title); else toast("영상을 찾지 못했어요. 링크를 다시 확인해주세요");
    } catch { toast("영상을 찾지 못했어요. 링크를 다시 확인해주세요"); }
    finally { setLoading(false); }
  };
  const count = tab === 0 ? order.length : tab === 1 ? titles.length : ytTitle ? 1 : 0;
  const done = () => {
    const out: Song[] = tab === 0
      ? order.map((id) => s.sheets.find((x) => x.id === id)).filter((x): x is Sheet => !!x).map((x) => ({ title: x.title, origKey: x.origKey, key: x.key || x.origKey, note: "", isNew: false, hasSheet: true, sheetId: x.id, form: [] }))
      : tab === 1 ? titles.map((t) => ({ title: t, origKey: "", key: "", note: "", isNew: false, hasSheet: false, form: [] }))
        : ytTitle ? [{ title: ytTitle, origKey: "", key: "", note: "", isNew: false, hasSheet: false, form: [] }] : [];
    if (!out.length) return toast(tab === 0 ? "넣을 곡을 골라주세요" : tab === 1 ? "곡 제목을 적어주세요" : "먼저 제목을 가져와주세요");
    onAdd(out); onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[88vh] w-full max-w-[480px] flex-col rounded-3xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[19px] font-extrabold">찬양 추가하기</h3>
        <p className="mt-1 text-[13px]" style={{ color: W.muted }}>여러 곡을 한 번에 골라서 넣을 수 있어요</p>
        <div className="mt-4 grid grid-cols-3 rounded-2xl p-1" style={{ background: W.field }}>
          {["보관함에서", "제목으로", "유튜브 링크로"].map((l, i) => (
            <button key={l} type="button" onClick={() => { setTab(i); setText(""); setYtTitle(null); }} className="h-10 rounded-xl text-[14px] font-bold" style={tab === i ? { background: W.ink, color: "#fff" } : { color: W.sub }}>{l}</button>
          ))}
        </div>
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {tab === 0 ? (s.sheets.length === 0 ? <p className="py-8 text-center text-[15px] leading-relaxed" style={{ color: W.sub }}>아직 보관함에 악보가 없어요.<br />'제목으로'에서 곡 이름을 적어 넣어요</p> : (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="보관함에서 곡 이름 찾기" className="h-11 w-full rounded-xl px-4 text-[15px] outline-none" style={{ background: W.field }} />
              <div className="mt-2">
                {shelf.length === 0 && <p className="p-5 text-center text-[15px]" style={{ color: W.sub }}>찾는 곡이 없어요</p>}
                {shelf.map((x) => {
                  const n = order.indexOf(x.id);
                  return (
                    <button key={x.id} type="button" onClick={() => setOrder(n >= 0 ? order.filter((id) => id !== x.id) : [...order, x.id])} className="flex w-full items-center gap-3 border-b px-1 py-3 text-left last:border-0" style={{ borderColor: W.line }}>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-extrabold text-white" style={n >= 0 ? { background: W.blue, borderColor: W.blue } : { borderColor: "#D1D6DB" }}>{n >= 0 ? n + 1 : ""}</span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{x.title}</span>
                      {(x.key || x.origKey) && <span className="text-[14px]" style={{ color: W.muted }}>{x.key || x.origKey}키</span>}
                    </button>
                  );
                })}
              </div>
            </>
          )) : tab === 1 ? (
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>곡 제목</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={"한 줄에 한 곡씩 적어요\n예) 은혜 위에 은혜\n     주님의 숲"} className="w-full resize-none rounded-xl p-4 text-[15px] outline-none" style={{ background: W.field }} />
              <span className="mt-1 block text-[13px]" style={{ color: W.muted }}>여러 곡은 줄을 바꿔서</span>
            </label>
          ) : (
            <div>
              <Field label="유튜브 링크" placeholder="https://youtu.be/..." value={text} onChange={(e) => { setText(e.target.value); setYtTitle(null); }} />
              <p className="mt-1 text-[13px]" style={{ color: W.muted }}>제목을 자동으로 가져와요</p>
              <button type="button" disabled={loading} onClick={() => void fetchTitle()} className="mt-3 h-12 w-full rounded-xl text-[15px] font-bold disabled:opacity-50" style={{ background: W.bg }}>{loading ? "가져오는 중..." : "제목 가져오기"}</button>
              {ytTitle && <p className="mt-3 rounded-xl px-4 py-3 text-[15px] font-bold" style={{ background: W.blueBg, color: W.blue }}>{ytTitle}</p>}
            </div>
          )}
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="h-[52px] flex-1 rounded-2xl text-[16px] font-bold" style={{ background: W.bg, color: W.sub }}>취소</button>
          <button type="button" onClick={done} className="h-[52px] flex-[2] rounded-2xl text-[16px] font-bold text-white" style={{ background: W.ink }}>{count > 1 ? `${count}곡 추가하기` : "추가하기"}</button>
        </div>
      </div>
    </div>
  );
}

// (2026-12-26) 키 고르기 창(앱 showKeyWheel 대신 12칸)
export function KeyPick({ open, title, initial, onClose, onPick }: { open: boolean; title: string; initial?: string; onClose: () => void; onPick: (k: string) => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-[400px] rounded-3xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[19px] font-extrabold">{title}</h3>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {KEY_NAMES.map((k) => (
            <button key={k} type="button" onClick={() => onPick(k)} className="h-14 rounded-2xl text-[18px] font-extrabold"
              style={k === initial ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.ink }}>{k}</button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="mt-3 h-12 w-full rounded-xl text-[15px] font-bold" style={{ background: W.bg, color: W.sub }}>취소</button>
      </div>
    </div>
  );
}
// (2026-12-26) 앱 saveSongOrigKey: 키 미정 곡의 원래 키를 정함 → 연결된 악보 원래 키 + 콘티 곡 키를 같이 저장
async function saveSongOrigKey(s: ReturnType<typeof useSpace>, sl: Setlist, i: number, k: string) {
  const song = sl.songs[i];
  const sh = sheetForSong(song, s.sheets);
  if (sh) await saveSheetKey(s.space, sh.id, k, k);
  const songs = sl.songs.map((g, j) => (j === i ? { ...g, origKey: k, key: k } : g));
  await saveSetlist(s.space, { title: sl.title, when: sl.when, songs, who: sl.who, playlist: sl.playlist }, sl.id);
}

function KeyStepper({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  return (
    <div className="flex items-center rounded-xl p-1" style={{ background: W.bg }}>
      <button type="button" aria-label="반음 내리기" onClick={() => onChange(keyAfter(value, -1))} className="flex h-8 w-8 items-center justify-center rounded-lg bg-white"><Minus className="h-4 w-4" /></button>
      <span className="w-14 text-center text-[15px] font-extrabold" style={{ color: W.blue }}>{value}키</span>
      <button type="button" aria-label="반음 올리기" onClick={() => onChange(keyAfter(value, 1))} className="flex h-8 w-8 items-center justify-center rounded-lg bg-white"><Plus className="h-4 w-4" /></button>
    </div>
  );
}

// ── 콘티 상세 (/app/setlist/:id) ───────────────────────
export function SetlistDetail() {
  const { id } = useParams();
  const s = useSpace();
  const navigate = useNavigate();
  const sl = useSetlist(id);
  const [sel, setSel] = useState(0);
  const [keys, setKeys] = useState<Record<number, string>>({}); // 미리보기에서만 바꾼 키(저장 안 함)
  const ink = useSetlistInk(s.teamId, s.user?.uid, sl?.id); // 앱 필기(2026-12-18)
  const notes = useSetlistNotes(s.teamId, s.user?.uid, sl?.id); // 송폼 글자(2026-12-19)
  const [cv, setCv] = useChordView(); // 코드 보는 방법(2026-12-19)
  const [cs, setCs] = useChordSize(); // 코드 글자 크기(2026-12-19)
  const [exp, setExp] = useState(false); // 이 곡 악보 내보내기(2026-12-19)
  const del = useRemoveSetlist();
  const [keyFor, setKeyFor] = useState<number | null>(null); // (2026-12-26) 키 미정 곡 키 정하기
  const [ytOpen, setYtOpen] = useState(false); // (2026-12-26) 유튜브 링크 창
  // (2026-12-19) 이 콘티 곡들의 악보를 미리 받아 둠 → 곡을 넘길 때 바로 뜸
  usePreloadSheets(useMemo(() => (sl?.songs || []).flatMap((g) => sheetForSong(g, s.sheets)?.pages.map((p) => p.url) || []), [sl, s.sheets]));
  if (!s.ready) return <Spinner />;
  if (!sl) return <Page><p className="py-20 text-center" style={{ color: W.muted }}>콘티를 찾지 못했어요.</p></Page>;
  const song = sl.songs[sel];
  const sheet = song ? sheetForSong(song, s.sheets) : null;
  const orig = song ? origOf(song, sheet) : "C";
  const key = keys[sel] || song?.key || orig;
  const myPart = s.members.find((m) => m.uid === s.user.uid)?.part;
  const Btn = ({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) => (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 rounded-xl py-3.5 text-[13px] font-bold transition hover:brightness-95" style={{ background: W.bg, color: W.sub }}>{icon}{label}</button>
  );
  return (
    <Page>
      <button type="button" onClick={() => navigate("/app")} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />{s.team?.name || "홈"}</button>
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
        <div className="self-start rounded-3xl bg-white p-5 lg:p-7">
          <h1 className="text-[26px] font-extrabold leading-snug">{heading(sl, s.thisWeek)}<br /><span style={{ color: W.blue }}>{sl.songs.length}곡</span>이 준비됐어요</h1>
          <div className="mt-3 flex items-center justify-between text-[14px]" style={{ color: W.muted }}>
            <span className="flex items-center">{koDate(sl.when)} {sl.title}{myPart ? ` · 내 파트 ${myPart}` : ""}<YoutubeButton h={20} link={sl.playlist} canEdit={s.canEditSetlist && !isPastDay(sl.when)} onAddLink={() => setYtOpen(true)} /></span>
            <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}/full`)} className="font-bold" style={{ color: W.sub }}>콘티 자세히 ›</button>
          </div>
          <p className="mt-2 text-[13px]" style={{ color: W.muted }}>곡을 누르면 오른쪽에 악보가 열려요</p>
          <ul className="mt-4 space-y-1.5">
            {sl.songs.map((g, i) => (
              <li key={i}>
                <button type="button" onClick={() => setSel(i)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition" style={{ background: sel === i ? W.bg : undefined }}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white" style={{ background: W.ink }}>{i + 1}</span>
                  <span className="flex min-w-0 flex-1 items-center"><span className="truncate text-[16px]">{g.title}</span><SongYt link={g.youtube} /></span>
                  {(keys[i] || g.key) || !s.leader
                    ? <span className="rounded-lg px-2 py-1 text-[14px] font-extrabold" style={{ color: W.blue, background: sel === i ? "transparent" : W.blueBg }}>{(keys[i] || g.key) ? `${keys[i] || g.key}키` : "키 미정"}</span>
                    : <span role="button" tabIndex={0} title="눌러서 키 정하기" onClick={(e) => { e.stopPropagation(); setKeyFor(i); }} className="rounded-lg border border-dashed px-2 py-1 text-[14px] font-extrabold" style={{ color: W.blue, borderColor: W.blue }}>키 미정</span>}
                  <ChevronRight className="h-4 w-4" style={{ color: W.muted }} />
                </button>
              </li>
            ))}
            {sl.songs.length === 0 && <li className="py-6 text-center text-[14px]" style={{ color: W.muted }}>아직 곡이 없어요</li>}
          </ul>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Btn icon={<ArrowUpDown className="h-5 w-5" />} label="코드 바꾸기" onClick={() => navigate("/app/chord")} />
            {/* (2026-12-21) 앱처럼: 팀 · 이번 주 콘티면 함께 넘기기(실시간), 개인용이면 예배 모드, 그 밖엔 악보 넘겨 보기 */}
            {s.teamId && s.thisWeek?.id === sl.id
              ? <Btn icon={<ArrowRight className="h-5 w-5" />} label="함께 넘기기" onClick={() => navigate(`/app/viewer?set=${sl.id}&live=1`)} />
              : !s.teamId
                ? <Btn icon={<ArrowRight className="h-5 w-5" />} label="예배 모드" onClick={() => navigate(`/app/worship?set=${sl.id}`)} />
                : <Btn icon={<ArrowRight className="h-5 w-5" />} label="같이 넘기기" onClick={() => navigate(`/app/viewer?set=${sl.id}`)} />}
            <Btn icon={<Upload className="h-5 w-5" />} label="내보내기" onClick={() => navigate(`/app/setlist/${sl.id}/full?export=1`)} />
          </div>
          <PrimaryBtn className="mt-3 h-14" onClick={() => navigate(`/app/viewer?set=${sl.id}&i=${sel}`)}>악보 보기</PrimaryBtn>
          {/* (2026-12-26) 앱처럼: 고치기 = 인도자 · '콘티 수정' 권한 팀원(지난 예배는 안 됨), 지우기 = '콘티 삭제' 권한 */}
          {(s.canEditSetlist && !isPastDay(sl.when)) || s.canDeleteSetlist ? (
            <div className="mt-3 flex items-center justify-center gap-6">
              {s.canEditSetlist && !isPastDay(sl.when) && <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}/edit`)} className="text-[14px] font-bold" style={{ color: W.sub }}>콘티 고치기</button>}
              {s.canDeleteSetlist && <button type="button" disabled={del.busy} onClick={() => void del.run(sl)} className="flex items-center gap-1 text-[14px] font-bold disabled:opacity-50" style={{ color: "#F04452" }}><Trash2 className="h-4 w-4" />콘티 지우기</button>}
            </div>
          ) : null}
          {del.ui}
          <YtLinkDialog sl={sl} open={ytOpen} onClose={() => setYtOpen(false)} />
          <KeyPick open={keyFor !== null} title={keyFor !== null ? `${keyFor + 1}번 곡은 무슨 키예요?` : ""} onClose={() => setKeyFor(null)} onPick={async (k) => {
            const i = keyFor!; setKeyFor(null);
            try { await saveSongOrigKey(s, sl, i, k); toast(`${i + 1}번 곡을 ${k}키로 정했어요`); }
            catch (e) { console.error("[키 정하기] 실패", e); toast("저장하지 못했어요. 다시 해 주세요"); }
          }} />
        </div>
        {/* 오른쪽 악보 미리보기 */}
        <div className="flex h-[calc(100vh-140px)] min-h-[520px] flex-col overflow-hidden rounded-3xl bg-white">
          {/* (2026-12-19) 곡 제목이 버튼에 밀려 사라지지 않게: 자리가 모자라면 버튼이 아랫줄로 */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b px-6 py-4" style={{ borderColor: W.line }}>
            <p className="min-w-[200px] flex-1 truncate text-[18px] font-extrabold">{song ? `${sel + 1}. ${song.title}` : "곡을 골라 주세요"}</p>
            {song && (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <ChordModeToggle mode={cv} onChange={setCv} className="hidden xl:grid" />
                <ChordSizeStepper value={cs} onChange={setCs} className="hidden xl:flex" />
                <KeyStepper value={key} onChange={(k) => setKeys({ ...keys, [sel]: k })} />
                {sheet && sheet.pages.length > 0 && <button type="button" onClick={() => setExp(true)} aria-label="이 악보 내보내기" title="이 악보 내보내기" className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: W.bg }}><Upload className="h-4 w-4" /></button>}
                <button type="button" onClick={() => navigate(`/app/viewer?set=${sl.id}&i=${sel}`)} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-[14px] font-bold" style={{ background: W.bg }}><Maximize2 className="h-4 w-4" />전체 화면</button>
              </div>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-6" style={{ background: "#E9ECEF" }}>
            {song && sheet && sheet.pages.length ? (
              <div className="mx-auto max-w-[620px] space-y-4">
                {sheet.pages.map((p, i) => <SheetPageView key={`${sheet.id}-${i}`} page={p} origKey={orig} semi={semitoneBetween(orig, key)} mode={cv} chordScale={cs} ink={inkFor(ink, song.title, i)} notes={notesFor(notes, song.title, i)} className="rounded-lg shadow-sm" />)}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-center text-[15px]" style={{ color: W.muted }}>{song ? <>이 곡은 아직 악보가 없어요.<br />보관함에서 악보를 올려 연결해 주세요.</> : null}</div>
            )}
          </div>
        </div>
      </div>
      {song && <ExportDialog open={exp} onClose={() => setExp(false)} kind="sheet" title={song.title} sub={`${key}키`} fileBase={`${song.title}_${key}키`} songs={[toExport(song, s.sheets, ink, notes, s.teamId, key)]} />}
    </Page>
  );
}

// ── 콘티 화면 (/app/setlist/:id/full) ─────────────────
export function SetlistFull() {
  const { id } = useParams();
  const s = useSpace();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sl = useSetlist(id);
  const ink = useSetlistInk(s.teamId, s.user?.uid, sl?.id); // 내보내기 "필기도 같이"(2026-12-19)
  const notes = useSetlistNotes(s.teamId, s.user?.uid, sl?.id);
  const del = useRemoveSetlist();
  const [ytOpen, setYtOpen] = useState(false); // (2026-12-26) 유튜브 링크 창
  if (!s.ready) return <Spinner />;
  if (!sl) return <Page><p className="py-20 text-center" style={{ color: W.muted }}>콘티를 찾지 못했어요.</p></Page>;
  // 파트: 팀원 파트별 이름(앱은 콘티의 who 칸을 숨김 — 팀 명단으로 보여 줌)
  const byPart = new Map<string, string[]>();
  for (const m of s.members) byPart.set(m.part, [...(byPart.get(m.part) || []), memberTitle(m)]); // (2026-12-26) 실명 먼저
  const partLine = (ps: string[]) => ps.filter((p) => byPart.has(p)).map((p) => `${p} ${byPart.get(p)!.join(" ")}`).join(" · ");
  const line1 = partLine(["인도", "싱어"]), line2 = partLine(["건반", "기타", "베이스", "드럼", "음향"]);
  return (
    <Page>
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">{heading(sl, s.thisWeek)} · {koDate(sl.when)} {sl.title}</h1>
        <div className="flex items-center gap-4">
          <YoutubeButton link={sl.playlist} canEdit={s.canEditSetlist && !isPastDay(sl.when)} onAddLink={() => setYtOpen(true)} />
          <YtLinkDialog sl={sl} open={ytOpen} onClose={() => setYtOpen(false)} />
          {s.canEditSetlist && !isPastDay(sl.when) && <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}/edit`)} className="text-[15px] font-bold" style={{ color: W.sub }}>고치기</button>}
          {s.canDeleteSetlist && <button type="button" disabled={del.busy} onClick={() => void del.run(sl)} className="flex items-center gap-1 text-[15px] font-bold disabled:opacity-50" style={{ color: "#F04452" }}><Trash2 className="h-4 w-4" />지우기</button>}
          {del.ui}
          <button type="button" onClick={() => void shareSetlist(sl)} className="flex items-center gap-1.5 text-[15px] font-bold"><MessageCircle className="h-4 w-4" />카톡으로 알리기</button>
          <button type="button" onClick={() => setParams({ export: "1" })} className="flex items-center gap-1.5 text-[15px] font-bold"><Upload className="h-4 w-4" />내보내기</button>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5">
        <div className="space-y-3">
          {sl.songs.map((g, i) => (
            <button key={i} type="button" onClick={() => navigate(`/app/viewer?set=${sl.id}&i=${i}`)} className="flex w-full items-center justify-between rounded-2xl bg-white px-6 py-5 text-left transition hover:shadow-md">
              <span className="min-w-0">
                <span className="block truncate text-[18px] font-bold">{i + 1}. {g.title}<SongYt link={g.youtube} />{g.isNew && <span className="ml-2 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold" style={{ background: W.blueBg, color: W.blue }}>새 곡</span>}</span>
                <span className="mt-1 block text-[13px]" style={{ color: W.muted }}>{g.form.length ? `송폼 · ${formText(g.form)}` : "송폼 없음"}{g.note ? ` · ${g.note}` : ""}</span>
              </span>
              <span className="shrink-0 text-[18px] font-extrabold" style={{ color: W.blue }}>{g.key || "키 미정"}</span>
            </button>
          ))}
          {sl.songs.length === 0 && <div className="rounded-2xl bg-white p-8 text-center" style={{ color: W.muted }}>아직 곡이 없어요</div>}
        </div>
        <div className="space-y-4 self-start">
          {s.team && (line1 || line2) && (
            <div className="rounded-2xl bg-white p-6">
              <p className="text-[17px] font-extrabold">파트</p>
              {line1 && <p className="mt-3 text-[15px]" style={{ color: W.sub }}>{line1}</p>}
              {line2 && <p className="mt-1.5 text-[15px]" style={{ color: W.sub }}>{line2}</p>}
            </div>
          )}
          <PrimaryBtn className="h-14" onClick={() => navigate(`/app/viewer?set=${sl.id}`)}>악보 보기</PrimaryBtn>
        </div>
      </div>
      {/* 콘티 내보내기(2026-12-19) — 앱 _ExportSheet: PDF · PNG · JPG, 콘티 표지, 필기도 같이 */}
      <ExportDialog open={!!params.get("export")} onClose={() => setParams({})} kind="conti"
        title={`${koDate(sl.when)} ${sl.title}`.trim()} sub={`${sl.songs.length}곡`}
        fileBase={`콘티_${koDate(sl.when)}${sl.title ? `_${sl.title}` : ""}`}
        songs={sl.songs.map((g) => toExport(g, s.sheets, ink, notes, s.teamId))}
        cover={{
          heading: `${koDate(sl.when)} ${sl.title}`.trim(),
          sub: [s.team?.name, `${sl.songs.length}곡`].filter(Boolean).join(" · "),
          rows: sl.songs.map((g) => ({ title: g.title, key: g.key, form: formText(g.form), note: g.note })),
          parts: s.team ? [line1, line2].filter(Boolean) : [],
        }} />
    </Page>
  );
}

// ── 콘티 만들기 · 고치기 (/app/setlist/new, /app/setlist/:id/edit) ─────
export function SetlistEdit() {
  const { id } = useParams();
  const s = useSpace();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editing = useSetlist(id);
  const init = useMemo(() => {
    if (editing) return editing;
    const w = Number(params.get("when"));
    const d = w ? new Date(w) : (() => { const n = nextSunday(); n.setHours(11, 0, 0, 0); return n; })();
    return { id: "", title: params.get("title") || "", when: d, songs: [] as Song[], who: {}, playlist: "" } as Setlist;
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [title, setTitle] = useState(init.title);
  const [date, setDate] = useState(() => toDateInput(init.when));
  const [time, setTime] = useState(() => toTimeInput(init.when));
  const [songs, setSongs] = useState<Song[]>(init.songs);
  const [playlist, setPlaylist] = useState(init.playlist);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null); // 알리기 창(2026-12-21)
  const ask = useAsk(); // (2026-12-26) 같은 날 콘티 확인 창
  const [addOpen, setAddOpen] = useState(false); // (2026-12-26) 찬양 추가하기 창
  useEffect(() => { setTitle(init.title); setDate(toDateInput(init.when)); setTime(toTimeInput(init.when)); setSongs(init.songs); setPlaylist(init.playlist); }, [init]);
  if (!s.ready) return <Spinner />;
  if (!s.canEditSetlist) return <Page><p className="py-20 text-center" style={{ color: W.muted }}>콘티는 인도자나 '콘티 수정' 권한을 받은 팀원만 만들 수 있어요.</p></Page>; // (2026-12-26) 앱 canEditSetlist

  const patch = (i: number, v: Partial<Song>) => setSongs(songs.map((g, j) => (j === i ? { ...g, ...v } : g)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= songs.length) return; const n = [...songs]; [n[i], n[j]] = [n[j], n[i]]; setSongs(n); };
  const when = new Date(`${date}T${time || "11:00"}:00`);
  const clash = s.setlists.find((x) => x.id !== editing?.id && x.when.toDateString() === when.toDateString());
  // (2026-12-26) 앱 setlist.dart _store와 같게: 곡 한 곡 이상 · 유튜브 주소 확인 · 같은 날 콘티가 있으면 "그래도 저장"
  //  버튼 두 개: [저장하기](알림 없음) / [저장하고 팀에 알리기](알림 보내기 창 — 보낼 때만 팀원 폰에 알림)
  const save = async (notify: boolean) => {
    setErr("");
    if (isNaN(when.getTime())) return setErr("날짜와 시간을 확인해 주세요.");
    if (!songs.length) return setErr("찬양을 한 곡 이상 넣어주세요.");
    if (ytKind(playlist) === "bad") return setErr("유튜브 주소가 아니에요.");
    const moved = !editing || editing.when.toDateString() !== when.toDateString();
    if (moved && clash && !(await ask.confirm({ title: `${when.getMonth() + 1}월 ${when.getDate()}일에 이미 콘티가 있어요`, body: "같은 시간이면 지금 콘티로 바뀌어요.\n날짜를 바꾸려면 [취소]를 누르세요.", ok: "그래도 저장" }))) return;
    setBusy(true);
    try {
      const newId = await saveSetlist(s.space, { title, when, songs, who: editing?.who || {}, playlist: playlist.trim() }, editing?.id);
      if (s.teamId && notify) { setSavedId(newId); setBusy(false); return; }
      toast.success("콘티를 저장했어요");
      navigate(`/app/setlist/${newId}`, { replace: true });
    } catch (e) { console.error(e); setErr("저장하지 못했어요. 잠시 후 다시 해 주세요."); setBusy(false); }
  };
  const yt = ytKind(playlist);
  return (
    <Page>
      {savedId && (
        <NotifySendSheet setlist={{ title, when, songs }} onDone={(sent) => {
          toast.success(sent ? "콘티를 저장하고 팀원들에게 알렸어요" : "콘티를 저장했어요");
          navigate(`/app/setlist/${savedId}`, { replace: true });
        }} />
      )}
      <button type="button" onClick={() => navigate(-1)} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
      <h1 className="mt-3 text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">{editing ? "콘티 고치기" : "새 콘티 만들기"}</h1>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5">
        <div className="space-y-3">
          {songs.map((g, i) => (
            <div key={i} className="rounded-2xl bg-white p-5 animate-in fade-in slide-in-from-bottom-1">
              <div className="flex items-center gap-3">
                <div className="flex flex-col"><button type="button" onClick={() => move(i, -1)} className="text-[11px]" style={{ color: W.muted }}>▲</button><GripVertical className="h-4 w-4" style={{ color: W.muted }} /><button type="button" onClick={() => move(i, 1)} className="text-[11px]" style={{ color: W.muted }}>▼</button></div>
                <span className="text-[17px] font-bold">{i + 1}.</span>
                <input value={g.title} onChange={(e) => patch(i, { title: e.target.value })} className="min-w-0 flex-1 rounded-lg px-2 py-1 text-[17px] font-bold outline-none focus:bg-[#F2F4F6]" />
                <select value={g.key} onChange={(e) => patch(i, { key: e.target.value })} className="h-9 rounded-lg px-2 text-[14px] font-extrabold outline-none" style={{ background: W.blueBg, color: W.blue }}>
                  <option value="">키 미정</option>
                  {KEY_NAMES.map((k) => <option key={k} value={k}>{k}키</option>)}
                </select>
                <label className="flex items-center gap-1 text-[13px]" style={{ color: W.sub }}><input type="checkbox" checked={g.isNew} onChange={(e) => patch(i, { isNew: e.target.checked })} className="accent-[#191F28]" />새 곡</label>
                <button type="button" aria-label="곡 빼기" onClick={() => setSongs(songs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" style={{ color: W.muted }} /></button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[12px] font-bold" style={{ color: W.muted }}>송폼</span>
                {FORM_BTNS.map(([c, l]) => <button key={c} type="button" onClick={() => (g.form.length >= FORM_MAX ? toast("송폼은 30칸까지 넣을 수 있어요") : patch(i, { form: [...g.form, c] }))} className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: W.bg, color: W.sub }}>+{c}{l && <span className="ml-0.5 font-normal" style={{ color: W.muted }}>{l}</span>}</button>)}
                <FormExtra form={g.form} onChange={(f) => patch(i, { form: f })} />
                {g.form.length > 0 && <button type="button" onClick={() => patch(i, { form: g.form.slice(0, -1) })} className="ml-1 text-[12px] underline" style={{ color: W.muted }}>하나 지우기</button>}
              </div>
              {g.form.length > 0 && <p className="mt-2 text-[13px]" style={{ color: W.sub }}>{formText(g.form)}</p>}
              <input value={g.note} onChange={(e) => patch(i, { note: e.target.value })} placeholder="메모 (선택)" className="mt-2 h-9 w-full rounded-lg px-3 text-[13px] outline-none" style={{ background: W.bg }} />
              {!g.hasSheet && <p className="mt-2 text-[12px]" style={{ color: "#F04452" }}>악보가 연결되지 않은 곡이에요</p>}
            </div>
          ))}
          {/* (2026-12-26) 곡 넣기: 앱처럼 [찬양 추가하기] 창(보관함에서 · 제목으로 · 유튜브 링크로) */}
          <button type="button" onClick={() => setAddOpen(true)} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed bg-white text-[16px] font-bold transition hover:bg-[#FAFBFC]" style={{ borderColor: "#D1D6DB", color: W.sub }}><Plus className="h-5 w-5" />찬양 추가하기</button>
          <AddSongs open={addOpen} onClose={() => setAddOpen(false)} onAdd={(n) => setSongs([...songs, ...n])} />
        </div>
        <div className="space-y-4 self-start rounded-3xl bg-white p-6">
          <Field label="예배 이름" placeholder="예: 주일 2부 예배" value={title} onChange={(e) => setTitle(e.target.value)} />
          {/* (2026-12-26) 앱 date_sheet.dart: 팀 예배 일정의 "다가오는 예배"를 눌러 바로 고르기 */}
          {upcoming(s.schedule, 6).length > 0 && (
            <div>
              <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>다가오는 예배</span>
              <div className="flex flex-wrap gap-1.5">
                {upcoming(s.schedule, 6).map((e) => {
                  const on = toDateInput(e.when) === date && toTimeInput(e.when) === time;
                  return <button key={e.when.getTime() + e.name} type="button" onClick={() => { setDate(toDateInput(e.when)); setTime(toTimeInput(e.when)); if (!title.trim()) setTitle(e.name); }}
                    className="rounded-full px-3 py-1.5 text-[13px] font-bold" style={on ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.sub }}>{mdLabel(e.when)} {e.name}</button>;
                })}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="날짜" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Field label="시간" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          {/* (2026-12-26) 앱 시간 빠르게 고르기 */}
          <div className="-mt-1 flex flex-wrap gap-1.5">
            {["09:00", "11:00", "14:00", "16:00", "19:30"].map((t) => (
              <button key={t} type="button" onClick={() => setTime(t)} className="rounded-full px-3 py-1.5 text-[13px] font-bold tabular-nums" style={time === t ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.sub }}>{Number(t.slice(0, 2)) < 12 ? "오전" : "오후"} {Number(t.slice(0, 2)) % 12 || 12}:{t.slice(3)}</button>
            ))}
          </div>
          {clash && <p className="text-[13px] font-semibold" style={{ color: "#B76E00" }}>이날 이미 콘티가 있어요({clash.title}). 시간이 같으면 덮어써요.</p>}
          <div>
            <Field label="유튜브 링크 (선택)" placeholder="유튜브 재생목록이나 영상 주소" value={playlist} onChange={(e) => setPlaylist(e.target.value)} />
            {yt !== "empty" && <p className="mt-1.5 pl-1 text-[13px] font-semibold" style={{ color: yt === "bad" ? "#F04452" : W.blue }}>{yt === "bad" ? "유튜브 주소가 아니에요" : "✓ 유튜브 주소예요"}</p>}
          </div>
          {err && <p className="text-[13px] font-semibold text-[#F04452]">{err}</p>}
          {s.teamId ? (
            <div className="grid grid-cols-[2fr_3fr] gap-2">
              <button type="button" disabled={busy} onClick={() => void save(false)} className="h-14 rounded-2xl text-[16px] font-bold disabled:opacity-50" style={{ background: W.bg }}>저장하기</button>
              <PrimaryBtn className="h-14" disabled={busy} onClick={() => void save(true)}>{busy ? "저장하는 중…" : "저장하고 팀에 알리기"}</PrimaryBtn>
            </div>
          ) : <PrimaryBtn className="h-14" disabled={busy} onClick={() => void save(false)}>{busy ? "저장하는 중…" : "저장하기"}</PrimaryBtn>}
          {ask.ui}
        </div>
      </div>
    </Page>
  );
}
const toDateInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toTimeInput = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

// ── 악보 보기 (/app/viewer?set=&i=) ─────────────────────
export function Viewer() {
  const s = useSpace();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const setId = params.get("set") || s.thisWeek?.id || "";
  const sl = useSetlist(setId);
  const i = Math.max(0, Number(params.get("i")) || 0);
  const [keys, setKeys] = useState<Record<number, string>>({});
  // (2026-12-21) 함께 넘기기(?live=1): 앱과 같은 live/session 으로 인도자 ↔ 팀원 곡 · 키를 맞춤. 주소의 live 는 곡을 넘겨도 유지
  const liveParam = params.get("live") === "1";
  const followOnly = params.get("follow") === "1"; // (2026-12-23) 홈 "따라가기" 띠로 들어옴 → 인도자도 묻지 않고 따라가기
  const goTo = (n: number) => { if (sl) setParams({ set: sl.id, i: String(Math.max(0, Math.min(sl.songs.length - 1, n))), ...(liveParam ? { live: "1" } : {}), ...(followOnly ? { follow: "1" } : {}) }); };
  const scroller = useRef<HTMLDivElement>(null);
  const [pageAt, setPageAt] = useState({ n: 1, end: false });
  // (2026-12-23) 여러 장 악보: [p]장(0부터)이 위에 오게 옮김 — 함께 넘기기에서 인도자가 보는 장 따라가기(앱 _showPage)
  const showPage = (p: number) => {
    const move = () => {
      const el = scroller.current; const box = el?.firstElementChild as HTMLElement | null;
      if (!el || !box) return;
      const t = box.children[Math.max(0, Math.min(box.children.length - 1, p))] as HTMLElement | undefined;
      if (!t) return;
      const top = p <= 0 ? 0 : el.scrollTop + t.getBoundingClientRect().top - el.getBoundingClientRect().top - 8;
      el.scrollTo({ top, behavior: "smooth" });
    };
    requestAnimationFrame(move);
    setTimeout(move, 400); // 악보 사진이 늦게 떠서 위치가 바뀌는 경우 한 번 더
  };
  const live = useLive({ s, enabled: liveParam, sl: sl || null, idx: sl ? Math.min(i, Math.max(0, sl.songs.length - 1)) : 0, go: goTo, keys, setKeys, page: pageAt.n - 1, showPage, followOnly });
  const ink = useSetlistInk(s.teamId, s.user?.uid, sl?.id); // 앱 필기(2026-12-18)
  const notes = useSetlistNotes(s.teamId, s.user?.uid, sl?.id); // 송폼 글자(2026-12-19)
  const [cv, setCv] = useChordView(); // 코드 보는 방법(2026-12-19)
  const [cs, setCs] = useChordSize(); // 코드 글자 크기(2026-12-19)
  // (2026-12-19) 이 콘티 곡들의 악보를 미리 받아 둠 → 곡을 넘길 때 바로 뜸
  usePreloadSheets(useMemo(() => (sl?.songs || []).flatMap((g) => sheetForSong(g, s.sheets)?.pages.map((p) => p.url) || []), [sl, s.sheets]));
  // ── 필기(2026-12-18): 흐름도 "악보 보기 · 필기" — [펜 (마우스로 긋기)] [형광펜] [지우개] [되돌리기] [키 바꾸기] 1 / 3 ›
  //  팀 화면이면 팀원 모두에게 보이게(앱 기본값), 개인 화면이면 나만 보이게 저장. 남의 팀 필기는 인도자만 지움(앱 _canErase)
  const [tool, setTool] = useState<InkTool | null>(null);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]); // (2026-12-26) 앱 PenToolbar.colors
  const drawAsk = useAsk(); // (2026-12-26) 필기 권한 안내 창
  // (2026-12-19) 송폼 글자도 되돌리기: 새로 넣음(nAdd) · 지움(nDel) · 옮기거나 고침(nSet: 바꾸기 전 모습)
  const [undo, setUndo] = useState<Array<{ t: "add" | "erase"; k: Ink } | { t: "nAdd" | "nDel" | "nSet"; n: Note }>>([]);
  const erased = useRef(new Set<string>());
  const [keyOpen, setKeyOpen] = useState(false);
  const [exp, setExp] = useState(false); // 이 곡 악보 내보내기(2026-12-19)
  const uid = s.user?.uid || "";
  // (2026-12-26) 앱 sheet.dart: 악보 보기를 연 동안 40초마다 "보는 중" · 95초 안에 신호 보낸 다른 팀원 수
  const viewKey = s.thisWeek?.id || null;
  const [viewAt, setViewAt] = useState<Date[]>([]);
  const [, setViewTick] = useState(0);
  useEffect(() => {
    if (!s.teamId || !uid || /wrdemo/.test(window.location.search)) return;
    const t = s.teamId;
    const off = watchViewing(t, uid, viewKey, setViewAt);
    void liveViewing(t, uid, s.myName, viewKey, true);
    const beat = setInterval(() => { void liveViewing(t, uid, s.myName, viewKey, true); setViewTick((n) => n + 1); }, 40000);
    return () => { off(); clearInterval(beat); void liveViewing(t, uid, s.myName, viewKey, false); };
  }, [s.teamId, uid, viewKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const watchers = viewAt.filter((d) => Date.now() - d.getTime() < 95000).length;
  // (2026-12-23) 함께 넘기기: 곡이 바뀌면 앱처럼 새 악보가 넘긴 방향에서 밀려 들어옴(앱 _slideIn — 35% 옆에서 0.26초)
  //  내 정보 › 함께 넘기기 설정(flipStyle): 0 밀기 · 1 바로 바뀌기 · 2 스르륵
  const slideDir = useRef(0);
  // (2026-12-23) 코드를 아직 안 찾은 악보의 키를 바꾸면: 포인트 확인 창 → [확인]일 때만 코드 찾기(기다리는 창) → 보관함 악보에 저장 → 키 바꾸기
  //  앱 같이 넘기기 · 악보 보기(_ensureChords → gateChordReading → readChordsPaid)와 같음
  //  (2026-12-23) 앱과 같게 고침: 따라가는 팀원은 키를 못 바꿈(앱은 인도자 화면에만 키 버튼) · 남은 포인트를 먼저 확인
  //   (넉넉하면 확인 창 · 0이면 '포인트를 다 썼어요' · 조금 모자라면 '앞의 N장만 찾기') · 찾은 원래 키를 콘티 곡에도 저장
  //   · 누른 만큼(반음 차이)만 바꿈(앱 _stepLiveKey) · 원래 키를 모르면 못 바꿈
  const [askPts, setAskPts] = useState<{ d: number; n: number; ok: number; left: number | null } | null>(null);
  const [ptsOut, setPtsOut] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false); // 누르는 순간부터 끝날 때까지 다시 안 받음(앱 _keyBusy)
  const [reading, setReading] = useState(false);
  const [pendingKey, setPendingKey] = useState<{ sheetId: string; idx: number; k: string; done: number } | null>(null);
  // (2026-12-23) 화면 맞춤: 악보 한 장이 화면 높이에 다 들어오게(모니터 크기에 맞춰). 고른 것은 이 브라우저에 기억, 기본은 켬
  const [fit, setFitRaw] = useState(() => { try { return localStorage.getItem("kontion_viewer_fit") !== "0"; } catch { return true; } });
  const setFit = (v: boolean) => { setFitRaw(v); try { localStorage.setItem("kontion_viewer_fit", v ? "1" : "0"); } catch { /* 저장 못 해도 화면은 바뀜 */ } };
  const [viewH, setViewH] = useState(0);
  useEffect(() => {
    const el = scroller.current; if (!el) return;
    const calc = () => { const cs = getComputedStyle(el); setViewH(el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)); };
    const ro = new ResizeObserver(calc); ro.observe(el); calc();
    return () => ro.disconnect();
  });
  // (2026-12-23) 코드를 찾아 저장한 악보가 다시 들어오면(모든 장 코드 있음) 고른 키로 바꿈
  useEffect(() => {
    if (!pendingKey || !sl) return;
    const g = sl.songs[pendingKey.idx]; const sh = g ? sheetForSong(g, s.sheets) : null;
    if (!sh || sh.id !== pendingKey.sheetId || sh.pages.filter((p) => p.analyzed).length < pendingKey.done) return;
    setPendingKey(null);
    if (sh.pages.every((p) => p.chords.length === 0)) { toast("이 악보에서 코드를 찾지 못했어요"); return; }
    applyKeyRef.current(pendingKey.idx, pendingKey.k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey, s.sheets, sl]);
  // (2026-12-23) 보통 악보 보기에서 키를 바꾸면 0.7초 뒤 콘티에 자동 저장(앱 _autoSaveConti · 개인 · 인도자만 · 코드 찾은 악보만)
  //  함께 넘기기 중이면 Live.tsx 가 저장(앱 _saveKeyToSetlist)
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applyKeyRef = useRef<(i: number, k: string) => void>(() => {});
  const slNow = useRef(sl); slNow.current = sl; // 저장할 때 가장 새 콘티로(방금 저장한 원래 키를 덮지 않게)
  const lastIdx = useRef<number | null>(null);
  const doUndo = () => {
    const last = undo[undo.length - 1];
    if (!last || !sl) return;
    setUndo(undo.slice(0, -1));
    if (last.t === "add") removeInk(last.k, s.teamId, uid, sl.id);
    else if (last.t === "erase") {
      erased.current.delete(last.k.id);
      addInk(last.k.shared ? s.teamId : null, last.k.uid || uid, last.k.name || s.myName, sl.id, { ...last.k });
    } else if (last.t === "nAdd") removeNote(last.n, s.teamId, uid, sl.id);
    else saveNote(s.teamId, uid, sl.id, last.n); // nDel · nSet: 예전 모습 그대로 다시 씀
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return; // 송폼 글자 쓰는 중엔 입력칸 자체 되돌리기
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); }
      if (e.key === "Escape") { setTool(null); setKeyOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => { setPageAt({ n: 1, end: false }); scroller.current?.scrollTo({ top: 0 }); }, [i, setId]);
  if (!s.ready) return <Spinner />;
  if (!sl || sl.songs.length === 0) return <ViewerEmpty />;
  const idx = Math.min(i, sl.songs.length - 1);
  if (lastIdx.current !== idx) { slideDir.current = lastIdx.current === null ? 0 : idx > lastIdx.current ? 1 : -1; lastIdx.current = idx; }
  const flip = Math.max(0, Math.min(2, Number((s.me as { flipStyle?: number } | null)?.flipStyle) || 0));
  const enterAnim = !live.on || slideDir.current === 0 || flip === 1 ? undefined
    : flip === 2 ? "liveFade 260ms ease-out both"
    : `${slideDir.current > 0 ? "liveFromRight" : "liveFromLeft"} 260ms cubic-bezier(0.33,1,0.68,1) both`;
  const song = sl.songs[idx];
  const sheet = sheetForSong(song, s.sheets);
  const orig = origOf(song, sheet);
  const key = keys[idx] || song.key || orig;
  const go = live.onGo; // 함께 넘기기면 인도자 곡 번호도 같이(2026-12-21)
  // (2026-12-23) 함께 넘기기 중 돌아가기 → 홈으로(화면을 나가면 따라가기도 끝남 · 팀원은 '나감'으로 표시).
  //  예전엔 뒤로 가기라 곡을 넘긴 만큼 이전 곡으로만 돌아갔음
  const goBack = () => (liveParam ? navigate("/app") : navigate(-1));
  const keyLocked = live.on && !live.leader; // (2026-12-23) 따라가는 팀원: 키는 보기만(앱 _memberTop)
  const knownOrig = !!(sheet?.origKey || song.origKey);
  const canSaveConti = !live.on && !!sheet && sheet.pages.length > 0 && !sheet.pages.some((p) => !p.analyzed) && (!s.teamId || s.leader);
  const applyKey = (i: number, k: string) => {
    live.onKey(i, k);
    const g = sl.songs[i]; const sh = g ? sheetForSong(g, s.sheets) : null;
    if (live.on || !g || !sh || sh.pages.some((p) => !p.analyzed) || (s.teamId && !s.leader)) return;
    const o = origOf(g, sh);
    if (keyTimer.current) clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(() => {
      const cur = slNow.current; if (!cur) return;
      const x0 = cur.songs[i];
      if (!x0 || x0.title !== g.title || x0.key === k) return; // 순서가 달라졌거나 이미 같으면 안 건드림
      const songs = cur.songs.map((x, j) => (j === i ? { ...x, key: k, origKey: x.origKey || o } : x));
      saveSetlist(s.space, { title: cur.title, when: cur.when, songs, who: cur.who, playlist: cur.playlist }, cur.id)
        .catch((e) => toast.error(`키를 저장하지 못했어요 · ${(e as Error).message || ""}`));
    }, 700);
  };
  applyKeyRef.current = applyKey;
  // 키 아래 작은 글씨(앱 _keyNote): 'A에서 −2 · 저장됨' / '원래 키' / '내 화면만'
  const keyNote = (() => {
    if (!knownOrig) return "";
    let d = semitoneBetween(orig, key); if (d > 6) d -= 12; if (d < -5) d += 12;
    const base = d === 0 ? "원래 키" : `${orig}에서 ${d > 0 ? "+" : "−"}${Math.abs(d)}`;
    if (live.on) return base;
    if (!canSaveConti) return `${base} · 내 화면만`;
    return `${base} · ${song.key === key ? "저장됨" : "저장 중"}`;
  })();
  const setKeyNow = (k: string) => {
    if (!knownOrig) { toast("이 곡은 원래 키를 몰라서 바꿀 수 없어요"); return; }
    applyKey(idx, k);
  };
  const changeKey = async (k: string) => {
    if (keyLocked || keyBusy || reading) return;
    const n = sheet ? sheet.pages.filter((p) => !p.analyzed).length : 0;
    if (!sheet || n === 0) { setKeyNow(k); return; }
    setKeyOpen(false);
    setKeyBusy(true);
    const left = await readPoints(s.teamId); // 앱 Points.allow: 못 읽으면 막지 않음
    setKeyBusy(false);
    const cost = s.teamId ? 10 : 15;
    const ok = left === null ? n : Math.min(n, Math.floor(left / cost));
    if (ok <= 0) { setPtsOut(true); return; }
    let d = semitoneBetween(key, k); if (d > 6) d -= 12; if (d < -5) d += 12;
    setAskPts({ d, n, ok, left });
  };
  const readAndChange = async () => {
    if (!askPts || !sheet || reading) return;
    const { d, ok } = askPts;
    setAskPts(null);
    setReading(true);
    try {
      const oldOrig = sheet.origKey;
      const pagesNew = [...sheet.pages];
      let first = "";
      let n = 0;
      for (let j = 0; j < pagesNew.length; j++) {
        if (pagesNew[j].analyzed || n++ >= ok) continue; // 앞의 ok장만
        const r = await readSheetUrl(pagesNew[j].url, s.teamId);
        pagesNew[j] = { ...pagesNew[j], chords: r.chords, analyzed: true };
        if (j === 0) first = r.key;
      }
      const newOrig = first || sheet.origKey; // 앱: 악보 첫 장의 원래 키
      await saveSheetChords(s.space, sheet.id, pagesNew, newOrig, sheet.key ? undefined : newOrig);
      // 찾은 원래 키를 콘티 곡에도(아직 임시 키 그대로인 곡만). 개인 · 인도자만 콘티 저장(앱과 같음)
      let base = song.key || newOrig;
      if (oldOrig !== newOrig) {
        const songs = sl.songs.map((g, j) => ((j === idx || g.sheetId === sheet.id || g.title === song.title) && (!g.origKey || (g.origKey === oldOrig && g.key === oldOrig)) ? { ...g, origKey: newOrig, key: newOrig } : g));
        if (songs[idx].key !== song.key) base = newOrig;
        if (!s.teamId || s.leader) await saveSetlist(s.space, { title: sl.title, when: sl.when, songs, who: sl.who, playlist: sl.playlist }, sl.id).catch((e) => console.error("[콘티] 원래 키 저장 실패", e));
      }
      // 저장된 악보가 들어오면 누른 만큼 바꿈(앱 _setKey(_semis + (v - before)))
      setPendingKey({ sheetId: sheet.id, idx, k: keyAfter(base, d), done: pagesNew.filter((p) => p.analyzed).length });
    } catch (e) {
      toast.error((e as Error).message || "코드를 읽지 못했어요. 다시 해 주세요");
    } finally { setReading(false); }
  };
  const shareTeam = live.canShare ? s.teamId : null; // 인도자가 "인도자만"으로 정하면 팀원 필기는 나만 보기로(앱 _canShare)
  const pages = sheet?.pages.length || 0;
  const drawFor = (page: number): InkDraw => ({
    tool,
    color: penColor,
    onAdd: ({ hl, pts }) => {
      const id = addInk(shareTeam, uid, s.myName, sl.id, { song: song.title, page, hl, pts, color: hl ? PEN_COLOR : penColor });
      setUndo((u) => [...u, { t: "add", k: { id, uid, name: s.myName, song: song.title, page, hl, pts, color: hl ? PEN_COLOR : penColor, shared: !!shareTeam } }]);
    },
    onErase: (k) => {
      if (erased.current.has(k.id)) return;
      erased.current.add(k.id);
      removeInk(k, s.teamId, uid, sl.id);
      setUndo((u) => [...u, { t: "erase", k }]);
    },
    canErase: (k) => !k.shared || k.uid === uid || s.leader,
    onNoteAdd: ({ x, y, text, bg, size }) => {
      const n = { uid, name: s.myName, song: song.title, page, text, x, y, bg, size, shared: !!s.teamId };
      const id = saveNote(s.teamId, uid, sl.id, n);
      setUndo((u) => [...u, { t: "nAdd", n: { ...n, id } }]);
    },
    onNoteChange: (n, patch) => {
      saveNote(s.teamId, uid, sl.id, { ...n, ...patch });
      setUndo((u) => [...u, { t: "nSet", n }]);
    },
    onNoteDelete: (n) => {
      removeNote(n, s.teamId, uid, sl.id);
      setUndo((u) => [...u, { t: "nDel", n }]);
    },
    canEditNote: (n) => !n.shared || n.uid === uid || s.leader,
  });
  const onScroll = () => {
    const el = scroller.current; if (!el || pages < 2) return;
    const n = Math.min(pages, Math.floor((el.scrollTop + el.clientHeight / 2) / (el.scrollHeight / pages)) + 1);
    const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
    if (n !== pageAt.n || end !== pageAt.end) setPageAt({ n, end });
  };
  // (2026-12-19) 도구는 아이콘으로 — 마우스를 올리면 이름이 뜸
  const ToolBtn = ({ on, label, tip, icon, onClick, disabled }: { on?: boolean; label?: string; tip: string; icon?: ReactNode; onClick: () => void; disabled?: boolean }) => (
    <span className="group relative">
      <button type="button" onClick={onClick} disabled={disabled} aria-label={tip} aria-pressed={on}
        className={`flex h-10 items-center justify-center rounded-xl text-[14px] font-bold transition-all active:scale-[0.94] disabled:opacity-30 ${icon ? "w-10" : "px-3.5"}`}
        style={on ? { background: W.ink, color: "#fff" } : { background: "#fff", color: W.ink }}>{icon || label}</button>
      <span className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-semibold text-white opacity-0 transition-opacity delay-200 group-hover:opacity-100" style={{ background: W.ink }}>{tip}</span>
    </span>
  );
  // (2026-12-26) 앱 sheet.dart _drawLocked: 팀 악보는 인도자 · '악보에 필기' 권한 받은 팀원만 → 아니면 안내 창
  const toggle = (t: InkTool) => {
    if (tool !== t && s.teamId && !s.canDraw) { void drawAsk.confirm({ title: "필기는 인도자가\n켜 줘야 해요", body: "인도자에게 '필기 켜 주세요'라고 말해 보세요.\n악보 보기와 같이 넘기기는 지금도 돼요", ok: "알겠어요", cancel: false }); return; }
    setTool(tool === t ? null : t);
  };
  return (
    <div className="flex h-[100dvh]" style={{ background: W.bg, color: W.ink, wordBreak: "keep-all" }}>
      {drawAsk.ui}
      <style>{`@keyframes liveFromRight{from{transform:translateX(35%)}to{transform:none}}@keyframes liveFromLeft{from{transform:translateX(-35%)}to{transform:none}}@keyframes liveFade{from{opacity:0}to{opacity:1}}`}</style>
      <aside className="hidden w-[240px] shrink-0 flex-col bg-white px-4 py-6 lg:flex">
        <button type="button" onClick={() => goBack()} className="flex items-center px-2 text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
        <p className="mt-6 px-2 text-[13px]" style={{ color: W.muted }}>{s.thisWeek?.id === sl.id ? "이번 주" : koDate(sl.when)} {sl.songs.length}곡</p>
        <ul className="mt-2 space-y-1">
          {sl.songs.map((g, j) => (
            <li key={j}><button type="button" onClick={() => go(j)} className="w-full truncate rounded-xl px-3 py-3 text-left text-[15px] transition" style={{ background: j === idx ? W.bg : undefined, fontWeight: j === idx ? 700 : 400, color: j === idx ? W.ink : W.sub }}>{j + 1}. {g.title}</button></li>
          ))}
        </ul>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-3 py-3 sm:px-6 lg:px-8 lg:py-6">
        <button type="button" onClick={() => goBack()} className="mb-2 flex w-fit items-center text-[14px] lg:hidden" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="w-full truncate text-[18px] font-extrabold lg:w-auto lg:min-w-[260px] lg:flex-1 lg:text-[22px]">{idx + 1}. {song.title} · {key}키{watchers > 0 && <span className="ml-2 align-middle text-[14px] font-bold" style={{ color: "#03B26C" }}>{watchers}명 함께 보는 중</span>}</h1>{/* (2026-12-19) 제목 최소 폭 — 모자라면 도구 줄이 아랫줄로 */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <ChordModeToggle mode={cv} onChange={setCv} onGray />
            <ChordSizeStepper value={cs} onChange={setCs} onGray className="mr-1" />
            {sheet && pages > 0 && <>
              <ToolBtn on={tool === "pen"} tip="펜 (마우스로 긋기)" icon={<Pen className="h-[18px] w-[18px]" />} onClick={() => toggle("pen")} />
              {tool === "pen" && PEN_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setPenColor(c)} aria-label="펜 색" className="grid h-10 w-7 place-items-center">
                  <span className="h-5 w-5 rounded-full" style={{ background: "#" + (c & 0xffffff).toString(16).padStart(6, "0"), boxShadow: penColor === c ? `0 0 0 2px #fff, 0 0 0 4px ${W.ink}` : "none" }} />
                </button>
              ))}
              <ToolBtn on={tool === "hl"} tip="형광펜" icon={<Highlighter className="h-[18px] w-[18px]" />} onClick={() => toggle("hl")} />
              <ToolBtn on={tool === "text"} tip="송폼 글자 (악보를 눌러 쓰기)" icon={<Type className="h-[18px] w-[18px]" />} onClick={() => toggle("text")} />
              <ToolBtn on={tool === "eraser"} tip="지우개" icon={<Eraser className="h-[18px] w-[18px]" />} onClick={() => toggle("eraser")} />
              <ToolBtn tip="되돌리기 (⌘Z)" icon={<Undo2 className="h-[18px] w-[18px]" />} onClick={doUndo} disabled={undo.length === 0} />
              <span className="mx-1 h-5 w-px" style={{ background: W.line }} />
            </>}
            <div className="relative">
              {keyLocked ? <span className="flex h-10 items-center rounded-xl bg-white px-3.5 text-[14px] font-bold">{key}키</span>
                : <ToolBtn on={keyOpen} tip="키 바꾸기" label={keyBusy ? "확인 중…" : `${key}키`} disabled={keyBusy} onClick={() => setKeyOpen(!keyOpen)} />}
              {keyOpen && !keyLocked && (
                <div className="absolute right-0 top-11 z-20 rounded-2xl bg-white p-2 shadow-[0_8px_30px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95 duration-150">
                  <KeyStepper value={key} onChange={(k) => void changeKey(k)} />
                  {keyNote && <p className="mt-1.5 text-center text-[12px] font-semibold" style={{ color: W.muted }}>{keyNote}</p>}
                </div>
              )}
            </div>
            {sheet && pages > 0 && <ToolBtn on={fit} tip={fit ? "화면 맞춤 끄기 (폭에 맞춰 크게)" : "화면 맞춤 (한 장이 화면에 다 보이게)"} icon={fit ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />} onClick={() => setFit(!fit)} />}
            {sheet && pages > 0 && <ToolBtn tip="이 악보 내보내기" icon={<Upload className="h-[18px] w-[18px]" />} onClick={() => { setTool(null); setExp(true); }} />}
            <span className="ml-1.5 flex items-center text-[15px] font-bold">
              {idx > 0 && <button type="button" aria-label="이전 곡" onClick={() => go(idx - 1)} className="mr-0.5 flex h-8 w-6 items-center justify-center"><ChevronLeft className="h-4 w-4" /></button>}
              {idx + 1} / {sl.songs.length}
              <button type="button" aria-label="다음 곡" disabled={idx >= sl.songs.length - 1} onClick={() => go(idx + 1)} className="ml-0.5 flex h-8 w-6 items-center justify-center disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
            </span>
          </div>
        </div>
        <LiveBar live={live} s={s} sl={sl} onEnd={() => goBack()} />
        {/* (2026-12-23) 포인트 확인 창 — 앱 pointsConfirm(넉넉할 때) · pointsGate(조금 모자랄 때)와 같은 글 */}
        <Modal open={!!askPts} onClose={() => setAskPts(null)} className="w-full max-w-[420px]">
          {askPts && (askPts.ok >= askPts.n ? (
            <div className="rounded-3xl bg-white px-6 pb-4 pt-7">
              <p className="text-[21px] font-extrabold leading-snug">코드를 찾으면 포인트를 써요</p>
              <p className="mt-2 text-[15px] leading-relaxed" style={{ color: W.sub }}>아직 코드를 찾지 않은 악보 {askPts.n}장이에요. 코드를 찾아야 키를 바꿀 수 있어요</p>
              {(() => { const use = askPts.n * (s.teamId ? 10 : 15); const l = askPts.left; return (
                <div className="mt-4 rounded-2xl px-4 py-2.5" style={{ background: W.bg }}>
                  {([["이번에 쓰는 포인트", `${use}P`, true], ["지금 남은 포인트", l === null ? "확인 못 했어요" : `${l}P`, false], ["쓰고 난 뒤", l === null ? "-" : `${Math.max(0, l - use)}P`, false]] as const).map(([k, v, strong]) => (
                    <div key={k} className="flex items-center py-[5px]"><span className="flex-1 text-[16px]" style={{ color: W.sub }}>{k}</span><span className={`text-[17px] ${strong ? "font-extrabold" : "font-bold"}`} style={{ color: strong ? W.blue : W.ink }}>{v}</span></div>
                  ))}
                </div>); })()}
              <p className="mt-2 text-[14px] leading-normal" style={{ color: W.muted }}>한 번 찾은 악보는 다음부터 키를 바꿔도 포인트를 쓰지 않아요</p>
              <button type="button" onClick={() => void readAndChange()} className="mt-5 h-[52px] w-full rounded-2xl text-[16px] font-bold text-white" style={{ background: W.ink }}>{askPts.n * (s.teamId ? 10 : 15)}P 쓰고 코드 찾기</button>
              <button type="button" onClick={() => setAskPts(null)} className="mt-1 h-11 w-full text-[15px]" style={{ color: W.muted }}>그만두기</button>
            </div>
          ) : (
            <div className="rounded-3xl bg-white px-6 pb-4 pt-7">
              <p className="text-[21px] font-extrabold leading-snug">남은 포인트가 {askPts.left}뿐이에요</p>
              <p className="mt-2 text-[15px] leading-relaxed" style={{ color: W.sub }}>악보 {askPts.n}장 중 앞의 {askPts.ok}장만 코드를 찾을 수 있어요</p>
              <button type="button" onClick={() => void readAndChange()} className="mt-5 h-[52px] w-full rounded-2xl text-[16px] font-bold text-white" style={{ background: W.ink }}>앞의 {askPts.ok}장만 찾기</button>
              <button type="button" onClick={() => setAskPts(null)} className="mt-1 h-11 w-full text-[15px]" style={{ color: W.muted }}>그만두기</button>
            </div>
          ))}
        </Modal>
        {/* (2026-12-23) 포인트를 다 썼어요 — 앱 PointsOutScreen(가격 숨김)과 같은 글 */}
        <Modal open={ptsOut} onClose={() => setPtsOut(false)} className="w-full max-w-[400px]">
          <div className="rounded-3xl bg-white p-7">
            <p className="text-[24px] font-extrabold leading-snug">포인트를<br />다 썼어요</p>
            <p className="mt-2.5 text-[15px]" style={{ color: W.sub }}>다음 달 1일에 무료 30포인트가 생겨요</p>
            <button type="button" onClick={() => setPtsOut(false)} className="mt-7 h-[52px] w-full rounded-2xl text-[16px] font-bold text-white" style={{ background: W.ink }}>알겠어요</button>
          </div>
        </Modal>
        {/* (2026-12-23) 코드 찾는 중 — 닫을 수 없음(끝나면 자동으로 닫힘). 앱 같이 넘기기 withLoading('악보에서 코드를 찾는 중이에요', buddy) */}
        <Modal open={reading || !!pendingKey} onClose={() => {}} className="w-full max-w-[340px]">
          <div className="flex flex-col items-center rounded-3xl bg-white px-6 pb-6 pt-7 text-center">
            <ContiBuddy width={96} fallback={<span className="h-11 w-11 animate-spin rounded-full border-4" style={{ borderColor: W.blueBg, borderTopColor: W.blue }} />} />
            <p className="mt-[18px] text-[19px] font-bold">악보에서 코드를 찾는 중이에요</p>
            <p className="mt-1.5 text-[15px] leading-normal" style={{ color: W.muted }}>잠시만 기다려 주세요</p>
          </div>
        </Modal> {/* 함께 넘기기 상태(2026-12-21) */}
        <div className="relative mt-3 flex min-h-0 flex-1 flex-col lg:mt-4">
          <div ref={scroller} onScroll={onScroll} className={`flex-1 overflow-y-auto overflow-x-hidden rounded-2xl p-2 sm:p-4 lg:rounded-3xl lg:p-6 ${fit ? "snap-y snap-proximity scroll-pt-2 sm:scroll-pt-4 lg:scroll-pt-6" : ""}`} style={{ background: "#E9ECEF" }}>
            {sheet && pages ? (
              <div key={`${sheet.id}-${idx}`} className={`mx-auto ${fit ? "space-y-6" : "max-w-[760px] space-y-5"} ${enterAnim ? "" : "animate-in fade-in duration-300"}`} style={enterAnim ? { animation: enterAnim } : undefined}>
                {sheet.pages.map((p, j) => {
                  const view = <SheetPageView key={j} page={p} origKey={orig} semi={semitoneBetween(orig, key)} mode={cv} chordScale={cs} ink={inkFor(ink, song.title, j)} notes={notesFor(notes, song.title, j)} draw={drawFor(j)} className="shadow-sm" />;
                  // 화면 맞춤: 장 높이가 보이는 높이에 딱 맞게 폭을 정함(넓은 화면이면 가운데, 좁은 화면이면 폭에 맞춤)
                  return fit && viewH > 0
                    ? <div key={j} className="mx-auto snap-start" style={{ width: `min(100%, ${Math.floor(viewH * p.width / p.height)}px)` }}>{view}</div>
                    : view;
                })}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-center text-[15px]" style={{ color: W.muted }}>이 곡은 아직 악보가 없어요.</div>
            )}
          </div>
          {/* 여러 쪽이면 아래 안내(흐름도) — 끝까지 내리면 사라짐 */}
          {pages > 1 && !pageAt.end && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-bold text-white shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300" style={{ background: "rgba(25,31,40,0.88)" }}>
              ↓ 아래로 내리면 악보가 이어져요 · {pageAt.n}/{pages}쪽
            </div>
          )}
        </div>
      </main>
      <ExportDialog open={exp} onClose={() => setExp(false)} kind="sheet" title={song.title} sub={`${key}키`} fileBase={`${song.title}_${key}키`} songs={[toExport(song, s.sheets, ink, notes, s.teamId, key)]} />
    </div>
  );
}

function ViewerEmpty() {
  const s = useSpace();
  const navigate = useNavigate();
  return (
    <Page>
      <div className="mx-auto mt-24 max-w-[420px] rounded-3xl bg-white p-10 text-center">
        <p className="text-[22px] font-extrabold">{s.leader ? "지금 설정된 콘티가 없어요" : "콘티가 아직 만들어지지 않았어요"}</p>
        <p className="mt-2 text-[14px]" style={{ color: W.muted }}>{s.leader ? "콘티를 만들면 바로 악보를 볼 수 있어요" : "팀 인도자에게 요청해 주세요"}</p>
        {s.leader && <PrimaryBtn className="mt-6" onClick={() => navigate("/app/setlist/new")}>콘티 만들기</PrimaryBtn>}
        <button type="button" onClick={() => navigate("/app")} className="mt-4 text-[14px]" style={{ color: W.sub }}><X className="mr-1 inline h-4 w-4" />닫기</button>
      </div>
    </Page>
  );
}

// ── 예배 모드(2026-12-21) — 앱 lib/screens/worship.dart WorshipScreen 과 같음: 저장 · 연결 없이 혼자 악보만 크게 ──
//  왼쪽 1/4 누르면 이전 곡, 오른쪽 1/4 누르면 다음 곡, 가운데 누르면 메뉴(나가기 · 곡 번호 · 이전/다음)
export function WorshipMode() {
  const s = useSpace();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sl = useSetlist(params.get("set") || s.thisWeek?.id || "");
  const [now, setNow] = useState(0);
  const [menu, setMenu] = useState(false);
  const [hint, setHint] = useState(true);
  const [cv] = useChordView();
  const [cs] = useChordSize();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setTimeout(() => setHint(false), 3000); return () => clearTimeout(t); }, []);
  useEffect(() => { box.current?.scrollTo({ top: 0 }); }, [now]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!sl) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") setNow((n) => Math.min(sl.songs.length - 1, n + 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setNow((n) => Math.max(0, n - 1));
      if (e.key === "Escape") setMenu((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sl]);
  usePreloadSheets(useMemo(() => (sl?.songs || []).flatMap((g) => sheetForSong(g, s.sheets)?.pages.map((p) => p.url) || []), [sl, s.sheets]));
  if (!s.ready) return <Spinner />;
  if (!sl || sl.songs.length === 0) return <ViewerEmpty />;
  const n = Math.min(now, sl.songs.length - 1);
  const song = sl.songs[n];
  const sheet = sheetForSong(song, s.sheets);
  const orig = origOf(song, sheet);
  const key = song.key || orig;
  const exit = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); navigate(-1); };
  const full = () => { if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {}); };
  const tap = (e: { currentTarget: HTMLDivElement; clientX: number }) => {
    const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width;
    if (x < 0.25) setNow(Math.max(0, n - 1));
    else if (x > 0.75) setNow(Math.min(sl.songs.length - 1, n + 1));
    else setMenu(!menu);
  };
  return (
    <div className="fixed inset-0 z-40 bg-black" style={{ wordBreak: "keep-all" }}>
      <div ref={box} onClick={tap} className="h-full overflow-y-auto">
        {sheet && sheet.pages.length ? (
          <div key={`${sheet.id}-${n}`} className="mx-auto max-w-[900px] space-y-2 animate-in fade-in duration-200">
            {sheet.pages.map((p, j) => <SheetPageView key={j} page={p} origKey={orig} semi={semitoneBetween(orig, key)} mode={cv} chordScale={cs} />)}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-[17px] font-bold text-white/70">이 곡은 악보가 아직 없어요</div>
        )}
      </div>
      {menu && <>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-black/80 px-4 py-3 text-white animate-in fade-in slide-in-from-top-2 duration-150">
          <button type="button" onClick={exit} className="flex items-center gap-1 text-[15px] font-bold"><ChevronLeft className="h-5 w-5" />나가기</button>
          <span className="truncate text-[15px] font-bold">{n + 1} / {sl.songs.length}곡 · {key}키</span>
          <button type="button" onClick={full} aria-label="전체 화면" className="rounded-lg p-1.5"><Maximize2 className="h-5 w-5" /></button>
        </div>
        <div className="absolute inset-x-0 bottom-0 grid grid-cols-2 gap-3 bg-black/80 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] animate-in fade-in slide-in-from-bottom-2 duration-150">
          <button type="button" disabled={n === 0} onClick={() => setNow(n - 1)} className="h-12 rounded-xl bg-white/15 text-[16px] font-bold text-white disabled:opacity-30">이전 곡</button>
          <button type="button" disabled={n >= sl.songs.length - 1} onClick={() => setNow(n + 1)} className="h-12 rounded-xl bg-white text-[16px] font-bold disabled:opacity-30" style={{ color: W.ink }}>다음 곡</button>
        </div>
      </>}
      {hint && !menu && <div className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/80 px-4 py-2 text-[14px] font-bold text-white">가운데를 누르면 메뉴가 나와요</div>}
    </div>
  );
}
