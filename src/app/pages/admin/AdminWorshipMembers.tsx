import { Fragment, useEffect, useMemo, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { Music, Search, Users, Crown, Smartphone, Pencil, KeyRound, Copy, X, ChevronDown, Trash2, LayoutGrid, List } from "lucide-react";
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
// 카드 보기 팀 색(2026-12-21): 팀마다 늘 같은 색
const TEAM_COLORS = ["bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-sky-500"];
type Member = { uid: string; name: string; part: string; leader: boolean; joinedAt: string };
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
let memo: { rows: Row[]; teams: Team[]; total: number | null } | null = null;

export const AdminWorshipMembers = () => {
  const [rows, setRows] = useState<Row[]>(() => memo?.rows || []);
  const [teams, setTeams] = useState<Team[]>(() => memo?.teams || []);
  const [total, setTotal] = useState<number | null>(() => memo?.total ?? null);
  const [loading, setLoading] = useState(() => !memo);
  const [refreshing, setRefreshing] = useState(false); // 기억한 목록을 보여 주면서 뒤에서 받는 중
  useEffect(() => { if (!loading) memo = { rows, teams, total }; }, [rows, teams, total, loading]);
  const [error, setError] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [view, setView] = useState<View>("people");
  // 팀별 표(2026-12-21): 정렬 · 활동 중만 · 펼친 팀
  const [teamSort, setTeamSort] = useState<"recent" | "created" | "members" | "setlists">("recent");
  const [activeOnly, setActiveOnly] = useState(false);
  const [openTeams, setOpenTeams] = useState<Set<string>>(new Set());
  // 팀별 보기 모양(2026-12-21): 표 / 카드 — 고른 것을 이 브라우저에 기억
  const [teamLayout, setTeamLayoutState] = useState<"table" | "card">(() => (localStorage.getItem("super_worship_team_layout") === "card" ? "card" : "table"));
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

  const load = async () => {
    const quiet = !!memo; // 기억한 목록이 있으면 화면은 그대로 두고 뒤에서만 받음
    if (quiet) setRefreshing(true); else setLoading(true);
    setError(false);
    try {
      const fn = httpsCallable(getFunctions(auth.app, "asia-northeast3"), "worshipMembers", { timeout: 120000 });
      const res = (await fn({})).data as { total: number; rows: Row[]; teams?: Team[] };
      setRows((res.rows || []).map((r) => ({ ...r, methods: r.methods || [], teams: r.teams || [] })));
      setTeams(res.teams || []);
      setTotal(res.total);
    } catch (e) {
      console.error(e);
      if (!quiet) setError(true);
      toast.error(quiet ? "최신 목록을 받지 못했어요. 지금 보이는 건 조금 전 목록이에요." : "콘티온 가입자를 불러오지 못했어요.");
    } finally { setLoading(false); setRefreshing(false); }
  };
  useEffect(() => { void load(); }, []);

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
          <div className="flex rounded-xl bg-slate-200/70 p-1">
            {([["people", "가입자별", Users], ["teams", "팀별", Crown]] as const).map(([v, label, Icon]) => (
              <button key={v} type="button" onClick={() => setView(v)}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-bold transition-colors ${view === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
                <Icon className="h-4 w-4" /> {label} <span className={view === v ? "text-blue-600" : "text-slate-400"}>{v === "people" ? people.length : teams.length}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="이메일 · 이름 · 교회 · 목사님 · 팀 검색"
              className="h-9 w-72 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
          </div>
          <button type="button" onClick={() => void load()} disabled={loading || refreshing}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">{refreshing ? "최신으로 바꾸는 중…" : "새로고침"}</button>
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
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button key={t.key} type="button" onClick={() => setTab(t.key)}
                className={`h-8 rounded-full px-3 text-xs font-bold transition-colors ${tab === t.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
                {t.label} <span className={tab === t.key ? "text-white/70" : "text-slate-400"}>{groups[t.key].length}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-gray-200 bg-white py-14 text-center text-slate-400">불러오는 중…</div>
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
                                <span className="ml-1 rounded bg-blue-50 px-1 py-0.5 text-[10.5px] font-bold tabular-nums text-blue-700" title="팀 포인트(팀원이 같이 써요)">팀 {pt(team?.points ?? t.points)}</span>
                              </div>
                            );
                          })}
                        </div>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className={`px-3 py-2 text-right text-[12px] font-bold tabular-nums ${typeof r.points === "number" ? "text-slate-800" : "text-slate-300"}`} title={typeof r.points === "number" ? "" : "아직 포인트를 받지 않았어요(앱에서 처음 쓸 때 들어가요)"}>{pt(r.points)}</td>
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
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {([["recent", "최근 활동순"], ["created", "최근 만든 순"], ["members", "팀원 많은 순"], ["setlists", "콘티 많은 순"]] as const).map(([v, label]) => (
                <button key={v} type="button" onClick={() => setTeamSort(v)}
                  className={`h-8 rounded-full px-3 text-xs font-bold ${teamSort === v ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{label}</button>
              ))}
              <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-600">
                <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} className="h-3.5 w-3.5 accent-slate-900" />
                최근 30일 콘티 있는 팀만
              </label>
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-slate-500">
              <span>{sortedTeams.length}팀</span>
              {/* 표 / 카드 전환(2026-12-21) */}
              <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
                {([["table", "표", List], ["card", "카드", LayoutGrid]] as const).map(([v, label, Icon]) => (
                  <button key={v} type="button" onClick={() => setTeamLayout(v)} title={`${label}로 보기`}
                    className={`flex h-6 items-center gap-1 rounded px-2 font-bold ${teamLayout === v ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-800"}`}>
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setOpenTeams(openTeams.size ? new Set() : new Set(sortedTeams.map((t) => t.id)))}
                className="h-7 rounded-md border border-slate-200 bg-white px-2 font-bold text-slate-600 hover:bg-slate-50">{openTeams.size ? "모두 접기" : "모두 펼치기"}</button>
            </div>
          </div>
          {teamLayout === "card" ? (
            /* 카드 보기(2026-12-21): 표와 같은 내용 · 같은 버튼(이름/교회 고치기, 삭제, 팀원 펼치기) */
            sortedTeams.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white py-14 text-center text-sm text-slate-400">{k ? "검색 결과가 없어요." : activeOnly ? "최근 30일에 콘티를 쓴 팀이 없어요." : "아직 팀이 없어요."}</div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
                {sortedTeams.map((t) => {
                  const leader = nameOf(t.leaderUid);
                  const open = openTeams.has(t.id);
                  const active = !!t.lastSetlist && Date.parse(t.lastSetlist) >= Date.now() - 30 * 864e5;
                  const toggle = () => setOpenTeams((prev) => { const n = new Set(prev); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; });
                  const editBox = (field: "name" | "church") => (
                    <div className="flex items-center gap-1.5">
                      <input autoFocus value={editing!.name} maxLength={30} disabled={saving}
                        onChange={(e) => setEditing({ id: t.id, name: e.target.value, field })}
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void saveTeamName(); if (e.key === "Escape") setEditing(null); }}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-blue-300 px-2 text-[13px] font-bold outline-none focus:border-blue-500" />
                      <button type="button" onClick={() => void saveTeamName()} disabled={saving}
                        className="h-8 shrink-0 rounded-lg bg-blue-600 px-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? "저장 중…" : "저장"}</button>
                      <button type="button" onClick={() => setEditing(null)} disabled={saving}
                        className="h-8 shrink-0 rounded-lg border border-slate-200 px-2 text-xs font-bold text-slate-500">취소</button>
                    </div>
                  );
                  return (
                    <div key={t.id} className="flex flex-col rounded-2xl bg-white p-4 shadow-[0_1px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/70 transition hover:ring-slate-300">
                      {/* 머리: 팀 첫 글자 · 팀 이름 · 교회 · 삭제 (작고 깔끔한 카드 2026-12-21) */}
                      <div className="flex items-center gap-2.5">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[16px] font-black text-white ${TEAM_COLORS[[...t.id].reduce((a, c) => a + c.charCodeAt(0), 0) % TEAM_COLORS.length]}`}>{(t.name || "?").slice(0, 1)}</div>
                        <div className="min-w-0 flex-1">
                          {editing?.id === t.id && (editing.field || "name") === "name" ? editBox("name") : (
                            <p className="flex min-w-0 items-center gap-1 text-[15px] font-extrabold tracking-tight text-slate-900">
                              {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" title="최근 30일 콘티 있음" />}
                              <span className="truncate">{t.name}</span>
                              <button type="button" onClick={() => setEditing({ id: t.id, name: t.name, field: "name" })} title="팀 이름 바꾸기"
                                className="shrink-0 rounded p-0.5 text-slate-300 hover:text-slate-700"><Pencil className="h-3 w-3" /></button>
                            </p>
                          )}
                          {editing?.id === t.id && editing.field === "church" ? <div className="mt-1">{editBox("church")}</div> : (
                            <p className="flex min-w-0 items-center gap-1 text-[12.5px] text-slate-500">
                              <span className="truncate">{t.church || "교회 이름 없음"}{leader?.pastor ? ` · ${leader.pastor} 목사` : ""}</span>
                              <button type="button" onClick={() => setEditing({ id: t.id, name: t.church, field: "church" })} title="교회 이름 바꾸기"
                                className="shrink-0 rounded p-0.5 text-slate-300 hover:text-slate-700"><Pencil className="h-2.5 w-2.5" /></button>
                            </p>
                          )}
                        </div>
                        <button type="button" onClick={() => setDelTeam(t)} title="팀 삭제"
                          className="shrink-0 self-start rounded-lg p-1 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                      {/* 숫자 */}
                      <div className="mt-3 grid grid-cols-4 divide-x divide-slate-200/80 rounded-xl bg-slate-50 py-2 text-center">
                        {([["팀원", t.members.length], ["콘티", t.setlists ?? "—"], ["악보", t.sheets ?? "—"], ["포인트", pt(t.points)]] as const).map(([label, n]) => (
                          <div key={label}>
                            <p className="text-[16px] font-extrabold leading-tight tabular-nums text-slate-900">{n}</p>
                            <p className="text-[11px] font-semibold text-slate-400">{label}</p>
                          </div>
                        ))}
                      </div>
                      {/* 팀장 · 마지막 콘티 · 초대 코드 */}
                      <div className="mt-3 space-y-1 text-[12px]">
                        <p className="flex justify-between gap-2"><span className="shrink-0 text-slate-400">팀장</span><span className="truncate font-bold text-slate-700" title={leader?.email || ""}>{t.leaderName || leader?.name || "—"}</span></p>
                        <p className="flex justify-between gap-2"><span className="text-slate-400">마지막 콘티</span><span className={`font-bold tabular-nums ${active ? "text-emerald-600" : "text-slate-400"}`}>{t.lastSetlist ? fmt(t.lastSetlist, false) : "없음"}</span></p>
                        <p className="flex justify-between gap-2"><span className="text-slate-400">초대 코드</span><span className="font-mono font-bold tracking-wider text-slate-600">{t.code || "—"}</span></p>
                      </div>
                      {/* 팀원 펼치기 */}
                      <button type="button" onClick={toggle}
                        className="mt-3 flex h-8 items-center justify-center gap-1 rounded-lg bg-slate-100 text-[12px] font-bold text-slate-600 hover:bg-slate-200">
                        팀원 {t.members.length}명 {open ? "접기" : "보기"} <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                      </button>
                      {open && (
                        <div className="mt-2 space-y-0.5">
                          {t.members.map((m) => {
                            const p = nameOf(m.uid);
                            return (
                              <div key={m.uid} className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12px] hover:bg-slate-50">
                                <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ${m.leader ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700"}`}>{m.uid === t.leaderUid ? "팀장" : m.leader ? "인도자" : "팀원"}</span>
                                <span className="truncate font-semibold text-slate-800" title={p?.email || ""}>{m.name || p?.name || "(이름 없음)"}</span>
                                {m.part && <span className="shrink-0 text-slate-400">{m.part}</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}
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
                        <td className="px-3 py-2 text-right tabular-nums">{t.sheets ?? "—"}</td>
                        <td className={`px-3 py-2 text-right font-bold tabular-nums ${typeof t.points === "number" ? "text-blue-700" : "text-slate-300"}`}>{pt(t.points)}</td>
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
