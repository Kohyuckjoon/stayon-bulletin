// (2026-12-23) "토스 블루" 커스텀 디자인 템플릿 — 앱형.
// 금융 앱 화면처럼: 흰 구역이 화면 폭 가득, 구역 사이는 연회색 간격. 큰 굵은 제목,
// 목록은 왼쪽 이름 · 오른쪽 값, 누를 수 있는 줄엔 오른쪽 꺾쇠. 포인트색은 파랑 하나.
// 데이터·동작은 WarmIvoryTemplate.tsx와 똑같다.
import { useState } from "react";
import { useNavigate } from "react-router";
import { RetreatBanner } from "../../components/RetreatBanner";
import { Copy, Check, ChevronRight, ChevronDown, Play } from "lucide-react";
import { FixedGuideBody, cleanGuides } from "../../components/FixedGuideBody";
import { churchLogoHeightClass } from "../../../utils/churchLogo";
import { PastoralColumnSection } from "../bulletin/PastoralColumnSection";

interface TossBlueTemplateProps {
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

const BLUE = "#3182F6";
const BLUE_SOFT = "#E8F3FF";
const PAGE_BG = "#F2F4F6";
const LINE = "#F2F4F6";
const INK = "#191F28";
const SUB = "#4E5968";
const MUTED = "#8B95A1";

function Sec({ children, pv, className = "" }: { children: React.ReactNode; pv?: string; className?: string }) {
  return <section data-pv={pv} className={`bg-white px-5 py-6 ${className}`}>{children}</section>;
}

function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h3 className="text-[20px] font-bold tracking-tight" style={{ color: INK }}>{children}</h3>
      {right}
    </div>
  );
}

