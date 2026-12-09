import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { Instagram, Search, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { db } from "../../../firebase";

// /super > 인스타 이미지(2026-12-05)
// 교회들이 /admin/insta(인스타 이미지 만들기)에서 무엇을 했는지 봄
//  - 기록: [내려받기]·[저장하기]·[온라인 주보에 적용하기]를 누를 때마다 남는 instaEvents(최근 300건). 운영자 메일과 같은 기록
//  - 저장본: 교회마다 users/{uid}/instaSaves 에 저장해 둔 이미지(작은 그림 · 이름 · 날짜)
// 다른 화면과 코드를 나눠 쓰지 않음(이 파일 하나로 끝)

type Ev = {
  id: string; action: string; ownerUid: string; church: string; layoutLabel: string; pages: number;
  sizes: string[]; name: string; overwrite: boolean; bulletinDate: string; thumb: string; byOperator: boolean; at: number;
};
type SaveRow = { id: string; ownerUid: string; name: string; layoutLabel: string; thumb: string; at: number };

const ACTION: Record<string, { label: string; cls: string }> = {
  download: { label: "내려받기", cls: "bg-blue-50 text-blue-700" },
  save: { label: "저장하기", cls: "bg-emerald-50 text-emerald-700" },
  apply: { label: "주보에 적용", cls: "bg-violet-50 text-violet-700" },
};
const SIZE_LABEL: Record<string, string> = { feed: "피드 4:5", square: "1:1", story: "스토리" };
const LAYOUT_LABEL: Record<string, string> = { welcome: "Welcome", setlist: "찬양 콘티", worship: "예배 안내", verse: "말씀 카드", news: "교회 소식", event: "행사 안내", prayer: "기도 제목" };
const when = (ms: number) => {
  if (!ms) return "—";
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export const AdminInstaEvents = () => {
  const [tab, setTab] = useState<"events" | "saves">("events");
  const [names, setNames] = useState<Record<string, string>>({}); // uid → 교회 이름
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [saves, setSaves] = useState<SaveRow[] | null>(null);
  const [keyword, setKeyword] = useState("");
  const [actionFilter, setActionFilter] = useState<"" | "download" | "save" | "apply">("");
  const [big, setBig] = useState<string>(""); // 크게 보기

  const loadNames = async () => {
    const snap = await getDocs(collection(db, "users"));
    const m: Record<string, string> = {};
    snap.docs.forEach((d) => {
      const x = d.data();
      m[d.id] = [x.churchName, x.department].filter(Boolean).join(" ") || "";
    });
    setNames(m);
    return snap.docs.map((d) => d.id);
  };
  const loadEvents = async () => {
    setEvents(null);
    try {
      const snap = await getDocs(query(collection(db, "instaEvents"), orderBy("createdAt", "desc"), limit(300)));
      setEvents(snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id, action: String(x.action || ""), ownerUid: String(x.ownerUid || ""), church: String(x.church || ""),
          layoutLabel: String(x.layoutLabel || ""), pages: Number(x.pages || 1), sizes: Array.isArray(x.sizes) ? x.sizes : x.size ? [String(x.size)] : [],
          name: String(x.name || ""), overwrite: !!x.overwrite, bulletinDate: String(x.bulletinDate || ""), thumb: String(x.thumb || ""),
          byOperator: !!x.byOperator, at: x.createdAt?.toMillis?.() || 0,
        };
      }));
    } catch (e) {
      console.error(e);
      setEvents([]);
      toast.error("기록을 불러오지 못했어요.");
    }
  };
  const loadSaves = async (uids: string[]) => {
    setSaves(null);
    try {
      const per = await Promise.all(uids.map(async (uid) => {
        try {
          const snap = await getDocs(query(collection(db, "users", uid, "instaSaves"), orderBy("updatedAt", "desc"), limit(50)));
          return snap.docs.map((d) => {
            const x = d.data();
            return { id: d.id, ownerUid: uid, name: String(x.name || ""), layoutLabel: LAYOUT_LABEL[String(x.layout)] || String(x.layout || ""), thumb: String(x.thumb || ""), at: x.updatedAt?.toMillis?.() || 0 };
          });
        } catch { return []; }
      }));
      setSaves(per.flat().sort((a, b) => b.at - a.at));
    } catch (e) {
      console.error(e);
      setSaves([]);
      toast.error("저장본을 불러오지 못했어요.");
    }
  };
  const [uids, setUids] = useState<string[]>([]);
  const reload = async () => {
    try {
      const list = await loadNames();
      setUids(list);
      await loadEvents();
      if (tab === "saves") await loadSaves(list);
      else setSaves(null);
    } catch (e) {
      console.error(e);
      toast.error("불러오지 못했어요.");
    }
  };
  useEffect(() => { void reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab === "saves" && saves === null && uids.length) void loadSaves(uids); }, [tab, uids]); // eslint-disable-line react-hooks/exhaustive-deps

  const churchOf = (uid: string, fallback = "") => names[uid] || fallback || "(이름 없음)";
  const k = keyword.trim().toLowerCase();
  const shownEvents = useMemo(() => (events || []).filter((e) =>
    (!actionFilter || e.action === actionFilter) &&
    (!k || [churchOf(e.ownerUid, e.church), e.layoutLabel, e.name].some((v) => v.toLowerCase().includes(k)))), [events, actionFilter, k, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownSaves = useMemo(() => (saves || []).filter((s) =>
    !k || [churchOf(s.ownerUid), s.name, s.layoutLabel].some((v) => v.toLowerCase().includes(k))), [saves, k, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = (a: string) => (events || []).filter((e) => e.action === a).length;
  const churchCount = new Set((events || []).map((e) => e.ownerUid)).size;

  return (
    <div className="p-3 md:px-5 md:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Instagram className="h-5 w-5 text-pink-600" /> 인스타 이미지</h1>
          <p className="text-xs text-slate-500">
            최근 기록 {events?.length ?? "…"}건 · 교회 {events ? churchCount : "…"}곳 · 내려받기 {count("download")} · 저장 {count("save")} · 주보 적용 {count("apply")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="교회 · 이미지 · 저장 이름 검색"
              className="h-9 w-60 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400" />
          </div>
          <button type="button" onClick={() => void reload()} className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50">
            <RotateCcw className="h-3.5 w-3.5" /> 새로고침
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          {([["events", "기록"], ["saves", "저장본"]] as const).map(([t, l]) => (
            <button key={t} type="button" onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-bold ${tab === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>{l}</button>
          ))}
        </div>
        {tab === "events" && (
          <div className="inline-flex gap-1">
            {([["", "전체"], ["download", "내려받기"], ["save", "저장하기"], ["apply", "주보에 적용"]] as const).map(([a, l]) => (
              <button key={a || "all"} type="button" onClick={() => setActionFilter(a)}
                className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${actionFilter === a ? "bg-slate-800 text-white" : "bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{l}</button>
            ))}
          </div>
        )}
      </div>

      {tab === "events" ? (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-left text-[11px] font-bold text-gray-500">
              <tr><th className="px-3 py-2 w-24">시간</th><th className="px-3 py-2">교회</th><th className="px-3 py-2 w-28">버튼</th><th className="px-3 py-2">이미지</th><th className="px-3 py-2">내용</th><th className="px-3 py-2 w-16">그림</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events === null ? (
                <tr><td colSpan={6} className="py-14 text-center text-slate-400">불러오는 중…</td></tr>
              ) : shownEvents.length === 0 ? (
                <tr><td colSpan={6} className="py-14 text-center text-slate-400">{events.length ? "조건에 맞는 기록이 없어요." : "아직 기록이 없어요. 교회가 인스타 이미지 화면에서 버튼을 누르면 여기에 쌓여요."}</td></tr>
              ) : shownEvents.map((e) => (
                <tr key={e.id} className="align-middle">
                  <td className="px-3 py-2 tabular-nums text-slate-500">{when(e.at)}</td>
                  <td className="px-3 py-2 font-bold text-slate-800">
                    {churchOf(e.ownerUid, e.church)}
                    {e.byOperator && <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-600" title="운영자가 직접 누름(메일 안 보냄)">운영자</span>}
                  </td>
                  <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[11.5px] font-bold ${ACTION[e.action]?.cls || "bg-slate-100 text-slate-600"}`}>{ACTION[e.action]?.label || e.action}</span></td>
                  <td className="px-3 py-2 text-slate-700">{e.layoutLabel}{e.pages > 1 ? ` ${e.pages}장` : ""}<span className="ml-1.5 text-xs text-slate-400">{e.sizes.map((s) => SIZE_LABEL[s] || s).join(" · ")}</span></td>
                  <td className="px-3 py-2 text-slate-600">
                    {e.action === "save" ? <>{e.name}{e.overwrite && <span className="ml-1 text-xs text-slate-400">(덮어쓰기)</span>}</> : e.action === "apply" ? `${e.bulletinDate || "—"} 주보` : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-3 py-1.5">
                    {e.thumb ? <button type="button" onClick={() => setBig(e.thumb)}><img src={e.thumb} alt="" className="h-12 w-10 rounded object-cover ring-1 ring-slate-200 hover:ring-blue-400" /></button> : <span className="text-slate-300">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          {saves === null ? (
            <p className="py-14 text-center text-sm text-slate-400">교회마다 저장본을 불러오는 중…</p>
          ) : shownSaves.length === 0 ? (
            <p className="py-14 text-center text-sm text-slate-400">{saves.length ? "검색 결과가 없어요." : "아직 저장한 교회가 없어요."}</p>
          ) : (
            <>
              <p className="mb-2 text-xs text-slate-500">저장본 {shownSaves.length}개 · 교회 {new Set(shownSaves.map((s) => s.ownerUid)).size}곳 · 최근 저장한 것부터</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
                {shownSaves.map((s) => (
                  <button key={`${s.ownerUid}/${s.id}`} type="button" onClick={() => s.thumb && setBig(s.thumb)} className="rounded-lg p-1.5 text-left hover:bg-slate-50">
                    {s.thumb ? <img src={s.thumb} alt="" className="aspect-[4/5] w-full rounded-md object-cover ring-1 ring-slate-200" /> : <span className="block aspect-[4/5] w-full rounded-md bg-slate-100" />}
                    <span className="mt-1 block truncate text-[12px] font-bold text-slate-800">{churchOf(s.ownerUid)}</span>
                    <span className="block truncate text-[11px] text-slate-500">{s.name}</span>
                    <span className="block truncate text-[10.5px] text-slate-400">{s.layoutLabel} · {when(s.at)}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {big && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" onClick={() => setBig("")}>
          <img src={big} alt="" className="max-h-[80vh] w-auto rounded-xl bg-white shadow-2xl" style={{ minWidth: 320, imageRendering: "auto" }} />
        </div>
      )}
    </div>
  );
};
