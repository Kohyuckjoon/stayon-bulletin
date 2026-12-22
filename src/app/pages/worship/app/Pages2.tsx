// 콘티온 웹(2026-12-16) — 보관함 · 예배 일정 · 예배 일정 정하기 · 내 정보 · 팀원·권한 관리 · 악보 한 곡 보기 (흐름도 4줄)
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Search, Minus, Plus, Upload } from "lucide-react";
import { auth } from "../../../../firebase";
import { Page } from "./Screens";
import { useSpace } from "./Space";
import { useWr } from "./authCtx";
import { FLIP_LABELS } from "./Account"; // 함께 넘기기 설정 이름(2026-12-21)
import { Field, PrimaryBtn, Spinner, W } from "./ui";
import {
  saveSchedule, newScheduleId, setMemberLeader, setMemberCanPost, removeMember, saveStart, loadMyTeams, switchTeam,
  type Service, type Schedule, type MyTeam, type Sheet, type Setlist,
} from "./data";
import { dayKey, eventsOn, repeatLabel, KO_WEEK, mdLabel } from "./schedule";
import { SheetPageView, useSheetInk, useChordView, ChordModeToggle, useChordSize, ChordSizeStepper } from "./SheetView";
import { keyAfter, semitoneBetween } from "./transpose";
import { ExportDialog } from "./ExportDialog";

const ampm = (h: number, m: number) => `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}`;
const ko = (s: string) => s.replace(/\s+/g, "");

