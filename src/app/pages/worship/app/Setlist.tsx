// 콘티온 웹(2026-12-16) — 콘티 상세 · 콘티 화면 · 콘티 만들기/고치기 · 악보 보기 (흐름도 1~2줄)
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, ArrowUpDown, ArrowRight, Upload, Maximize2, Plus, Trash2, GripVertical, X, Minus, Pen, Highlighter, Eraser, Undo2, Type } from "lucide-react";
import { Page } from "./Screens";
import { useSpace } from "./Space";
import { Field, PrimaryBtn, Spinner, W } from "./ui";
import { saveSetlist, sheetForSong, addInk, removeInk, saveNote, removeNote, PEN_COLOR, type Setlist, type Song, type Sheet, type Ink, type Note } from "./data";
import { koDate, nextSunday } from "./schedule";
import { KEY_NAMES, semitoneBetween, keyAfter } from "./transpose";
import { ExportDialog } from "./ExportDialog";
import { NotifySendSheet } from "./Notify";
import { useLive, LiveBar } from "./Live"; // 함께 넘기기(2026-12-21) // 콘티 저장 뒤 팀원에게 알리기(2026-12-21, 앱 setlist.dart _save)
import { toast } from "sonner";
import type { ExportSong } from "./exportConti";
import { SheetPageView, useSetlistInk, inkFor, useSetlistNotes, notesFor, useChordView, ChordModeToggle, useChordSize, ChordSizeStepper, usePreloadSheets, type InkTool, type InkDraw } from "./SheetView";

const FORMS = ["전주", "1절", "2절", "3절", "후렴", "브릿지", "간주", "엔딩", "반복"];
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

