// (2026-12-23) "월렛 패스형" 커스텀 디자인 템플릿 — 휴대폰 지갑의 탑승권·입장권 카드 느낌.
// 맨 위는 "주일 예배 입장권" 같은 큰 패스(필드 이름 작게 · 값 크게, 절취선과 양옆 홈),
// 그 아래 섹션들도 한 장씩 패스 카드로 쌓인다. 바탕은 연회색, 메인 패스는 짙은 색 + 하늘색 포인트.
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

const PAGE_BG = "#E9EBEF";
const DARK = "#1C1C1E";
const SKY = "#5EC5FF";
const INK = "#111114";
const SUB = "#4A4A52";
const MUTED = "#8A8A93";
const LINE = "#ECECEF";

// 필드: 작은 이름 + 큰 값
function Field({ k, v, dark, right }: { k: string; v?: string | null; dark?: boolean; right?: boolean }) {
  if (!v) return null;
  return (
    <div className={right ? "text-right" : ""}>
      <p className="text-[12px] font-bold" style={{ color: dark ? "rgba(255,255,255,.5)" : MUTED }}>{k}</p>
      <p className="text-[16px] font-bold mt-0.5 break-keep whitespace-pre-line" style={{ color: dark ? "#fff" : INK }}>{v}</p>
    </div>
  );
}

// 절취선 + 양옆 반원 홈
function Tear({ bg = PAGE_BG, line = "rgba(0,0,0,.12)" }: { bg?: string; line?: string }) {
  return (
    <div className="relative h-6 my-1">
      <span className="absolute -left-3 top-0 w-6 h-6 rounded-full" style={{ backgroundColor: bg }} />
      <span className="absolute -right-3 top-0 w-6 h-6 rounded-full" style={{ backgroundColor: bg }} />
      <span className="absolute left-4 right-4 top-1/2 border-t-2 border-dashed" style={{ borderColor: line }} />
    </div>
  );
}

// 일반 패스 카드: 위쪽 머리띠(이름 + 오른쪽 값)
function Pass({ children, pv, title, tag, color = "#fff" }: { children: React.ReactNode; pv?: string; title: string; tag?: React.ReactNode; color?: string }) {
  return (
    <section data-pv={pv} className="rounded-[20px] overflow-hidden" style={{ backgroundColor: "#fff", boxShadow: "0 2px 8px rgba(0,0,0,.06)" }}>
      <div className="flex items-center justify-between gap-3 px-5 py-3.5" style={{ backgroundColor: color }}>
        <h3 className="text-[17px] font-black" style={{ color: color === "#fff" ? INK : "#fff" }}>{title}</h3>
        {tag}
      </div>
      <div className="px-5 pb-5 pt-1">{children}</div>
    </section>
  );
}

