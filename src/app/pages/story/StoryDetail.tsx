import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../firebase";
import { ArrowLeft, ArrowRight, Smartphone } from "lucide-react";
import { cleanBlocks, storyImage, storyLink, storyLinkLabel, toStory, type Story } from "../../../utils/stories";

// "함께한 이야기" 상세 글 — /story/:id (2026-12-14)
// 블로그처럼 위에서 아래로 읽는 글: 분류 · 제목 · 교회 · 날짜 → 대표 사진 → 본문(소제목·글·사진·강조 문구) → [모금에 함께하기] 버튼.
// stories 컬렉션만 읽음(누구나 읽기). 숨긴 글(visible=false)은 안 보여 줌.

const C = { ink: "#191F28", sub: "#4E5968", muted: "#8B95A1", line: "#E5E8EB", blue: "#3182F6", green: "#00A661" };

const fullDate = (d: string) => (d ? d.replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, "$1. $2. $3") : "");

export const StoryDetail = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [story, setStory] = useState<Story | null | "none">(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDoc(doc(db, "stories", id));
        if (!snap.exists() || snap.get("visible") === false) { setStory("none"); return; }
        const s = toStory(snap.id, snap.data());
        setStory(s);
        document.title = `${s.title} | STAYON과 함께한 이야기`;
        if (s.linkType === "give" && s.fundraiserId) {
          const f = await getDoc(doc(db, "fundraisers", s.fundraiserId)).catch(() => null);
          setLive(f?.get("status") === "open");
        }
      } catch (e) {
        console.error("함께한 이야기 글 불러오기 오류:", e);
        setStory("none");
      }
    })();
  }, [id]);

  const goLink = (s: Story) => {
    const href = storyLink(s);
    if (!href) return;
    if (href.startsWith("/")) navigate(href);
    else window.open(href, "_blank", "noopener");
  };

  return (
    <div className="min-h-screen bg-white font-sans">
      <header className="w-full bg-white/95 backdrop-blur-md sticky top-0 z-50 border-b border-slate-100">
        <nav className="max-w-7xl mx-auto flex items-center justify-between py-4 sm:py-5 px-4 sm:px-6">
          <button type="button" className="flex items-center gap-2.5" onClick={() => navigate("/")}>
            <span className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center">
              <Smartphone className="w-5 h-5 text-white" />
            </span>
            <span className="flex flex-col items-start">
              <span className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-[1.1]">STAYON</span>
              <span className="text-[10px] font-bold text-blue-500 tracking-widest uppercase -mt-0.5">JUBO</span>
            </span>
          </button>
          <button type="button" onClick={() => navigate("/story")} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: C.sub }}>
            <ArrowLeft className="h-4 w-4" /> 함께한 이야기
          </button>
        </nav>
      </header>

      <main className="mx-auto max-w-[720px] px-5 sm:px-6 pt-10 sm:pt-14 pb-24">
        {story === null ? (
          <div className="space-y-4">
            <div className="h-4 w-20 rounded bg-slate-100 animate-pulse" />
            <div className="h-9 w-3/4 rounded bg-slate-100 animate-pulse" />
            <div className="mt-8 aspect-[16/9] rounded-2xl bg-slate-100 animate-pulse" />
          </div>
        ) : story === "none" ? (
          <div className="py-24 text-center">
            <p className="text-[17px] font-bold" style={{ color: C.ink }}>글을 찾을 수 없어요</p>
            <button type="button" onClick={() => navigate("/story")} className="mt-5 rounded-xl px-5 py-2.5 text-sm font-bold text-white" style={{ background: C.ink }}>목록으로</button>
          </div>
        ) : (
          <article>
            <p className="flex items-center gap-1.5 text-[14px] font-bold" style={{ color: C.blue }}>
              {live && <span className="rounded px-1.5 py-0.5 text-[11px] text-white" style={{ background: C.green }}>진행 중</span>}
              {story.category}
            </p>
            <h1 className="mt-3 text-[28px] sm:text-[36px] font-bold leading-[1.3] tracking-tight break-keep" style={{ color: C.ink }}>{story.title}</h1>
            <p className="mt-4 text-[14px]" style={{ color: C.muted }}>{[story.churchName, fullDate(story.date)].filter(Boolean).join(" · ")}</p>

            {storyImage(story) && (
              <img src={storyImage(story)} alt={story.title} className="mt-8 w-full rounded-2xl" />
            )}

            <div className="mt-10">
              {cleanBlocks(story.body).map((b, i) => {
                if (b.type === "h") return <h2 key={i} className="mt-12 first:mt-0 text-[21px] sm:text-[24px] font-bold leading-snug break-keep" style={{ color: C.ink }}>{b.text}</h2>;
                if (b.type === "quote") return (
                  <blockquote key={i} className="my-8 border-l-4 pl-5 text-[18px] sm:text-[20px] font-semibold leading-relaxed break-keep whitespace-pre-line" style={{ borderColor: C.ink, color: C.ink }}>{b.text}</blockquote>
                );
                if (b.type === "img") return (
                  <figure key={i} className="my-8">
                    <img src={b.url} alt={b.caption || ""} loading="lazy" className="w-full rounded-2xl" />
                    {b.caption && <figcaption className="mt-2.5 text-center text-[13px]" style={{ color: C.muted }}>{b.caption}</figcaption>}
                  </figure>
                );
                return <p key={i} className="mt-5 text-[16px] sm:text-[17px] leading-[1.85] break-keep whitespace-pre-line" style={{ color: C.sub }}>{b.text}</p>;
              })}
            </div>

            {storyLink(story) && (
              <button type="button" onClick={() => goLink(story)}
                className="mt-14 flex w-full items-center justify-center gap-1.5 rounded-2xl py-4 text-[16px] font-bold text-white transition hover:brightness-110"
                style={{ background: C.ink }}>
                {storyLinkLabel(story)} <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <div className="mt-6 border-t pt-6 text-center" style={{ borderColor: C.line }}>
              <button type="button" onClick={() => navigate("/story")} className="text-sm font-semibold" style={{ color: C.sub }}>← 다른 이야기 보기</button>
            </div>
          </article>
        )}
      </main>
    </div>
  );
};

export default StoryDetail;