function useSetlist(id: string | undefined) {
  const s = useSpace();
  return useMemo(() => (id === "this" ? s.thisWeek : s.setlists.find((x) => x.id === id) || (s.thisWeek?.id === id ? s.thisWeek : null)), [id, s.setlists, s.thisWeek]);
}
const heading = (sl: Setlist, thisWeek: Setlist | null) => `${thisWeek?.id === sl.id ? "이번 주 콘티" : "콘티"}`;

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
            <span>{koDate(sl.when)} {sl.title}{myPart ? ` · 내 파트 ${myPart}` : ""}</span>
            <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}/full`)} className="font-bold" style={{ color: W.sub }}>콘티 자세히 ›</button>
          </div>
          <p className="mt-2 text-[13px]" style={{ color: W.muted }}>곡을 누르면 오른쪽에 악보가 열려요</p>
          <ul className="mt-4 space-y-1.5">
            {sl.songs.map((g, i) => (
              <li key={i}>
                <button type="button" onClick={() => setSel(i)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition" style={{ background: sel === i ? W.bg : undefined }}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white" style={{ background: W.ink }}>{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[16px]">{g.title}</span>
                  <span className="rounded-lg px-2 py-1 text-[14px] font-extrabold" style={{ color: W.blue, background: sel === i ? "transparent" : W.blueBg }}>{(keys[i] || g.key) ? `${keys[i] || g.key}키` : "키 미정"}</span>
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
          {s.leader && <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}/edit`)} className="mt-3 w-full text-center text-[14px] font-bold" style={{ color: W.sub }}>콘티 고치기</button>}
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
  if (!s.ready) return <Spinner />;
  if (!sl) return <Page><p className="py-20 text-center" style={{ color: W.muted }}>콘티를 찾지 못했어요.</p></Page>;
  // 파트: 팀원 파트별 이름(앱은 콘티의 who 칸을 숨김 — 팀 명단으로 보여 줌)
  const byPart = new Map<string, string[]>();
  for (const m of s.members) byPart.set(m.part, [...(byPart.get(m.part) || []), m.name]);
  const partLine = (ps: string[]) => ps.filter((p) => byPart.has(p)).map((p) => `${p} ${byPart.get(p)!.join(" ")}`).join(" · ");
  const line1 = partLine(["인도", "싱어"]), line2 = partLine(["건반", "기타", "베이스", "드럼", "음향"]);
  return (
    <Page>
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">{heading(sl, s.thisWeek)} · {koDate(sl.when)} {sl.title}</h1>
        <div className="flex items-center gap-4">
          {s.leader && <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}/edit`)} className="text-[15px] font-bold" style={{ color: W.sub }}>고치기</button>}
          <button type="button" onClick={() => setParams({ export: "1" })} className="flex items-center gap-1.5 text-[15px] font-bold"><Upload className="h-4 w-4" />내보내기</button>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5">
        <div className="space-y-3">
          {sl.songs.map((g, i) => (
            <button key={i} type="button" onClick={() => navigate(`/app/viewer?set=${sl.id}&i=${i}`)} className="flex w-full items-center justify-between rounded-2xl bg-white px-6 py-5 text-left transition hover:shadow-md">
              <span className="min-w-0">
                <span className="block truncate text-[18px] font-bold">{i + 1}. {g.title}{g.isNew && <span className="ml-2 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold" style={{ background: W.blueBg, color: W.blue }}>새 곡</span>}</span>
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
          {sl.playlist && <a href={sl.playlist} target="_blank" rel="noreferrer" className="block text-center text-[14px] font-bold underline" style={{ color: W.sub }}>참고 영상 보기</a>}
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
  const [add, setAdd] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null); // 알리기 창(2026-12-21)
  useEffect(() => { setTitle(init.title); setDate(toDateInput(init.when)); setTime(toTimeInput(init.when)); setSongs(init.songs); setPlaylist(init.playlist); }, [init]);
  if (!s.ready) return <Spinner />;
  if (!s.leader) return <Page><p className="py-20 text-center" style={{ color: W.muted }}>콘티는 인도자만 만들 수 있어요.</p></Page>;

  const matches = add.trim() ? s.sheets.filter((x) => x.title.replace(/\s+/g, "").includes(add.replace(/\s+/g, ""))).slice(0, 6) : s.sheets.slice(0, 6);
  const addSheet = (x: Sheet) => { setSongs([...songs, { title: x.title, origKey: x.origKey, key: x.key || x.origKey, note: "", isNew: false, hasSheet: true, sheetId: x.id, form: [] }]); setAdd(""); };
  const addTitle = () => { if (!add.trim()) return; setSongs([...songs, { title: add.trim(), origKey: "", key: "", note: "", isNew: false, hasSheet: false, form: [] }]); setAdd(""); };
  const patch = (i: number, v: Partial<Song>) => setSongs(songs.map((g, j) => (j === i ? { ...g, ...v } : g)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= songs.length) return; const n = [...songs]; [n[i], n[j]] = [n[j], n[i]]; setSongs(n); };
  const when = new Date(`${date}T${time || "11:00"}:00`);
  const clash = s.setlists.find((x) => x.id !== editing?.id && x.when.toDateString() === when.toDateString());
  const save = async () => {
    setErr("");
    if (isNaN(when.getTime())) return setErr("날짜와 시간을 확인해 주세요.");
    setBusy(true);
    try {
      const newId = await saveSetlist(s.space, { title, when, songs, who: editing?.who || {}, playlist: playlist.trim() }, editing?.id);
      // (2026-12-21) 앱처럼 저장한 뒤 "팀원들에게 알려줄까요?" 창. 개인용은 알릴 팀원이 없어서 바로 콘티로
      if (s.teamId) { setSavedId(newId); setBusy(false); return; }
      navigate(`/app/setlist/${newId}`, { replace: true });
    } catch (e) { console.error(e); setErr("저장하지 못했어요. 잠시 후 다시 해 주세요."); setBusy(false); }
  };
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
                {FORMS.map((f) => <button key={f} type="button" onClick={() => patch(i, { form: [...g.form, f] })} className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: W.bg, color: W.sub }}>+{f}</button>)}
                {g.form.length > 0 && <button type="button" onClick={() => patch(i, { form: g.form.slice(0, -1) })} className="ml-1 text-[12px] underline" style={{ color: W.muted }}>하나 지우기</button>}
              </div>
              {g.form.length > 0 && <p className="mt-2 text-[13px]" style={{ color: W.sub }}>{formText(g.form)}</p>}
              <input value={g.note} onChange={(e) => patch(i, { note: e.target.value })} placeholder="메모 (선택)" className="mt-2 h-9 w-full rounded-lg px-3 text-[13px] outline-none" style={{ background: W.bg }} />
              {!g.hasSheet && <p className="mt-2 text-[12px]" style={{ color: "#F04452" }}>악보가 연결되지 않은 곡이에요</p>}
            </div>
          ))}
          {/* 곡 넣기: 보관함 악보에서 고르거나 제목만 */}
          <div className="rounded-2xl bg-white p-5">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addTitle(); }}>
              <input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="곡 제목을 넣거나 보관함 악보를 골라요" className="h-11 min-w-0 flex-1 rounded-xl px-4 text-[15px] outline-none" style={{ background: W.field }} />
              <button type="submit" disabled={!add.trim()} className="h-11 rounded-xl px-4 text-[14px] font-bold disabled:opacity-40" style={{ background: W.bg }}>제목으로 넣기</button>
            </form>
            {matches.length > 0 && (
              <ul className="mt-3 grid grid-cols-2 gap-2">
                {matches.map((x) => (
                  <li key={x.id}><button type="button" onClick={() => addSheet(x)} className="flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-[14px] hover:bg-[#F7F8FA]" style={{ borderColor: W.line }}>
                    <span className="truncate">{x.title}</span><span className="ml-2 shrink-0 text-[12px] font-bold" style={{ color: W.blue }}>{x.origKey} · 악보</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="space-y-4 self-start rounded-3xl bg-white p-6">
          <Field label="예배 이름" placeholder="예: 주일 2부 예배" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="날짜" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Field label="시간" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          {clash && <p className="text-[13px] font-semibold" style={{ color: "#B76E00" }}>이날 이미 콘티가 있어요({clash.title}). 시간이 같으면 덮어써요.</p>}
          <Field label="참고 영상 링크 (선택)" placeholder="유튜브 재생목록 등" value={playlist} onChange={(e) => setPlaylist(e.target.value)} />
          {err && <p className="text-[13px] font-semibold text-[#F04452]">{err}</p>}
          <PrimaryBtn className="h-14" disabled={busy} onClick={() => void save()}>{busy ? "저장하는 중…" : "저장하기"}</PrimaryBtn>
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
  const goTo = (n: number) => { if (sl) setParams({ set: sl.id, i: String(Math.max(0, Math.min(sl.songs.length - 1, n))), ...(liveParam ? { live: "1" } : {}) }); };
  const live = useLive({ s, enabled: liveParam, sl: sl || null, idx: sl ? Math.min(i, Math.max(0, sl.songs.length - 1)) : 0, go: goTo, keys, setKeys });
  const ink = useSetlistInk(s.teamId, s.user?.uid, sl?.id); // 앱 필기(2026-12-18)
  const notes = useSetlistNotes(s.teamId, s.user?.uid, sl?.id); // 송폼 글자(2026-12-19)
  const [cv, setCv] = useChordView(); // 코드 보는 방법(2026-12-19)
  const [cs, setCs] = useChordSize(); // 코드 글자 크기(2026-12-19)
  // (2026-12-19) 이 콘티 곡들의 악보를 미리 받아 둠 → 곡을 넘길 때 바로 뜸
  usePreloadSheets(useMemo(() => (sl?.songs || []).flatMap((g) => sheetForSong(g, s.sheets)?.pages.map((p) => p.url) || []), [sl, s.sheets]));
  // ── 필기(2026-12-18): 흐름도 "악보 보기 · 필기" — [펜 (마우스로 긋기)] [형광펜] [지우개] [되돌리기] [키 바꾸기] 1 / 3 ›
  //  팀 화면이면 팀원 모두에게 보이게(앱 기본값), 개인 화면이면 나만 보이게 저장. 남의 팀 필기는 인도자만 지움(앱 _canErase)
  const [tool, setTool] = useState<InkTool | null>(null);
  // (2026-12-19) 송폼 글자도 되돌리기: 새로 넣음(nAdd) · 지움(nDel) · 옮기거나 고침(nSet: 바꾸기 전 모습)
  const [undo, setUndo] = useState<Array<{ t: "add" | "erase"; k: Ink } | { t: "nAdd" | "nDel" | "nSet"; n: Note }>>([]);
  const erased = useRef(new Set<string>());
  const [keyOpen, setKeyOpen] = useState(false);
  const [exp, setExp] = useState(false); // 이 곡 악보 내보내기(2026-12-19)
  const scroller = useRef<HTMLDivElement>(null);
  const [pageAt, setPageAt] = useState({ n: 1, end: false });
  const uid = s.user?.uid || "";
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
  const song = sl.songs[idx];
  const sheet = sheetForSong(song, s.sheets);
  const orig = origOf(song, sheet);
  const key = keys[idx] || song.key || orig;
  const go = live.onGo; // 함께 넘기기면 인도자 곡 번호도 같이(2026-12-21)
  const shareTeam = live.canShare ? s.teamId : null; // 인도자가 "인도자만"으로 정하면 팀원 필기는 나만 보기로(앱 _canShare)
  const pages = sheet?.pages.length || 0;
  const drawFor = (page: number): InkDraw => ({
    tool,
    onAdd: ({ hl, pts }) => {
      const id = addInk(shareTeam, uid, s.myName, sl.id, { song: song.title, page, hl, pts });
      setUndo((u) => [...u, { t: "add", k: { id, uid, name: s.myName, song: song.title, page, hl, pts, color: PEN_COLOR, shared: !!shareTeam } }]);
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
  const toggle = (t: InkTool) => setTool(tool === t ? null : t);
  return (
    <div className="flex h-[100dvh]" style={{ background: W.bg, color: W.ink, wordBreak: "keep-all" }}>
      <aside className="hidden w-[240px] shrink-0 flex-col bg-white px-4 py-6 lg:flex">
        <button type="button" onClick={() => navigate(-1)} className="flex items-center px-2 text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
        <p className="mt-6 px-2 text-[13px]" style={{ color: W.muted }}>{s.thisWeek?.id === sl.id ? "이번 주" : koDate(sl.when)} {sl.songs.length}곡</p>
        <ul className="mt-2 space-y-1">
          {sl.songs.map((g, j) => (
            <li key={j}><button type="button" onClick={() => go(j)} className="w-full truncate rounded-xl px-3 py-3 text-left text-[15px] transition" style={{ background: j === idx ? W.bg : undefined, fontWeight: j === idx ? 700 : 400, color: j === idx ? W.ink : W.sub }}>{j + 1}. {g.title}</button></li>
          ))}
        </ul>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-3 py-3 sm:px-6 lg:px-8 lg:py-6">
        <button type="button" onClick={() => navigate(-1)} className="mb-2 flex w-fit items-center text-[14px] lg:hidden" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="w-full truncate text-[18px] font-extrabold lg:w-auto lg:min-w-[260px] lg:flex-1 lg:text-[22px]">{idx + 1}. {song.title} · {key}키</h1>{/* (2026-12-19) 제목 최소 폭 — 모자라면 도구 줄이 아랫줄로 */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <ChordModeToggle mode={cv} onChange={setCv} onGray />
            <ChordSizeStepper value={cs} onChange={setCs} onGray className="mr-1" />
            {sheet && pages > 0 && <>
              <ToolBtn on={tool === "pen"} tip="펜 (마우스로 긋기)" icon={<Pen className="h-[18px] w-[18px]" />} onClick={() => toggle("pen")} />
              <ToolBtn on={tool === "hl"} tip="형광펜" icon={<Highlighter className="h-[18px] w-[18px]" />} onClick={() => toggle("hl")} />
              <ToolBtn on={tool === "text"} tip="송폼 글자 (악보를 눌러 쓰기)" icon={<Type className="h-[18px] w-[18px]" />} onClick={() => toggle("text")} />
              <ToolBtn on={tool === "eraser"} tip="지우개" icon={<Eraser className="h-[18px] w-[18px]" />} onClick={() => toggle("eraser")} />
              <ToolBtn tip="되돌리기 (⌘Z)" icon={<Undo2 className="h-[18px] w-[18px]" />} onClick={doUndo} disabled={undo.length === 0} />
              <span className="mx-1 h-5 w-px" style={{ background: W.line }} />
            </>}
            <div className="relative">
              <ToolBtn on={keyOpen} tip="키 바꾸기" label={`${key}키`} onClick={() => setKeyOpen(!keyOpen)} />
              {keyOpen && (
                <div className="absolute right-0 top-11 z-20 rounded-2xl bg-white p-2 shadow-[0_8px_30px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95 duration-150">
                  <KeyStepper value={key} onChange={(k) => live.onKey(idx, k)} />
                </div>
              )}
            </div>
            {sheet && pages > 0 && <ToolBtn tip="이 악보 내보내기" icon={<Upload className="h-[18px] w-[18px]" />} onClick={() => { setTool(null); setExp(true); }} />}
            <span className="ml-1.5 flex items-center text-[15px] font-bold">
              {idx > 0 && <button type="button" aria-label="이전 곡" onClick={() => go(idx - 1)} className="mr-0.5 flex h-8 w-6 items-center justify-center"><ChevronLeft className="h-4 w-4" /></button>}
              {idx + 1} / {sl.songs.length}
              <button type="button" aria-label="다음 곡" disabled={idx >= sl.songs.length - 1} onClick={() => go(idx + 1)} className="ml-0.5 flex h-8 w-6 items-center justify-center disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
            </span>
          </div>
        </div>
        <LiveBar live={live} s={s} sl={sl} onEnd={() => navigate(-1)} /> {/* 함께 넘기기 상태(2026-12-21) */}
        <div className="relative mt-3 flex min-h-0 flex-1 flex-col lg:mt-4">
          <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto rounded-2xl p-2 sm:p-4 lg:rounded-3xl lg:p-6" style={{ background: "#E9ECEF" }}>
            {sheet && pages ? (
              <div key={`${sheet.id}-${idx}`} className="mx-auto max-w-[760px] space-y-5 animate-in fade-in duration-300">
                {sheet.pages.map((p, j) => <SheetPageView key={j} page={p} origKey={orig} semi={semitoneBetween(orig, key)} mode={cv} chordScale={cs} ink={inkFor(ink, song.title, j)} notes={notesFor(notes, song.title, j)} draw={drawFor(j)} className="shadow-sm" />)}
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