// ── 보관함 ─────────────────────────────────────────
export function Library() {
  const s = useSpace();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"abc" | "date">("abc");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  // 곡마다 몇 번 불렀는지 · 마지막으로 부른 날 (콘티에서 sheetId 또는 같은 제목)
  const usage = useMemo(() => {
    const m = new Map<string, { n: number; last?: Date }>();
    for (const sl of s.setlists) for (const g of sl.songs) {
      const sh = g.sheetId ? s.sheets.find((x) => x.id === g.sheetId) : s.sheets.find((x) => ko(x.title) === ko(g.title));
      if (!sh) continue;
      const u = m.get(sh.id) || { n: 0 };
      u.n++; if (!u.last || sl.when > u.last) u.last = sl.when;
      m.set(sh.id, u);
    }
    return m;
  }, [s.setlists, s.sheets]);
  if (!s.ready) return <Spinner />;
  const list = s.sheets.filter((x) => !q.trim() || ko(x.title).includes(ko(q))).sort((a, b) => a.title.localeCompare(b.title, "ko"));
  const today0 = new Date(new Date().setHours(0, 0, 0, 0));
  const hit = (x: Setlist) => !q.trim() || ko(x.title + x.songs.map((g) => g.title).join("")).includes(ko(q));
  const past = s.setlists.filter((x) => x.when < today0 && hit(x)).sort((a, b) => b.when.getTime() - a.when.getTime());
  // (2026-12-21) 앱 지난 콘티(history.dart)처럼 "다가오는 예배"도 위에 — 첫 번째가 7일 안이면 "이번 주"
  const upcoming = s.setlists.filter((x) => x.when >= today0 && hit(x)).sort((a, b) => a.when.getTime() - b.when.getTime());
  const cur = s.sheets.find((x) => x.id === sel) || list[0] || null;
  return (
    <Page>
      {/* (2026-12-18) PC: 보관함 전체가 한 화면에 — 바깥 화면은 안 내려가고, 목록 · 악보 칸 안에서만 스크롤 */}
      <div className="lg:flex lg:h-[calc(100vh-4rem)] lg:flex-col">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">보관함</h1>
        <label className="flex h-12 w-full sm:w-[340px] items-center gap-2 rounded-2xl bg-white px-4">
          <Search className="h-4 w-4" style={{ color: W.muted }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="곡 이름으로 찾기" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        </label>
      </div>
      <Seg value={tab} onChange={setTab} options={[["abc", "가나다순"], ["date", "날짜별 (지난 콘티)"]]} />
      <div className="mt-4 grid grid-cols-1 gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="overflow-hidden rounded-3xl bg-white lg:overflow-y-auto">
          {tab === "abc" ? (
            list.length === 0 ? <Empty text={q ? `"${q}" 악보가 없어요` : "아직 올린 악보가 없어요"} /> : list.map((x) => {
              const u = usage.get(x.id);
              return (
                <button key={x.id} type="button" onClick={() => (window.innerWidth < 1024 ? navigate(`/app/sheet/${x.id}`) : setSel(x.id))} className="flex w-full items-center gap-3 border-b px-4 py-3.5 text-left lg:px-5 lg:py-3 transition last:border-0 hover:bg-[#FAFBFC]"
                  style={{ borderColor: W.line, background: cur?.id === x.id ? "#F7F8FA" : undefined }}>
                  <Thumb sheet={x} />
                  <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{x.title}</span>
                  <span className="w-11 shrink-0 text-right text-[15px] font-extrabold lg:w-12 lg:text-left" style={{ color: W.blue }}>{x.key || x.origKey}키</span>
                  <span className="hidden w-16 text-[13px] sm:block lg:hidden 2xl:block" style={{ color: W.muted }}>{u ? `${u.n}번 부름` : "—"}</span>
                  <span className="hidden w-11 text-right text-[13px] sm:block" style={{ color: W.muted }}>{u?.last ? mdLabel(u.last) : ""}</span>
                </button>
              );
            })
          ) : (
            past.length + upcoming.length === 0 ? <Empty text={q.trim() ? "찾는 콘티가 없어요" : s.setlists.length ? "지난 콘티가 없어요" : "아직 만든 콘티가 없어요"} /> : [...upcoming.map((x) => ({ x, up: true })), ...past.map((x) => ({ x, up: false }))].map(({ x: sl, up }, k, arr) => (<Fragment key={sl.id}>
              {(k === 0 || arr[k - 1].up !== up) && <p className="border-b px-4 pb-2 pt-4 text-[13px] font-bold lg:px-6" style={{ borderColor: W.line, color: up ? W.blue : W.muted }}>{up ? "다가오는 예배" : "지난 예배"}</p>}
              <button key={sl.id} type="button" onClick={() => navigate(`/app/setlist/${sl.id}`)} className="flex w-full items-center gap-3 border-b px-4 py-3.5 text-left last:border-0 hover:bg-[#FAFBFC] lg:gap-4 lg:px-6 lg:py-4" style={{ borderColor: W.line }}>
                <span className="w-14 shrink-0 text-[15px] font-extrabold" style={{ color: W.blue }}>{mdLabel(sl.when)}</span>
                <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-[16px] font-bold">{sl.title}{up && sl.id === upcoming[0]?.id && sl.when.getTime() - today0.getTime() < 7 * 864e5 && <span className="rounded-full px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: W.blue }}>이번 주</span>}</span><span className="block truncate text-[13px]" style={{ color: W.muted }}>{sl.songs.map((g) => g.title).join(" · ") || "곡 없음"}</span></span>
                <span className="text-[14px]" style={{ color: W.muted }}>{sl.songs.length}곡</span><ChevronRight className="h-4 w-4" style={{ color: W.muted }} />
              </button>
            </Fragment>))
          )}
        </div>
        <div className="hidden min-h-0 flex-col rounded-3xl bg-white p-5 lg:flex">
          {cur ? (
            <>
              <p className="text-[17px] font-extrabold">{cur.title} · {cur.key || cur.origKey}키</p>
              <div className="mt-4 flex-1 overflow-y-auto rounded-xl" style={{ background: "#F2F4F6" }}>
                {cur.pages[0] ? <FirstPageWithInk sh={cur} uid={s.user?.uid} /> : <Empty text="악보 그림이 없어요" />}
              </div>
              <button type="button" onClick={() => navigate(`/app/sheet/${cur.id}`)} className="mt-4 h-12 rounded-xl text-[15px] font-bold" style={{ background: W.bg }}>악보 열기</button>
            </>
          ) : <Empty text="악보를 고르면 여기에 보여요" />}
        </div>
      </div>
      </div>
    </Page>
  );
}
function Thumb({ sheet }: { sheet: Sheet }) {
  const u = sheet.pages[0]?.url;
  return <span className="h-11 w-9 shrink-0 overflow-hidden rounded-md border bg-[#F2F4F6]" style={{ borderColor: W.line }}>{u && <img src={u} alt="" className="h-full w-full object-cover object-top" loading="lazy" />}</span>;
}
function Empty({ text }: { text: string }) { return <div className="flex h-full min-h-[200px] items-center justify-center p-8 text-center text-[15px]" style={{ color: W.muted }}>{text}</div>; }
function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="mt-5 inline-flex self-start rounded-2xl p-1" style={{ background: "#E5E8EB" }}>
      {options.map(([k, l]) => (
        <button key={k} type="button" onClick={() => onChange(k)} className="rounded-xl px-6 py-2.5 text-[15px] font-bold transition-all duration-200"
          style={value === k ? { background: "#fff", color: W.ink, boxShadow: "0 1px 3px rgba(0,0,0,.08)" } : { color: W.muted }}>{l}</button>
      ))}
    </div>
  );
}

// ── 악보 한 곡 보기 (/app/sheet/:id) ───────────────────
// 보관함 미리보기 첫 쪽 + 앱에서 쓴 내 필기(2026-12-18)
function FirstPageWithInk({ sh, uid }: { sh: Sheet; uid: string | undefined }) {
  const ink = useSheetInk(uid, sh.id);
  const [cv] = useChordView();
  const [cs] = useChordSize();
  return <SheetPageView page={sh.pages[0]} origKey={sh.origKey} semi={semitoneBetween(sh.origKey, sh.key || sh.origKey)} mode={cv} chordScale={cs} ink={ink.filter((x) => x.page === 0)} />;
}

