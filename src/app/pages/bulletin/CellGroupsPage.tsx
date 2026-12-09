import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Search, UsersRound, X } from "lucide-react";
import { db } from "../../../firebase";
import { fetchPublishedBulletin } from "../../../utils/fetchPublishedBulletin";
import { BulletinMenu } from "./BulletinMenu";
import { useRevealed, revealLabel } from "../../components/CellGroupImages"; // 공개 시간(2026-12-06)

// 성도 화면 메뉴 > 반 · 셀 모임(2026-11-30). 주보 편집 "반·셀 모임" 탭에서 연결한 소그룹 편성표(cellGroupPlans/{cellPlanId})를
// 반마다 카드로 보여 줌(이름 전체 공개 — 교회 결정). 위 검색 칸에 이름을 치면 그 사람이 있는 반만 남음.
// 편성표는 /cell-group 에서 고치면 여기도 바로 바뀜(주보를 다시 발행할 필요 없음)

type Theme = { pageBg: string; headerBg: string; line: string; ink: string; muted: string; accent: string; cardBg: string };
const THEMES: Record<string, Theme> = {
  default: { pageBg: "#f1f5f9", headerBg: "rgba(241,245,249,0.92)", line: "#e2e8f0", ink: "#0f172a", muted: "#64748b", accent: "#2563eb", cardBg: "#ffffff" },
  "warm-ivory": { pageBg: "#FDFAF5", headerBg: "rgba(253,250,245,0.92)", line: "#EEE6D4", ink: "#1F241F", muted: "#8a8272", accent: "#2F5C52", cardBg: "#ffffff" },
  "warm-ivory-open": { pageBg: "#FDFAF5", headerBg: "rgba(253,250,245,0.92)", line: "#EEE6D4", ink: "#1F241F", muted: "#8a8272", accent: "#2F5C52", cardBg: "#ffffff" },
};

type Person = { name?: string; isNew?: boolean; groupId?: string | null; order?: number };
type Group = { name?: string; leader?: string; order?: number };
type Plan = { title?: string; people?: Record<string, Person>; groups?: Record<string, Group>; mobileImage?: string; screenImage?: string; mode?: string; revealAt?: number };

