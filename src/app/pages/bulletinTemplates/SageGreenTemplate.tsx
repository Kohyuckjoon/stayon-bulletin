// (2026-12-23) "세이지 그린" 커스텀 디자인 템플릿 — 카드형.
// 연한 세이지 바탕 위에 흰 카드. 카드마다 둥근 아이콘 + 제목, 예배 시간·기도는 2칸 타일,
// 예배 순서는 번호 동그라미 목록. 앱 화면처럼 깔끔하고 손가락으로 누르기 쉬운 크기.
// 데이터·동작은 WarmIvoryTemplate.tsx와 똑같다.
import { useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import {
  Clock, Megaphone, Wallet, Copy, Check, ChevronRight, ChevronDown, Quote, Music, Pin,
  ListOrdered, CalendarDays, MessageCircle, BookOpen, Image as ImageIcon, Sun,
} from "lucide-react";
import { FixedGuideBody, cleanGuides } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";

interface SageGreenTemplateProps {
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

const DEEP = "#3F5233"; // 짙은 세이지(글씨·버튼)
const SAGE = "#9CAF88";
const SOFT = "#E7EDDF"; // 아이콘 동그라미·타일
const PAGE_BG = "#F1F4EC";
const LINE = "#E8ECE2";
const INK = "#1F261B";
const SUB = "#4F5A48";
const MUTED = "#87917F";

function Card({ children, pv, className = "" }: { children: React.ReactNode; pv?: string; className?: string }) {
  return (
    <section data-pv={pv} className={`rounded-3xl bg-white px-5 py-5 ${className}`} style={{ boxShadow: "0 1px 3px rgba(63,82,51,.06)" }}>
      {children}
    </section>
  );
}

function Head({ icon: Icon, title, right }: { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: SOFT }}>
          <Icon className="w-[18px] h-[18px]" style={{ color: DEEP }} />
        </span>
        <h3 className="text-[18px] font-black truncate" style={{ color: INK }}>{title}</h3>
      </div>
      {right}
    </div>
  );
}

