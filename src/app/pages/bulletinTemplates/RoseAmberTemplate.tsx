// (2026-12-23) "로즈 앰버" 커스텀 디자인 템플릿 — 매거진형.
// 잡지 지면처럼: 사진은 글씨 없이 크게, 제목은 사진 아래 큰 글씨로. 섹션은 카드 없이
// 얇은 선과 큰 번호(01, 02…)로 나뉘고, 본문은 넉넉한 줄간격으로 읽힌다.
// 데이터·동작은 WarmIvoryTemplate.tsx와 똑같다.
import { useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import { Copy, Check, ChevronRight, ChevronDown, Play, Pin, Quote } from "lucide-react";
import { FixedGuideBody, cleanGuides } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";

interface RoseAmberTemplateProps {
  bulletin: any;
  bulletinId?: string;
  praiseHref?: string;
  expandedQuestionIds: Set<string>;
  toggleQuestion: (id: string) => void;
  setExpandedQuestionIds: (ids: Set<string>) => void;
  setSelectedSection: (section: any) => void;
  copied: boolean;
  handleCopyAccount: (text: string) => void;
}

const ROSE = "#B8634F"; // 로즈(글씨용으로 살짝 짙게)
const AMBER = "#F0C27B";
const PAGE_BG = "#FBF4EF";
const LINE = "#EBDDD4";
const INK = "#2A1D19";
const SUB = "#5B4A44";
const MUTED = "#9A867E";

// 잡지 섹션 머리: 큰 번호 + 제목 + 얇은 선
function Head({ no, title, right }: { no: string; title: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-end gap-3 min-w-0">
          <span className="text-[40px] leading-none font-black tabular-nums" style={{ color: AMBER }}>{no}</span>
          <h3 className="text-[21px] font-black tracking-tight pb-0.5 truncate" style={{ color: INK }}>{title}</h3>
        </div>
        {right}
      </div>
      <div className="h-[2px] mt-3" style={{ background: `linear-gradient(90deg, ${ROSE}, ${AMBER} 40%, ${LINE} 40%)` }} />
    </div>
  );
}

export function RoseAmberTemplate({
  bulletin,
  bulletinId,
  praiseHref,
  expandedQuestionIds,
  toggleQuestion,
  setExpandedQuestionIds,
  setSelectedSection,
  copied,
  handleCopyAccount,
}: RoseAmberTemplateProps) {
  const navigate = useNavigate();
  const headerBgImage = bulletin.backgroundImage || "/stayon_kakao_pr.png";
  const [showAllHymns, setShowAllHymns] = useState(false);
  const preacher = (() => {
    const s = (bulletin.sections || []).find((x: any) => x.label === "설교");
    return s?.value || bulletin.preacher || (bulletin.title && bulletin.subtitle ? bulletin.subtitle : null);
  })();
  let seq = 0;
  const no = () => String(++seq).padStart(2, "0");

  const weekday = [
    bulletin.sundayEveningService?.enabled !== false && bulletin.sundayEveningService && !bulletin.sundayEveningService.isCanceled && {
      key: "evening", name: bulletin.sundayEveningService.name || "주일 오후 예배", time: bulletin.sundayEveningService.time,
      preacher: bulletin.sundayEveningService.preacher, title: bulletin.sundayEveningService.title, scripture: bulletin.sundayEveningService.scripture,
    },
    ...(["wednesday", "friday", "dawn"] as const).map((k) => {
      const v = bulletin.midweekServices?.enabled !== false && bulletin.midweekServices?.[k];
      if (!v) return null;
      const fallback = k === "wednesday" ? "수요 예배" : k === "friday" ? "금요 모임" : "새벽기도";
      return { key: k, name: v.name || fallback, time: v.dateTime, preacher: v.preacher, title: v.title, scripture: v.scripture };
    }),
  ].filter((x: any) => x && (x.title || x.time)) as { key: string; name: string; time?: string; preacher?: string; title?: string; scripture?: string }[];
  const guides = cleanGuides(bulletin.guides);
  const sec = "px-6 py-9";

  return (
    <div style={{ backgroundColor: PAGE_BG }} className="pb-6">
      {/* 표지 사진 — 글씨 없이 사진만 크게 */}
      <div className="relative h-[56svh] min-h-[340px] bg-cover bg-center" style={{ backgroundImage: `url(${headerBgImage})` }}>
        {bulletin.date && (
          <span className="absolute left-5 top-5 text-[12px] font-bold px-3 py-1.5 rounded-full" style={{ backgroundColor: "rgba(251,244,239,.92)", color: INK }}>
            {bulletin.date}
          </span>
        )}
      </div>

      {/* 표지 제목 — 잡지 커버 기사처럼 */}
      <div className="px-6 pt-8 pb-9 border-b" style={{ borderColor: LINE }}>
        {bulletin.scripture && <p className="text-[14px] font-bold mb-3 whitespace-pre-line" style={{ color: ROSE }}>{bulletin.scripture}</p>}
        <h1
          className="font-black leading-[1.25] break-keep whitespace-pre-line text-[32px] tracking-tight"
          style={{ color: INK, ...(bulletin.titleFontSize ? { fontSize: `${bulletin.titleFontSize}px` } : {}) }}
        >
          {bulletin.title || bulletin.subtitle || "주일 예배"}
        </h1>
        <div className="flex items-center gap-3 mt-5">
          <span className="w-8 h-[3px] rounded-full" style={{ backgroundColor: AMBER }} />
          {preacher && <p className="text-[15px] font-bold" style={{ color: SUB }}>{preacher}</p>}
        </div>
        {(bulletin.prayer || bulletin.nextPrayer) && (
          <div className="flex gap-6 mt-6 text-[14px]">
            {bulletin.prayer && <p style={{ color: MUTED }}>금주 기도 <b className="ml-1" style={{ color: INK }}>{bulletin.prayer}</b></p>}
            {bulletin.nextPrayer && <p style={{ color: MUTED }}>다음주 기도 <b className="ml-1" style={{ color: INK }}>{bulletin.nextPrayer}</b></p>}
          </div>
        )}
      </div>

      {bulletin.churchLogoEnabled !== false && bulletin.churchLogo && (
        <div className="py-8 px-6 flex items-center justify-center border-b" style={{ borderColor: LINE }}>
          <img src={bulletin.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(bulletin.churchLogoSize)} w-auto max-w-full object-contain`} />
        </div>
      )}

      {/* 예배 순서 */}
      {bulletin.sections && bulletin.sections.length > 0 && (
        <section data-pv="order" className={sec}>
          <Head no={no()} title="예배 순서" right={bulletin.specialSunday ? <span className="text-[13px] font-bold shrink-0 pb-1" style={{ color: ROSE }}>{bulletin.specialSunday}</span> : undefined} />
          {bulletin.sections.filter((s: any) => !s.hidden).map((section: any, index: number) => {
            const hasContent = section.content && section.content.trim() !== "";
            return (
              <button
                type="button"
                key={index}
                onClick={() => hasContent && setSelectedSection(section)}
                disabled={!hasContent}
                className="w-full text-left py-3.5 flex items-start gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-[17px] font-bold flex items-center gap-1" style={{ color: INK }}>
                    {section.label}
                    {hasContent && <ChevronRight className="w-4 h-4" style={{ color: ROSE }} />}
                  </p>
                  {section.preview && section.preview.trim() !== "" && (
                    <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-1" style={{ color: MUTED }}>{section.preview}</p>
                  )}
                </div>
                <span className="text-[15px] font-semibold text-right max-w-[42%] break-keep pt-0.5" style={{ color: SUB }}>{section.value || "-"}</span>
              </button>
            );
          })}
        </section>
      )}

      {/* 찬양 — 잡지 속 띠 광고처럼 한 줄 */}
      {bulletin.youtubeId && (
        <section data-pv="praise" className="mx-6 mb-2 rounded-2xl overflow-hidden" style={{ backgroundColor: INK }}>
          <a
            href={praiseHref || (bulletin.youtubeId.startsWith("http") ? bulletin.youtubeId : `https://www.youtube.com/results?search_query=${bulletin.youtubeId}`)}
            {...(praiseHref ? { onClick: (e: { preventDefault: () => void }) => { e.preventDefault(); navigate(praiseHref); } } : { target: "_blank", rel: "noreferrer" })}
            className="flex items-center gap-4 px-5 py-5"
          >
            <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: AMBER }}>
              <Play className="w-5 h-5 ml-0.5" style={{ color: INK }} fill={INK} />
            </span>
            <span className="flex-1">
              <span className="block text-[16px] font-black text-white">이번 주 찬양 듣기</span>
              <span className="block text-[13px] mt-0.5" style={{ color: "rgba(255,255,255,.6)" }}>예배 전에 미리 들어 보세요</span>
            </span>
            <ChevronRight className="w-5 h-5 text-white/50" />
          </a>
          {bulletin.extraHymnsEnabled && Array.isArray(bulletin.extraHymns) && bulletin.extraHymns.length > 0 && (
            <>
              <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center px-5 py-3.5 border-t border-white/10">
                <span className="flex-1 text-left text-[14px] font-bold" style={{ color: AMBER }}>{showAllHymns ? "접기" : `찬양 더보기 ${bulletin.extraHymns.length}곡`}</span>
                <ChevronDown className={`w-4 h-4 text-white/50 transition-transform ${showAllHymns ? "rotate-180" : ""}`} />
              </button>
              {showAllHymns && (
                <div className="px-5 pb-5 flex gap-3 overflow-x-auto snap-x snap-mandatory">
                  {bulletin.extraHymns.map((hymn: { id: string; youtubeId: string; title: string }) => (
                    <a key={hymn.id} href={`https://www.youtube.com/watch?v=${hymn.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start">
                      <div className="rounded-lg overflow-hidden aspect-video bg-white/10">
                        <img src={`https://img.youtube.com/vi/${hymn.youtubeId}/mqdefault.jpg`} alt={hymn.title || "찬양 영상"} className="w-full h-full object-cover" loading="lazy" />
                      </div>
                      <p className="text-[13px] font-semibold mt-2 leading-snug line-clamp-2 text-white/85">{hymn.title || "찬양 영상"}</p>
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* 예배 시간 */}
      {bulletin.sundayServices && bulletin.sundayServices.length > 0 && (
        <section data-pv="time" className={sec}>
          <Head no={no()} title="예배 시간" />
          <div className="grid grid-cols-2 gap-x-5 gap-y-5">
            {bulletin.sundayServices.map((service: any, index: number) => {
              let name = "", time = "", location = "";
              if (typeof service === "string") {
                const p = service.split(",").map((s: string) => s.trim());
                name = p[0] || "주일 예배"; time = p[1] || ""; location = p[2] || "";
              } else if (service) {
                name = service.name || "주일 예배"; time = service.time || ""; location = service.location || "";
              }
              return (
                <div key={index} className="pl-3 border-l-[3px]" style={{ borderColor: AMBER }}>
                  <p className="text-[14px] font-semibold" style={{ color: MUTED }}>{name}</p>
                  {time && <p className="text-[19px] font-black mt-0.5" style={{ color: INK }}>{time}</p>}
                  {location && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{location}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {bulletin.authorId && <div className="px-6 empty:hidden"><RetreatBanner ownerId={bulletin.authorId} tone="ivory" /></div>}

      {/* 교회 소식 — 기사 목록처럼 */}
      {(bulletin.announcementsIntro || (bulletin.announcements && bulletin.announcements.length > 0)) && (
        <section data-pv="news" className={sec}>
          <Head no={no()} title="교회 소식" />
          {bulletin.announcementsIntro && <p className="mb-5 whitespace-pre-line text-[16px] font-semibold leading-relaxed" style={{ color: INK }}>{bulletin.announcementsIntro}</p>}
          <div className="space-y-6">
            {(bulletin.announcements || []).map((ann: any, index: number) => {
              const t = String(ann.title || "").trim();
              return (
                <article key={index}>
                  {t && <h4 className="text-[18px] font-black leading-snug break-keep mb-1.5" style={{ color: INK }}>{t}</h4>}
                  {ann.content && <p className="text-[15px] leading-[1.75] whitespace-pre-wrap" style={{ color: SUB }}>{ann.content}</p>}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 고정 안내 */}
      {guides.length > 0 && (
        <section data-pv="guide" className={sec}>
          <Head no={no()} title={String(bulletin.guidesTitle || "").trim() || "고정 안내"} />
          <div className="space-y-5">
            {guides.map((g, i) => (
              <div key={i}>
                {g.title && (
                  <div className="flex items-center gap-2 mb-1.5">
                    <Pin className="w-4 h-4 shrink-0" style={{ color: ROSE }} />
                    <h4 className="text-[17px] font-black" style={{ color: INK }}>{g.title}</h4>
                  </div>
                )}
                {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : INK} btnColor={ROSE} className={g.title ? "pl-6" : ""} />}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 일정표 */}
      {Array.isArray(bulletin.scheduleImages) && bulletin.scheduleImages.length > 0 && (
        <section data-pv="schedule" className={sec}>
          <Head no={no()} title="일정표" />
          <div className="space-y-2.5">
            {bulletin.scheduleImages.map((url: string, i: number) => (
              <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl">
                <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
              </a>
            ))}
            <p className="text-center text-[12px]" style={{ color: MUTED }}>사진을 누르면 크게 볼 수 있어요</p>
          </div>
        </section>
      )}

      {/* 오후 · 주중 예배 — 로즈 바탕 지면 */}
      {weekday.length > 0 && (
        <section data-pv="evening weekday" className="px-6 py-9" style={{ background: `linear-gradient(160deg, ${ROSE}, #9A4C3B)` }}>
          <div className="flex items-end gap-3 mb-5">
            <span className="text-[40px] leading-none font-black tabular-nums" style={{ color: AMBER }}>{no()}</span>
            <h3 className="text-[21px] font-black text-white pb-0.5">이번 주 예배</h3>
          </div>
          <div className="space-y-5">
            {weekday.map((w) => (
              <div key={w.key} className="pt-5 border-t border-white/20 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[17px] font-black text-white">{w.name}</p>
                  {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: AMBER }}>{w.time}</p>}
                </div>
                {w.title && <p className="text-[15px] font-semibold mt-1.5 break-keep text-white/90">{w.title}</p>}
                {(w.scripture || w.preacher) && <p className="text-[13px] mt-1 text-white/60">{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 헌금 */}
      {(bulletin.offeringAccount || bulletin.accountNumber || bulletin.bankName) && (
        <section data-pv="offering" className={sec}>
          <Head no={no()} title="온라인 헌금" />
          <p className="text-[14px] font-semibold" style={{ color: MUTED }}>
            {bulletin.bankName || "헌금 계좌"}{bulletin.accountHolder ? ` · 예금주 ${bulletin.accountHolder}` : ""}
          </p>
          <p className="text-[22px] font-black tracking-tight select-all mt-1 mb-4" style={{ color: INK }}>{bulletin.accountNumber || bulletin.offeringAccount}</p>
          <button
            type="button"
            onClick={() => handleCopyAccount((bulletin.accountNumber || bulletin.offeringAccount || "").trim())}
            className="w-full h-12 rounded-full font-bold text-[15px] flex items-center justify-center gap-2 border-2 transition-colors"
            style={copied ? { backgroundColor: ROSE, borderColor: ROSE, color: "#fff" } : { borderColor: ROSE, color: ROSE }}
          >
            {copied ? <><Check className="w-4 h-4" /> 복사했어요</> : <><Copy className="w-4 h-4" /> 계좌번호 복사</>}
          </button>
        </section>
      )}

      {/* 나눔 질문 */}
      {bulletin.sharingEnabled !== false && bulletin.sharingQuestions && bulletin.sharingQuestions.length > 0 && (() => {
        const allIds = bulletin.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
        const allOpen = allIds.every((qid: string) => expandedQuestionIds.has(qid));
        return (
          <section data-pv="sharing" className={sec}>
            <Head
              no={no()}
              title={String(bulletin.sharingTitle || "").trim() || "말씀 적용 질문"}
              right={
                <button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(allIds))} className="text-[13px] font-bold shrink-0 pb-1" style={{ color: ROSE }}>
                  {allOpen ? "모두 접기" : "모두 펴기"}
                </button>
              }
            />
            {bulletin.sharingQuestions.map((q: any, index: number) => {
              const qId = q?.id || String(index);
              const isOpen = expandedQuestionIds.has(qId);
              return (
                <div key={qId} className="py-4 border-b last:border-b-0" style={{ borderColor: LINE }}>
                  <button type="button" onClick={() => toggleQuestion(qId)} className="w-full flex items-start gap-3 text-left">
                    <span className="text-[15px] font-black w-6 shrink-0 pt-0.5" style={{ color: ROSE }}>Q{index + 1}</span>
                    <p className="flex-1 text-[17px] font-bold leading-snug break-keep" style={{ color: INK }}>{q?.title || "제목 없음"}</p>
                    <ChevronDown className={`w-5 h-5 shrink-0 mt-0.5 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                  </button>
                  <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!isOpen}>
                    <div className="min-h-0 overflow-hidden">
                      <div className="pt-3 pl-9 space-y-3">
                        {q?.quote && <p className="text-[15px] font-semibold leading-relaxed break-keep pl-3 border-l-[3px]" style={{ color: ROSE, borderColor: AMBER }}>{q.quote}</p>}
                        {q?.content && <p className="text-[15px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })()}

      {/* 표어 / 주제 성구 — 큰 인용문 */}
      {bulletin.mottoEnabled !== false && bulletin.mottoText && (
        <section data-pv="motto" className="px-6 py-10 border-t" style={{ borderColor: LINE }}>
          <Quote className="w-9 h-9 mb-4" style={{ color: AMBER }} fill={AMBER} />
          <p className="text-[20px] font-bold leading-[1.6] whitespace-pre-line break-keep" style={{ color: INK }}>{bulletin.mottoText}</p>
          <p className="text-[14px] font-bold mt-4" style={{ color: ROSE }}>
            {bulletin.mottoReference || (bulletin.mottoLabelType === "motto" ? "표어" : bulletin.mottoLabelType === "custom" ? (bulletin.mottoCustomLabel || "표어") : "주제 성구")}
          </p>
        </section>
      )}

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={bulletin.authorId} templateId={bulletin.bulletinTemplate} enabled={bulletin.pastoralColumnsEnabled === true} />}
    </div>
  );
}
