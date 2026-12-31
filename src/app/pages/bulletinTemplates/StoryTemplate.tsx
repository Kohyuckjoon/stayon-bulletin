// (2026-12-23) "스토리형" 커스텀 디자인 템플릿 — SNS 스토리처럼 한 장씩 옆으로 넘겨 본다.
// 맨 위 진행 막대 + 아래 [이전][다음] 버튼. 손가락으로 옆으로 밀어도 넘어간다.
// 한 장 안의 내용이 길면 그 장 안에서 위아래로 스크롤된다.
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import { Copy, Check, ChevronRight, ChevronLeft, ChevronDown, Play } from "lucide-react";
import { FixedGuideBody } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";
import {
  type TemplateProps, getPreacher, getWeekday, getServices, visibleSections, hasContent, hasNews, hasOffering,
  accountText, hasSharing, hasMotto, mottoLabel, guidesOf, scheduleOf, extraHymnsOf, praiseLink,
} from "./templateShared";

const AMBER = "#F5A623";
const GRADS = [
  "linear-gradient(165deg, #3A1C71 0%, #6A2C70 55%, #B83B5E 100%)",
  "linear-gradient(165deg, #2B1055 0%, #3A1C71 60%, #5B2A86 100%)",
  "linear-gradient(165deg, #4A1D6B 0%, #8E3B6E 60%, #C2526B 100%)",
  "linear-gradient(165deg, #1F2152 0%, #3A1C71 60%, #6A2C70 100%)",
];
const SUB = "rgba(255,255,255,.78)";
const MUTED = "rgba(255,255,255,.55)";
const LINE = "rgba(255,255,255,.14)";

interface Slide { key: string; name: string; pv?: string; body: React.ReactNode; photo?: boolean }

