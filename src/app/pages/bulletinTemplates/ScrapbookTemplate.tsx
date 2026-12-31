// (2026-12-23) "스크랩북형" 커스텀 디자인 템플릿 — 손으로 붙인 듯한 콜라주.
// 크라프트지 바탕 위에 폴라로이드 사진, 마스킹테이프로 붙인 메모지, 노란 포스트잇.
// 기울기는 ±1도만 줘서 글씨는 반듯하게 읽힌다.
import { useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import { Copy, Check, ChevronRight, ChevronDown, Music } from "lucide-react";
import { FixedGuideBody } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";
import {
  type TemplateProps, getPreacher, getWeekday, getServices, visibleSections, hasContent, hasNews, hasOffering,
  accountText, hasSharing, hasMotto, mottoLabel, guidesOf, scheduleOf, extraHymnsOf, praiseLink,
} from "./templateShared";

const PAPER = "#EFE5D3"; // 크라프트지
const NOTE = "#FFFDF7"; // 메모지
const INK = "#2E2619";
const SUB = "#5A4E3C";
const MUTED = "#8F8170";
const BROWN = "#8A6D3B";
const TAPES = ["rgba(240,194,123,.75)", "rgba(156,175,136,.7)", "rgba(224,168,143,.75)", "rgba(150,180,210,.7)"];

// 테이프로 붙인 메모지. tilt는 -1, 0, 1 중 하나
function Note({ children, pv, tilt = 0, tape = 0, bg = NOTE, className = "" }: { children: React.ReactNode; pv?: string; tilt?: number; tape?: number; bg?: string; className?: string }) {
  return (
    <section data-pv={pv} className={`relative px-5 pt-7 pb-6 ${className}`} style={{ backgroundColor: bg, transform: `rotate(${tilt}deg)`, boxShadow: "0 2px 6px rgba(70,50,20,.12)" }}>
      <span className="absolute -top-3 left-1/2 w-24 h-6 -translate-x-1/2" style={{ backgroundColor: TAPES[tape % TAPES.length], transform: `translateX(-50%) rotate(${tilt ? -tilt * 3 : 2}deg)` }} />
      {children}
    </section>
  );
}

function H({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h3 className="text-[20px] font-black" style={{ color: INK }}>
        <span className="px-1" style={{ background: "linear-gradient(transparent 58%, rgba(240,194,123,.6) 58%)" }}>{children}</span>
      </h3>
      {right}
    </div>
  );
}

export function ScrapbookTemplate({ bulletin: b, bulletinId, praiseHref, expandedQuestionIds, toggleQuestion, setExpandedQuestionIds, setSelectedSection, copied, handleCopyAccount }: TemplateProps) {
  const navigate = useNavigate();
  const [showAllHymns, setShowAllHymns] = useState(false);
  const preacher = getPreacher(b);
  const weekday = getWeekday(b);
  const services = getServices(b);
  const guides = guidesOf(b);
  const hymns = extraHymnsOf(b);
  let n = 0;
  const tilt = () => [-1, 1, 0][n++ % 3];

  return (
    <div className="pb-8" style={{ backgroundColor: PAPER, backgroundImage: "radial-gradient(rgba(120,90,40,.10) 1px, transparent 1px)", backgroundSize: "14px 14px" }}>
      {/* 폴라로이드 표지 */}
      <div className="px-6 pt-8">
        <div className="bg-white p-3 pb-5 mx-auto" style={{ transform: "rotate(-1.5deg)", boxShadow: "0 6px 16px rgba(70,50,20,.18)" }}>
          <div className="aspect-[4/5] bg-cover bg-center" style={{ backgroundImage: `url(${b.backgroundImage || "/stayon_kakao_pr.png"})` }} />
          <p className="text-center text-[15px] font-bold mt-3" style={{ color: SUB }}>{b.date}</p>
        </div>
      </div>

      <div className="px-5 pt-8 space-y-7">
        {/* 제목 메모 */}
        <Note tilt={1} tape={0}>
          {b.churchLogoEnabled !== false && b.churchLogo && (
            <img src={b.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(b.churchLogoSize)} w-auto max-w-[70%] object-contain mb-4`} />
          )}
          {b.scripture && <p className="text-[14px] font-bold mb-1.5 whitespace-pre-line" style={{ color: BROWN }}>{b.scripture}</p>}
          <h1 className="text-[27px] font-black leading-snug break-keep whitespace-pre-line" style={{ color: INK, ...(b.titleFontSize ? { fontSize: `${b.titleFontSize}px` } : {}) }}>
            {b.title || b.subtitle || "주일 예배"}
          </h1>
          {preacher && <p className="text-[15px] font-semibold mt-2" style={{ color: SUB }}>{preacher}</p>}
          {(b.prayer || b.nextPrayer) && (
            <div className="flex gap-5 mt-4 pt-4 border-t border-dashed text-[14px]" style={{ borderColor: "#D8CBB3" }}>
              {b.prayer && <p style={{ color: MUTED }}>금주 기도 <b className="ml-1" style={{ color: INK }}>{b.prayer}</b></p>}
              {b.nextPrayer && <p style={{ color: MUTED }}>다음주 기도 <b className="ml-1" style={{ color: INK }}>{b.nextPrayer}</b></p>}
            </div>
          )}
        </Note>

        {/* 찬양 — 카세트 라벨 느낌의 띠 */}
        {b.youtubeId && (
          <div data-pv="praise" style={{ transform: "rotate(-0.5deg)" }}>
            <a {...praiseLink(b, praiseHref, navigate)} className="flex items-center gap-3 px-5 py-4" style={{ backgroundColor: "#2E2619", boxShadow: "0 2px 6px rgba(70,50,20,.2)" }}>
              <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "#F0C27B" }}>
                <Music className="w-5 h-5" style={{ color: INK }} />
              </span>
              <span className="flex-1 text-[17px] font-black text-white">이번 주 찬양 듣기</span>
              <ChevronRight className="w-5 h-5 text-white/50" />
            </a>
            {hymns.length > 0 && (
              <div style={{ backgroundColor: NOTE }}>
                <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center px-5 py-3">
                  <span className="flex-1 text-left text-[14px] font-bold" style={{ color: BROWN }}>{showAllHymns ? "접기" : `찬양 더보기 ${hymns.length}곡`}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showAllHymns ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                </button>
                {showAllHymns && (
                  <div className="px-5 pb-4 flex gap-3 overflow-x-auto snap-x">
                    {hymns.map((h) => (
                      <a key={h.id} href={`https://www.youtube.com/watch?v=${h.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start bg-white p-1.5 pb-2" style={{ boxShadow: "0 1px 3px rgba(70,50,20,.15)" }}>
                        <img src={`https://img.youtube.com/vi/${h.youtubeId}/mqdefault.jpg`} alt={h.title || "찬양 영상"} className="w-full aspect-video object-cover" loading="lazy" />
                        <p className="text-[13px] font-semibold mt-1.5 leading-snug line-clamp-2" style={{ color: INK }}>{h.title || "찬양 영상"}</p>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 예배 순서 — 줄 노트 */}
        {visibleSections(b).length > 0 && (
          <Note pv="order" tilt={tilt()} tape={1}>
            <H right={b.specialSunday ? <span className="text-[13px] font-bold shrink-0" style={{ color: BROWN }}>{b.specialSunday}</span> : undefined}>예배 순서</H>
            <div>
              {visibleSections(b).map((s: any, i: number) => (
                <button key={i} type="button" onClick={() => hasContent(s) && setSelectedSection(s)} disabled={!hasContent(s)} className="w-full text-left py-3 flex items-start gap-3 border-t border-dashed first:border-t-0" style={{ borderColor: "#D8CBB3" }}>
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-bold flex items-center gap-1" style={{ color: INK }}>
                      {s.label}{hasContent(s) && <ChevronRight className="w-4 h-4" style={{ color: BROWN }} />}
                    </p>
                    {s.preview && String(s.preview).trim() && <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-0.5" style={{ color: MUTED }}>{s.preview}</p>}
                  </div>
                  <span className="text-[15px] font-semibold text-right max-w-[45%] break-keep" style={{ color: SUB }}>{s.value || "-"}</span>
                </button>
              ))}
            </div>
          </Note>
        )}

        {/* 예배 시간 — 티켓 조각들 */}
        {services.length > 0 && (
          <Note pv="time" tilt={tilt()} tape={2}>
            <H>예배 시간</H>
            <div className="grid grid-cols-2 gap-2.5">
              {services.map((s, i) => (
                <div key={i} className="px-3.5 py-3 border-2 border-dashed" style={{ borderColor: "#D8CBB3" }}>
                  <p className="text-[13px] font-semibold" style={{ color: MUTED }}>{s.name}</p>
                  {s.time && <p className="text-[18px] font-black mt-0.5" style={{ color: INK }}>{s.time}</p>}
                  {s.location && <p className="text-[12px] mt-0.5" style={{ color: MUTED }}>{s.location}</p>}
                </div>
              ))}
            </div>
          </Note>
        )}

        {weekday.length > 0 && (
          <Note pv="evening weekday" tilt={tilt()} tape={3}>
            <H>이번 주 예배</H>
            {weekday.map((w) => (
              <div key={w.key} className="py-3 border-t border-dashed first:border-t-0 first:pt-0" style={{ borderColor: "#D8CBB3" }}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[16px] font-black" style={{ color: INK }}>{w.name}</p>
                  {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: BROWN }}>{w.time}</p>}
                </div>
                {w.title && <p className="text-[15px] font-semibold mt-1 break-keep" style={{ color: SUB }}>{w.title}</p>}
                {(w.scripture || w.preacher) && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
              </div>
            ))}
          </Note>
        )}

        {b.authorId && <div className="empty:hidden"><RetreatBanner ownerId={b.authorId} tone="ivory" /></div>}

        {/* 교회 소식 */}
        {hasNews(b) && (
          <Note pv="news" tilt={tilt()} tape={0}>
            <H>교회 소식</H>
            {b.announcementsIntro && <p className="mb-2 whitespace-pre-line text-[15px] font-semibold leading-relaxed" style={{ color: INK }}>{b.announcementsIntro}</p>}
            {(b.announcements || []).map((a: any, i: number) => {
              const t = String(a.title || "").trim();
              return (
                <div key={i} className="py-3 border-t border-dashed first:border-t-0" style={{ borderColor: "#D8CBB3" }}>
                  {t && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>📌 {t}</h4>}
                  {a.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: t ? SUB : INK }}>{a.content}</p>}
                </div>
              );
            })}
          </Note>
        )}

        {guides.length > 0 && (
          <Note pv="guide" tilt={tilt()} tape={1}>
            <H>{String(b.guidesTitle || "").trim() || "고정 안내"}</H>
            {guides.map((g, i) => (
              <div key={i} className="py-3 border-t border-dashed first:border-t-0 first:pt-0" style={{ borderColor: "#D8CBB3" }}>
                {g.title && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>{g.title}</h4>}
                {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : INK} btnColor={BROWN} />}
              </div>
            ))}
          </Note>
        )}

        {scheduleOf(b).length > 0 && (
          <div data-pv="schedule" className="space-y-4">
            {scheduleOf(b).map((url, i) => (
              <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block bg-white p-2.5" style={{ transform: `rotate(${i % 2 ? 1 : -1}deg)`, boxShadow: "0 3px 10px rgba(70,50,20,.15)" }}>
                <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
              </a>
            ))}
            <p className="text-center text-[12px]" style={{ color: MUTED }}>사진을 누르면 크게 볼 수 있어요</p>
          </div>
        )}

        {/* 헌금 — 봉투 */}
        {hasOffering(b) && (
          <Note pv="offering" tilt={tilt()} tape={2} bg="#F6EBD6">
            <H>온라인 헌금</H>
            <p className="text-[14px] font-semibold" style={{ color: MUTED }}>{b.bankName || "헌금 계좌"}{b.accountHolder ? ` · 예금주 ${b.accountHolder}` : ""}</p>
            <p className="text-[21px] font-black tracking-tight select-all mt-1 mb-4" style={{ color: INK }}>{accountText(b)}</p>
            <button type="button" onClick={() => handleCopyAccount(accountText(b))} className="w-full h-12 font-bold text-[15px] flex items-center justify-center gap-2 text-white" style={{ backgroundColor: copied ? "#9CAF88" : BROWN }}>
              {copied ? <><Check className="w-4 h-4" /> 복사했어요</> : <><Copy className="w-4 h-4" /> 계좌번호 복사</>}
            </button>
          </Note>
        )}

        {/* 나눔 질문 */}
        {hasSharing(b) && (() => {
          const ids = b.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
          const allOpen = ids.every((id: string) => expandedQuestionIds.has(id));
          return (
            <Note pv="sharing" tilt={tilt()} tape={3}>
              <H right={<button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(ids))} className="text-[13px] font-bold shrink-0" style={{ color: BROWN }}>{allOpen ? "모두 접기" : "모두 펴기"}</button>}>
                {String(b.sharingTitle || "").trim() || "말씀 적용 질문"}
              </H>
              {b.sharingQuestions.map((q: any, i: number) => {
                const id = q?.id || String(i);
                const open = expandedQuestionIds.has(id);
                return (
                  <div key={id} className="py-3 border-t border-dashed first:border-t-0" style={{ borderColor: "#D8CBB3" }}>
                    <button type="button" onClick={() => toggleQuestion(id)} className="w-full flex items-start gap-3 text-left">
                      <span className="text-[15px] font-black shrink-0" style={{ color: BROWN }}>Q{i + 1}</span>
                      <p className="flex-1 text-[16px] font-bold leading-snug break-keep" style={{ color: INK }}>{q?.title || "제목 없음"}</p>
                      <ChevronDown className={`w-5 h-5 shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                    </button>
                    <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!open}>
                      <div className="min-h-0 overflow-hidden">
                        <div className="pt-3 space-y-2.5">
                          {q?.quote && <p className="text-[14px] font-semibold leading-relaxed break-keep px-3 py-2.5" style={{ backgroundColor: "#FFF4C2", color: INK }}>{q.quote}</p>}
                          {q?.content && <p className="text-[15px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </Note>
          );
        })()}

        {/* 표어 — 노란 포스트잇 */}
        {hasMotto(b) && (
          <section data-pv="motto" className="px-6 py-7 mx-4" style={{ backgroundColor: "#FFE98A", transform: "rotate(1.5deg)", boxShadow: "0 4px 10px rgba(70,50,20,.15)" }}>
            <p className="text-[13px] font-black mb-2" style={{ color: BROWN }}>{mottoLabel(b)}</p>
            <p className="text-[18px] font-bold leading-relaxed whitespace-pre-line break-keep" style={{ color: INK }}>{b.mottoText}</p>
            {b.mottoReference && <p className="text-[13px] font-bold mt-3" style={{ color: BROWN }}>{b.mottoReference}</p>}
          </section>
        )}
      </div>

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={b.authorId} templateId={b.bulletinTemplate} enabled={b.pastoralColumnsEnabled === true} />}
    </div>
  );
}