export function TossBlueTemplate({
  bulletin,
  bulletinId,
  praiseHref,
  expandedQuestionIds,
  toggleQuestion,
  setExpandedQuestionIds,
  setSelectedSection,
  copied,
  handleCopyAccount,
}: TossBlueTemplateProps) {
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
    <div style={{ backgroundColor: PAGE_BG }} className="pb-6 space-y-3">
      {/* 첫 화면 — 글씨가 먼저, 사진은 아래 둥근 카드 */}
      <Sec className="!pt-8">
        {bulletin.churchLogoEnabled !== false && bulletin.churchLogo && (
          <img src={bulletin.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(bulletin.churchLogoSize)} w-auto max-w-[70%] object-contain mb-6`} />
        )}
        {bulletin.date && <p className="text-[15px] font-medium" style={{ color: MUTED }}>{bulletin.date}</p>}
        <h1
          className="font-bold leading-[1.35] break-keep whitespace-pre-line text-[28px] tracking-tight mt-1.5"
          style={{ color: INK, ...(bulletin.titleFontSize ? { fontSize: `${bulletin.titleFontSize}px` } : {}) }}
        >
          {bulletin.title || bulletin.subtitle || "주일 예배"}
        </h1>
        <p className="text-[16px] font-semibold mt-2">
          {bulletin.scripture && <span className="whitespace-pre-line" style={{ color: BLUE }}>{bulletin.scripture}</span>}
          {bulletin.scripture && preacher && <span style={{ color: "#D1D6DB" }}> · </span>}
          {preacher && <span style={{ color: SUB }}>{preacher}</span>}
        </p>
        <div className="mt-6 rounded-2xl overflow-hidden aspect-[16/10] bg-cover bg-center" style={{ backgroundImage: `url(${headerBgImage})`, backgroundColor: PAGE_BG }} />

        {(bulletin.prayer || bulletin.nextPrayer) && (
          <div className="grid grid-cols-2 gap-2 mt-4">
            {[["금주 기도", bulletin.prayer], ["다음주 기도", bulletin.nextPrayer]].map(([k, v], i) => (
              <div key={i} className="rounded-2xl px-4 py-3.5" style={{ backgroundColor: i === 0 ? BLUE_SOFT : PAGE_BG }}>
                <p className="text-[13px] font-medium" style={{ color: i === 0 ? BLUE : MUTED }}>{k}</p>
                <p className="text-[17px] font-bold mt-0.5 truncate" style={{ color: INK }}>{v || "-"}</p>
              </div>
            ))}
          </div>
        )}
      </Sec>

      {/* 찬양 — 목록 한 줄 */}
      {bulletin.youtubeId && (
        <Sec pv="praise" className="!py-2">
          <a
            href={praiseHref || (bulletin.youtubeId.startsWith("http") ? bulletin.youtubeId : `https://www.youtube.com/results?search_query=${bulletin.youtubeId}`)}
            {...(praiseHref ? { onClick: (e: { preventDefault: () => void }) => { e.preventDefault(); navigate(praiseHref); } } : { target: "_blank", rel: "noreferrer" })}
            className="flex items-center gap-3.5 py-3.5"
          >
            <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: BLUE }}>
              <Play className="w-[18px] h-[18px] text-white ml-0.5" fill="#fff" />
            </span>
            <span className="flex-1">
              <span className="block text-[17px] font-bold" style={{ color: INK }}>이번 주 찬양 듣기</span>
              <span className="block text-[14px] mt-0.5" style={{ color: MUTED }}>예배 전에 미리 들어 보세요</span>
            </span>
            <ChevronRight className="w-5 h-5" style={{ color: "#B0B8C1" }} />
          </a>
          {bulletin.extraHymnsEnabled && Array.isArray(bulletin.extraHymns) && bulletin.extraHymns.length > 0 && (
            <>
              <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center py-3.5 border-t" style={{ borderColor: LINE }}>
                <span className="flex-1 text-left text-[15px] font-semibold" style={{ color: BLUE }}>{showAllHymns ? "접기" : `찬양 더보기 ${bulletin.extraHymns.length}곡`}</span>
                <ChevronDown className={`w-5 h-5 transition-transform ${showAllHymns ? "rotate-180" : ""}`} style={{ color: "#B0B8C1" }} />
              </button>
              {showAllHymns && (
                <div className="pb-4 flex gap-3 overflow-x-auto snap-x snap-mandatory">
                  {bulletin.extraHymns.map((hymn: { id: string; youtubeId: string; title: string }) => (
                    <a key={hymn.id} href={`https://www.youtube.com/watch?v=${hymn.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start">
                      <div className="rounded-xl overflow-hidden aspect-video" style={{ backgroundColor: PAGE_BG }}>
                        <img src={`https://img.youtube.com/vi/${hymn.youtubeId}/mqdefault.jpg`} alt={hymn.title || "찬양 영상"} className="w-full h-full object-cover" loading="lazy" />
                      </div>
                      <p className="text-[14px] font-medium mt-2 leading-snug line-clamp-2" style={{ color: INK }}>{hymn.title || "찬양 영상"}</p>
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </Sec>
      )}

      {/* 예배 순서 */}
      {bulletin.sections && bulletin.sections.length > 0 && (
        <Sec pv="order">
          <Title right={bulletin.specialSunday ? <span className="text-[13px] font-semibold px-2.5 py-1 rounded-lg shrink-0" style={{ backgroundColor: BLUE_SOFT, color: BLUE }}>{bulletin.specialSunday}</span> : undefined}>
            예배 순서
          </Title>
          {bulletin.sections.filter((s: any) => !s.hidden).map((section: any, index: number) => {
            const hasContent = section.content && section.content.trim() !== "";
            return (
              <button
                type="button"
                key={index}
                onClick={() => hasContent && setSelectedSection(section)}
                disabled={!hasContent}
                className="w-full text-left py-3.5 flex items-start gap-3"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-[17px] font-semibold" style={{ color: INK }}>{section.label}</p>
                  {section.preview && section.preview.trim() !== "" && (
                    <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-0.5" style={{ color: MUTED }}>{section.preview}</p>
                  )}
                </div>
                <span className="text-[16px] font-medium text-right max-w-[45%] break-keep pt-px" style={{ color: SUB }}>{section.value || "-"}</span>
                {hasContent && <ChevronRight className="w-5 h-5 shrink-0 mt-0.5 -mr-1" style={{ color: "#B0B8C1" }} />}
              </button>
            );
          })}
        </Sec>
      )}

      {/* 예배 시간 */}
      {bulletin.sundayServices && bulletin.sundayServices.length > 0 && (
        <Sec pv="time">
          <Title>예배 시간</Title>
          {bulletin.sundayServices.map((service: any, index: number) => {
            let name = "", time = "", location = "";
            if (typeof service === "string") {
              const p = service.split(",").map((s: string) => s.trim());
              name = p[0] || "주일 예배"; time = p[1] || ""; location = p[2] || "";
            } else if (service) {
              name = service.name || "주일 예배"; time = service.time || ""; location = service.location || "";
            }
            return (
              <div key={index} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold" style={{ color: INK }}>{name}</p>
                  {location && <p className="text-[14px] mt-0.5" style={{ color: MUTED }}>{location}</p>}
                </div>
                {time && <p className="text-[17px] font-bold shrink-0" style={{ color: BLUE }}>{time}</p>}
              </div>
            );
          })}
        </Sec>
      )}

      {/* 오후 · 주중 예배 */}
      {weekday.length > 0 && (
        <Sec pv="evening weekday">
          <Title>이번 주 예배</Title>
          {weekday.map((w) => (
            <div key={w.key} className="py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[17px] font-semibold" style={{ color: INK }}>{w.name}</p>
                {w.time && <p className="text-[15px] font-bold shrink-0" style={{ color: BLUE }}>{w.time}</p>}
              </div>
              {w.title && <p className="text-[15px] mt-1 break-keep" style={{ color: SUB }}>{w.title}</p>}
              {(w.scripture || w.preacher) && <p className="text-[14px] mt-0.5" style={{ color: MUTED }}>{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
            </div>
          ))}
        </Sec>
      )}

      {bulletin.authorId && <div className="px-4 empty:hidden"><RetreatBanner ownerId={bulletin.authorId} tone="ivory" /></div>}

      {/* 교회 소식 */}
      {(bulletin.announcementsIntro || (bulletin.announcements && bulletin.announcements.length > 0)) && (
        <Sec pv="news">
          <Title>교회 소식</Title>
          {bulletin.announcementsIntro && (
            <p className="mb-2 px-4 py-3.5 rounded-2xl whitespace-pre-line text-[15px] font-medium leading-relaxed" style={{ backgroundColor: BLUE_SOFT, color: INK }}>{bulletin.announcementsIntro}</p>
          )}
          {(bulletin.announcements || []).map((ann: any, index: number) => {
            const t = String(ann.title || "").trim();
            return (
              <div key={index} className="py-3.5 border-b last:border-b-0" style={{ borderColor: LINE }}>
                {t && <h4 className="text-[17px] font-bold mb-1" style={{ color: INK }}>{t}</h4>}
                {ann.content && <p className="text-[15px] leading-[1.7] whitespace-pre-wrap" style={{ color: t ? SUB : INK }}>{ann.content}</p>}
              </div>
            );
          })}
        </Sec>
      )}

      {/* 고정 안내 */}
      {guides.length > 0 && (
        <Sec pv="guide">
          <Title>{String(bulletin.guidesTitle || "").trim() || "고정 안내"}</Title>
          {guides.map((g, i) => (
            <div key={i} className="py-3.5 border-b last:border-b-0" style={{ borderColor: LINE }}>
              {g.title && <h4 className="text-[17px] font-bold mb-1" style={{ color: INK }}>{g.title}</h4>}
              {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : INK} btnColor={BLUE} />}
            </div>
          ))}
        </Sec>
      )}

      {/* 일정표 */}
      {Array.isArray(bulletin.scheduleImages) && bulletin.scheduleImages.length > 0 && (
        <Sec pv="schedule">
          <Title>일정표</Title>
          <div className="space-y-2.5">
            {bulletin.scheduleImages.map((url: string, i: number) => (
              <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl">
                <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
              </a>
            ))}
            <p className="text-center text-[13px]" style={{ color: MUTED }}>사진을 누르면 크게 볼 수 있어요</p>
          </div>
        </Sec>
      )}

      {/* 헌금 — 송금 화면처럼 */}
      {(bulletin.offeringAccount || bulletin.accountNumber || bulletin.bankName) && (
        <Sec pv="offering">
          <Title>온라인 헌금</Title>
          <p className="text-[15px] font-medium" style={{ color: MUTED }}>
            {bulletin.bankName || "헌금 계좌"}{bulletin.accountHolder ? ` · 예금주 ${bulletin.accountHolder}` : ""}
          </p>
          <p className="text-[24px] font-bold tracking-tight select-all mt-1 mb-5" style={{ color: INK }}>{bulletin.accountNumber || bulletin.offeringAccount}</p>
          <button
            type="button"
            onClick={() => handleCopyAccount((bulletin.accountNumber || bulletin.offeringAccount || "").trim())}
            className="w-full h-14 rounded-2xl font-semibold text-[17px] flex items-center justify-center gap-2 transition-colors active:scale-[.99]"
            style={copied ? { backgroundColor: BLUE_SOFT, color: BLUE } : { backgroundColor: BLUE, color: "#fff" }}
          >
            {copied ? <><Check className="w-5 h-5" /> 복사했어요</> : <><Copy className="w-5 h-5" /> 계좌번호 복사</>}
          </button>
        </Sec>
      )}

      {/* 나눔 질문 */}
      {bulletin.sharingEnabled !== false && bulletin.sharingQuestions && bulletin.sharingQuestions.length > 0 && (() => {
        const allIds = bulletin.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
        const allOpen = allIds.every((qid: string) => expandedQuestionIds.has(qid));
        return (
          <Sec pv="sharing">
            <Title
              right={
                <button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(allIds))} className="text-[14px] font-semibold shrink-0" style={{ color: BLUE }}>
                  {allOpen ? "모두 접기" : "모두 펴기"}
                </button>
              }
            >
              {String(bulletin.sharingTitle || "").trim() || "말씀 적용 질문"}
            </Title>
            {bulletin.sharingQuestions.map((q: any, index: number) => {
              const qId = q?.id || String(index);
              const isOpen = expandedQuestionIds.has(qId);
              return (
                <div key={qId} className="py-3.5 border-b last:border-b-0" style={{ borderColor: LINE }}>
                  <button type="button" onClick={() => toggleQuestion(qId)} className="w-full flex items-start gap-3 text-left">
                    <span className="text-[16px] font-bold shrink-0" style={{ color: BLUE }}>Q{index + 1}</span>
                    <p className="flex-1 text-[17px] font-semibold leading-snug break-keep" style={{ color: INK }}>{q?.title || "제목 없음"}</p>
                    <ChevronDown className={`w-5 h-5 shrink-0 mt-0.5 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} style={{ color: "#B0B8C1" }} />
                  </button>
                  <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!isOpen}>
                    <div className="min-h-0 overflow-hidden">
                      <div className="pt-3 space-y-3">
                        {q?.quote && <p className="text-[15px] font-medium leading-relaxed break-keep px-4 py-3 rounded-2xl" style={{ backgroundColor: BLUE_SOFT, color: INK }}>{q.quote}</p>}
                        {q?.content && <p className="text-[16px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </Sec>
        );
      })()}

      {/* 표어 / 주제 성구 */}
      {bulletin.mottoEnabled !== false && bulletin.mottoText && (
        <Sec pv="motto">
          <p className="text-[14px] font-semibold mb-2" style={{ color: BLUE }}>
            {bulletin.mottoLabelType === "motto" ? "표어" : bulletin.mottoLabelType === "custom" ? (bulletin.mottoCustomLabel || "표어") : "주제 성구"}
          </p>
          <p className="text-[19px] font-bold leading-[1.6] whitespace-pre-line break-keep" style={{ color: INK }}>{bulletin.mottoText}</p>
          {bulletin.mottoReference && <p className="text-[15px] font-medium mt-2" style={{ color: MUTED }}>{bulletin.mottoReference}</p>}
        </Sec>
      )}

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={bulletin.authorId} templateId={bulletin.bulletinTemplate} enabled={bulletin.pastoralColumnsEnabled === true} />}
    </div>
  );
}
