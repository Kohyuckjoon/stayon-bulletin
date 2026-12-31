import { useEffect, useMemo, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { ListMusic, Search, X, FileMusic, Users, User, Youtube, PenLine, StickyNote, ChevronRight, Music } from "lucide-react";
import { auth } from "../../../firebase";

// /super > 콘티 현황(2026-12-25)
// 서버 기능 worshipSetlists(운영자만, 읽기만)가 팀 · 개인 콘티 전체와 곡 · 연결된 악보를 돌려줌
// 콘티 문서에는 만든 사람이 저장되지 않음(앱 · 웹 같음) → "개인 콘티" = 팀 없이 혼자 쓰는 공간의 콘티
type SheetInfo = { id: string; title: string; by: string; origKey: string; key: string; pages: number; thumb: string };
type Song = { title: string; origKey: string; key: string; note: string; isNew: boolean; form: string[]; sheet: SheetInfo | null; link: "id" | "title" | "missing" | "" };
type Setlist = {
  id: string; space: "team" | "user"; spaceId: string; spaceName: string; church: string; email?: string;
  title: string; when: string; updatedAt: string; songs: Song[]; who: Record<string, string>; playlist: string;
  strokes: number | null; notes: number | null;
};
type TeamInfo = { id: string; name: string; church: string; sheets: number; leaderName: string };
type UserInfo = { uid: string; name: string; email: string; church: string; sheets: number };
type Data = { setlists: Setlist[]; teams: TeamInfo[]; users: UserInfo[]; at: string };
type Tab = "list" | "teams" | "users" | "songs";

const p2 = (n: number) => String(n).padStart(2, "0");
const DAY = ["일", "월", "화", "수", "목", "금", "토"];
const fmtWhen = (s: string) => {
  const d = s ? new Date(s) : null;
  if (!d || isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} (${DAY[d.getDay()]}) ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
const fmtDay = (s: string) => {
  const d = s ? new Date(s) : null;
  if (!d || isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`;
};
const ko = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const today0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime();
const t = (s: string) => (s ? new Date(s).getTime() || 0 : 0);
const MONTH = 30 * 86400e3;
// 키 표시: 앱처럼 b → ♭, # → ♯
const showKey = (k: string) => k.replace(/b/g, "♭").replace(/#/g, "♯");

// 고르는 버튼(콘티온 가입자 화면과 같은 토스식)
function Segmented<T extends string>({ options, value, onChange }: { options: ReadonlyArray<{ value: T; label: string; count?: number }>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-[#F2F4F6] p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={on}
            className={`flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3.5 text-[13px] font-bold transition-colors ${on ? "bg-[#191F28] text-white shadow-sm" : "text-[#6B7684] hover:text-[#191F28]"}`}>
            {o.label}
            {typeof o.count === "number" && <span className={`tabular-nums ${on ? "text-white/60" : "text-[#B0B8C1]"}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

let memo: Data | null = null; // 메뉴를 옮겨 다녀도 다시 받는 동안 빈 화면이 안 보이게

export const AdminWorshipSetlists = () => {
  const [data, setData] = useState<Data | null>(memo);
  const [loading, setLoading] = useState(!memo);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<Tab>("list");
  const [q, setQ] = useState("");
  const [space, setSpace] = useState<"all" | "team" | "user">("all");
  const [when, setWhen] = useState<"all" | "past" | "next">("all");
  const [kind, setKind] = useState(""); // 예배 이름으로 거르기
  const [owner, setOwner] = useState<{ space: "team" | "user"; id: string; name: string } | null>(null);
  const [open, setOpen] = useState<Setlist | null>(null);

  const load = async () => {
    setError(false);
    if (!memo) setLoading(true);
    try {
      const fn = httpsCallable<unknown, Data>(getFunctions(auth.app, "asia-northeast3"), "worshipSetlists");
      const r = await fn({});
      memo = r.data;
      setData(r.data);
    } catch (e) {
      console.error("[콘티 현황] 불러오기 실패", e);
      setError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const all = data?.setlists || [];
  const now0 = today0();

  // 요약 숫자
  const stats = useMemo(() => {
    const team = all.filter((s) => s.space === "team");
    const songs = all.flatMap((s) => s.songs);
    const linked = songs.filter((g) => g.sheet).length;
    const keyChanged = songs.filter((g) => g.origKey && g.key && g.origKey !== g.key).length;
    const inked = team.filter((s) => (s.strokes || 0) + (s.notes || 0) > 0).length;
    const recent = all.filter((s) => t(s.updatedAt) >= Date.now() - MONTH).length;
    const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
    return [
      { label: "전체 콘티", value: all.length.toLocaleString(), sub: `곡 ${songs.length.toLocaleString()}개` },
      { label: "팀 콘티", value: team.length.toLocaleString(), sub: `${new Set(team.map((s) => s.spaceId)).size}팀에서 만듦` },
      { label: "개인 콘티", value: (all.length - team.length).toLocaleString(), sub: `${new Set(all.filter((s) => s.space === "user").map((s) => s.spaceId)).size}명이 혼자 씀` },
      { label: "최근 30일", value: recent.toLocaleString(), sub: "만들거나 고친 콘티" },
      { label: "다가오는 예배", value: all.filter((s) => t(s.when) >= now0).length.toLocaleString(), sub: "오늘 이후 콘티" },
      { label: "콘티당 곡", value: all.length ? (songs.length / all.length).toFixed(1) : "—", sub: "평균 곡 수" },
      { label: "악보 연결", value: pct(linked, songs.length), sub: `키 바꾼 곡 ${pct(keyChanged, songs.length)}` },
      { label: "필기 · 메모", value: inked.toLocaleString(), sub: "필기나 메모 남긴 팀 콘티" },
    ];
  }, [all, now0]);

  // 예배 이름별(주일예배 · 수요예배 …)
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    all.forEach((s) => m.set(s.title, (m.get(s.title) || 0) + 1));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [all]);

  const list = useMemo(() => {
    const k = ko(q);
    return all.filter((s) => {
      if (space !== "all" && s.space !== space) return false;
      if (owner && (s.space !== owner.space || s.spaceId !== owner.id)) return false;
      if (kind && s.title !== kind) return false;
      if (when === "past" && t(s.when) >= now0) return false;
      if (when === "next" && t(s.when) < now0) return false;
      if (!k) return true;
      return ko([s.title, s.spaceName, s.church, s.email || "", ...s.songs.map((g) => g.title)].join(" ")).includes(k);
    }).sort((a, b) => t(b.when) - t(a.when));
  }, [all, q, space, owner, kind, when, now0]);

  // 팀별 · 개인별 묶기
  const group = (kindOf: "team" | "user") => {
    const m = new Map<string, Setlist[]>();
    all.filter((s) => s.space === kindOf).forEach((s) => m.set(s.spaceId, [...(m.get(s.spaceId) || []), s]));
    return m;
  };
  const teamRows = useMemo(() => {
    const m = group("team");
    const k = ko(q);
    return (data?.teams || []).map((tm) => {
      const sl = m.get(tm.id) || [];
      const songs = sl.reduce((n, s) => n + s.songs.length, 0);
      return {
        ...tm, count: sl.length, recent: sl.filter((s) => t(s.updatedAt) >= Date.now() - MONTH).length,
        next: sl.filter((s) => t(s.when) >= now0).length, songs, avg: sl.length ? songs / sl.length : 0,
        last: sl.reduce((x, s) => (t(s.when) > t(x) ? s.when : x), ""),
        linked: sl.reduce((n, s) => n + s.songs.filter((g) => g.sheet).length, 0),
        inked: sl.filter((s) => (s.strokes || 0) + (s.notes || 0) > 0).length,
      };
    }).filter((r) => !k || ko(`${r.name} ${r.church} ${r.leaderName}`).includes(k)).sort((a, b) => b.count - a.count || t(b.last) - t(a.last));
  }, [data, all, q, now0]); // eslint-disable-line react-hooks/exhaustive-deps
  const userRows = useMemo(() => {
    const m = group("user");
    const k = ko(q);
    return (data?.users || []).map((u) => {
      const sl = m.get(u.uid) || [];
      const songs = sl.reduce((n, s) => n + s.songs.length, 0);
      return {
        ...u, count: sl.length, recent: sl.filter((s) => t(s.updatedAt) >= Date.now() - MONTH).length,
        next: sl.filter((s) => t(s.when) >= now0).length, songs, avg: sl.length ? songs / sl.length : 0,
        last: sl.reduce((x, s) => (t(s.when) > t(x) ? s.when : x), ""),
        linked: sl.reduce((n, s) => n + s.songs.filter((g) => g.sheet).length, 0),
      };
    }).filter((r) => r.count > 0 && (!k || ko(`${r.name} ${r.email} ${r.church}`).includes(k))).sort((a, b) => b.count - a.count || t(b.last) - t(a.last));
  }, [data, all, q, now0]); // eslint-disable-line react-hooks/exhaustive-deps

  // 많이 쓴 곡: 제목(띄어쓰기 무시)으로 묶음
  const songRows = useMemo(() => {
    const m = new Map<string, { title: string; n: number; spaces: Set<string>; keys: Map<string, number>; last: string; withSheet: number; isNew: number }>();
    all.forEach((s) => s.songs.forEach((g) => {
      const k = ko(g.title);
      if (!k) return;
      const r = m.get(k) || { title: g.title, n: 0, spaces: new Set<string>(), keys: new Map<string, number>(), last: "", withSheet: 0, isNew: 0 };
      r.n++;
      r.spaces.add(`${s.space}:${s.spaceId}`);
      if (g.key) r.keys.set(g.key, (r.keys.get(g.key) || 0) + 1);
      if (t(s.when) > t(r.last)) r.last = s.when;
      if (g.sheet) r.withSheet++;
      if (g.isNew) r.isNew++;
      m.set(k, r);
    }));
    const k = ko(q);
    return Array.from(m.values()).filter((r) => !k || ko(r.title).includes(k)).sort((a, b) => b.n - a.n || t(b.last) - t(a.last)).map((r) => ({
      ...r, places: r.spaces.size,
      topKey: Array.from(r.keys.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "",
    }));
  }, [all, q]);

  const showList = (o: { space: "team" | "user"; id: string; name: string }) => {
    setOwner(o); setSpace("all"); setKind(""); setWhen("all"); setQ(""); setTab("list");
  };

  return (
    <div className="p-3 md:px-5 md:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><ListMusic className="h-5 w-5 text-blue-500" /> 콘티 현황</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="예배 이름 · 팀 · 사람 · 곡 제목 검색"
              className="h-9 w-72 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
          </div>
          <button type="button" onClick={() => void load()} disabled={loading}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">새로고침</button>
          {data?.at && <span className="text-[11px] font-semibold text-slate-400">{fmtWhen(data.at).slice(5)} 기준</span>}
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          콘티를 불러오지 못했어요. 새로고침을 눌러 다시 해 보세요.
        </div>
      )}

      {/* 요약 숫자 */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <p className="text-[11px] font-bold text-slate-500">{s.label}</p>
            <p className="mt-0.5 text-xl font-black tabular-nums text-slate-900">{loading ? "…" : s.value}</p>
            <p className="truncate text-[10.5px] text-slate-400">{loading ? "" : s.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented value={tab} onChange={(v) => { setTab(v); if (v !== "list") setOwner(null); }}
          options={[
            { value: "list", label: "콘티 목록", count: all.length },
            { value: "teams", label: "팀별", count: teamRows.length },
            { value: "users", label: "개인별", count: userRows.length },
            { value: "songs", label: "많이 쓴 곡", count: songRows.length },
          ]} />
        <p className="text-[11.5px] text-slate-400">팀 콘티는 앱이 만든 사람을 저장하지 않아서 팀 단위로만 셉니다</p>
      </div>

      {loading && !data && <div className="rounded-2xl border border-slate-200 bg-white py-20 text-center text-sm font-semibold text-slate-400">불러오는 중…</div>}

      {/* ── 콘티 목록 ── */}
      {data && tab === "list" && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Segmented value={space} onChange={setSpace} options={[{ value: "all", label: "전체" }, { value: "team", label: "팀 콘티" }, { value: "user", label: "개인 콘티" }]} />
            <Segmented value={when} onChange={setWhen} options={[{ value: "all", label: "모든 날짜" }, { value: "next", label: "다가오는 예배" }, { value: "past", label: "지난 예배" }]} />
            {owner && (
              <button type="button" onClick={() => setOwner(null)} className="flex h-9 items-center gap-1.5 rounded-full bg-blue-50 px-3 text-[13px] font-bold text-blue-700">
                {owner.space === "team" ? <Users className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}{owner.name}만 보는 중 <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {/* 예배 이름별 개수 — 누르면 그 예배만 */}
          {kinds.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {kinds.slice(0, 14).map(([name, n]) => {
                const on = kind === name;
                return (
                  <button key={name} type="button" onClick={() => setKind(on ? "" : name)}
                    className={`h-8 rounded-full border px-3 text-[12.5px] font-bold ${on ? "border-[#191F28] bg-[#191F28] text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                    {name} <span className={on ? "text-white/60" : "text-slate-400"}>{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11.5px] font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">예배 날짜</th>
                  <th className="px-3 py-2.5">예배 이름</th>
                  <th className="px-3 py-2.5">어디</th>
                  <th className="px-3 py-2.5">곡</th>
                  <th className="px-3 py-2.5 text-center">악보 연결</th>
                  <th className="px-3 py-2.5 text-center">필기 · 메모</th>
                  <th className="px-3 py-2.5">마지막 수정</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && <tr><td colSpan={8} className="py-14 text-center text-sm text-slate-400">맞는 콘티가 없어요</td></tr>}
                {list.map((s) => {
                  const next = t(s.when) >= now0;
                  const linked = s.songs.filter((g) => g.sheet).length;
                  return (
                    <tr key={`${s.space}/${s.spaceId}/${s.id}`} onClick={() => setOpen(s)} className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/40">
                      <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums text-slate-800">
                        {fmtWhen(s.when)}{next && <span className="ml-1.5 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10.5px] font-bold text-blue-600">예정</span>}
                      </td>
                      <td className="px-3 py-3 font-bold text-slate-900">{s.title}</td>
                      <td className="px-3 py-3">
                        <span className={`mr-1.5 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${s.space === "team" ? "bg-violet-50 text-violet-600" : "bg-amber-50 text-amber-700"}`}>{s.space === "team" ? "팀" : "개인"}</span>
                        <span className="font-semibold text-slate-800">{s.spaceName}</span>
                        {s.church && <span className="ml-1 text-[12px] text-slate-400">{s.church}</span>}
                      </td>
                      <td className="max-w-[340px] px-3 py-3">
                        <span className="mr-1.5 font-bold tabular-nums text-slate-900">{s.songs.length}곡</span>
                        <span className="text-[12px] text-slate-500">{s.songs.map((g) => g.title).filter(Boolean).join(" · ").slice(0, 60) || "곡 없음"}</span>
                      </td>
                      <td className="px-3 py-3 text-center font-semibold tabular-nums text-slate-600">{s.songs.length ? `${linked}/${s.songs.length}` : "—"}</td>
                      <td className="px-3 py-3 text-center tabular-nums text-slate-600">{s.space === "team" ? `${s.strokes || 0} · ${s.notes || 0}` : "—"}</td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-500">{fmtDay(s.updatedAt)}</td>
                      <td className="pr-3"><ChevronRight className="h-4 w-4 text-slate-300" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── 팀별 · 개인별 ── */}
      {data && (tab === "teams" || tab === "users") && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-slate-100 bg-slate-50/60 text-[11.5px] font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">{tab === "teams" ? "팀" : "사람"}</th>
                <th className="px-3 py-2.5">{tab === "teams" ? "교회 · 팀장" : "교회 · 이메일"}</th>
                <th className="px-3 py-2.5 text-right">콘티</th>
                <th className="px-3 py-2.5 text-right">최근 30일</th>
                <th className="px-3 py-2.5 text-right">다가오는</th>
                <th className="px-3 py-2.5 text-right">곡 (평균)</th>
                <th className="px-3 py-2.5 text-right">악보 연결</th>
                <th className="px-3 py-2.5 text-right">악보</th>
                {tab === "teams" && <th className="px-3 py-2.5 text-right">필기·메모 콘티</th>}
                <th className="px-3 py-2.5">마지막 예배</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {(tab === "teams" ? teamRows : userRows).length === 0 && <tr><td colSpan={11} className="py-14 text-center text-sm text-slate-400">아직 없어요</td></tr>}
              {(tab === "teams" ? teamRows : userRows).map((r) => {
                const id = "id" in r ? r.id : r.uid;
                const sub = "leaderName" in r ? [r.church, r.leaderName && `팀장 ${r.leaderName}`].filter(Boolean).join(" · ") : [r.church, r.email].filter(Boolean).join(" · ");
                return (
                  <tr key={id} onClick={() => r.count && showList({ space: tab === "teams" ? "team" : "user", id, name: r.name })}
                    className={`border-b border-slate-100 last:border-0 ${r.count ? "cursor-pointer hover:bg-blue-50/40" : "opacity-60"}`}>
                    <td className="px-4 py-3 font-bold text-slate-900">{r.name}</td>
                    <td className="max-w-[260px] truncate px-3 py-3 text-[12px] text-slate-500">{sub || "—"}</td>
                    <td className="px-3 py-3 text-right font-black tabular-nums text-slate-900">{r.count}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.recent}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.next}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.songs} <span className="text-slate-400">({r.count ? r.avg.toFixed(1) : "—"})</span></td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.songs ? `${Math.round((r.linked / r.songs) * 100)}%` : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.sheets}</td>
                    {"inked" in r && <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.inked}</td>}
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-500">{r.last ? fmtDay(r.last) : "—"}</td>
                    <td className="pr-3">{r.count > 0 && <ChevronRight className="h-4 w-4 text-slate-300" />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── 많이 쓴 곡 ── */}
      {data && tab === "songs" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-slate-100 bg-slate-50/60 text-[11.5px] font-bold text-slate-500">
              <tr>
                <th className="w-12 px-4 py-2.5">순위</th>
                <th className="px-3 py-2.5">곡 제목</th>
                <th className="px-3 py-2.5 text-right">콘티에 넣은 횟수</th>
                <th className="px-3 py-2.5 text-right">쓴 팀·사람</th>
                <th className="px-3 py-2.5 text-center">자주 쓴 키</th>
                <th className="px-3 py-2.5 text-right">악보 연결</th>
                <th className="px-3 py-2.5 text-right">새 곡 표시</th>
                <th className="px-3 py-2.5">마지막으로 쓴 날</th>
              </tr>
            </thead>
            <tbody>
              {songRows.length === 0 && <tr><td colSpan={8} className="py-14 text-center text-sm text-slate-400">아직 없어요</td></tr>}
              {songRows.slice(0, 200).map((r, i) => (
                <tr key={r.title + i} onClick={() => { setQ(r.title); setTab("list"); setOwner(null); }} className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/40">
                  <td className="px-4 py-3 font-black tabular-nums text-slate-400">{i + 1}</td>
                  <td className="px-3 py-3 font-bold text-slate-900">{r.title}</td>
                  <td className="px-3 py-3 text-right font-black tabular-nums text-slate-900">{r.n}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.places}</td>
                  <td className="px-3 py-3 text-center font-bold text-slate-700">{r.topKey ? showKey(r.topKey) : "—"}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600">{Math.round((r.withSheet / r.n) * 100)}%</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600">{r.isNew || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-500">{fmtDay(r.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── 콘티 자세히 ── */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setOpen(null)}>
          <div className="flex h-full w-full max-w-[560px] flex-col bg-[#F9FAFB] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-slate-500">
                  <span className={`mr-1.5 rounded-md px-1.5 py-0.5 text-[10.5px] ${open.space === "team" ? "bg-violet-50 text-violet-600" : "bg-amber-50 text-amber-700"}`}>{open.space === "team" ? "팀 콘티" : "개인 콘티"}</span>
                  {open.spaceName}{open.church ? ` · ${open.church}` : ""}
                </p>
                <h2 className="mt-1 text-[20px] font-extrabold text-slate-900">{open.title}</h2>
                <p className="mt-0.5 text-[14px] font-semibold tabular-nums text-slate-600">{fmtWhen(open.when)}</p>
              </div>
              <button type="button" onClick={() => setOpen(null)} aria-label="닫기" className="rounded-full p-2 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {/* 한눈에 */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-white px-3 py-2.5"><p className="text-[11px] font-bold text-slate-500">곡</p><p className="text-lg font-black tabular-nums">{open.songs.length}</p></div>
                <div className="rounded-xl bg-white px-3 py-2.5"><p className="flex items-center gap-1 text-[11px] font-bold text-slate-500"><PenLine className="h-3 w-3" />필기</p><p className="text-lg font-black tabular-nums">{open.strokes ?? "—"}</p></div>
                <div className="rounded-xl bg-white px-3 py-2.5"><p className="flex items-center gap-1 text-[11px] font-bold text-slate-500"><StickyNote className="h-3 w-3" />글자 메모</p><p className="text-lg font-black tabular-nums">{open.notes ?? "—"}</p></div>
              </div>
              <div className="rounded-xl bg-white px-4 py-3 text-[13px]">
                <div className="flex justify-between py-1"><span className="text-slate-500">마지막 수정</span><span className="font-semibold tabular-nums text-slate-800">{fmtWhen(open.updatedAt)}</span></div>
                <div className="flex justify-between gap-3 py-1"><span className="shrink-0 text-slate-500">유튜브 재생목록</span>
                  {open.playlist ? <a href={open.playlist} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1 truncate font-semibold text-blue-600 hover:underline"><Youtube className="h-4 w-4 shrink-0" />열기</a> : <span className="text-slate-400">없음</span>}
                </div>
                {Object.keys(open.who).length > 0 && (
                  <div className="mt-1 border-t border-slate-100 pt-2">
                    <p className="mb-1.5 text-slate-500">담당</p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(open.who).map(([part, name]) => (
                        <span key={part} className="rounded-lg bg-slate-100 px-2 py-1 text-[12.5px]"><span className="text-slate-500">{part}</span> <b className="text-slate-800">{name}</b></span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {/* 곡 목록 */}
              <p className="px-1 pt-1 text-[13px] font-extrabold text-slate-700">곡 순서</p>
              {open.songs.length === 0 && <div className="rounded-xl bg-white py-8 text-center text-sm text-slate-400">곡이 없어요</div>}
              {open.songs.map((g, i) => (
                <div key={i} className="rounded-xl bg-white p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#191F28] text-[12px] font-black text-white">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-slate-900">
                        {g.title || "제목 없음"}
                        {g.isNew && <span className="ml-1.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-bold text-rose-600">새 곡</span>}
                      </p>
                      <p className="mt-0.5 text-[13px] text-slate-600">
                        {g.origKey && g.key && g.origKey !== g.key ? <>원래 {showKey(g.origKey)}키 → <b className="text-blue-600">{showKey(g.key)}키</b></> : g.key ? `${showKey(g.key)}키` : "키 없음"}
                      </p>
                      {g.form.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {g.form.map((f, j) => <span key={j} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11.5px] font-semibold text-slate-600">{f}</span>)}
                        </div>
                      )}
                      {g.note && <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[12.5px] text-amber-900">{g.note}</p>}
                    </div>
                  </div>
                  {/* 연결된 악보 */}
                  <div className="mt-2.5 flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50 p-2">
                    {g.sheet ? (
                      <>
                        {g.sheet.thumb ? <a href={g.sheet.thumb} target="_blank" rel="noopener noreferrer"><img src={g.sheet.thumb} alt="" loading="lazy" className="h-12 w-9 shrink-0 rounded border border-slate-200 bg-white object-cover object-top" /></a>
                          : <span className="flex h-12 w-9 shrink-0 items-center justify-center rounded border border-slate-200 bg-white"><FileMusic className="h-4 w-4 text-slate-300" /></span>}
                        <div className="min-w-0 text-[12.5px]">
                          <p className="truncate font-bold text-slate-800">{g.sheet.title || "제목 없는 악보"}</p>
                          <p className="text-slate-500">{g.sheet.pages}장 · 악보 {showKey(g.sheet.origKey)}키{g.sheet.by ? ` · 올린 사람 ${g.sheet.by}` : ""}</p>
                          {g.link === "title" && <p className="text-[11.5px] text-slate-400">곡 제목이 같은 악보로 찾음</p>}
                        </div>
                      </>
                    ) : (
                      <p className="flex items-center gap-1.5 px-1 text-[12.5px] text-slate-400"><Music className="h-3.5 w-3.5" />{g.link === "missing" ? "연결했던 악보가 지워졌어요" : "연결된 악보 없음"}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminWorshipSetlists;