export function SheetOnly() {
  const { id } = useParams();
  const s = useSpace();
  const navigate = useNavigate();
  const sh = s.sheets.find((x) => x.id === id);
  const [key, setKey] = useState<string | null>(null);
  const ink = useSheetInk(s.user?.uid, sh?.id); // 앱에서 이 악보에 쓴 내 필기(2026-12-18)
  const [cv, setCv] = useChordView(); // 코드 보는 방법(2026-12-19)
  const [cs, setCs] = useChordSize(); // 코드 글자 크기(2026-12-19)
  const [exp, setExp] = useState(false); // 이 악보 내보내기(2026-12-19)
  if (!s.ready) return <Spinner />;
  if (!sh) return <Page><Empty text="악보를 찾지 못했어요" /></Page>;
  const k = key || sh.key || sh.origKey;
  return (
    <div className="flex h-[100dvh] flex-col px-3 py-3 sm:px-6 lg:px-8 lg:py-6" style={{ background: W.bg, color: W.ink }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => navigate(-1)} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
        <h1 className="order-3 w-full truncate text-[18px] font-extrabold sm:order-none sm:w-auto lg:text-[22px]">{sh.title} · {k}키</h1>
        <div className="order-4 flex w-full items-center gap-2 sm:order-none sm:ml-auto sm:mr-2 sm:w-auto">
          <ChordModeToggle mode={cv} onChange={setCv} onGray className="flex-1 sm:flex-none" />
          <ChordSizeStepper value={cs} onChange={setCs} onGray />
        </div>
        <div className="flex items-center rounded-xl bg-white p-1">
          <button type="button" aria-label="반음 내리기" onClick={() => setKey(keyAfter(k, -1))} className="flex h-8 w-8 items-center justify-center"><Minus className="h-4 w-4" /></button>
          <span className="w-12 text-center text-[15px] font-extrabold" style={{ color: W.blue }}>{k}</span>
          <button type="button" aria-label="반음 올리기" onClick={() => setKey(keyAfter(k, 1))} className="flex h-8 w-8 items-center justify-center"><Plus className="h-4 w-4" /></button>
        </div>
        {sh.pages.length > 0 && <button type="button" onClick={() => setExp(true)} className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-[14px] font-bold"><Upload className="h-4 w-4" />내보내기</button>}
      </div>
      <div className="mt-3 flex-1 overflow-y-auto rounded-2xl p-2 sm:p-4 lg:mt-4 lg:rounded-3xl lg:p-6" style={{ background: "#E9ECEF" }}>
        <div className="mx-auto max-w-[760px] space-y-5">{sh.pages.map((p, i) => <SheetPageView key={i} page={p} origKey={sh.origKey} semi={semitoneBetween(sh.origKey, k)} mode={cv} chordScale={cs} ink={ink.filter((x) => x.page === i)} className="shadow-sm" />)}</div>
      </div>
      <ExportDialog open={exp} onClose={() => setExp(false)} kind="sheet" title={sh.title} sub={`${k}키`} fileBase={`${sh.title}_${k}키`}
        songs={[{ title: sh.title, sheet: sh, orig: sh.origKey, key: k, ink, notes: [] }]} />
    </div>
  );
}

// ── 예배 일정 (달력) ───────────────────────────────────
export function SchedulePage() {
  const s = useSpace();
  const navigate = useNavigate();
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [pick, setPick] = useState<Date | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [extraName, setExtraName] = useState("");
  const [extraTime, setExtraTime] = useState("19:30");
  const [showExtra, setShowExtra] = useState(false);
  if (!s.ready) return <Spinner />;
  const sc = s.schedule;
  const cells: (Date | null)[] = [];
  for (let i = 0; i < month.getDay(); i++) cells.push(null);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= days; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
  const setOn = (d: Date) => s.setlists.filter((x) => dayKey(x.when) === dayKey(d));
  const monthSets = s.setlists.filter((x) => x.when.getFullYear() === month.getFullYear() && x.when.getMonth() === month.getMonth()).sort((a, b) => a.when.getTime() - b.when.getTime());
  const todayKey = dayKey(new Date());
  const pickEvents = pick ? eventsOn(sc, pick) : [];
  const pickSets = pick ? setOn(pick) : [];
  const save = async (next: Schedule) => { if (s.teamId) await saveSchedule(s.teamId, next).catch((e) => console.error(e)); };
  const offToday = (d: Date) => {
    const k = dayKey(d);
    const ids = eventsOn(sc, d).filter((e) => e.serviceId).map((e) => `${k}|${e.serviceId}`);
    if (!ids.length) return;
    void save({ ...sc, offs: [...sc.offs, ...ids] });
  };
  const addExtra = () => {
    if (!pick || !extraName.trim()) return;
    const [h, m] = extraTime.split(":").map(Number);
    void save({ ...sc, extras: [...sc.extras, { id: newScheduleId(), date: dayKey(pick), name: extraName.trim(), hour: h || 0, minute: m || 0 }] });
    setExtraName(""); setShowExtra(false);
  };
  return (
    <Page>
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">예배 일정</h1>
        {s.leader && s.team && <button type="button" onClick={() => navigate("/app/schedule/rule")} className="text-[15px] font-bold" style={{ color: W.blue }}>예배 일정 정하기</button>}
      </div>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5">
        <div className="self-start rounded-3xl bg-white p-5 lg:p-7">
          <div className="flex items-center justify-between">
            <p className="text-[22px] font-extrabold">{month.getFullYear()}년 {month.getMonth() + 1}월</p>
            <div className="flex items-center gap-1 text-[14px]" style={{ color: W.sub }}>
              <button type="button" aria-label="지난 달" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-lg p-1.5 hover:bg-[#F2F4F6]"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => { const n = new Date(); setMonth(new Date(n.getFullYear(), n.getMonth(), 1)); }} className="px-1">이번 달</button>
              <button type="button" aria-label="다음 달" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded-lg p-1.5 hover:bg-[#F2F4F6]"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 text-center text-[14px] font-bold">{KO_WEEK.map((w, i) => <span key={w} style={{ color: i === 0 ? "#F04452" : W.muted }}>{w}</span>)}</div>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <span key={i} />;
              const ev = eventsOn(sc, d); const sets = setOn(d);
              const isPick = pick && dayKey(pick) === dayKey(d);
              return (
                <button key={i} type="button" onClick={() => setPick(d)} className="flex h-[74px] flex-col items-start rounded-xl p-1.5 text-left transition hover:bg-[#F7F8FA]"
                  style={{ boxShadow: isPick ? `inset 0 0 0 2px ${W.ink}` : undefined }}>
                  <span className="px-1 text-[15px] font-bold" style={{ color: d.getDay() === 0 ? "#F04452" : W.ink, textDecoration: dayKey(d) === todayKey ? "underline" : undefined }}>{d.getDate()}</span>
                  {sets.length ? <span className="mt-1 w-full truncate rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: W.ink }}>콘티</span>
                    : ev[0] ? <span className="mt-1 w-full truncate rounded-md px-1.5 py-0.5 text-[11px] font-bold" style={{ background: W.bg, color: W.sub }}>{ev[0].name}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
        <div className="space-y-4 self-start">
          <p className="text-[17px] font-extrabold">{month.getMonth() + 1}월 콘티</p>
          {monthSets.length === 0 && <div className="rounded-2xl bg-white p-6 text-center text-[14px]" style={{ color: W.muted }}>이달 콘티가 없어요</div>}
          {monthSets.map((sl) => (
            <div key={sl.id} className="rounded-2xl bg-white p-5 transition" style={{ boxShadow: open[sl.id] ? `inset 0 0 0 1.5px ${W.ink}` : undefined }}>
              <button type="button" onClick={() => setOpen({ ...open, [sl.id]: !open[sl.id] })} className="flex w-full items-center gap-3 text-left">
                <span className="text-[16px] font-extrabold" style={{ color: W.blue }}>{mdLabel(sl.when)}</span>
                <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{sl.title}</span>
                <span className="text-[14px]" style={{ color: W.muted }}>{sl.songs.length}곡</span>
                {open[sl.id] ? <ChevronUp className="h-4 w-4" style={{ color: W.muted }} /> : <ChevronDown className="h-4 w-4" style={{ color: W.muted }} />}
              </button>
              {open[sl.id] && (
                <div className="animate-in fade-in slide-in-from-top-1">
                  <p className="mt-1 text-[13px]" style={{ color: W.muted }}>{ampm(sl.when.getHours(), sl.when.getMinutes())}</p>
                  <ol className="mt-2 space-y-1.5">{sl.songs.map((g, i) => <li key={i} className="flex justify-between text-[14px]"><span className="truncate">{i + 1}. {g.title}</span><span className="font-extrabold" style={{ color: W.blue }}>{g.key}</span></li>)}</ol>
                  <button type="button" onClick={() => navigate(`/app/setlist/${sl.id}`)} className="mt-3 h-10 w-full rounded-xl text-[14px] font-bold" style={{ background: W.bg }}>콘티 열기</button>
                </div>
              )}
            </div>
          ))}
          {pick && (
            <div className="rounded-2xl bg-white p-6 animate-in fade-in slide-in-from-bottom-1">
              <p className="text-[17px] font-extrabold">{pick.getMonth() + 1}월 {pick.getDate()}일 ({KO_WEEK[pick.getDay()]}) 선택함</p>
              <p className="mt-1 text-[14px]" style={{ color: W.muted }}>{pickEvents.length ? pickEvents.map((e) => `${e.name} · ${ampm(e.when.getHours(), e.when.getMinutes())}`).join(", ") : "등록된 예배가 없어요"}</p>
              {pickSets.length ? (
                <PrimaryBtn className="mt-4" onClick={() => navigate(`/app/setlist/${pickSets[0].id}`)}>이날 콘티 열기</PrimaryBtn>
              ) : s.leader ? (
                <PrimaryBtn className="mt-4" onClick={() => {
                  const e = pickEvents[0]; const w = new Date(pick); w.setHours(e ? e.when.getHours() : 11, e ? e.when.getMinutes() : 0, 0, 0);
                  navigate(`/app/setlist/new?when=${w.getTime()}&title=${encodeURIComponent(e?.name || "")}`);
                }}>이날 콘티 만들기</PrimaryBtn>
              ) : null}
              {s.leader && s.team && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setShowExtra(!showExtra)} className="h-12 rounded-xl text-[14px] font-bold" style={{ background: W.bg }}>특별 예배 추가</button>
                  <button type="button" disabled={!pickEvents.some((e) => e.serviceId)} onClick={() => offToday(pick)} className="h-12 rounded-xl text-[14px] font-bold disabled:opacity-40" style={{ background: W.bg }}>이날 쉬기</button>
                </div>
              )}
              {showExtra && (
                <div className="mt-3 flex gap-2 animate-in fade-in">
                  <input value={extraName} onChange={(e) => setExtraName(e.target.value)} placeholder="예: 성탄 전야 예배" className="h-11 min-w-0 flex-1 rounded-xl px-3 text-[14px] outline-none" style={{ background: W.field }} />
                  <input type="time" value={extraTime} onChange={(e) => setExtraTime(e.target.value)} className="h-11 rounded-xl px-2 text-[14px] outline-none" style={{ background: W.field }} />
                  <button type="button" onClick={addExtra} className="h-11 rounded-xl px-4 text-[14px] font-bold text-white" style={{ background: W.ink }}>추가</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Page>
  );
}

// ── 예배 일정 정하기 (/app/schedule/rule) ─────────────────
export function ScheduleRule() {
  const s = useSpace();
  const navigate = useNavigate();
  const blank = { name: "", repeat: "weekly" as Service["repeat"], weekday: 0, nth: 1, time: "11:00" };
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s.ready) return <Spinner />;
  if (!s.team || !s.leader) return <Page><Empty text="예배 일정은 팀 인도자만 정할 수 있어요" /></Page>;
  const sc = s.schedule;
  const save = async () => {
    if (!f.name.trim() || !s.teamId) return;
    const [h, m] = f.time.split(":").map(Number);
    const sv: Service = { id: editId || newScheduleId(), name: f.name.trim(), repeat: f.repeat, weekday: f.weekday, nth: f.nth, hour: h || 0, minute: m || 0, start: editId ? (sc.services.find((x) => x.id === editId)?.start || dayKey(new Date())) : dayKey(new Date()) };
    setBusy(true);
    try { await saveSchedule(s.teamId, { ...sc, services: editId ? sc.services.map((x) => (x.id === editId ? sv : x)) : [...sc.services, sv] }); setF(blank); setEditId(null); }
    catch (e) { console.error(e); } finally { setBusy(false); }
  };
  const del = async (id: string) => { if (s.teamId && confirm("이 예배를 지울까요?")) await saveSchedule(s.teamId, { ...sc, services: sc.services.filter((x) => x.id !== id) }); };
  return (
    <Page>
      <button type="button" onClick={() => navigate("/app/schedule")} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />예배 일정</button>
      <h1 className="mt-3 text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">찬양팀이 섬기는 예배를 등록해요</h1>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-5">
        <div className="self-start rounded-3xl bg-white p-5 lg:p-7">
          <div className="space-y-3">
            {sc.services.length === 0 && <p className="py-6 text-center text-[14px]" style={{ color: W.muted }}>아직 등록한 예배가 없어요</p>}
            {sc.services.map((x) => (
              <div key={x.id} className="flex items-center justify-between rounded-2xl px-5 py-4" style={{ background: editId === x.id ? W.blueBg : W.bg }}>
                <div><p className="text-[17px] font-bold">{x.name}</p><p className="mt-0.5 text-[14px]" style={{ color: W.muted }}>{repeatLabel(x)} · {ampm(x.hour, x.minute)}</p></div>
                <div className="flex gap-3 text-[14px]" style={{ color: W.sub }}>
                  <button type="button" onClick={() => { setEditId(x.id); setF({ name: x.name, repeat: x.repeat, weekday: x.weekday, nth: x.nth, time: `${String(x.hour).padStart(2, "0")}:${String(x.minute).padStart(2, "0")}` }); }}>고치기</button>
                  <button type="button" onClick={() => void del(x.id)} style={{ color: "#F04452" }}>지우기</button>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] leading-relaxed" style={{ color: W.muted }}>특별한 날(성탄절, 송구영신, 쉬는 주)은 예배 일정 달력에서 날짜를 눌러 추가하거나 뺄 수 있어요.</p>
        </div>
        <div className="self-start space-y-4 rounded-3xl bg-white p-5 lg:p-7">
          <p className="text-[18px] font-extrabold">{editId ? "예배 고치기" : "예배 추가"}</p>
          <Field label="예배 이름" placeholder="예: 주일 2부 예배" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <div>
            <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>얼마나 자주</span>
            <div className="flex gap-2">{([["weekly", "매주"], ["biweekly", "격주"], ["monthly", "매달"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setF({ ...f, repeat: k })} className="rounded-full px-4 py-2 text-[14px] font-bold" style={f.repeat === k ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.sub }}>{l}</button>
            ))}</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>무슨 요일</span>
              <select value={f.weekday} onChange={(e) => setF({ ...f, weekday: Number(e.target.value) })} className="h-12 w-full rounded-xl px-3 text-[15px] outline-none" style={{ background: W.field }}>
                {KO_WEEK.map((w, i) => <option key={w} value={i}>{w}요일</option>)}
              </select></label>
            <Field label="몇 시" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
          </div>
          {f.repeat === "monthly" && (
            <label className="block"><span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>몇째 주</span>
              <select value={f.nth} onChange={(e) => setF({ ...f, nth: Number(e.target.value) })} className="h-12 w-full rounded-xl px-3 text-[15px] outline-none" style={{ background: W.field }}>
                {["첫째", "둘째", "셋째", "넷째", "다섯째"].map((n, i) => <option key={n} value={i + 1}>{n} 주</option>)}
              </select></label>
          )}
          <PrimaryBtn disabled={busy || !f.name.trim()} onClick={() => void save()}>{busy ? "저장하는 중…" : "저장하기"}</PrimaryBtn>
          {editId && <button type="button" onClick={() => { setEditId(null); setF(blank); }} className="w-full text-center text-[14px]" style={{ color: W.muted }}>고치기 취소</button>}
        </div>
      </div>
    </Page>
  );
}

// ── 내 정보 ──────────────────────────────────────────
export function MePage() {
  const s = useSpace();
  const { reloadMe } = useWr();
  const navigate = useNavigate();
  const [teams, setTeams] = useState<MyTeam[] | null>(null);
  const [startVal, setStartVal] = useState(s.me?.start || "");
  const [cv, setCv] = useChordView(); // 코드 보는 방법(2026-12-19, 앱 내 정보와 같음)
  // (2026-12-21) 어느 방법으로 들어왔는지(앱 social_auth.dart profileAccountLine 과 같은 규칙)
  //   카카오: 로그인 표의 provider=kakao(서버 worshipKakaoLogin) → 카카오 이메일 · 닉네임 / 구글: 구글 이메일 / 그 외: STAYON 계정 이메일
  const [via, setVia] = useState("");
  useEffect(() => {
    void s.user.getIdTokenResult().then((r) => {
      const c = r.claims as { provider?: string; firebase?: { sign_in_provider?: string } };
      setVia(c.provider === "kakao" ? "kakao" : c.firebase?.sign_in_provider || "");
    }).catch(() => {});
  }, [s.user]);
  const providerEmail = (id: string) => s.user.providerData.find((p) => p.providerId === id)?.email || "";
  const account = via === "kakao"
    ? { line: s.me?.kakaoEmail || s.me?.kakaoNickname || "카카오 계정", note: "카카오로 로그인했어요" }
    : via === "google.com" ? { line: providerEmail("google.com") || s.user.email || "", note: "Google로 로그인했어요" }
    : via === "apple.com" ? { line: providerEmail("apple.com") || s.user.email || "", note: "Apple로 로그인했어요" }
    : { line: s.user.email || "", note: "STAYON 계정으로 로그인했어요" };
  const [cs, setCs] = useChordSize(); // 코드 글자 크기(2026-12-19)
  useEffect(() => {
    // 목록을 못 읽어도 지금 쓰는 팀은 항상 보이게
    const cur: MyTeam[] = s.team ? [{ id: s.team.id, name: s.team.name, church: s.team.church, leader: s.leader, count: s.members.length }] : [];
    void loadMyTeams(s.user.uid, s.me).catch(() => [] as MyTeam[]).then((l) => setTeams([...cur, ...l.filter((x) => x.id !== s.team?.id)]));
  }, [s.user.uid, s.me, s.team, s.leader, s.members.length]);
  if (!s.ready) return <Spinner />;
  const pickTeam = async (id: string | null) => {
    if (id) { await switchTeam(s.user.uid, id).catch(() => {}); await reloadMe(); }
    s.setTeamId(id);
    navigate("/app");
  };
  const Row = ({ label, value, onClick, danger }: { label: string; value?: ReactNode; onClick?: () => void; danger?: boolean }) => (
    <button type="button" onClick={onClick} disabled={!onClick} className="flex w-full items-center justify-between border-b py-4 text-left text-[16px] last:border-0 disabled:cursor-default" style={{ borderColor: W.line, color: danger ? "#F04452" : W.ink }}>
      {label}<span className="flex items-center gap-1 text-[14px]" style={{ color: W.muted }}>{value}{onClick && <ChevronRight className="h-4 w-4" />}</span>
    </button>
  );
  const startLabel = startVal === "personal" ? "개인용" : startVal.startsWith("team:") ? (teams?.find((t) => `team:${t.id}` === startVal)?.name || "팀") : "마지막에 쓴 곳";
  const cycleStart = async () => {
    const opts = ["", ...(teams || []).map((t) => `team:${t.id}`), "personal"];
    const next = opts[(opts.indexOf(startVal) + 1) % opts.length];
    setStartVal(next); await saveStart(s.user.uid, next).catch(() => {}); await reloadMe();
  };
  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">내 정보</h1>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <div className="space-y-4 self-start lg:space-y-5">
          {/* (2026-12-21) 앱처럼 프로필 카드를 누르면 내 정보 자세히(닉네임 · 로그인 연결) */}
          <button type="button" onClick={() => navigate("/app/me/info")} className="flex w-full items-center gap-4 rounded-3xl bg-white p-5 text-left transition hover:brightness-[0.99] lg:p-7">
            <span className="flex h-14 w-14 items-center justify-center rounded-full text-[20px] font-extrabold text-white" style={{ background: W.ink }}>{s.myName.slice(0, 1)}</span>
            <div className="min-w-0 flex-1"><p className="text-[20px] font-extrabold">{s.myName}</p><p className="truncate text-[14px]" style={{ color: W.sub }}>{account.line}</p><p className="text-[12px]" style={{ color: W.muted }}>{account.note}</p></div>
            <ChevronRight className="h-5 w-5 shrink-0" style={{ color: W.muted }} />
          </button>
          <div className="rounded-3xl bg-white p-5 lg:p-7">
            <p className="text-[14px] font-bold" style={{ color: W.muted }}>지금 쓰는 곳</p>
            <div className="mt-3 space-y-2">
              {teams === null ? <Spinner /> : teams.map((t) => (
                <button key={t.id} type="button" onClick={() => void pickTeam(t.id)} className="flex w-full items-center justify-between rounded-2xl border px-5 py-4 text-left transition hover:bg-[#FAFBFC]"
                  style={{ borderColor: s.teamId === t.id ? W.ink : W.line, borderWidth: s.teamId === t.id ? 1.5 : 1 }}>
                  <span><span className="block text-[17px] font-bold">{t.name}</span><span className="text-[13px]" style={{ color: W.muted }}>{t.church} · {t.leader ? "인도자" : "팀원"} · {t.count}명</span></span>
                  {s.teamId === t.id && <span className="rounded-md px-2 py-1 text-[12px] font-bold text-white" style={{ background: W.ink }}>지금</span>}
                </button>
              ))}
              <button type="button" onClick={() => void pickTeam(null)} className="flex w-full items-center justify-between rounded-2xl border px-5 py-4 text-left transition hover:bg-[#FAFBFC]"
                style={{ borderColor: s.personal ? W.ink : W.line, borderWidth: s.personal ? 1.5 : 1 }}>
                <span><span className="block text-[17px] font-bold">개인용</span><span className="text-[13px]" style={{ color: W.muted }}>나만 보는 악보</span></span>
                {s.personal && <span className="rounded-md px-2 py-1 text-[12px] font-bold text-white" style={{ background: W.ink }}>지금</span>}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => navigate("/app/team/new")} className="h-12 rounded-xl text-[15px] font-bold" style={{ background: W.bg }}>+ 새 팀 만들기</button>
              <button type="button" onClick={() => { const c = prompt("초대 코드를 넣어 주세요"); if (c?.trim()) navigate(`/app/join/${c.trim().toUpperCase()}`); }} className="h-12 rounded-xl text-[15px] font-bold" style={{ background: W.bg }}>초대 코드로 들어가기</button>
            </div>
          </div>
        </div>
        <div className="space-y-5 self-start">
          {s.team && s.leader && (
            <div className="rounded-3xl bg-white px-5 py-4 lg:px-7 lg:py-5">
              <p className="text-[14px] font-bold" style={{ color: W.muted }}>팀 관리 · 인도자만 보여요</p>
              <Row label="팀원 초대하기" onClick={() => navigate("/app/invite")} />
              <Row label="예배 일정" onClick={() => navigate("/app/schedule/rule")} />
              <Row label="팀원 · 권한 관리" value={`${s.members.length}명`} onClick={() => navigate("/app/members")} />
            </div>
          )}
          <div className="rounded-3xl bg-white px-5 py-4 lg:px-7 lg:py-5">
            <p className="text-[14px] font-bold" style={{ color: W.muted }}>앱 설정</p>
            <Row label="앱 첫 화면" value={startLabel} onClick={() => void cycleStart()} />
            <div className="border-b py-4" style={{ borderColor: W.line }}>
              <p className="text-[16px]">코드 보는 방법</p>
              <p className="mt-0.5 text-[13px]" style={{ color: W.muted }}>키를 바꾼 악보에서 코드를 어떻게 보여 줄지 골라요</p>
              <ChordModeToggle mode={cv} onChange={setCv} className="mt-3" />
            </div>
            <div className="flex items-center justify-between gap-3 border-b py-4" style={{ borderColor: W.line }}>
              <span><span className="block text-[16px]">코드 글자 크기</span><span className="text-[13px]" style={{ color: W.muted }}>바꾼 코드가 너무 크거나 작으면 조절해요</span></span>
              <ChordSizeStepper value={cs} onChange={setCs} />
            </div>
            {/* (2026-12-21) 앱 내 정보와 같은 줄: 함께 넘기기 · 구독 · 포인트(웹은 준비 중) · 사용법 */}
            <Row label="함께 넘기기" value={FLIP_LABELS[Math.max(0, Math.min(2, Number((s.me as { flipStyle?: number } | null)?.flipStyle) || 0))]} onClick={() => navigate("/app/settings/flip")} />
            <Row label="구독 · 포인트" value="웹은 준비 중이에요" />
            <Row label="사용법" onClick={() => navigate("/app/manual")} />
          </div>
          <div className="rounded-3xl bg-white p-5 lg:p-7">
            <p className="text-[14px] font-bold" style={{ color: W.muted }}>계정</p>
            <Row label="약관 및 정책" onClick={() => window.open("/app/terms", "_blank")} />
            <Row label="로그아웃" onClick={() => { if (window.confirm("로그아웃할까요?\n다시 로그인하면 그대로 볼 수 있어요.")) void auth.signOut(); }} />
            <Row label="회원 탈퇴" onClick={() => navigate("/app/account/delete")} danger />
          </div>
        </div>
      </div>
    </Page>
  );
}

// ── 팀원 · 권한 관리 (/app/members) ─────────────────────
export function MembersPage() {
  const s = useSpace();
  if (!s.ready) return <Spinner />;
  if (!s.team || !s.leader || !s.teamId) return <Page><Empty text="팀 인도자만 볼 수 있어요" /></Page>;
  const t = s.teamId; const owner = s.team.leaderUid;
  const sorted = [...s.members].sort((a, b) => Number(b.uid === owner) - Number(a.uid === owner) || Number(b.leader) - Number(a.leader) || a.name.localeCompare(b.name, "ko"));
  const Chip = ({ on, label, onClick, disabled }: { on: boolean; label: string; onClick: () => void; disabled?: boolean }) => (
    <button type="button" disabled={disabled} onClick={onClick} className="rounded-full px-3 py-1.5 text-[13px] font-bold transition disabled:opacity-40" style={on ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.sub }}>{label}</button>
  );
  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">팀원 · 권한 관리</h1>
      <div className="mt-6 max-w-[760px] rounded-3xl bg-white px-5 py-3 lg:px-7">
        {sorted.map((m) => (
          <div key={m.uid} className="flex items-center gap-3 border-b py-4 last:border-0" style={{ borderColor: W.line }}>
            <span className="min-w-0 flex-1"><span className="text-[16px] font-bold">{m.name}</span><span className="ml-2 text-[13px]" style={{ color: W.muted }}>{m.part}{m.uid === owner ? " · 팀 주인" : ""}{m.uid === s.user.uid ? " · 나" : ""}</span></span>
            <Chip on={m.leader || m.uid === owner} label="인도자" disabled={m.uid === owner || m.uid === s.user.uid} onClick={() => void setMemberLeader(t, m.uid, !m.leader)} />
            <Chip on={!!m.canPost || m.leader || m.uid === owner} label="공지 쓰기" disabled={m.leader || m.uid === owner} onClick={() => void setMemberCanPost(t, m.uid, !m.canPost)} />
            {m.uid !== owner && m.uid !== s.user.uid && <button type="button" onClick={() => { if (confirm(`${m.name}님을 팀에서 내보낼까요?`)) void removeMember(t, m.uid); }} className="ml-1 text-[13px]" style={{ color: "#F04452" }}>내보내기</button>}
          </div>
        ))}
      </div>
    </Page>
  );
}
