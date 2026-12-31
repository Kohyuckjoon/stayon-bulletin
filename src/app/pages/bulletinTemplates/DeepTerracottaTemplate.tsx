// (2026-12-23) "딥 테라코타" 커스텀 디자인 템플릿 — 프로그램 카드형.
// 공연 프로그램(순서지)처럼: 따뜻한 테라코타 바탕 위에 크림색 카드가 한 장씩 쌓이고,
// 예배 순서는 "순서 ······ 맡은 분" 점선 리더로 한눈에 읽히게 한다.
// 데이터·동작(순서 상세, 질문 펼치기, 계좌 복사 등)은 WarmIvoryTemplate.tsx와 똑같다.
import { useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import { Clock, Megaphone, Wallet, Copy, Check, ChevronRight, ChevronDown, Quote, Youtube, Pin } from "lucide-react";
import { FixedGuideBody, cleanGuides } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";

interface DeepTerracottaTemplateProps {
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

export const DT_ACCENT = "#8C3B2B"; // 딥 테라코타
const DEEP = "#5A2317"; // 더 짙은 테라코타(주중 예배 카드)
const PAGE_BG = "#F2E4D8"; // 페이지 바탕
const CARD = "#FFFAF4"; // 카드
const LINE = "#EADBCD"; // 카드 안 구분선
const INK = "#2B1A14"; // 본문
const SUB = "#5E4A40"; // 보조 본문
const MUTED = "#8F776B"; // 흐린 글씨
const BLUSH = "#E0A88F"; // 포인트(어두운 바탕 위)

function Card({ children, pv, className = "" }: { children: React.ReactNode; pv?: string; className?: string }) {
  return (
    <section data-pv={pv} className={`rounded-[22px] px-5 py-6 ${className}`} style={{ backgroundColor: CARD, boxShadow: "0 1px 2px rgba(90,35,23,.06)" }}>
      {children}
    </section>
  );
}

function Head({ no, title, right }: { no?: string; title: string; right?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2.5 min-w-0">
        {no && (
          <span className="text-[11px] font-black tabular-nums px-2 py-0.5 rounded-md shrink-0" style={{ backgroundColor: `${DT_ACCENT}14`, color: DT_ACCENT }}>
            {no}
          </span>
        )}
        <h3 className="text-[19px] font-black tracking-tight truncate" style={{ color: INK }}>{title}</h3>
      </div>
      {right && <span className="text-[13px] font-bold shrink-0" style={{ color: DT_ACCENT }}>{right}</span>}
    </div>
  );
}

export function DeepTerracottaTemplate({
  bulletin,
  bulletinId,
  praiseHref,
  expandedQuestionIds,
  toggleQuestion,
  setExpandedQuestionIds,
  setSelectedSection,
  copied,
  handleCopyAccount,
}: DeepTerracottaTemplateProps) {
  const navigate = useNavigate();
  const headerBgImage = bulletin.backgroundImage || "/stayon_kakao_pr.png";
  const [showAllHymns, setShowAllHymns] = useState(false);
  const preacher = (() => {
    const s = (bulletin.sections || []).find((x: any) => x.label === "설교");
    return s?.value || bulletin.preacher || (bulletin.title && bulletin.subtitle ? bulletin.subtitle : null);
  })();

  // 섹션 번호(프로그램 순번) — 실제로 보이는 카드 순서대로 01, 02 …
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

  const hasOrder = bulletin.sections && bulletin.sections.length > 0;
  const hasTimes = bulletin.sundayServices && bulletin.sundayServices.length > 0;
  const hasNews = bulletin.announcementsIntro || (bulletin.announcements && bulletin.announcements.length > 0);
  const guides = cleanGuides(bulletin.guides);

  return (
    <div style={{ backgroundColor: PAGE_BG }} className="pb-6">
      {/* 표지 — 사진 위에 테라코타 그라데이션, 글씨는 아래쪽에 */}
      <div
        className="relative h-[78svh] min-h-[480px] bg-cover bg-center bg-no-repeat flex flex-col justify-end"
        style={{ backgroundImage: `linear-gradient(rgba(60,20,12,.05) 0%, rgba(90,35,23,.35) 45%, rgba(70,24,14,.95) 100%), url(${headerBgImage})` }}
      >
        <div className="px-6 pb-10">
          {bulletin.date && (
            <span className="inline-block text-[12px] font-bold px-3 py-1 rounded-full mb-4" style={{ backgroundColor: "rgba(255,250,244,.16)", color: "#FFF3EA", border: "1px solid rgba(255,250,244,.25)" }}>
              {bulletin.date}
            </span>
          )}
          {bulletin.scripture && (
            <p className="text-[14px] font-bold mb-2 whitespace-pre-line" style={{ color: BLUSH }}>{bulletin.scripture}</p>
          )}
          <h1
            className="text-white font-black leading-snug break-keep whitespace-pre-line text-[28px]"
            style={bulletin.titleFontSize ? { fontSize: `${bulletin.titleFontSize}px` } : undefined}
          >
            {bulletin.title || bulletin.subtitle || "주일 예배"}
          </h1>
          {preacher && <p className="text-[15px] font-semibold mt-2" style={{ color: "rgba(255,243,234,.85)" }}>{preacher}</p>}
        </div>
      </div>

      {/* 표지 아래로 카드가 살짝 겹쳐 올라오는 프로그램 묶음 */}
      <div className="relative -mt-5 px-3 space-y-3">
        {bulletin.churchLogoEnabled !== false && bulletin.churchLogo && (
          <div className="rounded-[22px] py-7 px-6 flex items-center justify-center" style={{ backgroundColor: CARD }}>
            <img src={bulletin.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(bulletin.churchLogoSize)} w-auto max-w-full object-contain`} />
          </div>
        )}

        {/* 금주/다음주 기도 */}
        {(bulletin.prayer || bulletin.nextPrayer) && (
          <div className="grid grid-cols-2 gap-3">
            {[["금주 기도", bulletin.prayer], ["다음주 기도", bulletin.nextPrayer]].map(([k, v], i) => (
              <div key={i} className={`rounded-[18px] px-4 py-4 ${v ? "" : "opacity-50"}`} style={{ backgroundColor: i === 0 ? DT_ACCENT : CARD }}>
                <p className="text-[12px] font-bold mb-1" style={{ color: i === 0 ? BLUSH : MUTED }}>{k}</p>
                <p className="text-[16px] font-black truncate" style={{ color: i === 0 ? "#fff" : INK }}>{v || "-"}</p>
              </div>
            ))}
          </div>
        )}

        {/* 예배 순서 — 이 디자인의 중심: 순서 ······ 맡은 분 */}
        {hasOrder && (
          <Card pv="order">
            <Head no={no()} title="예배 순서" right={bulletin.specialSunday || undefined} />
            <div>
              {bulletin.sections.filter((s: any) => !s.hidden).map((section: any, index: number) => {
                const hasContent = section.content && section.content.trim() !== "";
                return (
                  <button
                    type="button"
                    key={index}
                    onClick={() => hasContent && setSelectedSection(section)}
                    disabled={!hasContent}
                    className="w-full text-left py-3 border-t first:border-t-0"
                    style={{ borderColor: LINE }}
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-[16px] font-bold shrink-0 flex items-center gap-1" style={{ color: INK }}>
                        {section.label}
                        {hasContent && <ChevronRight className="w-4 h-4 self-center" style={{ color: DT_ACCENT }} />}
                      </span>
                      <span className="flex-1 min-w-[16px] border-b-2 border-dotted translate-y-[-4px]" style={{ borderColor: "#D9C2B2" }} />
                      <span className="text-[15px] font-semibold text-right max-w-[45%] break-keep" style={{ color: SUB }}>{section.value || "-"}</span>
                    </div>
                    {section.preview && section.preview.trim() !== "" && (
                      <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-1.5" style={{ color: MUTED }}>{section.preview}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>
        )}

        {/* 찬양 */}
        {bulletin.youtubeId && (
          <Card pv="praise" className="!py-0 overflow-hidden">
            <a
              href={praiseHref || (bulletin.youtubeId.startsWith("http") ? bulletin.youtubeId : `https://www.youtube.com/results?search_query=${bulletin.youtubeId}`)}
              {...(praiseHref ? { onClick: (e: { preventDefault: () => void }) => { e.preventDefault(); navigate(praiseHref); } } : { target: "_blank", rel: "noreferrer" })}
              className="flex items-center gap-3.5 py-5"
            >
              <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: DT_ACCENT }}>
                <Youtube className="w-5 h-5 text-white" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[16px] font-black" style={{ color: INK }}>이번 주 찬양</span>
                <span className="block text-[13px] font-medium mt-0.5" style={{ color: MUTED }}>눌러서 미리 들어 보세요</span>
              </span>
              <ChevronRight className="w-5 h-5" style={{ color: MUTED }} />
            </a>
            {bulletin.extraHymnsEnabled && Array.isArray(bulletin.extraHymns) && bulletin.extraHymns.length > 0 && (
              <>
                <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center gap-2 py-3.5 border-t" style={{ borderColor: LINE }}>
                  <span className="flex-1 text-left text-[14px] font-bold" style={{ color: DT_ACCENT }}>
                    {showAllHymns ? "접기" : `찬양 더보기 ${bulletin.extraHymns.length}곡`}
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showAllHymns ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                </button>
                {showAllHymns && (
                  <div className="pb-5 flex gap-3 overflow-x-auto snap-x snap-mandatory">
                    {bulletin.extraHymns.map((hymn: { id: string; youtubeId: string; title: string }) => (
                      <a key={hymn.id} href={`https://www.youtube.com/watch?v=${hymn.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start">
                        <div className="rounded-xl overflow-hidden aspect-video bg-[#eadbcd]">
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

        {/* 예배 시간 */}
        {hasTimes && (
          <Card pv="time">
            <Head no={no()} title="예배 시간" />
            <div>
              {bulletin.sundayServices.map((service: any, index: number) => {
                let name = "", time = "", location = "";
                if (typeof service === "string") {
                  const p = service.split(",").map((s: string) => s.trim());
                  name = p[0] || "주일 예배"; time = p[1] || ""; location = p[2] || "";
                } else if (service) {
                  name = service.name || "주일 예배"; time = service.time || ""; location = service.location || "";
                }
                return (
                  <div key={index} className="flex items-center justify-between gap-3 py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
                    <div className="min-w-0">
                      <p className="text-[16px] font-bold" style={{ color: INK }}>{name}</p>
                      {location && <p className="text-[13px] font-medium mt-0.5" style={{ color: MUTED }}>{location}</p>}
                    </div>
                    {time && (
                      <span className="flex items-center gap-1.5 text-[15px] font-black shrink-0" style={{ color: DT_ACCENT }}>
                        <Clock className="w-4 h-4" /> {time}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {bulletin.authorId && <div className="empty:hidden"><RetreatBanner ownerId={bulletin.authorId} tone="ivory" /></div>}

        {/* 교회 소식 */}
        {hasNews && (
          <Card pv="news">
            <Head no={no()} title="교회 소식" />
            {bulletin.announcementsIntro && (
              <p className="pb-4 mb-1 whitespace-pre-line text-[15px] font-semibold leading-relaxed border-b" style={{ color: INK, borderColor: LINE }}>{bulletin.announcementsIntro}</p>
            )}
            <div>
              {(bulletin.announcements || []).map((ann: any, index: number) => {
                const t = String(ann.title || "").trim();
                return (
                  <div key={index} className="py-4 border-t first:border-t-0" style={{ borderColor: LINE }}>
                    <div className="flex items-start gap-2.5">
                      <Megaphone className="w-4 h-4 shrink-0 mt-[3px]" style={{ color: DT_ACCENT }} />
                      <div className="min-w-0">
                        {t && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>{t}</h4>}
                        {ann.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: t ? SUB : INK }}>{ann.content}</p>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* 고정 안내 */}
        {guides.length > 0 && (
          <Card pv="guide">
            <Head no={no()} title={String(bulletin.guidesTitle || "").trim() || "고정 안내"} />
            <div>
              {guides.map((g, i) => (
                <div key={i} className="py-4 first:pt-0 border-t first:border-t-0" style={{ borderColor: LINE }}>
                  {g.title && (
                    <div className="flex items-center gap-2 mb-1.5">
                      <Pin className="w-4 h-4 shrink-0" style={{ color: DT_ACCENT }} />
                      <h4 className="text-[16px] font-black" style={{ color: INK }}>{g.title}</h4>
                    </div>
                  )}
                  {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : INK} btnColor={DT_ACCENT} className={g.title ? "pl-6" : ""} />}
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* 일정표 */}
        {Array.isArray(bulletin.scheduleImages) && bulletin.scheduleImages.length > 0 && (
          <Card pv="schedule">
            <Head no={no()} title="일정표" />
            <div className="space-y-2.5">
              {bulletin.scheduleImages.map((url: string, i: number) => (
                <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border" style={{ borderColor: LINE }}>
                  <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
                </a>
              ))}
              <p className="text-center text-[12px]" style={{ color: MUTED }}>사진을 누르면 크게 볼 수 있어요</p>
            </div>
          </Card>
        )}

        {/* 오후 · 주중 예배 — 짙은 테라코타 카드 */}
        {weekday.length > 0 && (
          <section data-pv="evening weekday" className="rounded-[22px] px-5 py-6" style={{ backgroundColor: DEEP }}>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="text-[11px] font-black tabular-nums px-2 py-0.5 rounded-md" style={{ backgroundColor: "rgba(255,255,255,.12)", color: BLUSH }}>{no()}</span>
              <h3 className="text-[19px] font-black text-white">이번 주 예배</h3>
            </div>
            {weekday.map((w) => (
              <div key={w.key} className="py-4 border-t first:border-t-0" style={{ borderColor: "rgba(255,255,255,.12)" }}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[16px] font-black text-white">{w.name}</p>
                  {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: BLUSH }}>{w.time}</p>}
                </div>
                {w.title && <p className="text-[15px] font-semibold mt-1.5 break-keep" style={{ color: "rgba(255,255,255,.88)" }}>{w.title}</p>}
                {(w.scripture || w.preacher) && (
                  <p className="text-[13px] font-medium mt-1" style={{ color: "rgba(255,255,255,.55)" }}>
                    {[w.scripture, w.preacher].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </section>
        )}

        {/* 헌금 */}
        {(bulletin.offeringAccount || bulletin.accountNumber || bulletin.bankName) && (
          <Card pv="offering">
            <Head no={no()} title="온라인 헌금" />
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <Wallet className="w-4 h-4 shrink-0" style={{ color: DT_ACCENT }} />
              <span className="text-[15px] font-black" style={{ color: INK }}>{bulletin.bankName || "헌금 계좌"}</span>
              {bulletin.accountHolder && <span className="text-[13px] font-semibold" style={{ color: MUTED }}>예금주 {bulletin.accountHolder}</span>}
            </div>
            <p className="text-[20px] font-black tracking-tight select-all mb-3" style={{ color: INK }}>{bulletin.accountNumber || bulletin.offeringAccount}</p>
            <button
              type="button"
              onClick={() => handleCopyAccount((bulletin.accountNumber || bulletin.offeringAccount || "").trim())}
              className="w-full h-12 rounded-2xl font-bold text-[15px] flex items-center justify-center gap-2 transition-colors"
              style={{ backgroundColor: copied ? DEEP : DT_ACCENT, color: "#fff" }}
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
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[11px] font-black tabular-nums px-2 py-0.5 rounded-md" style={{ backgroundColor: `${DT_ACCENT}14`, color: DT_ACCENT }}>{no()}</span>
                  <h3 className="text-[19px] font-black truncate" style={{ color: INK }}>{String(bulletin.sharingTitle || "").trim() || "말씀 적용 질문"}</h3>
                </div>
                <button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(allIds))} className="text-[13px] font-bold shrink-0" style={{ color: DT_ACCENT }}>
                  {allOpen ? "모두 접기" : "모두 펴기"}
                </button>
              </div>
              {bulletin.sharingQuestions.map((q: any, index: number) => {
                const qId = q?.id || String(index);
                const isOpen = expandedQuestionIds.has(qId);
                return (
                  <div key={qId} className="py-4 border-t first:border-t-0" style={{ borderColor: LINE }}>
                    <button type="button" onClick={() => toggleQuestion(qId)} className="w-full flex items-start gap-3 text-left">
                      <span className="w-7 h-7 rounded-full text-[13px] font-black flex items-center justify-center shrink-0" style={{ backgroundColor: DT_ACCENT, color: "#fff" }}>{index + 1}</span>
                      <p className="flex-1 text-[16px] font-bold leading-snug break-keep pt-0.5" style={{ color: INK }}>{q?.title || "제목 없음"}</p>
                      <ChevronDown className={`w-5 h-5 shrink-0 mt-0.5 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                    </button>
                    <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!isOpen}>
                      <div className="min-h-0 overflow-hidden">
                        <div className="pt-3.5 pl-10 space-y-3">
                          {q?.quote && (
                            <div className="flex gap-2.5 p-3.5 rounded-xl" style={{ backgroundColor: `${DT_ACCENT}0F` }}>
                              <Quote className="w-4 h-4 shrink-0 mt-0.5" style={{ color: DT_ACCENT }} />
                              <p className="text-[14px] font-semibold leading-relaxed break-keep" style={{ color: DT_ACCENT }}>{q.quote}</p>
                            </div>
                          )}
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

        {/* 표어 / 주제 성구 */}
        {bulletin.mottoEnabled !== false && bulletin.mottoText && (
          <section data-pv="motto" className="rounded-[22px] px-6 py-7 text-center" style={{ backgroundColor: DT_ACCENT }}>
            <p className="text-[13px] font-bold mb-3" style={{ color: BLUSH }}>
              {bulletin.mottoLabelType === "motto" ? "표어" : bulletin.mottoLabelType === "custom" ? (bulletin.mottoCustomLabel || "표어") : "주제 성구"}
            </p>
            <p className="text-[17px] font-bold leading-relaxed whitespace-pre-line break-keep text-white">{bulletin.mottoText}</p>
            {bulletin.mottoReference && <p className="text-[13px] font-semibold mt-3" style={{ color: BLUSH }}>{bulletin.mottoReference}</p>}
          </section>
        )}
      </div>

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={bulletin.authorId} templateId={bulletin.bulletinTemplate} enabled={bulletin.pastoralColumnsEnabled === true} />}
    </div>
  );
}