export function StoryTemplate({ bulletin: b, bulletinId, praiseHref, expandedQuestionIds, toggleQuestion, setExpandedQuestionIds, setSelectedSection, copied, handleCopyAccount }: TemplateProps) {
  const navigate = useNavigate();
  const [showAllHymns, setShowAllHymns] = useState(false);
  const [idx, setIdx] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const preacher = getPreacher(b);
  const weekday = getWeekday(b);
  const services = getServices(b);
  const guides = guidesOf(b);
  const hymns = extraHymnsOf(b);

  const T = ({ children }: { children: React.ReactNode }) => <h3 className="text-[26px] font-black text-white mb-5 leading-tight">{children}</h3>;

  const slides: Slide[] = [];
  slides.push({
    key: "cover", name: "표지", photo: true,
    body: (
      <div className="flex flex-col justify-end h-full pb-24">
        {b.churchLogoEnabled !== false && b.churchLogo && (
          <div className="self-start bg-white/95 rounded-2xl px-4 py-3 mb-auto mt-4">
            <img src={b.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(b.churchLogoSize)} w-auto max-w-[200px] object-contain`} />
          </div>
        )}
        {b.date && <p className="text-[14px] font-bold mb-3" style={{ color: AMBER }}>{b.date}</p>}
        {b.scripture && <p className="text-[15px] font-bold mb-2 whitespace-pre-line text-white/85">{b.scripture}</p>}
        <h1 className="text-white font-black leading-snug break-keep whitespace-pre-line text-[32px]" style={b.titleFontSize ? { fontSize: `${b.titleFontSize}px` } : undefined}>
          {b.title || b.subtitle || "주일 예배"}
        </h1>
        {preacher && <p className="text-[16px] font-semibold mt-2" style={{ color: SUB }}>{preacher}</p>}
        {(b.prayer || b.nextPrayer) && (
          <div className="flex gap-5 mt-5 text-[14px]">
            {b.prayer && <p style={{ color: MUTED }}>금주 기도 <b className="ml-1 text-white">{b.prayer}</b></p>}
            {b.nextPrayer && <p style={{ color: MUTED }}>다음주 기도 <b className="ml-1 text-white">{b.nextPrayer}</b></p>}
          </div>
        )}
        {b.youtubeId && (
          <a {...praiseLink(b, praiseHref, navigate)} className="mt-6 flex items-center gap-3 rounded-2xl px-4 py-3.5 bg-white/15 backdrop-blur-md">
            <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: AMBER }}>
              <Play className="w-4 h-4 ml-0.5 text-white" fill="#fff" />
            </span>
            <span className="flex-1 text-[16px] font-bold text-white">이번 주 찬양 듣기</span>
            <ChevronRight className="w-5 h-5 text-white/60" />
          </a>
        )}
      </div>
    ),
  });

  if (visibleSections(b).length > 0) slides.push({
    key: "order", name: "예배 순서", pv: "order",
    body: (
      <>
        <T>예배 순서{b.specialSunday && <span className="block text-[15px] font-bold mt-1" style={{ color: AMBER }}>{b.specialSunday}</span>}</T>
        {visibleSections(b).map((s: any, i: number) => (
          <button key={i} type="button" onClick={() => hasContent(s) && setSelectedSection(s)} disabled={!hasContent(s)} className="w-full text-left py-3 flex items-start gap-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
            <span className="text-[14px] font-black w-6 shrink-0 pt-0.5" style={{ color: AMBER }}>{i + 1}</span>
            <div className="flex-1 min-w-0">
              <p className="text-[17px] font-bold text-white flex items-center gap-1">{s.label}{hasContent(s) && <ChevronRight className="w-4 h-4 text-white/60" />}</p>
              {s.preview && String(s.preview).trim() && <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-0.5" style={{ color: MUTED }}>{s.preview}</p>}
            </div>
            <span className="text-[15px] font-semibold text-right max-w-[42%] break-keep" style={{ color: SUB }}>{s.value || "-"}</span>
          </button>
        ))}
        {hymns.length > 0 && (
          <div className="mt-5 rounded-2xl bg-white/10 px-4">
            <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center py-3.5">
              <span className="flex-1 text-left text-[15px] font-bold" style={{ color: AMBER }}>{showAllHymns ? "접기" : `찬양 더보기 ${hymns.length}곡`}</span>
              <ChevronDown className={`w-4 h-4 text-white/60 transition-transform ${showAllHymns ? "rotate-180" : ""}`} />
            </button>
            {showAllHymns && hymns.map((h) => (
              <a key={h.id} href={`https://www.youtube.com/watch?v=${h.youtubeId}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 py-2.5 border-t" style={{ borderColor: LINE }}>
                <img src={`https://img.youtube.com/vi/${h.youtubeId}/default.jpg`} alt="" className="w-14 h-10 object-cover rounded-md" />
                <span className="text-[14px] font-semibold text-white/90 line-clamp-2">{h.title || "찬양 영상"}</span>
              </a>
            ))}
          </div>
        )}
      </>
    ),
  });

  if (services.length > 0 || weekday.length > 0) slides.push({
    key: "time", name: "예배 시간", pv: "time evening weekday",
    body: (
      <>
        <T>예배 시간</T>
        <div className="grid grid-cols-2 gap-2.5">
          {services.map((s, i) => (
            <div key={i} className="rounded-2xl bg-white/12 px-4 py-3.5" style={{ backgroundColor: "rgba(255,255,255,.12)" }}>
              <p className="text-[13px] font-semibold" style={{ color: MUTED }}>{s.name}</p>
              {s.time && <p className="text-[19px] font-black text-white mt-0.5">{s.time}</p>}
              {s.location && <p className="text-[12px] mt-0.5" style={{ color: MUTED }}>{s.location}</p>}
            </div>
          ))}
        </div>
        {weekday.length > 0 && (
          <div className="mt-7">
            <p className="text-[17px] font-black text-white mb-2">이번 주 예배</p>
            {weekday.map((w) => (
              <div key={w.key} className="py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[16px] font-black text-white">{w.name}</p>
                  {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: AMBER }}>{w.time}</p>}
                </div>
                {w.title && <p className="text-[15px] font-semibold mt-1 break-keep" style={{ color: SUB }}>{w.title}</p>}
                {(w.scripture || w.preacher) && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
              </div>
            ))}
          </div>
        )}
      </>
    ),
  });

  if (hasNews(b) || guides.length > 0 || scheduleOf(b).length > 0) slides.push({
    key: "news", name: "교회 소식", pv: "news guide schedule",
    body: (
      <>
        <T>교회 소식</T>
        {b.authorId && <div className="mb-4 empty:hidden"><RetreatBanner ownerId={b.authorId} tone="ivory" /></div>}
        {b.announcementsIntro && <p className="mb-3 whitespace-pre-line text-[15px] font-semibold leading-relaxed text-white">{b.announcementsIntro}</p>}
        {(b.announcements || []).map((a: any, i: number) => {
          const t = String(a.title || "").trim();
          return (
            <div key={i} className="py-3.5 border-t first:border-t-0" style={{ borderColor: LINE }}>
              {t && <h4 className="text-[17px] font-black text-white mb-1">{t}</h4>}
              {a.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: t ? SUB : "#fff" }}>{a.content}</p>}
            </div>
          );
        })}
        {guides.length > 0 && (
          <div className="mt-6">
            <p className="text-[17px] font-black text-white mb-2">{String(b.guidesTitle || "").trim() || "고정 안내"}</p>
            {guides.map((g, i) => (
              <div key={i} className="py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
                {g.title && <h4 className="text-[16px] font-black text-white mb-1">{g.title}</h4>}
                {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : "#fff"} btnColor={AMBER} />}
              </div>
            ))}
          </div>
        )}
        {scheduleOf(b).length > 0 && (
          <div className="mt-6 space-y-2.5">
            {scheduleOf(b).map((url, i) => (
              <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl">
                <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
              </a>
            ))}
          </div>
        )}
      </>
    ),
  });

  if (hasSharing(b)) {
    const ids = b.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
    const allOpen = ids.every((id: string) => expandedQuestionIds.has(id));
    slides.push({
      key: "sharing", name: "나눔", pv: "sharing",
      body: (
        <>
          <div className="flex items-start justify-between gap-3">
            <T>{String(b.sharingTitle || "").trim() || "말씀 적용 질문"}</T>
            <button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(ids))} className="text-[13px] font-bold shrink-0 pt-2" style={{ color: AMBER }}>{allOpen ? "모두 접기" : "모두 펴기"}</button>
          </div>
          {b.sharingQuestions.map((q: any, i: number) => {
            const id = q?.id || String(i);
            const open = expandedQuestionIds.has(id);
            return (
              <div key={id} className="py-3.5 border-t first:border-t-0" style={{ borderColor: LINE }}>
                <button type="button" onClick={() => toggleQuestion(id)} className="w-full flex items-start gap-3 text-left">
                  <span className="text-[15px] font-black shrink-0" style={{ color: AMBER }}>Q{i + 1}</span>
                  <p className="flex-1 text-[17px] font-bold leading-snug break-keep text-white">{q?.title || "제목 없음"}</p>
                  <ChevronDown className={`w-5 h-5 shrink-0 text-white/60 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
                </button>
                <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!open}>
                  <div className="min-h-0 overflow-hidden">
                    <div className="pt-3 space-y-2.5">
                      {q?.quote && <p className="text-[15px] font-semibold leading-relaxed break-keep pl-3 border-l-2" style={{ color: AMBER, borderColor: AMBER }}>{q.quote}</p>}
                      {q?.content && <p className="text-[15px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </>
      ),
    });
  }

  if (hasOffering(b) || hasMotto(b)) slides.push({
    key: "end", name: hasOffering(b) ? "헌금" : mottoLabel(b), pv: "offering motto",
    body: (
      <div className="flex flex-col h-full">
        {hasMotto(b) && (
          <div className="py-6">
            <p className="text-[14px] font-bold mb-3" style={{ color: AMBER }}>{mottoLabel(b)}</p>
            <p className="text-[22px] font-black leading-[1.55] whitespace-pre-line break-keep text-white">{b.mottoText}</p>
            {b.mottoReference && <p className="text-[14px] font-semibold mt-3" style={{ color: SUB }}>{b.mottoReference}</p>}
          </div>
        )}
        {hasOffering(b) && (
          <div className="mt-auto mb-24 rounded-3xl bg-white px-5 py-5">
            <p className="text-[18px] font-black text-[#2B1055]">온라인 헌금</p>
            <p className="text-[14px] font-semibold text-[#7A6E8A] mt-2">{b.bankName || "헌금 계좌"}{b.accountHolder ? ` · 예금주 ${b.accountHolder}` : ""}</p>
            <p className="text-[22px] font-black tracking-tight select-all mt-1 mb-4 text-[#1A1033]">{accountText(b)}</p>
            <button type="button" onClick={() => handleCopyAccount(accountText(b))} className="w-full h-12 rounded-2xl font-bold text-[15px] flex items-center justify-center gap-2 text-white" style={{ backgroundColor: copied ? "#6A2C70" : "#3A1C71" }}>
              {copied ? <><Check className="w-4 h-4" /> 복사했어요</> : <><Copy className="w-4 h-4" /> 계좌번호 복사</>}
            </button>
          </div>
        )}
      </div>
    ),
  });

  const go = (i: number) => {
    const el = railRef.current;
    if (!el) return;
    const n = Math.max(0, Math.min(slides.length - 1, i));
    el.scrollTo({ left: n * el.clientWidth, behavior: "smooth" });
  };
  const onScroll = () => {
    const el = railRef.current;
    if (el) setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const bg = b.backgroundImage || "/stayon_kakao_pr.png";

  return (
    <div className="bg-[#1A1033]">
      <div className="relative h-[100svh] min-h-[600px]">
        {/* 진행 막대 */}
        <div className="absolute top-0 inset-x-0 z-20 flex gap-1 px-3 pt-3">
          {slides.map((s, i) => (
            <button key={s.key} type="button" aria-label={s.name} onClick={() => go(i)} className="flex-1 h-[3px] rounded-full overflow-hidden bg-white/25">
              <span className="block h-full bg-white transition-all duration-300" style={{ width: i <= idx ? "100%" : "0%" }} />
            </button>
          ))}
        </div>
        <p className="absolute top-6 left-4 z-20 text-[13px] font-bold text-white/80">{idx + 1} / {slides.length} · {slides[idx]?.name}</p>

        <div ref={railRef} onScroll={onScroll} className="flex h-full overflow-x-auto overflow-y-hidden snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {slides.map((s, i) => (
            <div
              key={s.key}
              data-pv={s.pv}
              className="w-full shrink-0 snap-start h-full overflow-y-auto px-6 pt-14 pb-28 bg-cover bg-center"
              style={{ backgroundImage: s.photo ? `linear-gradient(rgba(26,16,51,.15) 0%, rgba(26,16,51,.55) 50%, rgba(26,16,51,.95) 100%), url(${bg})` : GRADS[i % GRADS.length] }}
            >
              {s.body}
            </div>
          ))}
        </div>

        {/* 이전 / 다음 */}
        <div className="absolute bottom-0 inset-x-0 z-20 flex items-center gap-2 px-4 pb-5 pt-8" style={{ background: "linear-gradient(transparent, rgba(26,16,51,.6))", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}>
          <button type="button" onClick={() => go(idx - 1)} disabled={idx === 0} className="w-12 h-12 rounded-full flex items-center justify-center bg-white/15 backdrop-blur-md disabled:opacity-30" aria-label="이전">
            <ChevronLeft className="w-6 h-6 text-white" />
          </button>
          <button
            type="button"
            onClick={() => go(idx + 1)}
            disabled={idx >= slides.length - 1}
            className="flex-1 h-12 rounded-full font-bold text-[16px] flex items-center justify-center gap-1 disabled:opacity-40"
            style={{ backgroundColor: AMBER, color: "#2B1055" }}
          >
            {idx >= slides.length - 1 ? "마지막 장이에요" : <>다음 · {slides[idx + 1]?.name} <ChevronRight className="w-5 h-5" /></>}
          </button>
        </div>
      </div>

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={b.authorId} templateId={b.bulletinTemplate} enabled={b.pastoralColumnsEnabled === true} />}
    </div>
  );
}