export function SageGreenTemplate({
  bulletin,
  bulletinId,
  praiseHref,
  expandedQuestionIds,
  toggleQuestion,
  setExpandedQuestionIds,
  setSelectedSection,
  copied,
  handleCopyAccount,
}: SageGreenTemplateProps) {
  const navigate = useNavigate();
  const headerBgImage = bulletin.backgroundImage || "/stayon_kakao_pr.png";
  const [showAllHymns, setShowAllHymns] = useState(false);
  const preacher = (() => {
    const s = (bulletin.sections || []).find((x: any) => x.label === "설교");
    return s?.value || bulletin.preacher || (bulletin.title && bulletin.subtitle ? bulletin.subtitle : null);
  })();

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

  return (
    <div style={{ backgroundColor: PAGE_BG }} className="pb-6">
      {/* 표지 — 둥근 사진 카드 */}
      <div className="px-3 pt-3">
        <div
          className="relative h-[52svh] min-h-[360px] rounded-[28px] overflow-hidden bg-cover bg-center flex flex-col justify-end"
          style={{ backgroundImage: `linear-gradient(rgba(20,28,16,0) 35%, rgba(20,28,16,.82) 100%), url(${headerBgImage})` }}
        >
          <div className="px-6 pb-7">
            {bulletin.date && <p className="text-[13px] font-semibold text-white/75 mb-2">{bulletin.date}</p>}
            <h1
              className="text-white font-black leading-snug break-keep whitespace-pre-line text-[27px]"
              style={bulletin.titleFontSize ? { fontSize: `${bulletin.titleFontSize}px` } : undefined}
            >
              {bulletin.title || bulletin.subtitle || "주일 예배"}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {bulletin.scripture && (
                <span className="text-[13px] font-bold px-3 py-1 rounded-full whitespace-pre-line" style={{ backgroundColor: SAGE, color: "#fff" }}>{bulletin.scripture}</span>
              )}
              {preacher && <span className="text-[14px] font-semibold text-white/85">{preacher}</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="px-3 pt-3 space-y-3">
        {bulletin.churchLogoEnabled !== false && bulletin.churchLogo && (
          <Card className="!py-7 flex items-center justify-center">
            <img src={bulletin.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(bulletin.churchLogoSize)} w-auto max-w-full object-contain`} />
          </Card>
        )}

        {/* 금주/다음주 기도 — 2칸 타일 */}
        {(bulletin.prayer || bulletin.nextPrayer) && (
          <div className="grid grid-cols-2 gap-3">
            {[["금주 기도", bulletin.prayer], ["다음주 기도", bulletin.nextPrayer]].map(([k, v], i) => (
              <div key={i} className="rounded-3xl px-4 py-4" style={{ backgroundColor: i === 0 ? DEEP : "#fff" }}>
                <p className="text-[13px] font-semibold mb-1" style={{ color: i === 0 ? "rgba(255,255,255,.7)" : MUTED }}>{k}</p>
                <p className="text-[17px] font-black truncate" style={{ color: i === 0 ? "#fff" : INK }}>{v || "-"}</p>
              </div>
            ))}
          </div>
        )}

        {/* 찬양 */}
        {bulletin.youtubeId && (
          <Card pv="praise" className="!py-0">
            <a
              href={praiseHref || (bulletin.youtubeId.startsWith("http") ? bulletin.youtubeId : `https://www.youtube.com/results?search_query=${bulletin.youtubeId}`)}
              {...(praiseHref ? { onClick: (e: { preventDefault: () => void }) => { e.preventDefault(); navigate(praiseHref); } } : { target: "_blank", rel: "noreferrer" })}
              className="flex items-center gap-3 py-4"
            >
              <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: SOFT }}>
                <Music className="w-[18px] h-[18px]" style={{ color: DEEP }} />
              </span>
              <span className="flex-1 text-[17px] font-black" style={{ color: INK }}>이번 주 찬양 듣기</span>
              <ChevronRight className="w-5 h-5" style={{ color: MUTED }} />
            </a>
            {bulletin.extraHymnsEnabled && Array.isArray(bulletin.extraHymns) && bulletin.extraHymns.length > 0 && (
              <>
                <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center py-3.5 border-t" style={{ borderColor: LINE }}>
                  <span className="flex-1 text-left text-[14px] font-bold" style={{ color: DEEP }}>{showAllHymns ? "접기" : `찬양 더보기 ${bulletin.extraHymns.length}곡`}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showAllHymns ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                </button>
                {showAllHymns && (
                  <div className="pb-5 flex gap-3 overflow-x-auto snap-x snap-mandatory">
                    {bulletin.extraHymns.map((hymn: { id: string; youtubeId: string; title: string }) => (
                      <a key={hymn.id} href={`https://www.youtube.com/watch?v=${hymn.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start">
                        <div className="rounded-2xl overflow-hidden aspect-video" style={{ backgroundColor: SOFT }}>
                          <img src={`https://img.youtube.com/vi/${hymn.youtubeId}/mqdefault.jpg`} alt={hymn.title || "찬양 영상"} className="w-full h-full object-cover" loading="lazy" />
                        </div>
                        <p className="text-[13px] font-semibold mt-2 leading-snug line-clamp-2" style={{ color: INK }}>{hymn.title || "찬양 영상"}</p>
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        )}

        {/* 예배 순서 */}
        {bulletin.sections && bulletin.sections.length > 0 && (
          <Card pv="order">
            <Head icon={ListOrdered} title="예배 순서" right={bulletin.specialSunday ? <span className="text-[13px] font-bold shrink-0 px-2.5 py-1 rounded-full" style={{ backgroundColor: SOFT, color: DEEP }}>{bulletin.specialSunday}</span> : undefined} />
            {bulletin.sections.filter((s: any) => !s.hidden).map((section: any, index: number) => {
              const hasContent = section.content && section.content.trim() !== "";
              return (
                <button
                  type="button"
                  key={index}
                  onClick={() => hasContent && setSelectedSection(section)}
                  disabled={!hasContent}
                  className="w-full text-left flex items-start gap-3 py-3 border-t first:border-t-0"
                  style={{ borderColor: LINE }}
                >
                  <span className="w-7 h-7 rounded-full text-[13px] font-black flex items-center justify-center shrink-0" style={{ backgroundColor: SOFT, color: DEEP }}>{index + 1}</span>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[16px] font-bold flex items-center gap-1" style={{ color: INK }}>
                        {section.label}
                        {hasContent && <ChevronRight className="w-4 h-4 self-center" style={{ color: SAGE }} />}
                      </p>
                      <span className="text-[15px] font-semibold text-right max-w-[45%] break-keep" style={{ color: SUB }}>{section.value || "-"}</span>
                    </div>
                    {section.preview && section.preview.trim() !== "" && (
                      <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-1" style={{ color: MUTED }}>{section.preview}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </Card>
        )}

        {/* 예배 시간 — 2칸 타일 */}
        {bulletin.sundayServices && bulletin.sundayServices.length > 0 && (
          <Card pv="time">
            <Head icon={Clock} title="예배 시간" />
            <div className="grid grid-cols-2 gap-2.5">
              {bulletin.sundayServices.map((service: any, index: number) => {
                let name = "", time = "", location = "";
                if (typeof service === "string") {
                  const p = service.split(",").map((s: string) => s.trim());
                  name = p[0] || "주일 예배"; time = p[1] || ""; location = p[2] || "";
                } else if (service) {
                  name = service.name || "주일 예배"; time = service.time || ""; location = service.location || "";
                }
                return (
                  <div key={index} className="rounded-2xl px-4 py-3.5" style={{ backgroundColor: PAGE_BG }}>
                    <p className="text-[13px] font-semibold" style={{ color: MUTED }}>{name}</p>
                    {time && <p className="text-[18px] font-black mt-0.5" style={{ color: DEEP }}>{time}</p>}
                    {location && <p className="text-[12px] mt-0.5" style={{ color: MUTED }}>{location}</p>}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* 오후 · 주중 예배 */}
        {weekday.length > 0 && (
          <Card pv="evening weekday">
            <Head icon={Sun} title="이번 주 예배" />
            {weekday.map((w) => (
              <div key={w.key} className="py-3.5 border-t first:border-t-0 first:pt-0" style={{ borderColor: LINE }}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[16px] font-black" style={{ color: INK }}>{w.name}</p>
                  {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: DEEP }}>{w.time}</p>}
                </div>
                {w.title && <p className="text-[15px] font-semibold mt-1 break-keep" style={{ color: SUB }}>{w.title}</p>}
                {(w.scripture || w.preacher) && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
              </div>
            ))}
          </Card>
        )}

        {bulletin.authorId && <div className="empty:hidden"><RetreatBanner ownerId={bulletin.authorId} tone="ivory" /></div>}

        {/* 교회 소식 */}
        {(bulletin.announcementsIntro || (bulletin.announcements && bulletin.announcements.length > 0)) && (
          <Card pv="news">
            <Head icon={Megaphone} title="교회 소식" />
            {bulletin.announcementsIntro && (
              <p className="mb-3 px-4 py-3 rounded-2xl whitespace-pre-line text-[15px] font-semibold leading-relaxed" style={{ backgroundColor: PAGE_BG, color: INK }}>{bulletin.announcementsIntro}</p>
            )}
            {(bulletin.announcements || []).map((ann: any, index: number) => {
              const t = String(ann.title || "").trim();
              return (
                <div key={index} className="py-3.5 border-t first:border-t-0" style={{ borderColor: LINE }}>
                  {t && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>{t}</h4>}
                  {ann.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: t ? SUB : INK }}>{ann.content}</p>}
                </div>
              );
            })}
          </Card>
        )}

        {/* 고정 안내 */}
        {guides.length > 0 && (
          <Card pv="guide">
            <Head icon={Pin} title={String(bulletin.guidesTitle || "").trim() || "고정 안내"} />
            {guides.map((g, i) => (
              <div key={i} className="py-3.5 border-t first:border-t-0 first:pt-0" style={{ borderColor: LINE }}>
                {g.title && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>{g.title}</h4>}
                {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : INK} btnColor={DEEP} />}
              </div>
            ))}
          </Card>
        )}

        {/* 일정표 */}
        {Array.isArray(bulletin.scheduleImages) && bulletin.scheduleImages.length > 0 && (
          <Card pv="schedule">
            <Head icon={CalendarDays} title="일정표" />
            <div className="space-y-2.5">
              {bulletin.scheduleImages.map((url: string, i: number) => (
                <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl">
                  <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
                </a>
              ))}
              <p className="text-center text-[12px] flex items-center justify-center gap-1" style={{ color: MUTED }}><ImageIcon className="w-3.5 h-3.5" /> 사진을 누르면 크게 볼 수 있어요</p>
            </div>
          </Card>
        )}

        {/* 헌금 */}
        {(bulletin.offeringAccount || bulletin.accountNumber || bulletin.bankName) && (
          <Card pv="offering">
            <Head icon={Wallet} title="온라인 헌금" />
            <div className="rounded-2xl px-4 py-4 mb-3" style={{ backgroundColor: PAGE_BG }}>
              <p className="text-[14px] font-semibold" style={{ color: MUTED }}>
                {bulletin.bankName || "헌금 계좌"}{bulletin.accountHolder ? ` · 예금주 ${bulletin.accountHolder}` : ""}
              </p>
              <p className="text-[20px] font-black tracking-tight select-all mt-1" style={{ color: INK }}>{bulletin.accountNumber || bulletin.offeringAccount}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyAccount((bulletin.accountNumber || bulletin.offeringAccount || "").trim())}
              className="w-full h-12 rounded-2xl font-bold text-[15px] flex items-center justify-center gap-2 text-white transition-colors"
              style={{ backgroundColor: copied ? SAGE : DEEP }}
            >
              {copied ? <><Check className="w-4 h-4" /> 복사했어요</> : <><Copy className="w-4 h-4" /> 계좌번호 복사</>}
            </button>
          </Card>
        )}

        {/* 나눔 질문 */}
        {bulletin.sharingEnabled !== false && bulletin.sharingQuestions && bulletin.sharingQuestions.length > 0 && (() => {
          const allIds = bulletin.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
          const allOpen = allIds.every((qid: string) => expandedQuestionIds.has(qid));
          return (
            <Card pv="sharing">
              <Head
                icon={MessageCircle}
                title={String(bulletin.sharingTitle || "").trim() || "말씀 적용 질문"}
                right={
                  <button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(allIds))} className="text-[13px] font-bold shrink-0" style={{ color: DEEP }}>
                    {allOpen ? "모두 접기" : "모두 펴기"}
                  </button>
                }
              />
              <div className="space-y-2.5">
                {bulletin.sharingQuestions.map((q: any, index: number) => {
                  const qId = q?.id || String(index);
                  const isOpen = expandedQuestionIds.has(qId);
                  return (
                    <div key={qId} className="rounded-2xl px-4 py-3.5" style={{ backgroundColor: PAGE_BG }}>
                      <button type="button" onClick={() => toggleQuestion(qId)} className="w-full flex items-start gap-3 text-left">
                        <span className="text-[14px] font-black shrink-0 pt-0.5" style={{ color: DEEP }}>Q{index + 1}</span>
                        <p className="flex-1 text-[16px] font-bold leading-snug break-keep" style={{ color: INK }}>{q?.title || "제목 없음"}</p>
                        <ChevronDown className={`w-5 h-5 shrink-0 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                      </button>
                      <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!isOpen}>
                        <div className="min-h-0 overflow-hidden">
                          <div className="pt-3 space-y-3">
                            {q?.quote && (
                              <div className="flex gap-2.5 p-3 rounded-xl bg-white">
                                <Quote className="w-4 h-4 shrink-0 mt-0.5" style={{ color: SAGE }} />
                                <p className="text-[14px] font-semibold leading-relaxed break-keep" style={{ color: DEEP }}>{q.quote}</p>
                              </div>
                            )}
                            {q?.content && <p className="text-[15px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })()}

        {/* 표어 / 주제 성구 */}
        {bulletin.mottoEnabled !== false && bulletin.mottoText && (
          <section data-pv="motto" className="rounded-3xl px-6 py-7" style={{ backgroundColor: DEEP }}>
            <p className="text-[13px] font-bold mb-2 flex items-center gap-1.5" style={{ color: SAGE }}>
              <BookOpen className="w-4 h-4" />
              {bulletin.mottoLabelType === "motto" ? "표어" : bulletin.mottoLabelType === "custom" ? (bulletin.mottoCustomLabel || "표어") : "주제 성구"}
            </p>
            <p className="text-[17px] font-bold leading-relaxed whitespace-pre-line break-keep text-white">{bulletin.mottoText}</p>
            {bulletin.mottoReference && <p className="text-[13px] font-semibold mt-3 text-white/60">{bulletin.mottoReference}</p>}
          </section>
        )}
      </div>

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={bulletin.authorId} templateId={bulletin.bulletinTemplate} enabled={bulletin.pastoralColumnsEnabled === true} />}
    </div>
  );
}
