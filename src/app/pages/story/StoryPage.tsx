import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../../../firebase";
import { Smartphone, LayoutGrid, List } from "lucide-react";
import {
  DEFAULT_STORY_CATEGORIES, sortStories, storyDate, storyHref, storyImage, toStory, type Story,
} from "../../../utils/stories";

// "함께한 이야기" 공개 페이지 — /story (메인 화면 상단 버튼에서 들어옴)
// 원티드 채용 목록처럼 사진 카드 4열, 위쪽 분류 버튼으로 거르기.
// stories / storyMeta 컬렉션만 읽음. 주보·결제·성도 화면과 무관.

const C = { ink: "#191F28", sub: "#4E5968", muted: "#8B95A1", line: "#E5E8EB", blue: "#3182F6", green: "#00A661" };

export const StoryPage = () => {
  const navigate = useNavigate();
  const [stories, setStories] = useState<Story[] | null>(null);
  const [categories, setCategories] = useState<string[]>(DEFAULT_STORY_CATEGORIES);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set()); // 지금 진행 중인 모금 프로젝트
  const [active, setActive] = useState("전체");
  const [shown, setShown] = useState(false);
  const [view, setView] = useState<"card" | "list">("card"); // (2026-12-14) 오른쪽 위 카드뷰 / 리스트 고르기. 기본 카드뷰
  const [switched, setSwitched] = useState(false); // 한 번이라도 바꿨으면 처음 들어올 때의 "떠오름" 효과는 끔(변신 효과와 겹치지 않게)
  // 카드 ↔ 리스트 "변신"(2026-12-14): 브라우저 화면 전환 기능(View Transitions)으로 같은 이야기끼리 이어 붙여
  // 카드가 제자리에서 리스트 모양으로 스르륵 줄어들며 움직임. 지원 안 하는 브라우저(옛 사파리 등)는 그냥 바로 바뀜
  const switchView = (v: "card" | "list") => {
    if (v === view) return;
    setSwitched(true);
    const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (d.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      d.startViewTransition(() => { flushSync(() => setView(v)); });
    } else setView(v);
  };

  useEffect(() => {
    document.title = "STAYON과 함께한 이야기 | 스테이온";
    const t = setTimeout(() => setShown(true), 30); // 메인에서 서서히 사라진 뒤 넘어오므로 여기선 서서히 나타남
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [snap, meta] = await Promise.all([
          getDocs(query(collection(db, "stories"), where("visible", "==", true))),
          getDoc(doc(db, "storyMeta", "categories")).catch(() => null),
        ]);
        const list = sortStories(snap.docs.map((d) => toStory(d.id, d.data())));
        setStories(list);
        const cats = meta?.data()?.list;
        if (Array.isArray(cats) && cats.length) setCategories(cats.map(String));
        // 모금 카드는 진행 중이면 "진행 중" 배지
        const fids = [...new Set(list.filter((s) => s.linkType === "give" && s.fundraiserId).map((s) => s.fundraiserId))];
        const open = new Set<string>();
        await Promise.all(fids.map(async (id) => {
          try {
            const f = await getDoc(doc(db, "fundraisers", id));
            if (f.get("status") === "open") open.add(id);
          } catch { /* 무시 */ }
        }));
        setOpenIds(open);
      } catch (e) {
        console.error("함께한 이야기 불러오기 오류:", e);
        setStories([]);
      }
    })();
  }, []);

  // 실제 카드가 있는 분류만 버튼으로 보여 줌
  const chips = useMemo(() => {
    const used = new Set((stories || []).map((s) => s.category));
    return ["전체", ...categories.filter((c) => used.has(c)), ...[...used].filter((c) => c && !categories.includes(c))];
  }, [stories, categories]);
  const list = (stories || []).filter((s) => active === "전체" || s.category === active);

  const open = (s: Story) => {
    const href = storyHref(s);
    if (!href) return;
    if (href.startsWith("/")) navigate(href);
    else window.open(href, "_blank", "noopener");
  };

  // 카드뷰 / 리스트(2026-12-14) — 검은 버튼이 옆으로 스르륵. 높이 48px(휴대폰 40px), 머티리얼 그림자(검은 버튼은 떠 있고 바깥 칸은 살짝 들어감)
  const viewToggle = (
    <div className="relative grid h-10 sm:h-12 shrink-0 grid-cols-2 rounded-full p-1 [view-transition-name:story-view-toggle]" style={{ background: "#EEF0F3", boxShadow: "inset 0 1px 2px rgba(0,0,0,.08)" }}>
    <span aria-hidden className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-300 ease-[cubic-bezier(.4,0,.2,1)]"
      style={{ background: C.ink, boxShadow: "0 1px 3px rgba(0,0,0,.3), 0 4px 8px 3px rgba(0,0,0,.15)", transform: view === "list" ? "translateX(100%)" : "translateX(0)" }} />
    {([["card", "카드", LayoutGrid], ["list", "리스트", List]] as const).map(([v, label, Icon]) => (
      <button key={v} type="button" onClick={() => switchView(v)} aria-pressed={view === v}
        className="relative z-[1] inline-flex items-center justify-center gap-2 rounded-full px-3 sm:px-5 text-[14px] font-bold transition-colors duration-300"
        style={{ color: view === v ? "#fff" : C.muted }}>
        <Icon className="h-[18px] w-[18px]" /><span className="hidden sm:inline">{label}</span>
      </button>
    ))}
  </div>
  );

  return (
    <div className={`min-h-screen bg-white font-sans transition-opacity duration-700 ${shown ? "opacity-100" : "opacity-0"}`}>
      {/* 변신 속도 0.7초 · 부드럽게 멈추는 곡선. 카드/리스트 버튼은 변신에서 빼고 검은 버튼이 원래대로 스르륵(버튼 글자가 가려지던 문제) */}
      <style>{`::view-transition-group(*){animation-duration:.7s;animation-timing-function:cubic-bezier(.2,.8,.2,1)}::view-transition-old(story-view-toggle){display:none}::view-transition-new(story-view-toggle){animation:none}`}</style>
      <header className="w-full bg-white/95 backdrop-blur-md sticky top-0 z-50 border-b border-slate-100">
        <nav className="max-w-7xl mx-auto flex items-center py-4 sm:py-5 px-4 sm:px-6">
          <button type="button" className="flex items-center gap-2.5" onClick={() => navigate("/")}>
            <span className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center">
              <Smartphone className="w-5 h-5 text-white" />
            </span>
            <span className="flex flex-col items-start">
              <span className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-[1.1]">STAYON</span>
              <span className="text-[10px] font-bold text-blue-500 tracking-widest uppercase -mt-0.5">JUBO</span>
            </span>
          </button>
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24">{/* (2026-12-14) 위 여백 줄임 pt-10/14 → 6/8 */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight" style={{ color: C.ink }}>STAYON과 함께한 이야기</h1>
            <p className="mt-2 text-[15px] sm:text-base leading-relaxed break-keep" style={{ color: C.sub }}>교회들과 함께 만들어 온<br className="sm:hidden" /> 나눔, 영상, 홈페이지 이야기를 모았어요.</p>{/* (2026-12-14) 휴대폰: "모 / 았어요"처럼 글자 중간에서 끊기던 문제 — 뜻 단위로 두 줄 */}
          </div>
          <div className="hidden sm:block">{viewToggle}</div>
        </div>

        {/* 휴대폰(2026-12-14): 분류 버튼은 왼쪽, 카드/리스트 버튼은 같은 줄 오른쪽. PC는 제목 오른쪽 */}
        <div className="mt-6 sm:mt-8 flex items-center justify-between gap-3">
        {chips.length > 1 ? (
          <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 sm:flex-wrap">
            {chips.map((c) => {
              const on = c === active;
              return (
                <button key={c} type="button" onClick={() => setActive(c)}
                  className="shrink-0 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors"
                  style={on ? { background: C.ink, borderColor: C.ink, color: "#fff" } : { background: "#fff", borderColor: C.line, color: C.sub }}>
                  {c}
                </button>
              );
            })}
          </div>
        ) : <div className="flex-1" />}
          <div className="shrink-0 sm:hidden">{viewToggle}</div>
        </div>
        <div className="mt-6 border-t" style={{ borderColor: C.line }} />

        {stories === null ? (
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[16/9] rounded-xl bg-slate-100 animate-pulse" />
                <div className="mt-4 h-5 w-3/4 rounded bg-slate-100 animate-pulse" />
                <div className="mt-2 h-4 w-1/2 rounded bg-slate-100 animate-pulse" />
              </div>
            ))}
          </div>
        ) : list.length === 0 ? (
          <p className="mt-16 text-center text-[15px]" style={{ color: C.muted }}>곧 함께한 이야기가 올라올 거예요.</p>
        ) : view === "list" ? (
          // (2026-12-14) 카드·리스트 바꿀 때 하나씩 아래에서 살짝 커지며 떠오름(0.9초, 카드마다 0.12초씩 늦게)
          // 리스트(2026-12-14): 왼쪽 작은 사진 | 오른쪽 분류·제목·내용·교회·날짜, 한 줄에 하나
          <div className="mt-4 divide-y" style={{ borderColor: C.line }}>
            {list.map((s, i) => {
              const img = storyImage(s);
              const href = storyHref(s);
              const live = s.linkType === "give" && openIds.has(s.fundraiserId);
              return (
                <article key={s.id} onClick={() => open(s)} className={`group flex items-center gap-4 sm:gap-6 py-5 ${switched ? "" : "animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-[900ms] ease-out fill-mode-both"} ${href ? "cursor-pointer" : ""}`} style={{ borderColor: C.line, animationDelay: `${Math.min(i, 10) * 120}ms`, viewTransitionName: `story-${s.id}` }}>
                  <div className="relative aspect-[16/9] w-32 sm:w-56 shrink-0 overflow-hidden rounded-xl bg-slate-100" style={{ viewTransitionName: `story-img-${s.id}` }}>
                    {img && <img src={img} alt={s.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[12px] sm:text-[13px] font-bold" style={{ color: C.muted }}>
                      {live && <span className="rounded px-1.5 py-0.5 text-[11px] text-white" style={{ background: C.green }}>진행 중</span>}
                      {s.category}
                    </p>
                    <h2 className="mt-1 text-[15px] sm:text-[18px] font-bold leading-snug line-clamp-2 group-hover:underline underline-offset-4" style={{ color: C.ink }}>{s.title}</h2>
                    {s.desc && <p className="mt-1.5 hidden sm:block text-[14px] leading-relaxed line-clamp-2 break-keep" style={{ color: C.sub }}>{s.desc}</p>}
                    <p className="mt-1.5 text-[13px] sm:text-sm" style={{ color: C.muted }}>{[s.churchName, storyDate(s.date)].filter(Boolean).join(" · ")}</p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={`mt-10 grid ${list.length >= 5 ? "grid-cols-2 gap-x-3" : "grid-cols-1"} sm:grid-cols-2 ${list.length > 10 ? "lg:grid-cols-4" : "lg:grid-cols-3"} sm:gap-x-6 gap-y-10`}>
            {/* 한 줄 카드 수(2026-12-14): PC 10개까지 3개 · 11개부터 4개 / 휴대폰 4개까지 1개 · 5개부터 2개 */}
            {list.map((s, i) => {
              const img = storyImage(s);
              const href = storyHref(s);
              const live = s.linkType === "give" && openIds.has(s.fundraiserId);
              return (
                <article key={s.id} onClick={() => open(s)} className={`group ${switched ? "" : "animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-[900ms] ease-out fill-mode-both"} ${href ? "cursor-pointer" : ""}`} style={{ animationDelay: `${Math.min(i, 10) * 120}ms`, viewTransitionName: `story-${s.id}` }}>
                  {/* (2026-12-14) 카드 사진 16:9 — 가로 포스터(1672×941 등)가 양옆이 잘리던 문제. 분류(나눔 모금)·진행 중 표시는 사진 위가 아니라 사진 아래로(포스터 글자를 가리던 문제) */}
                  <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-slate-100" style={{ viewTransitionName: `story-img-${s.id}` }}>
                    {img && (
                      <img src={img} alt={s.title} loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                    )}
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-[13px] font-bold" style={{ color: C.muted }}>
                      {live && <span className="rounded px-1.5 py-0.5 text-[11px] text-white" style={{ background: C.green }}>진행 중</span>}
                      {s.category}
                  </p>
                  <h2 className="mt-1 text-[17px] font-bold leading-snug line-clamp-2" style={{ color: C.ink }}>{s.title}</h2>
                  {s.desc && <p className="mt-2 text-[14px] leading-relaxed line-clamp-2 break-keep" style={{ color: C.sub }}>{s.desc}</p>}
                  {s.churchName && <p className="mt-1.5 text-sm" style={{ color: C.muted }}>{s.churchName}</p>}
                  {s.date && <p className="mt-0.5 text-sm" style={{ color: C.muted }}>{storyDate(s.date)}</p>}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default StoryPage;