export function CellGroupsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bulletin, setBulletin] = useState<any>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [zoom, setZoom] = useState(false); // 세로 이미지 크게 보기

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const b = id ? await fetchPublishedBulletin(id) : null;
      let p: Plan | null = null;
      if (b?.cellPlanId) {
        const snap = await getDoc(doc(db, "cellGroupPlans", String(b.cellPlanId))).catch(() => null);
        if (snap?.exists()) p = snap.data() as Plan;
      }
      if (!cancelled) { setBulletin(b); setPlan(p); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const t = THEMES[bulletin?.bulletinTemplate as string] || THEMES.default;
  const revealed = useRevealed(plan?.revealAt); // 공개 시간 전이면 편성표 대신 "○시에 공개돼요"(2026-12-06)

  // 반 순서대로, 반 안에서는 편성표에서 놓은 순서대로(새가족 표시 유지). 반에 안 들어간 사람은 뺌
  // 이미지 방식이면 세로 이미지만, 이름 방식이면 세로 이미지(있으면) + 반 카드(2026-11-30, 12-01)
  // 성도 화면 보기 방식(2026-12-01): 주보 편집 "반·셀 모임" 탭에서 고른 것(cellView) — image: 세로 이미지만 / names: 반 카드만.
  // 고르지 않았으면 세로 이미지가 있으면 이미지, 없으면 반 편성
  const view: "image" | "names" = bulletin?.cellView === "image" || bulletin?.cellView === "names" ? bulletin.cellView : plan?.mobileImage ? "image" : "names";
  const mobileImage = view === "image" ? plan?.mobileImage || undefined : undefined;
  const groups = useMemo(() => {
    if (!plan || view === "image") return [];
    const people = Object.values(plan.people || {});
    return Object.entries(plan.groups || {})
      .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0))
      .map(([gid, g]) => ({
        id: gid,
        name: (g.name || "").trim() || "이름 없는 반",
        leader: (g.leader || "").trim(),
        members: people.filter((m) => m.groupId === gid && (m.name || "").trim())
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          .map((m) => ({ name: (m.name || "").trim(), isNew: !!m.isNew })),
      }));
  }, [plan, view]);

  const term = q.replace(/\s/g, "");
  const shown = term
    ? groups.filter((g) => g.leader.replace(/\s/g, "").includes(term) || g.members.some((m) => m.name.replace(/\s/g, "").includes(term)))
    : groups;
  const total = groups.reduce((n, g) => n + g.members.length, 0);

  return (
    <div className="min-h-screen flex flex-col items-center font-sans animate-in fade-in duration-700" style={{ backgroundColor: t.pageBg }}>
      <div className="w-full max-w-md min-h-screen pb-16" style={{ backgroundColor: t.pageBg }}>
        <div className="sticky top-0 z-40 backdrop-blur-md border-b" style={{ backgroundColor: t.headerBg, borderColor: t.line }}>
          <div className="flex items-center gap-2 px-3 h-14" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
            <button type="button" onClick={() => navigate(id ? `/view/${id}` : "/")} aria-label="홈으로"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 transition-colors shrink-0" style={{ color: t.ink }}>
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-extrabold text-[15px] flex-1 truncate" style={{ color: t.ink }}>반 · 셀 모임</h1>
          </div>
        </div>

        {id && <BulletinMenu bulletinId={id} churchLogo={bulletin?.churchLogo} variant="solid" accent={t.accent} pastoralColumnsEnabled={bulletin?.pastoralColumnsEnabled === true} officersEnabled={bulletin?.officersEnabled !== false} snsEnabled={bulletin?.snsEnabled !== false} />}

        {loading ? (
          <div className="p-12 text-center font-bold text-sm" style={{ color: t.muted }}>불러오는 중…</div>
        ) : plan && !revealed ? (
          <RevealCountdown at={plan.revealAt!} title={plan.title} t={t} />
        ) : !plan || (groups.length === 0 && !mobileImage) ? (
          <div className="p-12 text-center" style={{ color: t.muted }}>
            <UsersRound className="mx-auto h-9 w-9 opacity-40" />
            <p className="mt-3 font-bold text-sm">아직 반 편성이 올라오지 않았어요.</p>
          </div>
        ) : (
          <div className="px-4 pt-5 space-y-4">
            <div>
              <p className="text-[11px] font-black tracking-[0.18em]" style={{ color: t.accent }}>SMALL GROUPS</p>
              <h2 className="mt-1 text-xl font-black" style={{ color: t.ink }}>{plan.title || "반 편성"}</h2>
              {groups.length > 0 && <p className="mt-1 text-xs font-semibold" style={{ color: t.muted }}>{groups.length}개 반 · {total}명</p>}
            </div>

            {/* 교회가 올린 휴대폰용 세로 이미지(2026-11-30) — 누르면 크게 */}
            {mobileImage && (
              <button type="button" onClick={() => setZoom(true)} className="block w-full overflow-hidden rounded-[1.25rem] border" style={{ borderColor: t.line }}>
                <img src={mobileImage} alt={plan.title || "반 편성"} className="block w-full h-auto" />
              </button>
            )}
            {zoom && mobileImage && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-black/90" onClick={() => setZoom(false)}>
                <button type="button" aria-label="닫기" className="fixed right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white"><X className="h-5 w-5" /></button>
                <img src={mobileImage} alt="" className="mx-auto block w-full max-w-2xl h-auto" />
              </div>
            )}

            {/* 내 반 찾기(반 편성이 있을 때만 — 이미지만 올린 편성표면 검색·카드 없음) */}
            {groups.length > 0 && <>
            <label className="flex items-center gap-2 rounded-2xl border px-3.5 h-12" style={{ background: t.cardBg, borderColor: t.line }}>
              <Search className="w-4 h-4 shrink-0" style={{ color: t.muted }} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름으로 내 반 찾기"
                className="flex-1 min-w-0 bg-transparent text-[15px] font-semibold outline-none" style={{ color: t.ink }} />
              {q && <button type="button" onClick={() => setQ("")} aria-label="지우기" style={{ color: t.muted }}><X className="w-4 h-4" /></button>}
            </label>

            {shown.length === 0 ? (
              <p className="py-10 text-center text-sm font-bold" style={{ color: t.muted }}>"{q}" 이름이 있는 반이 없어요.</p>
            ) : shown.map((g) => (
              <section key={g.id} className="rounded-[1.25rem] border p-4" style={{ background: t.cardBg, borderColor: t.line }}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[16px] font-black truncate" style={{ color: t.ink }}>{g.name}</h3>
                  <span className="shrink-0 text-xs font-bold" style={{ color: t.muted }}>{g.members.length}명</span>
                </div>
                {g.leader && (
                  <p className="mt-1 text-[13px] font-semibold" style={{ color: t.muted }}>
                    리더 <b className={term && g.leader.replace(/\s/g, "").includes(term) ? "rounded bg-yellow-200 px-1" : ""} style={{ color: t.ink }}>{g.leader}</b>
                  </p>
                )}
                {g.members.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {g.members.map((m, i) => {
                      const hit = !!term && m.name.replace(/\s/g, "").includes(term);
                      return (
                        <span key={i} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-bold ${hit ? "bg-yellow-200" : ""}`}
                          style={hit ? { color: t.ink } : { background: t.pageBg, color: t.ink }}>
                          {m.name}
                          {m.isNew && <span className="rounded-full px-1.5 text-[10px] font-black text-white" style={{ background: t.accent }}>새가족</span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </section>
            ))}
            </>}
          </div>
        )}
      </div>
    </div>
  );
}

// 공개 전 카운트다운(2026-12-06) — "○월 ○일 ○시 공개! 공개까지 ○일 ○시간 ○분 ○초". 1초마다 줄어들고, 0이 되면
// 위 useRevealed(5초마다 확인)가 편성표로 바꿔 줌
function RevealCountdown({ at, title, t }: { at: number; title?: string; t: Theme }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const left = Math.max(0, at - now);
  const sec = Math.floor(left / 1000);
  const parts = [
    { n: Math.floor(sec / 86400), u: "일" },
    { n: Math.floor((sec % 86400) / 3600), u: "시간" },
    { n: Math.floor((sec % 3600) / 60), u: "분" },
    { n: sec % 60, u: "초" },
  ];
  const dday = Math.ceil((new Date(new Date(at).toDateString()).getTime() - new Date(new Date(now).toDateString()).getTime()) / 86400000);
  return (
    <div className="px-4 pt-8 text-center">
      <span className="inline-block rounded-full px-3 py-1 text-[12px] font-black tracking-wide text-white" style={{ background: t.accent }}>
        {dday > 0 ? `D-${dday}` : "D-DAY"}
      </span>
      <p className="mt-4 text-[11px] font-black tracking-[0.18em]" style={{ color: t.accent }}>COMING SOON</p>
      <h2 className="mt-1 text-[22px] font-black break-keep" style={{ color: t.ink }}>{title || "반 편성"}</h2>
      <p className="mt-2 text-[15px] font-bold" style={{ color: t.ink }}>{revealLabel(at)}에 공개돼요!</p>

      <div className="mt-7 rounded-[1.5rem] border p-5" style={{ background: t.cardBg, borderColor: t.line }}>
        <p className="text-[13px] font-bold" style={{ color: t.muted }}>공개까지 남은 시간</p>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {parts.map((p) => (
            <div key={p.u} className="rounded-2xl py-3" style={{ background: t.pageBg }}>
              <p className="text-[28px] font-black tabular-nums leading-none" style={{ color: t.ink }}>{String(p.n).padStart(2, "0")}</p>
              <p className="mt-1.5 text-[12px] font-bold" style={{ color: t.muted }}>{p.u}</p>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-5 text-[13px] font-semibold break-keep" style={{ color: t.muted }}>시간이 되면 이 화면에 바로 나와요. 새로고침하지 않아도 돼요.</p>
    </div>
  );
}