export function WalletPassTemplate({ bulletin: b, bulletinId, praiseHref, expandedQuestionIds, toggleQuestion, setExpandedQuestionIds, setSelectedSection, copied, handleCopyAccount }: TemplateProps) {
  const navigate = useNavigate();
  const [showAllHymns, setShowAllHymns] = useState(false);
  const preacher = getPreacher(b);
  const weekday = getWeekday(b);
  const services = getServices(b);
  const guides = guidesOf(b);
  const hymns = extraHymnsOf(b);
  const firstTime = services.find((s) => s.time)?.time;

  return (
    <div className="pb-8 px-3 pt-4 space-y-3" style={{ backgroundColor: PAGE_BG }}>
      {/* 메인 패스 — 이번 주 예배 */}
      <section className="rounded-[24px] overflow-hidden" style={{ backgroundColor: DARK, boxShadow: "0 8px 24px rgba(0,0,0,.18)" }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          {b.churchLogoEnabled !== false && b.churchLogo ? (
            <span className="bg-white rounded-xl px-3 py-2 min-w-0"><img src={b.churchLogo} alt="교회 로고" className={`${churchLogoHeightClass(b.churchLogoSize)} w-auto max-w-[150px] max-h-8 object-contain`} /></span>
          ) : <span className="text-[14px] font-black text-white">주일 예배</span>}
          <div className="text-right shrink-0">
            <p className="text-[12px] font-bold text-white/50">날짜</p>
            <p className="text-[15px] font-bold text-white mt-0.5 whitespace-nowrap">{b.date}</p>
          </div>
        </div>
        <div className="h-[180px] mx-5 mt-5 rounded-2xl bg-cover bg-center" style={{ backgroundImage: `url(${b.backgroundImage || "/stayon_kakao_pr.png"})` }} />
        <div className="px-5 pt-5">
          <p className="text-[12px] font-bold" style={{ color: SKY }}>이번 주 말씀</p>
          <h1 className="text-white font-black leading-snug break-keep whitespace-pre-line text-[26px] mt-1" style={b.titleFontSize ? { fontSize: `${b.titleFontSize}px` } : undefined}>
            {b.title || b.subtitle || "주일 예배"}
          </h1>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <Field k="본문" v={b.scripture} dark />
            <Field k="설교" v={preacher} dark right />
          </div>
        </div>
        <Tear bg={PAGE_BG} line="rgba(255,255,255,.18)" />
        <div className="px-5 pb-5 flex justify-between gap-4">
          <Field k="금주 기도" v={b.prayer} dark />
          <Field k="다음주 기도" v={b.nextPrayer} dark />
          <Field k="첫 예배" v={firstTime} dark />
        </div>
        {b.youtubeId && (
          <a {...praiseLink(b, praiseHref, navigate)} className="flex items-center gap-3 px-5 py-4 border-t" style={{ borderColor: "rgba(255,255,255,.1)" }}>
            <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: SKY }}>
              <Play className="w-4 h-4 ml-0.5" style={{ color: DARK }} fill={DARK} />
            </span>
            <span className="flex-1 text-[16px] font-bold text-white">이번 주 찬양 듣기</span>
            <ChevronRight className="w-5 h-5 text-white/40" />
          </a>
        )}
        {hymns.length > 0 && (
          <div className="border-t" style={{ borderColor: "rgba(255,255,255,.1)" }}>
            <button type="button" onClick={() => setShowAllHymns((v) => !v)} className="w-full flex items-center px-5 py-3.5">
              <span className="flex-1 text-left text-[14px] font-bold" style={{ color: SKY }}>{showAllHymns ? "접기" : `찬양 더보기 ${hymns.length}곡`}</span>
              <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${showAllHymns ? "rotate-180" : ""}`} />
            </button>
            {showAllHymns && (
              <div className="px-5 pb-5 flex gap-3 overflow-x-auto snap-x">
                {hymns.map((h) => (
                  <a key={h.id} href={`https://www.youtube.com/watch?v=${h.youtubeId}`} target="_blank" rel="noreferrer" className="shrink-0 w-[42%] min-w-[120px] snap-start">
                    <img src={`https://img.youtube.com/vi/${h.youtubeId}/mqdefault.jpg`} alt={h.title || "찬양 영상"} className="w-full aspect-video object-cover rounded-xl" loading="lazy" />
                    <p className="text-[13px] font-semibold mt-2 leading-snug line-clamp-2 text-white/80">{h.title || "찬양 영상"}</p>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {visibleSections(b).length > 0 && (
        <Pass pv="order" title="예배 순서" tag={b.specialSunday ? <span className="text-[13px] font-bold shrink-0" style={{ color: "#0A84FF" }}>{b.specialSunday}</span> : undefined}>
          {visibleSections(b).map((s: any, i: number) => (
            <button key={i} type="button" onClick={() => hasContent(s) && setSelectedSection(s)} disabled={!hasContent(s)} className="w-full text-left py-3 flex items-start gap-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-bold flex items-center gap-1" style={{ color: INK }}>{s.label}{hasContent(s) && <ChevronRight className="w-4 h-4" style={{ color: MUTED }} />}</p>
                {s.preview && String(s.preview).trim() && <p className="text-[14px] leading-relaxed whitespace-pre-line line-clamp-3 mt-0.5" style={{ color: MUTED }}>{s.preview}</p>}
              </div>
              <span className="text-[15px] font-semibold text-right max-w-[45%] break-keep" style={{ color: SUB }}>{s.value || "-"}</span>
            </button>
          ))}
        </Pass>
      )}

      {services.length > 0 && (
        <Pass pv="time" title="예배 시간" color="#0A84FF">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 pt-3">
            {services.map((s, i) => (
              <div key={i}>
                <p className="text-[12px] font-bold" style={{ color: MUTED }}>{s.name}{s.location ? ` · ${s.location}` : ""}</p>
                {s.time && <p className="text-[20px] font-black mt-0.5" style={{ color: INK }}>{s.time}</p>}
              </div>
            ))}
          </div>
        </Pass>
      )}

      {weekday.length > 0 && (
        <Pass pv="evening weekday" title="이번 주 예배" color="#5E5CE6">
          {weekday.map((w) => (
            <div key={w.key} className="py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[16px] font-black" style={{ color: INK }}>{w.name}</p>
                {w.time && <p className="text-[14px] font-bold shrink-0" style={{ color: "#5E5CE6" }}>{w.time}</p>}
              </div>
              {w.title && <p className="text-[15px] font-semibold mt-1 break-keep" style={{ color: SUB }}>{w.title}</p>}
              {(w.scripture || w.preacher) && <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>{[w.scripture, w.preacher].filter(Boolean).join(" · ")}</p>}
            </div>
          ))}
        </Pass>
      )}

      {b.authorId && <div className="empty:hidden"><RetreatBanner ownerId={b.authorId} tone="ivory" /></div>}

      {hasNews(b) && (
        <Pass pv="news" title="교회 소식" color="#FF9F0A">
          {b.announcementsIntro && <p className="pt-3 pb-2 whitespace-pre-line text-[15px] font-semibold leading-relaxed" style={{ color: INK }}>{b.announcementsIntro}</p>}
          {(b.announcements || []).map((a: any, i: number) => {
            const t = String(a.title || "").trim();
            return (
              <div key={i} className="py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
                {t && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>{t}</h4>}
                {a.content && <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: t ? SUB : INK }}>{a.content}</p>}
              </div>
            );
          })}
        </Pass>
      )}

      {guides.length > 0 && (
        <Pass pv="guide" title={String(b.guidesTitle || "").trim() || "고정 안내"}>
          {guides.map((g, i) => (
            <div key={i} className="py-3 border-t first:border-t-0" style={{ borderColor: LINE }}>
              {g.title && <h4 className="text-[16px] font-black mb-1" style={{ color: INK }}>{g.title}</h4>}
              {g.content && <FixedGuideBody text={g.content} defaultOpen={g.open} color={g.title ? SUB : INK} btnColor="#0A84FF" />}
            </div>
          ))}
        </Pass>
      )}

      {scheduleOf(b).length > 0 && (
        <Pass pv="schedule" title="일정표">
          <div className="space-y-2.5 pt-2">
            {scheduleOf(b).map((url, i) => (
              <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl">
                <img src={url} alt={`일정표 ${i + 1}`} className="w-full h-auto block" loading="lazy" />
              </a>
            ))}
            <p className="text-center text-[12px]" style={{ color: MUTED }}>사진을 누르면 크게 볼 수 있어요</p>
          </div>
        </Pass>
      )}

      {/* 헌금 — 카드 결제 패스처럼 */}
      {hasOffering(b) && (
        <section data-pv="offering" className="rounded-[20px] overflow-hidden" style={{ background: `linear-gradient(135deg, #0A84FF, ${SKY})`, boxShadow: "0 4px 14px rgba(10,132,255,.25)" }}>
          <div className="px-5 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[17px] font-black text-white">온라인 헌금</p>
              <p className="text-[13px] font-bold text-white/80">{b.bankName || "헌금 계좌"}</p>
            </div>
            <p className="text-[24px] font-black tracking-wide select-all text-white mt-6">{accountText(b)}</p>
            {b.accountHolder && <p className="text-[13px] font-semibold text-white/75 mt-1">예금주 {b.accountHolder}</p>}
          </div>
          <Tear bg={PAGE_BG} line="rgba(255,255,255,.4)" />
          <div className="px-5 pb-5">
            <button type="button" onClick={() => handleCopyAccount(accountText(b))} className="w-full h-12 rounded-2xl font-bold text-[15px] flex items-center justify-center gap-2 bg-white" style={{ color: "#0A84FF" }}>
              {copied ? <><Check className="w-4 h-4" /> 복사했어요</> : <><Copy className="w-4 h-4" /> 계좌번호 복사</>}
            </button>
          </div>
        </section>
      )}

      {hasSharing(b) && (() => {
        const ids = b.sharingQuestions.map((q: any, i: number) => q?.id || String(i));
        const allOpen = ids.every((id: string) => expandedQuestionIds.has(id));
        return (
          <Pass
            pv="sharing"
            title={String(b.sharingTitle || "").trim() || "말씀 적용 질문"}
            color="#30B0C7"
            tag={<button type="button" onClick={() => setExpandedQuestionIds(allOpen ? new Set() : new Set(ids))} className="text-[13px] font-bold shrink-0 text-white">{allOpen ? "모두 접기" : "모두 펴기"}</button>}
          >
            {b.sharingQuestions.map((q: any, i: number) => {
              const id = q?.id || String(i);
              const open = expandedQuestionIds.has(id);
              return (
                <div key={id} className="py-3.5 border-t first:border-t-0" style={{ borderColor: LINE }}>
                  <button type="button" onClick={() => toggleQuestion(id)} className="w-full flex items-start gap-3 text-left">
                    <span className="text-[15px] font-black shrink-0" style={{ color: "#30B0C7" }}>Q{i + 1}</span>
                    <p className="flex-1 text-[16px] font-bold leading-snug break-keep" style={{ color: INK }}>{q?.title || "제목 없음"}</p>
                    <ChevronDown className={`w-5 h-5 shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} style={{ color: MUTED }} />
                  </button>
                  <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} aria-hidden={!open}>
                    <div className="min-h-0 overflow-hidden">
                      <div className="pt-3 space-y-2.5">
                        {q?.quote && <p className="text-[14px] font-semibold leading-relaxed break-keep px-3.5 py-3 rounded-xl" style={{ backgroundColor: "#EAF7FA", color: INK }}>{q.quote}</p>}
                        {q?.content && <p className="text-[15px] leading-[1.75] whitespace-pre-line break-keep" style={{ color: SUB }}>{q.content}</p>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </Pass>
        );
      })()}

      {hasMotto(b) && (
        <section data-pv="motto" className="rounded-[20px] px-6 py-7" style={{ backgroundColor: DARK }}>
          <p className="text-[12px] font-bold" style={{ color: SKY }}>{mottoLabel(b)}</p>
          <p className="text-[18px] font-bold leading-relaxed whitespace-pre-line break-keep text-white mt-2">{b.mottoText}</p>
          {b.mottoReference && <p className="text-[13px] font-semibold mt-3 text-white/55">{b.mottoReference}</p>}
        </section>
      )}

      {bulletinId && <PastoralColumnSection bulletinId={bulletinId} authorId={b.authorId} templateId={b.bulletinTemplate} enabled={b.pastoralColumnsEnabled === true} />}
    </div>
  );
}
