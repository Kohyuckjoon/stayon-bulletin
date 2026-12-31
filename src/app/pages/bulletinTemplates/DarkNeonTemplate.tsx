// (2026-12-23) "다크 네온형" 커스텀 디자인 템플릿 — 어두운 배경 + 네온 포인트.
// 청년부·저녁 예배 느낌. 바탕은 거의 검정, 카드는 살짝 밝은 남색, 포인트는 시안 하나에
// 보라를 조금. 글씨는 흰색 위주라 어두운 곳에서도 눈부시지 않게 읽힌다.
import { useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import { Copy, Check, ChevronRight, ChevronDown, Play } from "lucide-react";
import { FixedGuideBody } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";
import {
  type TemplateProps, getPreacher, getWeekday, getServices, visibleSections, hasContent, hasNews, hasOffering,
  accountText, hasSharing, hasMotto, mottoLabel, guidesOf, scheduleOf, extraHymnsOf, praiseLink,
} from "./templateShared";

const BG = "#0B0B12";
const CARD = "#15151F";
const LINE = "rgba(255,255,255,.08)";
const NEON = "#25F4EE";
const VIOLET = "#A78BFA";
const TEXT = "#F4F4F8";
const SUB = "rgba(244,244,248,.72)";
const MUTED = "rgba(244,244,248,.48)";
const glow = (c: string) => `0 0 12px ${c}66`;

function Card({ children, pv, className = "" }: { children: React.ReactNode; pv?: string; className?: string }) {
  return <section data-pv={pv} className={`rounded-3xl px-5 py-6 border ${className}`} style={{ backgroundColor: CARD, borderColor: LINE }}>{children}</section>;
}

function H({ children, right, color = NEON }: { children: React.ReactNode; right?: React.ReactNode; color?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <h3 className="text-[19px] font-black flex items-center gap-2.5" style={{ color: TEXT }}>
        <span className="w-1.5 h-5 rounded-full" style={{ backgroundColor: color, boxShadow: glow(color) }} />
        {children}
      </h3>
      {right}
    </div>
  );
}

export function DarkNeonTemplate({ bulletin: b, bulletinId, praiseHref, expandedQuestionIds, toggleQuestion, setExpandedQuestionIds, setSelectedSection, copied, handleCopyAccount }: TemplateProps) {
  const navigate = useNavigate();
  const [showAllHymns, setShowAllHymns] = useState(false);
  const preacher = getPreacher(b);
  const weekday = getWeekday(b);
  const services = getServices(b);
  const guides = guidesOf(b);
  const hymns = extraHymnsOf(b);

  return (
    <div className="pb-8" style={{ backgroundColor: BG }}>
      {/* 표지 */}
      <div
        className="relative h-[72svh] min-h-[460px] bg-cover bg-center flex flex-col justify-end"
        style={{ backgroundImage: `linear-gradient(rgba(11,11,18,.2) 0%, rgba(11,11,18,.55) 50%, ${BG} 100%), url(${b.backgroundImage || "/stayon_kakao_pr.png"})` }}
      >
        <div className="px-6 pb-8">
          {b.date && (
            <span className="inline-block text-[12px] font-bold px-3 py-1 rounded-full mb-4 border" style={{ color: NEON, borderColor: `${NEON}80`, boxShadow: glow(NEON) }}>
              {b.date}
            </span>
          )}
          {b.scripture && <p className="text-[14px] font-bold mb-2 whitespace-pre-line" style={{ color: VIOLET }}>{b.scripture}</p>}
          <h1
            className="font-black leading-snug break-keep whitespace-pre-line text-[30px]"
            style={{ color: TEXT, textShadow: `0 0 24px ${NEON}55`, ...(b.titleFontSize ? { fontSize: `${b.titleFontSize}px` } : {}) }}
          >
            {b.title || b.subtitle || "주일 예배"}
          </h1>
          {preacher && <p className="text-[15px] font-semibold mt-2" style={{ color: SUB }}>{preacher}</p>}
        </div>
      </div>

      <div className="px-3 space-y-3">
        {b.churchLogoEnabled !== false && b.churchLogo && (
          <div className="rounded-3xl py-7 px-6 flex items-center justify-center bg-white/95">
            <img src={b.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(b.churchLogoSize)} w-auto max-w-full object-contain`} />
          </div>
        )}

        {(b.prayer || b.nextPrayer) && (
          <div className="grid grid-cols-2 gap-3">
            {[["금주 기도", b.prayer, NEON], ["다음주 기도", b.nextPrayer, VIOLET]].map(([k, v, c], i) => (
              <div key={i} className="rounded-3xl px-4 py-4 border" style={{ backgroundColor: CARD, borderColor: LINE }}>
                <p className="text-[13px] font-bold mb-1" style={{ color: c }}>{k}</p>
                <p className="text-[17px] font-black truncate" style={{ color: TEXT }}>{v || "-"}</p>
              </div>
            ))}
          </div>
        )}

        {b.youtubeId && (
          <Card pv="praise" className="!py-0">
            <a {...praiseLink(b, praiseHref, navigate)} className="flex items-center gap-3.5 py-4">
              <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: NEON, boxShadow: glow(NEON) }}>
                <Play className="w-5 h-5 ml-0.5" style={{ color: BG }} fill={BG} />
              </span>
              <span className="flex-1">
                <span className="block text-[17px] font-black" style={{ color: TEXT }}>이번 주 찬양 듣기</span>
                <span className="block text-[13px] mt-0.5" style={{ color: MUTED }}>예배 전에 미리 들어 보세요</span>
              </span>
              <ChevronRight className="w-5 h-5" style={{ color: MUTED }} />
            </a>
            {hymns.length > 0 && (
              <>
                <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center py-3.5 border-t" style={{ borderColor: LINE }}>
                  <span className="flex-1 text-left text-[14px] font-bold" style={{ color: NEON }}>{showAllHymns ? "접기" : `찬양 더보기 ${hymns.length}곡`}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showAllHymns ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                </button>
                {showAllHymns && (
                  <div className="pb-5 flex gap-3 overflow-x-auto snap-x">
                    {hymns.map((h) => (
                      <a key={h.id} href={`https://www.youtube.com/watch?v=${h.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start">
                        <img src={`https://img.youtube.com/vi/${h.youtubeId}/mqdefault.jpg`} alt={h.title || "찬양 영상"} className="w-full aspect-video object-cover rounded-xl" loading="lazy" />
                        <p className="text-[13px] font-semibold mt-2 leading-snug line-clamp-2" style={{ color: SUB }}>{h.title || "찬양 영상"}</p>
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        )}

        {visibleSections(b).length > 0 && (
          <Card pv="order">
            <H right={b.specialSunday ? <span className="text-[13px] font-bold shrink-0" style={{ color: VIOLET }}>{b.specialSunday}</span> : undefined}>예배 순서</H>
            {visibleSections(b).map((s: any, i: number) => (
              <button key={i} type="button" onClick={() => hasContent(s) && setSelectedSection(s)} disabled={!hasContent(s)} className="w-full text-left py-3 flex items-start gap-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
                <span className="text-[14px] font-black tabular-nums w-6 shrink-0 pt-0.5" style={{ color: NEON }}>{String(i + 1).padStart(2, "0")}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-[16px] font-bold flex items-center gap-1" style={{ color: TEXT }}>
                    {s.label}{hasContent(s) && <ChevronRight className="w-4 h-4" style={{ color: NEON }} />}
                  </p>
                  {s.preview && String(s.preview).trim() && <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-0.5" style={{ color: MUTED }}>{s.preview}</p>}
                </div>
                <span className="text-[15px] font-semibold text-right max-w-[42%] break-keep" style={{ color: SUB }}>{s.value || "-"}</span>
              </button>
            ))}
          </Card>
        )}

        {services.length > 0 && (
          <Card pv="time">
            <H color={VIOLET}>예배 시간</H>
            {services.map((s, i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
                <div className="min-w-0">
                  <p className="text-[16px] font-bold" style={{ color: TEXT }}>{s.name}</p>
                  {s.location && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{s.location}</p>}
                </div>
                {s.time && <p className="text-[17px] font-black shrink-0" style={{ color: NEON, textShadow: glow(NEON) }}>{s.time}</p>}
              </div>
            ))}
          </Card>
        )}

        {weekday.length > 0 && (
          <section data-pv="evening weekday" className="rounded-3xl px-5 py-6" style={{ background: `linear-gradient(150deg, #241B48, #12122A)` }}>
            <H color={VIOLET}>이번 주 예배</H>
            {weekday.map((w) => (
              <div key={w.key} className="py-3.5 border-t first:border-t-0 first:pt-0" style={{ borderColor: LINE }}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[16px] font-black" style={{ color: TEXT }}>{w.name}</p>
                  {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: VIOLET }}>{w.time}</p>}
                </div>
                {w.title && <p className="text-[15px] font-semibold mt-1 break-keep" style={{ color: SUB }}>{w.title}</p>}
                {(w.scripture || w.preacher) && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
              </div>
            ))}
          </section>
        )}

        {b.authorId && <div className="empty:hidden"><RetreatBanner ownerId={b.authorId} tone="ivory" /></div>}

        {hasNews(b) && (
          <Card pv="news">
            <H>교회 소식</H>
            {b.announcementsIntro && <p className="mb-2 whitespace-pre-line text-[15px] font-semibold leading-relaxed" style={{ color: TEXT }}>{b.announcementsIntro}</p>}
            {(b.announcements || []).map((a: any, i: number) => {
              const t = String(a.title || "").trim();
              return (
                <div key={i} className="py-3.5 border-t first:border-t-0" style={{ borderColor: LINE }}>
                  {t && <h4 className="text-[16px] font-black mb-1" style={{ color: TEXT }}>{t}</h4>}
                  {a.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: t ? SUB : TEXT }}>{a.content}</p>}
                </div>
              );
            })}
          </Card>
        )}

        {guides.length > 0 && (
          <Card pv="guide">
            <H color={VIOLET}>{String(b.guidesTitle || "").trim() || "고정 안내"}</H>
            {guides.map((g, i) => (
              <div key={i} className="py-3.5 border-t first:border-t-0 first:pt-0" style={{ borderColor: LINE }}>
                {g.title && <h4 className="text-[16px] font-black mb-1" style={{ color: TEXT }}>{g.title}</h4>}
                {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : TEXT} btnColor={NEON} />}
              </div>
            ))}
          </Card>
        )}

        {scheduleOf(b).length > 0 && (
          <Card pv="schedule">
            <H>일정표</H>
            <div className="space-y-2.5">
              {scheduleOf(b).map((url, i) => (
                <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl">
                  <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
                </a>
              ))}
              <p className="text-center text-[12px]" style={{ color: MUTED }}>사진을 누르면 크게 볼 수 있어요</p>
            </div>
          </Card>
        )}

        {hasOffering(b) && (
          <Card pv="offering">
            <H>온라인 헌금</H>
            <p className="text-[14px] font-semibold" style={{ color: MUTED }}>{b.bankName || "헌금 계좌"}{b.accountHolder ? ` · 예금주 ${b.accountHolder}` : ""}</p>
            <p className="text-[22px] font-black tracking-tight select-all mt-1 mb-4" style={{ color: TEXT }}>{accountText(b)}</p>
            <button
              type="button"
              onClick={() => handleCopyAccount(accountText(b))}
              className="w-full h-12 rounded-2xl font-black text-[15px] flex items-center justify-center gap-2"
              style={copied ? { backgroundColor: "transparent", color: NEON, border: `2px solid ${NEON}` } : { backgroundColor: NEON, color: BG, boxShadow: glow(NEON) }}
            >
              {copied ? <><Check className="w-4 h-4" /> 복사했어요</> : <><Copy className="w-4 h-4" /> 계좌번호 복사</>}
            </button>
          </Card>
        )}

        {hasSharing(b) && (() => {
          const ids = b.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
          const allOpen = ids.every((id: string) => expandedQuestionIds.has(id));
          return (
            <Card pv="sharing">
              <H color={VIOLET} right={<button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(ids))} className="text-[13px] font-bold shrink-0" style={{ color: NEON }}>{allOpen ? "모두 접기" : "모두 펴기"}</button>}>
                {String(b.sharingTitle || "").trim() || "말씀 적용 질문"}
              </H>
              {b.sharingQuestions.map((q: any, i: number) => {
                const id = q?.id || String(i);
                const open = expandedQuestionIds.has(id);
                return (
                  <div key={id} className="py-3.5 border-t first:border-t-0" style={{ borderColor: LINE }}>
                    <button type="button" onClick={() => toggleQuestion(id)} className="w-full flex items-start gap-3 text-left">
                      <span className="text-[15px] font-black shrink-0" style={{ color: VIOLET }}>Q{i + 1}</span>
                      <p className="flex-1 text-[16px] font-bold leading-snug break-keep" style={{ color: TEXT }}>{q?.title || "제목 없음"}</p>
                      <ChevronDown className={`w-5 h-5 shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                    </button>
                    <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!open}>
                      <div className="min-h-0 overflow-hidden">
                        <div className="pt-3 space-y-2.5">
                          {q?.quote && <p className="text-[14px] font-semibold leading-relaxed break-keep pl-3 border-l-2" style={{ color: NEON, borderColor: NEON }}>{q.quote}</p>}
                          {q?.content && <p className="text-[15px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </Card>
          );
        })()}

        {hasMotto(b) && (
          <section data-pv="motto" className="rounded-3xl px-6 py-8 text-center border" style={{ backgroundColor: CARD, borderColor: `${NEON}55`, boxShadow: `inset 0 0 30px ${NEON}14` }}>
            <p className="text-[13px] font-bold mb-3" style={{ color: NEON }}>{mottoLabel(b)}</p>
            <p className="text-[18px] font-bold leading-relaxed whitespace-pre-line break-keep" style={{ color: TEXT }}>{b.mottoText}</p>
            {b.mottoReference && <p className="text-[13px] font-semibold mt-3" style={{ color: VIOLET }}>{b.mottoReference}</p>}
          </section>
        )}
      </div>

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={b.authorId} templateId={b.bulletinTemplate} enabled={b.pastoralColumnsEnabled === true} />}
    </div>
  );
}
