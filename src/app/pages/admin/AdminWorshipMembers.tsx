import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { Music, Search, Users, Crown, Smartphone, Pencil, KeyRound, Copy, X, ChevronDown, Trash2, LayoutGrid, List, Plus, ListMusic, FileMusic, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { auth } from "../../../firebase";

// /super > 콘티온 가입자(2026-12-18)
// 콘티온(앱·웹)은 가입할 때 주보 회원 정보(users)를 만들지 않아서 "가입자 현황"에 안 나옴.
// 서버 기능 worshipMembers가 로그인 계정 전체에서 찾아 줌(운영자만, 읽기 전용)
// (2026-12-21) 가입 방법 · 로그인 연결(통합 회원) · 교회/담임목사 · 팀(팀장/팀원) · 팀 활동량 · 요약 숫자 · 팀 보기 추가
type MyTeam = { id: string; name: string; church: string; leader: boolean; part: string; joinedAt: string; points?: number | null };
type Row = {
  uid: string; email: string; name: string; kakaoName: string; createdAt: string; lastSignIn: string;
  disabled: boolean; bulletin: boolean; bulletinPlan: string; worship: boolean;
  signup: string; methods: string[]; church: string; churchFrom: string; pastor: string; dept: string;
  churchSkipped: boolean; termsAt: string; incomplete: boolean; app: boolean; teams: MyTeam[];
  points?: number | null; // (2026-12-22) 개인 포인트 — null이면 아직 안 받음(앱에서 처음 쓸 때 들어감)
};
// (2026-12-22) 고르는 버튼: 칸 너비가 모두 같고, 검은 선택 표시가 스르륵 옮겨 감(토스식)
function Segmented<T extends string>({ options, value, onChange, className = "" }: {
  options: ReadonlyArray<{ value: T; label: string; count?: number; icon?: React.ComponentType<{ className?: string }> }>;
  value: T; onChange: (v: T) => void; className?: string;
}) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={`relative grid rounded-xl bg-[#F2F4F6] p-1 ${className}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span aria-hidden className="absolute inset-y-1 left-1 rounded-[9px] bg-[#191F28] shadow-[0_1px_3px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={on}
            className={`relative z-10 flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[13px] font-bold transition-colors duration-200 ${on ? "text-white" : "text-[#6B7684] hover:text-[#191F28]"}`}>
            {Icon && <Icon className="h-4 w-4" />}
            {o.label}
            {typeof o.count === "number" && <span className={`tabular-nums ${on ? "text-white/60" : "text-[#B0B8C1]"}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// (2026-12-22) 켜고 끄는 스위치(토스식)
const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
    className="flex h-10 items-center gap-2.5 rounded-xl px-2 text-[13px] font-bold text-[#4E5968] hover:bg-[#F2F4F6]">
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-[#3182F6]" : "bg-[#D1D6DB]"}`}>
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? "translate-x-4" : ""}`} />
    </span>
    {label}
  </button>
);
type Member = { uid: string; name: string; part: string; leader: boolean; joinedAt: string;
  canPost?: boolean; canEditSetlist?: boolean; canDeleteSetlist?: boolean; canDraw?: boolean }; // (2026-12-22) 팀원 권한
type Team = {
  id: string; name: string; church: string; leaderUid: string; leaderName: string; code: string; createdAt: string;
  members: Member[]; setlists: number | null; sheets: number | null; lastSetlist: string;
  points?: number | null; // (2026-12-22) 팀 포인트(meta/points)
};
// (2026-12-22) 포인트 표시: 숫자면 "1,234P", 아직 안 받았으면 "—"
const pt = (n?: number | null) => (typeof n === "number" ? `${n.toLocaleString()}P` : "—");
type Tab = "all" | "only" | "both" | "merged" | "incomplete";
type View = "people" | "teams";

const fmt = (s: string, withTime = true) => {
  const d = s ? new Date(s) : null;
  if (!d || isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${withTime ? ` ${p(d.getHours())}:${p(d.getMinutes())}` : ""}`;
};

const METHOD: Record<string, { label: string; cls: string }> = {
  email: { label: "이메일", cls: "bg-slate-100 text-slate-700" },
  kakao: { label: "카카오", cls: "bg-[#FEE500] text-[#3C1E1E]" },
  google: { label: "Google", cls: "bg-blue-50 text-blue-700" },
  apple: { label: "Apple", cls: "bg-slate-900 text-white" },
};
const Chip = ({ m }: { m: string }) => {
  const s = METHOD[m] || { label: m || "?", cls: "bg-slate-100 text-slate-500" };
  return <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${s.cls}`}>{s.label}</span>;
};

// (2026-12-22) 한 번 불러온 목록을 기억(이 탭에서만, 새로고침하면 지워짐) — 다른 메뉴에 갔다 와도
// "불러오는 중" 없이 바로 보여 주고, 최신 목록은 뒤에서 조용히 받아 와 바꿔 끼움
// (2026-12-22) F5로 새로 열어도 바로 보이게 이 탭에만 같이 저장(sessionStorage — 탭을 닫으면 지워짐, 운영자 화면 전용)
const MEMO_KEY = "super_worship_members_v1";
// (2026-12-22) 팀원 권한 — 앱 team.dart 권한 화면과 같은 이름 · 같은 칸
const PERM_FIELDS = ["leader", "canPost", "canEditSetlist", "canDeleteSetlist", "canDraw"] as const;
type PermField = typeof PERM_FIELDS[number];
const PERM_LABEL: Record<PermField, string> = { leader: "인도자", canPost: "공지 쓰기", canEditSetlist: "콘티 수정", canDeleteSetlist: "콘티 삭제", canDraw: "악보에 필기" };
let memo: { rows: Row[]; teams: Team[]; total: number | null } | null = (() => {
  try { const v = sessionStorage.getItem(MEMO_KEY); return v ? JSON.parse(v) : null; } catch { return null; }
})();

export const AdminWorshipMembers = () => {
  const [rows, setRows] = useState<Row[]>(() => memo?.rows || []);
  const [teams, setTeams] = useState<Team[]>(() => memo?.teams || []);
  const [total, setTotal] = useState<number | null>(() => memo?.total ?? null);
  const [loading, setLoading] = useState(() => !memo);
  const [refreshing, setRefreshing] = useState(false); // 기억한 목록을 보여 주면서 뒤에서 받는 중
  useEffect(() => {
    if (loading) return;
    memo = { rows, teams, total };
    try { sessionStorage.setItem(MEMO_KEY, JSON.stringify(memo)); } catch { /* 저장 못 해도 화면은 그대로 */ }
  }, [rows, teams, total, loading]);
  const [error, setError] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [view, setView] = useState<View>("teams"); // (2026-12-22) 기본은 팀별
  // 팀별 표(2026-12-21): 정렬 · 활동 중만 · 펼친 팀
  const [teamSort, setTeamSort] = useState<"recent" | "created" | "members" | "setlists">("recent");
  const [activeOnly, setActiveOnly] = useState(false);
  const [openTeams, setOpenTeams] = useState<Set<string>>(new Set());
  // 팀별 보기 모양(2026-12-21): 표 / 카드 — 고른 것을 이 브라우저에 기억
  const [teamLayout, setTeamLayoutState] = useState<"table" | "card">(() => (localStorage.getItem("super_worship_team_layout") === "table" ? "table" : "card")); // (2026-12-22) 기본은 카드
  const setTeamLayout = (v: "table" | "card") => { setTeamLayoutState(v); try { localStorage.setItem("super_worship_team_layout", v); } catch { /* 저장 못 해도 화면은 바뀜 */ } };
  // (2026-12-21) 팀 이름 바꾸기(운영자만, 서버 기능 worshipTeamRename)
  const [editing, setEditing] = useState<{ id: string; name: string; field?: "name" | "church" } | null>(null); // field: 팀 이름(기본) · 교회 이름(2026-12-21)
  const [saving, setSaving] = useState(false);
  // (2026-12-21) 임시 비밀번호(운영자만, 서버 기능 worshipSetTempPassword) — 스테이온 아이디(이메일·비밀번호) 계정만
  const [pwAsk, setPwAsk] = useState<Row | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwDone, setPwDone] = useState<{ row: Row; password: string } | null>(null);
  const setTempPassword = async () => {
    if (!pwAsk) return;
    setPwBusy(true);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipSetTempPassword");
      const res = (await fn({ uid: pwAsk.uid })).data as { password: string };
      setPwDone({ row: pwAsk, password: res.password });
      setPwAsk(null);
    } catch (e) {
      console.error(e);
      toast.error((e as { message?: string })?.message || "임시 비밀번호로 바꾸지 못했어요.");
    } finally { setPwBusy(false); }
  };
  const copy = async (t: string) => {
    try { await navigator.clipboard.writeText(t); toast.success("복사했어요."); } catch { toast.error("복사하지 못했어요. 직접 골라서 복사해 주세요."); }
  };
  const saveTeamName = async () => {
    if (!editing) return;
    const field = editing.field || "name";
    const what = field === "church" ? "교회 이름" : "팀 이름";
    const value = editing.name.replace(/\s+/g, " ").trim();
    if (!value) { toast.error(`${what}을 써 주세요.`); return; }
    const before = teams.find((t) => t.id === editing.id)?.[field];
    if (value === before) { setEditing(null); return; }
    setSaving(true);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipTeamRename");
      await fn({ teamId: editing.id, field, [field]: value });
      setTeams((ts) => ts.map((t) => (t.id === editing.id ? { ...t, [field]: value } : t)));
      setRows((rs) => rs.map((r) => ({ ...r, teams: r.teams.map((t) => (t.id === editing.id ? { ...t, [field]: value } : t)) })));
      setEditing(null);
      toast.success(`${what}을 바꿨어요. 팀원 앱에는 다음에 열 때 보여요.`);
    } catch (e) {
      console.error(e);
      toast.error((e as { message?: string })?.message || `${what}을 바꾸지 못했어요.`);
    } finally { setSaving(false); }
  };

  // (2026-12-22) 팀원 권한 켜기·끄기(운영자만, 서버 기능 worshipSetMemberPerm) — 앱 인도자 화면의 권한과 같은 칸
  const [permBusy, setPermBusy] = useState<string | null>(null);
  const setPerm = async (teamId: string, m: Member, field: PermField, on: boolean) => {
    const key = `${teamId}/${m.uid}/${field}`;
    setPermBusy(key);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipSetMemberPerm");
      await fn({ teamId, uid: m.uid, field, on });
      setTeams((ts) => ts.map((t) => (t.id !== teamId ? t : { ...t, members: t.members.map((x) => (x.uid === m.uid ? { ...x, [field]: on } : x)) })));
      toast.success(`${m.name || "팀원"}님 ${PERM_LABEL[field]} 권한을 ${on ? "켰어요" : "껐어요"}.`);
    } catch (e) {
      console.error(e);
      toast.error((e as { message?: string })?.message || "권한을 바꾸지 못했어요.");
    } finally { setPermBusy(null); }
  };
  // (2026-12-22) 팀원 내보내기(운영자만, 서버 기능 worshipRemoveTeamMember) — 앱처럼 팀원 목록에서만 지움
  const kickMember = async (t: Team, m: Member) => {
    const who = m.name || nameOf(m.uid)?.name || "이 팀원";
    if (!window.confirm(`${who}님을 '${t.name}' 팀에서 내보낼까요?\n계정과 올린 악보 · 콘티는 그대로 남아요.`)) return;
    const key = `${t.id}/${m.uid}/kick`;
    setPermBusy(key);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipRemoveTeamMember");
      await fn({ teamId: t.id, uid: m.uid });
      setTeams((ts) => ts.map((x) => (x.id !== t.id ? x : { ...x, members: x.members.filter((y) => y.uid !== m.uid) })));
      setRows((rs) => rs.map((r) => (r.uid !== m.uid ? r : { ...r, teams: r.teams.filter((y) => y.id !== t.id) })));
      toast.success(`${who}님을 팀에서 내보냈어요.`);
    } catch (e) {
      console.error(e);
      toast.error((e as { message?: string })?.message || "내보내지 못했어요.");
    } finally { setPermBusy(null); }
  };
  // (2026-12-22) 팀원 · 권한 관리 창 — 카드 안은 이름만, 권한은 넓은 창에서 한 줄에 한 명씩(앱 "팀원 · 권한 관리"와 같은 방식)
  const [permTeamId, setPermTeamId] = useState<string | null>(null);
  // 인도자는 나머지 권한이 다 있음(앱과 같음) → 켜진 채로 잠금. 팀장은 인도자도 못 뺌
  const permSwitch = (t: Team, m: Member, f: PermField) => {
    const owner = m.uid === t.leaderUid;
    const on = f === "leader" ? m.leader : m.leader || !!m[f];
    const locked = owner || (f !== "leader" && m.leader);
    const busy = permBusy === `${t.id}/${m.uid}/${f}`;
    return (
      <button type="button" role="switch" aria-checked={on} aria-label={PERM_LABEL[f]} disabled={locked || !!permBusy}
        title={owner ? "팀장은 모든 권한이 있어요" : locked ? "인도자는 모든 권한이 있어요" : on ? "누르면 꺼요" : "누르면 켜요"}
        onClick={() => void setPerm(t.id, m, f, !on)}
        className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${on ? "bg-[#3182F6]" : "bg-[#D1D6DB]"} ${locked ? "cursor-default opacity-40" : ""} ${busy ? "animate-pulse" : ""}`}>
        <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[18px]" : "translate-x-0.5"}`} />
      </button>
    );
  };
  const permTeam = permTeamId ? teams.find((t) => t.id === permTeamId) || null : null;

  // (2026-12-22) 포인트 넣기 · 빼기(운영자만, 서버 기능 worshipGrantPoints) — 앱의 기본 포인트(기한 없음)에 더함
  const [grant, setGrant] = useState<{ kind: "user" | "team"; id: string; label: string; sub: string; points: number | null } | null>(null);
  const [grantAmount, setGrantAmount] = useState("");
  const [grantReason, setGrantReason] = useState("");
  const [grantBusy, setGrantBusy] = useState(false);
  const openGrant = (g: NonNullable<typeof grant>) => { setGrant(g); setGrantAmount(""); setGrantReason(""); };
  const doGrant = async () => {
    if (!grant) return;
    const amount = Number(grantAmount.replace(/[,\s]/g, ""));
    if (!Number.isInteger(amount) || amount === 0) { toast.error("넣을 포인트를 숫자로 써 주세요(빼려면 앞에 -)."); return; }
    setGrantBusy(true);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipGrantPoints");
      const res = (await fn({ kind: grant.kind, id: grant.id, amount, reason: grantReason })).data as { points: number };
      if (grant.kind === "team") {
        setTeams((ts) => ts.map((t) => (t.id === grant.id ? { ...t, points: res.points } : t)));
        setRows((rs) => rs.map((r) => ({ ...r, teams: r.teams.map((t) => (t.id === grant.id ? { ...t, points: res.points } : t)) })));
      } else {
        setRows((rs) => rs.map((r) => (r.uid === grant.id ? { ...r, points: res.points } : r)));
      }
      toast.success(`${amount > 0 ? `${amount.toLocaleString()}P를 넣었어요` : `${(-amount).toLocaleString()}P를 뺐어요`}. 남은 포인트 ${res.points.toLocaleString()}P`);
      setGrant(null);
    } catch (e) {
      console.error(e);
      toast.error((e as { message?: string })?.message || "포인트를 바꾸지 못했어요.");
    } finally { setGrantBusy(false); }
  };

  // (2026-12-22) 악보 목록 창(운영자만, 서버 기능 worshipSheets — 읽기만). 팀 악보 / 개인 악보
  type SheetRow = { id: string; title: string; by: string; origKey: string; key: string; pages: number; chords: number; analyzedPages: number; thumb: string; updatedAt: string; createdAt: string };
  const [sheetView, setSheetView] = useState<{ kind: "team" | "user"; id: string; label: string; sub: string } | null>(null);
  const [sheetList, setSheetList] = useState<SheetRow[] | null>(null);
  const [sheetErr, setSheetErr] = useState("");
  const [sheetQ, setSheetQ] = useState("");
  const openSheets = async (v: NonNullable<typeof sheetView>) => {
    setSheetView(v); setSheetList(null); setSheetErr(""); setSheetQ("");
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipSheets");
      const res = (await fn({ kind: v.kind, id: v.id })).data as { sheets: SheetRow[] };
      setSheetList(res.sheets || []);
    } catch (e) {
      console.error(e);
      // (2026-12-22) "internal"처럼 알아보기 힘든 말 대신 쉬운 말로
      const m = String((e as { message?: string })?.message || "");
      setSheetErr(!m || /internal|failed|network|cors/i.test(m) ? "악보를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." : m);
    }
  };

  // (2026-12-21) 팀 삭제(운영자만, 서버 기능 worshipTeamDelete) — "정말 삭제하시겠습니까?" 확인 창에서 어떤 팀인지 보여 준 뒤에만 지움
  const [delTeam, setDelTeam] = useState<Team | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const deleteTeam = async () => {
    if (!delTeam) return;
    const target = delTeam;
    setDelBusy(true);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipTeamDelete", { timeout: 300000 });
      await fn({ teamId: target.id });
      setTeams((ts) => ts.filter((t) => t.id !== target.id));
      setRows((rs) => rs.map((r) => ({ ...r, teams: r.teams.filter((t) => t.id !== target.id) })));
      setOpenTeams((prev) => { const n = new Set(prev); n.delete(target.id); return n; });
      setDelTeam(null);
      toast.success(`'${target.name}' 팀을 삭제했어요.`);
    } catch (e) {
      console.error(e);
      toast.error((e as { message?: string })?.message || "팀을 삭제하지 못했어요.");
    } finally { setDelBusy(false); }
  };

  const [syncedAt, setSyncedAt] = useState<number | null>(null); // (2026-12-22) 마지막으로 받은 시각
  const busyRef = useRef(false); // 받는 중이면 자동 갱신이 겹쳐 부르지 않게
  // auto: 20초마다 하는 자동 갱신 — 버튼 글자·오류 알림 없이 조용히
  const load = async (auto = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const quiet = !!memo; // 기억한 목록이 있으면 화면은 그대로 두고 뒤에서만 받음
    if (!auto) { if (quiet) setRefreshing(true); else setLoading(true); setError(false); }
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipMembers", { timeout: 120000 });
      const res = (await fn({})).data as { total: number; rows: Row[]; teams?: Team[] };
      setRows((res.rows || []).map((r) => ({ ...r, methods: r.methods || [], teams: r.teams || [] })));
      setTeams(res.teams || []);
      setTotal(res.total);
      setSyncedAt(Date.now());
    } catch (e) {
      console.error(e);
      if (auto) return; // 자동 갱신 실패는 다음 차례에 다시
      if (!quiet) setError(true);
      toast.error(quiet ? "최신 목록을 받지 못했어요. 지금 보이는 건 조금 전 목록이에요." : "콘티온 가입자를 불러오지 못했어요.");
    } finally { busyRef.current = false; if (!auto) { setLoading(false); setRefreshing(false); } }
  };
  useEffect(() => { void load(); }, []);
  // (2026-12-22) 거의 실시간: 이 화면을 보고 있는 동안 20초마다 조용히 최신으로(포인트·가입자·팀).
  // 다른 탭에 가 있으면 멈추고, 돌아오면 바로 한 번 받음. 보안 규칙은 안 바꿈(서버 기능 worshipMembers 그대로)
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void load(true); };
    const id = window.setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);

  // 콘티온 쪽 사람만(주보 회원이면서 콘티온 기록·팀이 없는 계정은 서버에서 이미 뺌)
  const people = rows;
  const isMerged = (r: Row) => r.methods.length >= 2;
  const groups: Record<Tab, Row[]> = useMemo(() => ({
    all: people,
    only: people.filter((r) => !r.bulletin),
    both: people.filter((r) => r.bulletin),
    merged: people.filter(isMerged),
    incomplete: people.filter((r) => r.incomplete),
  }), [people]);

  const k = keyword.trim().toLowerCase();
  const shown = useMemo(() => {
    const base = groups[tab];
    if (!k) return base;
    return base.filter((r) => [r.email, r.name, r.kakaoName, r.uid, r.church, r.pastor, r.dept, ...r.teams.map((t) => t.name)]
      .some((v) => (v || "").toLowerCase().includes(k)));
  }, [groups, tab, k]);
  const shownTeams = useMemo(() => {
    if (!k) return teams;
    return teams.filter((t) => [t.name, t.church, t.leaderName, t.code, ...t.members.map((m) => m.name)]
      .some((v) => (v || "").toLowerCase().includes(k)));
  }, [teams, k]);
  const sortedTeams = useMemo(() => {
    const cut = Date.now() - 30 * 864e5;
    const base = activeOnly ? shownTeams.filter((t) => t.lastSetlist && Date.parse(t.lastSetlist) >= cut) : shownTeams;
    const by = {
      recent: (a: Team, b: Team) => (b.lastSetlist || "").localeCompare(a.lastSetlist || "") || b.createdAt.localeCompare(a.createdAt),
      created: (a: Team, b: Team) => b.createdAt.localeCompare(a.createdAt),
      members: (a: Team, b: Team) => b.members.length - a.members.length || b.createdAt.localeCompare(a.createdAt),
      setlists: (a: Team, b: Team) => (b.setlists || 0) - (a.setlists || 0) || b.createdAt.localeCompare(a.createdAt),
    }[teamSort];
    return [...base].sort(by);
  }, [shownTeams, teamSort, activeOnly]);

  // 요약 숫자
  const weekAgo = Date.now() - 7 * 864e5;
  const newThisWeek = people.filter((r) => Date.parse(r.createdAt) >= weekAgo).length;
  // 교회 정보: 콘티온 기록이 있는 사람 중 직접 적은 사람(이메일 가입도 포함 — termsAt은 소셜 가입만 있어서 기준으로 안 씀)
  const asked = people.filter((r) => r.worship);
  const filled = asked.filter((r) => r.churchFrom === "user").length;
  const activeTeams = teams.filter((t) => t.lastSetlist && Date.parse(t.lastSetlist) >= Date.now() - 30 * 864e5).length;
  const nameOf = (uid: string) => rows.find((r) => r.uid === uid);

  const stats = [
    { label: "콘티온 계정", value: people.length, sub: total !== null ? `로그인 계정 전체 ${total}개 중` : "" },
    { label: "최근 7일 가입", value: newThisWeek, sub: "새로 만든 계정" },
    { label: "팀", value: teams.length, sub: `최근 30일 콘티 있는 팀 ${activeTeams}개` },
    { label: "교회 정보 입력", value: asked.length ? `${Math.round((filled / asked.length) * 100)}%` : "—", sub: `콘티온 사용자 ${asked.length}명 중 ${filled}명 직접 입력` },
    { label: "앱 알림 켬", value: people.filter((r) => r.app).length, sub: "폰 앱 설치 · 알림 허용" },
    { label: "통합 회원", value: groups.merged.length, sub: "로그인 방법 2개 이상" },
    { label: "가입 미완료", value: groups.incomplete.length, sub: "소셜 로그인 후 약관 동의 전" },
  ];

  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: "전체" },
    { key: "only", label: "콘티온만 가입" },
    { key: "both", label: "주보 회원도 사용" },
    { key: "merged", label: "통합 회원" },
    { key: "incomplete", label: "가입 미완료" },
  ];

  return (
    <div className="p-3 md:px-5 md:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Music className="h-5 w-5 text-blue-500" /> 콘티온 가입자</h1>
        <div className="flex flex-wrap items-center gap-2">
          {/* 보기 전환(2026-12-21): 가입자별 ↔ 팀별 — 오른쪽 위 토글(예전엔 표 위 왼쪽에 작게 있어서 잘 안 보였음) */}
          <Segmented className="w-[260px]" value={view} onChange={setView}
            options={[{ value: "teams", label: "팀별", count: teams.length, icon: Crown }, { value: "people", label: "가입자별", count: people.length, icon: Users }]} />
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="이메일 · 이름 · 교회 · 목사님 · 팀 검색"
              className="h-9 w-72 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
          </div>
          <button type="button" onClick={() => void load()} disabled={loading || refreshing}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">{refreshing ? "최신으로 바꾸는 중…" : "새로고침"}</button>
          {syncedAt && <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400" title="이 화면을 보는 동안 20초마다 저절로 최신으로 바뀌어요"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />20초마다 자동</span>}
        </div>
      </div>

      {/* 요약 숫자 */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <p className="text-[11px] font-bold text-slate-500">{s.label}</p>
            <p className="mt-0.5 text-xl font-black tabular-nums text-slate-900">{loading ? "…" : s.value}</p>
            <p className="truncate text-[10.5px] text-slate-400">{loading ? "" : s.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] font-bold text-slate-500">{view === "people" ? "가입자별로 보는 중" : "팀별로 보는 중"}</p>
        {view === "people" && (
          <Segmented className="w-full max-w-[720px]" value={tab} onChange={setTab}
            options={tabs.map((t) => ({ value: t.key, label: t.label, count: groups[t.key].length }))} />
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3" aria-label="불러오는 중">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[300px] animate-pulse rounded-2xl border border-[#E5E8EB] bg-white p-5">
              <div className="h-5 w-32 rounded bg-[#F2F4F6]" /><div className="mt-2 h-4 w-44 rounded bg-[#F2F4F6]" />
              <div className="mt-6 h-3 w-16 rounded bg-[#F2F4F6]" /><div className="mt-2 h-7 w-24 rounded bg-[#F2F4F6]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-gray-200 bg-white py-14 text-center text-rose-500">불러오지 못했어요. 서버 기능(worshipMembers)이 배포됐는지 확인해 주세요.</div>
      ) : view === "people" ? (
        <>
          <p className="mb-2 text-[11.5px] text-slate-500">
            교회 정보는 2026-12-20 이후 가입 화면에서 받기 시작했어요. 비어 있으면 팀 만들 때 적은 교회(<span className="font-bold">팀</span>)나 주보 회원 교회(<span className="font-bold">주보</span>)를 대신 보여 줘요.
            "마지막 로그인"은 시각만 기록돼요(어떤 방법으로 들어왔는지는 기록되지 않아요).
          </p>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full min-w-[1180px] text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
                <tr>
                  <th className="px-3 py-2">가입자</th>
                  <th className="px-3 py-2 w-20">가입 방법</th>
                  <th className="px-3 py-2 w-40">로그인 연결</th>
                  <th className="px-3 py-2">교회 · 담임목사 · 부서</th>
                  <th className="px-3 py-2">팀</th>
                  <th className="px-3 py-2 w-20 text-right" title="개인 공간 포인트. 팀 포인트는 팀 칸에 따로 보여요">개인 포인트</th>
                  <th className="px-3 py-2 w-12 text-center">앱</th>
                  <th className="px-3 py-2 w-28">가입</th>
                  <th className="px-3 py-2 w-28">마지막 로그인</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.length === 0 ? (
                  <tr><td colSpan={9} className="py-14 text-center text-slate-400">{k ? "검색 결과가 없어요." : "해당하는 계정이 없어요."}</td></tr>
                ) : shown.map((r) => (
                  <tr key={r.uid} className="align-top">
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-bold text-slate-900">{r.name || <span className="text-slate-300">(이름 없음)</span>}</span>
                        {r.bulletin && <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-black text-blue-600">주보 {r.bulletinPlan}</span>}
                        {r.incomplete && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-700">가입 미완료</span>}
                        {r.disabled && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-500">로그인 막힘</span>}
                      </div>
                      <p className="text-[12px] text-slate-500">{r.email || (r.kakaoName ? `카카오: ${r.kakaoName}` : <span className="text-slate-300">(이메일 없음)</span>)}</p>
                      <p className="font-mono text-[10px] text-slate-300">{r.uid}</p>
                      {r.worship && (
                        <button type="button" onClick={() => void openSheets({ kind: "user", id: r.uid, label: r.name || r.email || "이름 없음", sub: "개인 악보" })}
                          className="mr-1 mt-1 inline-flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-800">
                          <FileMusic className="h-3 w-3" /> 개인 악보
                        </button>
                      )}
                      {r.methods.includes("email") && (
                        <button type="button" onClick={() => setPwAsk(r)}
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-800">
                          <KeyRound className="h-3 w-3" /> 임시 비밀번호
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2">{r.signup ? <Chip m={r.signup} /> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {r.methods.length ? r.methods.map((m) => <Chip key={m} m={m} />) : <span className="text-slate-300">—</span>}
                      </div>
                      {isMerged(r) && <p className="mt-0.5 text-[10.5px] font-bold text-violet-600">통합 회원</p>}
                      {r.kakaoName && r.email && <p className="mt-0.5 text-[10.5px] text-slate-400">카카오: {r.kakaoName}</p>}
                    </td>
                    <td className="px-3 py-2">
                      {r.church ? (
                        <p className="font-semibold text-slate-800">
                          {r.church}
                          {r.churchFrom !== "user" && <span className="ml-1 rounded bg-slate-100 px-1 text-[10px] font-bold text-slate-500">{r.churchFrom === "team" ? "팀" : "주보"}</span>}
                        </p>
                      ) : <p className="text-slate-300">{r.churchSkipped ? "[나중에] 누름" : "—"}</p>}
                      {(r.pastor || r.dept) && (
                        <p className="text-[12px] text-slate-500">{[r.pastor && `${r.pastor} 목사`, r.dept].filter(Boolean).join(" · ")}</p>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {r.teams.length ? (
                        <div className="flex flex-col gap-1">
                          {r.teams.map((t) => {
                            const team = teams.find((x) => x.id === t.id);
                            return (
                              <div key={t.id} className="text-[12px]">
                                <span className={`mr-1 rounded-full px-1.5 py-0.5 text-[10px] font-black ${t.leader ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700"}`}>{t.leader ? "팀장" : `팀원${t.part ? `·${t.part}` : ""}`}</span>
                                <span className="font-semibold text-slate-800">{[t.church, t.name].filter(Boolean).join(" ")}</span>
                                {!t.leader && team?.leaderName && <span className="text-slate-400"> · {team.leaderName} 팀장 코드로 {fmt(t.joinedAt, false)}</span>}
                                {t.leader && team && <span className="text-slate-400"> · 팀원 {team.members.length - 1}명</span>}
                                <button type="button" disabled={typeof (team?.points ?? t.points) !== "number"} onClick={() => openGrant({ kind: "team", id: t.id, label: t.name, sub: "팀 포인트(팀원이 같이 써요)", points: team?.points ?? t.points ?? null })}
                                  className="ml-1 rounded bg-blue-50 px-1 py-0.5 text-[10.5px] font-bold tabular-nums text-blue-700 enabled:hover:bg-blue-100" title="팀 포인트(팀원이 같이 써요) · 눌러서 넣기 · 빼기">팀 {pt(team?.points ?? t.points)}</button>
                              </div>
                            );
                          })}
                        </div>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className={`px-3 py-2 text-right text-[12px] font-bold tabular-nums ${typeof r.points === "number" ? "text-slate-800" : "text-slate-300"}`} title={typeof r.points === "number" ? "눌러서 포인트 넣기 · 빼기" : "아직 포인트를 받지 않았어요(앱에서 처음 쓸 때 들어가요)"}>
                      {typeof r.points === "number" ? (
                        <button type="button" onClick={() => openGrant({ kind: "user", id: r.uid, label: r.name || r.email || "이름 없음", sub: "개인 포인트", points: r.points ?? null })}
                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:bg-blue-50 hover:text-blue-700">{pt(r.points)}<Plus className="h-3 w-3 text-slate-400" /></button>
                      ) : pt(r.points)}
                    </td>
                    <td className="px-3 py-2 text-center">{r.app ? <Smartphone className="mx-auto h-4 w-4 text-emerald-600" /> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2 tabular-nums text-[12px] text-slate-500">{fmt(r.createdAt)}</td>
                    <td className="px-3 py-2 tabular-nums text-[12px] text-slate-500">{fmt(r.lastSignIn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          {/* 팀별 표(2026-12-21): 팀이 많아도 한눈에 — 한 줄에 팀 하나, 줄을 누르면 팀원 펼침. 정렬 · 활동 중만 보기 */}
          {/* (2026-12-22) 정렬(한 줄 고르기) · 활동한 팀만(스위치) / 오른쪽: 팀 수 · 표/카드 · 팀원 모두 펼치기 */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Segmented className="w-[460px] max-w-full" value={teamSort} onChange={setTeamSort}
                options={[{ value: "recent", label: "최근 활동순" }, { value: "created", label: "최근 만든 순" }, { value: "members", label: "팀원 많은 순" }, { value: "setlists", label: "콘티 많은 순" }]} />
              <Switch on={activeOnly} onChange={setActiveOnly} label="최근 30일 활동한 팀만" />
            </div>
            <div className="flex items-center gap-2">
              <span className="px-1 text-[13px] font-bold tabular-nums text-[#8B95A1]">{sortedTeams.length}팀</span>
              <Segmented className="w-[150px]" value={teamLayout} onChange={setTeamLayout}
                options={[{ value: "table", label: "표", icon: List }, { value: "card", label: "카드", icon: LayoutGrid }]} />
              <button type="button" onClick={() => setOpenTeams(openTeams.size ? new Set() : new Set(sortedTeams.map((t) => t.id)))}
                className="flex h-10 items-center gap-1 rounded-xl bg-[#F2F4F6] px-3.5 text-[13px] font-bold text-[#4E5968] transition-colors hover:bg-[#E5E8EB]">
                팀원 {openTeams.size ? "모두 접기" : "모두 펼치기"}
                <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${openTeams.size ? "rotate-180" : ""}`} />
              </button>
            </div>
          </div>
          {teamLayout === "card" ? (
            /* 카드 보기(2026-12-21): 표와 같은 내용 · 같은 버튼(이름/교회 고치기, 삭제, 팀원 펼치기) */
            sortedTeams.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white py-14 text-center text-sm text-slate-400">{k ? "검색 결과가 없어요." : activeOnly ? "최근 30일에 콘티를 쓴 팀이 없어요." : "아직 팀이 없어요."}</div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
                {sortedTeams.map((t) => {
                  const leader = nameOf(t.leaderUid);
                  const open = openTeams.has(t.id);
                  const active = !!t.lastSetlist && Date.parse(t.lastSetlist) >= Date.now() - 30 * 864e5;
                  const toggle = () => setOpenTeams((prev) => { const n = new Set(prev); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; });
                  return (
                    <div key={t.id} className="group flex flex-col rounded-2xl border border-[#E5E8EB] bg-white transition-shadow duration-200 hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
                      {/* (2026-12-22) 카드: 색 없이 글자 위계로 — 팀 이름 · 교회 / 남은 포인트(크게) / 숫자 한 줄 / 정보 / 팀원 */}
                      <div className="px-5 pt-5">
                        {/* (2026-12-22) 카드에서 이름 바꾸기: 머리 부분을 카드 폭 전체를 쓰는 큰 입력 칸으로 바꿈 */}
                        {editing?.id === t.id ? (
                          <div>
                            <p className="text-[13px] font-semibold text-[#4E5968]">{editing.field === "church" ? "교회 이름" : "팀 이름"} 바꾸기</p>
                            <input autoFocus value={editing.name} maxLength={30} disabled={saving}
                              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void saveTeamName(); if (e.key === "Escape") setEditing(null); }}
                              className="mt-2 h-12 w-full rounded-xl border-2 border-[#3182F6] bg-white px-3.5 text-[16px] font-semibold text-[#191F28] outline-none" />
                            <div className="mt-2 flex gap-2">
                              <button type="button" onClick={() => setEditing(null)} disabled={saving}
                                className="h-10 flex-1 rounded-xl bg-[#F2F4F6] text-[14px] font-bold text-[#4E5968] hover:bg-[#E5E8EB]">취소</button>
                              <button type="button" onClick={() => void saveTeamName()} disabled={saving}
                                className="h-10 flex-1 rounded-xl bg-[#3182F6] text-[14px] font-bold text-white hover:bg-[#1B64DA] disabled:opacity-50">{saving ? "저장 중…" : "저장"}</button>
                            </div>
                          </div>
                        ) : (
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F3FF] text-[16px] font-bold text-[#3182F6]">{(t.name || "?").slice(0, 1)}</div>
                          <div className="min-w-0 flex-1">
                            {(
                              <p className="flex min-w-0 items-center gap-1">
                                <span className="line-clamp-2 break-keep text-[17px] font-bold leading-snug tracking-[-0.02em] text-[#191F28]" title={t.name}>{t.name}</span>
                                <button type="button" onClick={() => setEditing({ id: t.id, name: t.name, field: "name" })} title="팀 이름 바꾸기"
                                  className="shrink-0 rounded-md p-1 text-[#B0B8C1] opacity-0 transition-opacity hover:bg-[#F2F4F6] hover:text-[#4E5968] group-hover:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>
                              </p>
                            )}
                            {(
                              <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[13px] text-[#8B95A1]">
                                <span className="truncate">{t.church || "교회 이름 없음"}{leader?.pastor ? ` · ${leader.pastor} 목사` : ""}</span>
                                <button type="button" onClick={() => setEditing({ id: t.id, name: t.church, field: "church" })} title="교회 이름 바꾸기"
                                  className="shrink-0 rounded p-0.5 text-[#B0B8C1] opacity-0 transition-opacity hover:text-[#4E5968] group-hover:opacity-100"><Pencil className="h-3 w-3" /></button>
                              </p>
                            )}
                          </div>
                          {active ? (
                            <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#E5F8EE] px-2 py-0.5 text-[11.5px] font-bold text-[#0E9F5B]" title={`마지막 콘티 ${fmt(t.lastSetlist, false)}`}><span className="h-1.5 w-1.5 rounded-full bg-[#0E9F5B]" />활동 중</span>
                          ) : (
                            <span className="shrink-0 rounded-full bg-[#F2F4F6] px-2 py-0.5 text-[11.5px] font-bold text-[#8B95A1]" title="최근 30일 동안 콘티가 없어요">쉬는 중</span>
                          )}
                          <button type="button" onClick={() => setDelTeam(t)} title="팀 삭제"
                            className="-mr-1 -mt-0.5 shrink-0 rounded-lg p-1 text-[#B0B8C1] opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"><Trash2 className="h-4 w-4" /></button>
                        </div>
                        )}

                        {/* 남은 포인트 */}
                        {/* (2026-12-22) 남은 포인트: 파란 상자. 다 쓴 팀(0P)은 빨간 상자로 바로 눈에 띄게 */}
                        {(() => {
                          const empty = typeof t.points === "number" && t.points <= 0;
                          const none = typeof t.points !== "number";
                          return (
                            <div className={`mt-4 flex items-center justify-between gap-2 rounded-xl px-4 py-3 ${empty ? "bg-[#FFF0F1]" : none ? "bg-[#F9FAFB]" : "bg-[#F2F7FF]"}`}>
                              <div>
                                <p className={`text-[12px] font-semibold ${empty ? "text-[#F04452]" : "text-[#6B7684]"}`}>{empty ? "포인트를 다 썼어요" : "남은 포인트"}</p>
                                <p className={`text-[22px] font-bold leading-tight tracking-[-0.02em] tabular-nums ${empty ? "text-[#F04452]" : none ? "text-[#B0B8C1]" : "text-[#3182F6]"}`}>{none ? "아직 없음" : pt(t.points)}</p>
                              </div>
                              {!none && (
                                <button type="button" onClick={() => openGrant({ kind: "team", id: t.id, label: t.name, sub: "팀 포인트(팀원이 같이 써요)", points: t.points ?? null })}
                                  className={`flex h-9 items-center gap-0.5 rounded-lg px-3 text-[13px] font-bold text-white transition-colors ${empty ? "bg-[#F04452] hover:bg-[#D22030]" : "bg-[#3182F6] hover:bg-[#1B64DA]"}`}>
                                  <Plus className="h-4 w-4" /> 넣기
                                </button>
                              )}
                            </div>
                          );
                        })()}

                        {/* 숫자 한 줄 */}
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          {([["팀원", t.members.length, Users], ["콘티", t.setlists ?? "—", ListMusic], ["악보", t.sheets ?? "—", FileMusic]] as const).map(([label, n, Icon]) => {
                            const inner = (
                              <>
                                <Icon className={`h-4 w-4 shrink-0 ${label === "악보" ? "text-[#3182F6]" : "text-[#8B95A1]"}`} />
                                <div className="min-w-0 text-left leading-tight">
                                  <p className="text-[15px] font-bold tabular-nums text-[#191F28]">{n}</p>
                                  <p className="whitespace-nowrap text-[11px] font-semibold text-[#8B95A1]">{label}</p>
                                </div>
                                {label === "악보" && <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-[#B0B8C1] transition-transform group-hover/sh:translate-x-0.5 group-hover/sh:text-[#3182F6]" />}
                              </>
                            );
                            return label === "악보" ? (
                              <button key={label} type="button" title="이 팀 악보 목록 보기" onClick={() => void openSheets({ kind: "team", id: t.id, label: t.name, sub: t.church || "" })}
                                className="group/sh flex min-w-0 items-center gap-2 rounded-xl border border-[#F2F4F6] px-2.5 py-2 transition-colors hover:border-[#C9E2FF] hover:bg-[#F2F7FF]">{inner}</button>
                            ) : (
                              <div key={label} className="flex items-center gap-2 rounded-xl border border-[#F2F4F6] px-2.5 py-2">{inner}</div>
                            );
                          })}
                        </div>

                        {/* 정보 */}
                        <dl className="mt-4 space-y-1.5 border-t border-[#F2F4F6] pt-4 text-[13px]">
                          <div className="flex justify-between gap-2"><dt className="shrink-0 text-[#8B95A1]">팀장</dt><dd className="truncate font-semibold text-[#333D4B]" title={leader?.email || ""}>{t.leaderName || leader?.name || "—"}</dd></div>
                          <div className="flex justify-between gap-2"><dt className="text-[#8B95A1]">마지막 콘티</dt><dd className={`font-semibold tabular-nums ${active ? "text-[#0E9F5B]" : "text-[#333D4B]"}`}>{t.lastSetlist ? fmt(t.lastSetlist, false) : <span className="text-[#B0B8C1]">없음</span>}</dd></div>
                          <div className="flex justify-between gap-2"><dt className="text-[#8B95A1]">초대 코드</dt><dd className="font-mono font-semibold tracking-wider text-[#333D4B]">{t.code || "—"}</dd></div>
                        </dl>
                      </div>

                      {/* 팀원 펼치기 */}
                      <button type="button" onClick={toggle}
                        className="mt-4 flex h-11 items-center justify-center gap-1 rounded-b-2xl border-t border-[#F2F4F6] text-[13px] font-bold text-[#4E5968] transition-colors hover:bg-[#F9FAFB]">
                        팀원 {t.members.length}명 {open ? "접기" : "보기"} <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
                      </button>
                      <div className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                        <div className="overflow-hidden">
                          <div className="space-y-0.5 px-3 pb-3">
                            <button type="button" onClick={() => setPermTeamId(t.id)}
                              className="mb-1.5 flex h-10 w-full items-center justify-center gap-1 rounded-xl bg-[#E8F3FF] text-[13px] font-bold text-[#1B64DA] hover:bg-[#D6E9FF]">
                              <KeyRound className="h-4 w-4" /> 팀원 · 권한 관리
                            </button>
                            {t.members.map((m) => {
                              const p = nameOf(m.uid);
                              return (
                                <div key={m.uid} className="rounded-lg px-2 py-1.5 text-[13px] hover:bg-[#F9FAFB]">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate font-semibold text-[#333D4B]" title={p?.email || ""}>{m.name || p?.name || "(이름 없음)"}</span>
                                    {m.part && <span className="shrink-0 text-[#8B95A1]">{m.part}</span>}
                                    <span className="ml-auto shrink-0 text-[12px] font-semibold text-[#8B95A1]">{m.uid === t.leaderUid ? "팀장" : m.leader ? "인도자" : ""}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
                <tr>
                  <th className="w-8 px-2 py-2" />
                  <th className="px-3 py-2">팀</th>
                  <th className="px-3 py-2">교회 · 담임목사</th>
                  <th className="px-3 py-2">팀장</th>
                  <th className="w-16 px-3 py-2 text-right">팀원</th>
                  <th className="w-16 px-3 py-2 text-right">콘티</th>
                  <th className="w-16 px-3 py-2 text-right">악보</th>
                  <th className="w-20 px-3 py-2 text-right">팀 포인트</th>
                  <th className="w-28 px-3 py-2">마지막 콘티</th>
                  <th className="w-28 px-3 py-2">만든 날</th>
                  <th className="w-24 px-3 py-2">초대 코드</th>
                  <th className="w-12 px-2 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedTeams.length === 0 ? (
                  <tr><td colSpan={12} className="py-14 text-center text-slate-400">{k ? "검색 결과가 없어요." : activeOnly ? "최근 30일에 콘티를 쓴 팀이 없어요." : "아직 팀이 없어요."}</td></tr>
                ) : sortedTeams.map((t) => {
                  const leader = nameOf(t.leaderUid);
                  const open = openTeams.has(t.id);
                  const active = !!t.lastSetlist && Date.parse(t.lastSetlist) >= Date.now() - 30 * 864e5;
                  const toggle = () => setOpenTeams((prev) => { const n = new Set(prev); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; });
                  return (
                    <Fragment key={t.id}>
                      <tr className={`cursor-pointer hover:bg-slate-50 ${open ? "bg-slate-50" : ""}`} onClick={() => { if (editing?.id !== t.id) toggle(); }}>
                        <td className="px-2 py-2 text-center text-slate-400"><ChevronDown className={`mx-auto h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} /></td>
                        <td className="px-3 py-2" onClick={(e) => { if (editing?.id === t.id) e.stopPropagation(); }}>
                          {editing?.id === t.id && (editing.field || "name") === "name" ? (
                            <div className="flex items-center gap-1.5">
                              <input autoFocus value={editing.name} maxLength={30} disabled={saving}
                                onChange={(e) => setEditing({ id: t.id, name: e.target.value })}
                                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void saveTeamName(); if (e.key === "Escape") setEditing(null); }}
                                className="h-8 w-48 rounded-lg border border-blue-300 px-2 text-[13px] font-bold outline-none focus:border-blue-500" />
                              <button type="button" onClick={() => void saveTeamName()} disabled={saving}
                                className="h-8 rounded-lg bg-blue-600 px-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? "저장 중…" : "저장"}</button>
                              <button type="button" onClick={() => setEditing(null)} disabled={saving}
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-slate-500">취소</button>
                            </div>
                          ) : (
                            <span className="flex items-center gap-1">
                              {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" title="최근 30일 콘티 있음" />}
                              <span className="font-bold text-slate-900">{t.name}</span>
                              <button type="button" onClick={(e) => { e.stopPropagation(); setEditing({ id: t.id, name: t.name, field: "name" }); }} title="팀 이름 바꾸기"
                                className="rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-3.5 w-3.5" /></button>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2" onClick={(e) => { if (editing?.id === t.id) e.stopPropagation(); }}>
                          {editing?.id === t.id && editing.field === "church" ? (
                            <div className="flex items-center gap-1.5">
                              <input autoFocus value={editing.name} maxLength={30} disabled={saving}
                                onChange={(e) => setEditing({ id: t.id, name: e.target.value, field: "church" })}
                                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void saveTeamName(); if (e.key === "Escape") setEditing(null); }}
                                className="h-8 w-40 rounded-lg border border-blue-300 px-2 text-[13px] font-bold outline-none focus:border-blue-500" />
                              <button type="button" onClick={() => void saveTeamName()} disabled={saving}
                                className="h-8 rounded-lg bg-blue-600 px-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? "저장 중…" : "저장"}</button>
                              <button type="button" onClick={() => setEditing(null)} disabled={saving}
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-slate-500">취소</button>
                            </div>
                          ) : (
                            <p className="flex items-center gap-1 font-semibold text-slate-800">
                              {t.church || <span className="text-slate-300">—</span>}
                              <button type="button" onClick={(e) => { e.stopPropagation(); setEditing({ id: t.id, name: t.church, field: "church" }); }} title="교회 이름 바꾸기"
                                className="rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-3.5 w-3.5" /></button>
                            </p>
                          )}
                          {leader?.pastor && <p className="text-[11.5px] text-slate-500">{leader.pastor} 목사</p>}
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-slate-800">{t.leaderName || leader?.name || "—"}</p>
                          {leader?.email && <p className="text-[11.5px] text-slate-500">{leader.email}</p>}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">{t.members.length}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{t.setlists ?? "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums" onClick={(e) => e.stopPropagation()}>
                          <button type="button" title="이 팀 악보 목록 보기" onClick={() => void openSheets({ kind: "team", id: t.id, label: t.name, sub: t.church || "" })}
                            className="rounded px-1.5 py-0.5 font-bold text-[#3182F6] hover:bg-[#F2F7FF]">{t.sheets ?? "—"}</button>
                        </td>
                        <td className={`px-3 py-2 text-right font-bold tabular-nums ${typeof t.points === "number" ? "text-blue-700" : "text-slate-300"}`} onClick={(e) => e.stopPropagation()}>
                          {typeof t.points === "number" ? (
                            <button type="button" title="눌러서 포인트 넣기 · 빼기" onClick={() => openGrant({ kind: "team", id: t.id, label: t.name, sub: "팀 포인트(팀원이 같이 써요)", points: t.points ?? null })}
                              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:bg-blue-50">{pt(t.points)}<Plus className="h-3 w-3 text-slate-400" /></button>
                          ) : pt(t.points)}
                        </td>
                        <td className={`px-3 py-2 tabular-nums text-[12px] ${active ? "font-bold text-emerald-700" : "text-slate-500"}`}>{fmt(t.lastSetlist, false)}</td>
                        <td className="px-3 py-2 tabular-nums text-[12px] text-slate-500">{fmt(t.createdAt, false)}</td>
                        <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-500">{t.code || "—"}</td>
                        <td className="px-2 py-2 text-center">
                          <button type="button" onClick={(e) => { e.stopPropagation(); setDelTeam(t); }} title="팀 삭제"
                            className="rounded-md p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-slate-50/60">
                          <td />
                          <td colSpan={11} className="px-3 pb-3 pt-0">
                            <button type="button" onClick={() => setPermTeamId(t.id)}
                              className="mb-2 inline-flex h-8 items-center gap-1 rounded-lg bg-[#E8F3FF] px-3 text-[12px] font-bold text-[#1B64DA] hover:bg-[#D6E9FF]">
                              <KeyRound className="h-3.5 w-3.5" /> 팀원 · 권한 관리
                            </button>
                            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                              {t.members.map((m) => {
                                const p = nameOf(m.uid);
                                return (
                                  <div key={m.uid} className="grid grid-cols-[70px_minmax(0,1fr)_60px_minmax(0,1.4fr)_minmax(0,1fr)_120px] items-center gap-2 px-3 py-1.5 text-[12px]">
                                    <span className={`w-fit rounded-full px-1.5 py-0.5 text-[10px] font-black ${m.leader ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700"}`}>{m.uid === t.leaderUid ? "팀장" : m.leader ? "인도자" : "팀원"}</span>
                                    <span className="truncate font-semibold text-slate-800">{m.name || p?.name || "(이름 없음)"}</span>
                                    <span className="text-slate-400">{m.part || "—"}</span>
                                    <span className="truncate text-slate-500">{p?.email || (p?.kakaoName ? `카카오: ${p.kakaoName}` : "—")}</span>
                                    <span className="flex flex-wrap gap-1">{p?.methods.map((x) => <Chip key={x} m={x} />)}</span>
                                    <span className="tabular-nums text-slate-400">{m.uid === t.leaderUid ? "만듦" : "들어옴"} {fmt(m.joinedAt, false)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}

      {/* 임시 비밀번호: 확인 창 → 결과 창(2026-12-21) */}
      {(pwAsk || pwDone) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!pwBusy) { setPwAsk(null); setPwDone(null); } }}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {pwAsk ? (
              <>
                <h3 className="text-[16px] font-black text-slate-900">임시 비밀번호로 바꿀까요?</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
                  <b className="text-slate-900">{pwAsk.name || "(이름 없음)"}</b> · {pwAsk.email}<br />
                  지금 비밀번호는 더 이상 쓸 수 없고, 새 임시 비밀번호로만 들어올 수 있어요. 이미 로그인된 기기는 그대로 유지돼요.
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setPwAsk(null)} disabled={pwBusy} className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-bold text-slate-600">취소</button>
                  <button type="button" onClick={() => void setTempPassword()} disabled={pwBusy} className="h-9 rounded-lg bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-50">{pwBusy ? "바꾸는 중…" : "임시 비밀번호 만들기"}</button>
                </div>
              </>
            ) : pwDone && (
              <>
                <div className="flex items-start justify-between">
                  <h3 className="text-[16px] font-black text-slate-900">임시 비밀번호를 만들었어요</h3>
                  <button type="button" onClick={() => setPwDone(null)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
                </div>
                <p className="mt-1 text-[12.5px] text-slate-500">{pwDone.row.name || "(이름 없음)"} · {pwDone.row.email}</p>
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-3">
                  <span className="flex-1 select-all font-mono text-[18px] font-bold tracking-wider text-slate-900">{pwDone.password}</span>
                  <button type="button" onClick={() => void copy(pwDone.password)} className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm"><Copy className="h-3.5 w-3.5" /> 복사</button>
                </div>
                <button type="button"
                  onClick={() => void copy(`[콘티온] 임시 비밀번호를 만들어 드렸어요.\n아이디: ${pwDone.row.email}\n임시 비밀번호: ${pwDone.password}\n원하시는 비밀번호로 바꾸시려면 로그인 후 내 정보 > 비밀번호 재설정을 눌러 주세요(메일이 안 보이면 스팸함도 확인해 주세요).`)}
                  className="mt-2 w-full rounded-lg border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">안내 문구까지 복사하기(카톡으로 보내기용)</button>
                <p className="mt-3 text-[11.5px] leading-relaxed text-amber-700">이 창을 닫으면 다시 볼 수 없어요. 닫기 전에 복사해 두세요. 원하는 비밀번호로 바꾸려면 앱의 내 정보 → 비밀번호 재설정(메일)을 쓰면 돼요.</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* 팀원 · 권한 관리 창(2026-12-22) */}
      {permTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!permBusy) setPermTeamId(null); }}>
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-[#F2F4F6] px-6 py-5">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#8B95A1]">{permTeam.church || "교회 이름 없음"}</p>
                <h3 className="truncate text-[20px] font-bold tracking-[-0.02em] text-[#191F28]">{permTeam.name} <span className="text-[#3182F6]">팀원 {permTeam.members.length}명</span></h3>
                <p className="mt-1 text-[13px] text-[#8B95A1]">스위치를 누르면 바로 바뀌고, 팀원 앱에도 바로 반영돼요. 인도자는 모든 권한이 있어요.</p>
              </div>
              <button type="button" onClick={() => setPermTeamId(null)} className="rounded-lg p-1.5 text-[#8B95A1] hover:bg-[#F2F4F6]"><X className="h-5 w-5" /></button>
            </div>
            <div className="overflow-auto px-3 pb-3">
              <table className="w-full min-w-[640px] text-[14px]">
                <thead className="sticky top-0 bg-white">
                  <tr className="text-[12px] font-semibold text-[#8B95A1]">
                    <th className="px-3 py-3 text-left font-semibold">팀원</th>
                    {PERM_FIELDS.map((f) => <th key={f} className="w-[84px] px-1 py-3 text-center font-semibold">{PERM_LABEL[f]}</th>)}
                    <th className="w-[84px] px-1 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {/* (2026-12-22) 순서: 팀을 만든 사람 → 인도자 → 팀원, 같은 자리끼리는 가나다순 */}
                  {[...permTeam.members].sort((a, b) => {
                    const rank = (m: Member) => (m.uid === permTeam.leaderUid ? 0 : m.leader ? 1 : 2);
                    const nm = (m: Member) => m.name || nameOf(m.uid)?.name || "";
                    return rank(a) - rank(b) || nm(a).localeCompare(nm(b), "ko");
                  }).map((m) => {
                    const owner = m.uid === permTeam.leaderUid;
                    return (
                      <tr key={m.uid} className="border-t border-[#F2F4F6]">
                        <td className="px-3 py-3.5">
                          <p className="font-bold text-[#191F28]">{m.name || nameOf(m.uid)?.name || "(이름 없음)"}{owner && <span className="ml-1.5 rounded-full bg-[#E8F3FF] px-1.5 py-0.5 text-[11px] font-bold text-[#1B64DA]">팀장</span>}</p>
                          {m.part && <p className="text-[12px] text-[#8B95A1]">{m.part}</p>}
                        </td>
                        {PERM_FIELDS.map((f) => <td key={f} className="px-1 py-3.5 text-center">{permSwitch(permTeam, m, f)}</td>)}
                        <td className="px-1 py-3.5 text-center">
                          {!owner && (
                            <button type="button" disabled={!!permBusy} onClick={() => void kickMember(permTeam, m)}
                              className={`rounded-lg px-2.5 py-1.5 text-[13px] font-bold text-[#F04452] hover:bg-[#FFEEEE] ${permBusy === `${permTeam.id}/${m.uid}/kick` ? "animate-pulse" : ""}`}>
                              내보내기
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 악보 목록 창(2026-12-22) */}
      {sheetView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setSheetView(null)}>
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-[#F2F4F6] px-5 py-4">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#8B95A1]">{sheetView.kind === "team" ? "팀 악보" : "개인 악보"}{sheetView.sub && sheetView.kind === "team" ? ` · ${sheetView.sub}` : ""}</p>
                <h3 className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#191F28]">{sheetView.label} {sheetList && <span className="text-[#3182F6]">{sheetList.length}</span>}</h3>
              </div>
              <button type="button" onClick={() => setSheetView(null)} className="rounded-lg p-1.5 text-[#8B95A1] hover:bg-[#F2F4F6]"><X className="h-5 w-5" /></button>
            </div>
            {sheetList && sheetList.length > 6 && (
              <div className="px-5 pt-3">
                <input value={sheetQ} onChange={(e) => setSheetQ(e.target.value)} placeholder="곡 제목 · 올린 사람 검색"
                  className="h-10 w-full rounded-xl bg-[#F2F4F6] px-3.5 text-[14px] outline-none placeholder:text-[#B0B8C1] focus:ring-2 focus:ring-[#3182F6]/30" />
              </div>
            )}
            <div className="min-h-[200px] overflow-y-auto px-3 py-3">
              {sheetErr ? (
                <p className="py-14 text-center text-[14px] text-[#F04452]">{sheetErr}</p>
              ) : !sheetList ? (
                <div className="space-y-2 px-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-[76px] animate-pulse rounded-xl bg-[#F2F4F6]" />)}</div>
              ) : sheetList.length === 0 ? (
                <p className="py-14 text-center text-[14px] text-[#8B95A1]">아직 올린 악보가 없어요.</p>
              ) : (
                <ul className="space-y-1">
                  {sheetList.filter((x) => { const q = sheetQ.trim().toLowerCase(); return !q || `${x.title} ${x.by}`.toLowerCase().includes(q); }).map((x) => {
                    const moved = x.key && x.origKey && x.key !== x.origKey;
                    return (
                      <li key={x.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-[#F9FAFB]">
                        {x.thumb ? (
                          <a href={x.thumb} target="_blank" rel="noreferrer" title="악보 사진 크게 보기" className="shrink-0">
                            <img src={x.thumb} alt="" loading="lazy" className="h-[60px] w-[46px] rounded-md border border-[#E5E8EB] bg-[#F2F4F6] object-cover object-top" />
                          </a>
                        ) : <div className="flex h-[60px] w-[46px] shrink-0 items-center justify-center rounded-md bg-[#F2F4F6]"><FileMusic className="h-4 w-4 text-[#B0B8C1]" /></div>}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-bold text-[#191F28]">{x.title || <span className="text-[#B0B8C1]">(제목 없음)</span>}</p>
                          <p className="mt-0.5 truncate text-[12.5px] text-[#8B95A1]">{[x.by, x.pages ? `${x.pages}장` : "", fmt(x.updatedAt || x.createdAt)].filter((v) => v && v !== "—").join(" · ")}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {moved ? (
                              <span className="rounded-md bg-[#E8F3FF] px-1.5 py-0.5 text-[11.5px] font-bold text-[#1B64DA]">{x.origKey} → {x.key} 키 변환</span>
                            ) : (
                              <span className="rounded-md bg-[#F2F4F6] px-1.5 py-0.5 text-[11.5px] font-bold text-[#6B7684]">{x.origKey} 원래 키</span>
                            )}
                            {x.chords > 0 ? (
                              <span className="rounded-md bg-[#E5F8EE] px-1.5 py-0.5 text-[11.5px] font-bold text-[#0E9F5B]">코드 {x.chords}개 인식{x.pages > 1 ? ` · ${x.analyzedPages}/${x.pages}장` : ""}</span>
                            ) : (
                              <span className="rounded-md bg-[#F2F4F6] px-1.5 py-0.5 text-[11.5px] font-bold text-[#8B95A1]">코드 인식 안 함</span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 포인트 넣기 · 빼기 창(2026-12-22) */}
      {grant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!grantBusy) setGrant(null); }}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[16px] font-black text-slate-900">포인트 넣기</h3>
            <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-[15px] font-black text-slate-900">{grant.label}</p>
              <p className="mt-0.5 text-[12.5px] text-slate-500">{grant.sub} · 지금 <b className="text-slate-800">{pt(grant.points)}</b></p>
            </div>
            <label className="mt-4 block text-[12.5px] font-bold text-slate-600">넣을 포인트</label>
            <div className="mt-1.5 flex gap-1.5">
              {[100, 300, 500, 1000].map((n) => (
                <button key={n} type="button" onClick={() => setGrantAmount(String(n))}
                  className={`h-8 flex-1 rounded-lg border text-[12.5px] font-bold ${grantAmount === String(n) ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>+{n}</button>
              ))}
            </div>
            <input value={grantAmount} onChange={(e) => setGrantAmount(e.target.value)} inputMode="numeric" placeholder="직접 쓰기 (빼려면 -100 처럼)" autoFocus
              className="mt-2 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums outline-none focus:border-blue-400" />
            <label className="mt-3 block text-[12.5px] font-bold text-slate-600">이유 <span className="font-normal text-slate-400">(기록용, 안 써도 돼요)</span></label>
            <input value={grantReason} onChange={(e) => setGrantReason(e.target.value)} maxLength={100} placeholder="예: 베타 테스트 추가 요청"
              onKeyDown={(e) => { if (e.key === "Enter") void doGrant(); }}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-400" />
            <p className="mt-3 text-[12px] leading-relaxed text-slate-500">기한 없이 남는 포인트로 들어가요. 앱에는 바로 반영돼요.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setGrant(null)} disabled={grantBusy} className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-bold text-slate-600">취소</button>
              <button type="button" onClick={() => void doGrant()} disabled={grantBusy || !grantAmount.trim()}
                className={`h-9 rounded-lg px-3 text-sm font-bold text-white disabled:opacity-50 ${grantAmount.trim().startsWith("-") ? "bg-red-600" : "bg-blue-600"}`}>
                {grantBusy ? "바꾸는 중…" : grantAmount.trim().startsWith("-") ? "빼기" : "넣기"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 팀 삭제 확인 창(2026-12-21) */}
      {delTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!delBusy) setDelTeam(null); }}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[16px] font-black text-slate-900">정말 삭제하시겠습니까?</h3>
            <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-[13px]">
              <p className="text-[15px] font-black text-slate-900">{delTeam.name}</p>
              <p className="mt-0.5 text-slate-600">{delTeam.church || "교회 이름 없음"}</p>
              <dl className="mt-2.5 grid grid-cols-[56px_1fr] gap-y-1 text-[12.5px]">
                <dt className="text-slate-400">팀장</dt><dd className="font-semibold text-slate-700">{delTeam.leaderName || nameOf(delTeam.leaderUid)?.name || "—"}</dd>
                <dt className="text-slate-400">팀원</dt><dd className="font-semibold text-slate-700">{delTeam.members.length}명</dd>
                <dt className="text-slate-400">콘티</dt><dd className="font-semibold text-slate-700">{delTeam.setlists ?? 0}개</dd>
                <dt className="text-slate-400">악보</dt><dd className="font-semibold text-slate-700">{delTeam.sheets ?? 0}개</dd>
                <dt className="text-slate-400">초대 코드</dt><dd className="font-mono font-semibold text-slate-700">{delTeam.code || "—"}</dd>
              </dl>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-red-600">
              팀의 콘티 · 악보 · 공지 · 게시판이 모두 지워지고, 팀원들은 이 팀에서 빠져요. 초대 코드도 더 이상 쓸 수 없어요. <b>되돌릴 수 없어요.</b>
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDelTeam(null)} disabled={delBusy} className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-bold text-slate-600">취소</button>
              <button type="button" onClick={() => void deleteTeam()} disabled={delBusy} className="h-9 rounded-lg bg-red-600 px-3 text-sm font-bold text-white disabled:opacity-50">{delBusy ? "삭제하는 중…" : "삭제하기"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminWorshipMembers;
