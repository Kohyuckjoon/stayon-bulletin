// (2026-12-23) 새 커스텀 디자인(스크랩북·다크 네온·스토리·월렛 패스)이 같이 쓰는 데이터 정리 함수.
// 화면 모양만 다르고 읽는 데이터는 WarmIvoryTemplate.tsx와 똑같다.
import { cleanGuides } from "../../components/FixedGuideBody";

export interface TemplateProps {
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

export interface WeekdayItem { key: string; name: string; time?: string; preacher?: string; title?: string; scripture?: string }
export interface ServiceItem { name: string; time: string; location: string }

export function getPreacher(b: any): string | null {
  const s = (b.sections || []).find((x: any) => x.label === "설교");
  return s?.value || b.preacher || (b.title && b.subtitle ? b.subtitle : null);
}

export function getWeekday(b: any): WeekdayItem[] {
  const list: (WeekdayItem | null | false)[] = [
    b.sundayEveningService?.enabled !== false && b.sundayEveningService && !b.sundayEveningService.isCanceled && {
      key: "evening", name: b.sundayEveningService.name || "주일 오후 예배", time: b.sundayEveningService.time,
      preacher: b.sundayEveningService.preacher, title: b.sundayEveningService.title, scripture: b.sundayEveningService.scripture,
    },
    ...(["wednesday", "friday", "dawn"] as const).map((k) => {
      const v = b.midweekServices?.enabled !== false && b.midweekServices?.[k];
      if (!v) return null;
      const fallback = k === "wednesday" ? "수요 예배" : k === "friday" ? "금요 모임" : "새벽기도";
      return { key: k, name: v.name || fallback, time: v.dateTime, preacher: v.preacher, title: v.title, scripture: v.scripture };
    }),
  ];
  return list.filter((x): x is WeekdayItem => !!x && !!(x.title || x.time));
}

export function getServices(b: any): ServiceItem[] {
  return (b.sundayServices || []).map((service: any) => {
    if (typeof service === "string") {
      const p = service.split(",").map((s: string) => s.trim());
      return { name: p[0] || "주일 예배", time: p[1] || "", location: p[2] || "" };
    }
    return { name: service?.name || "주일 예배", time: service?.time || "", location: service?.location || "" };
  });
}

export const visibleSections = (b: any): any[] => (b.sections || []).filter((s: any) => !s.hidden);
export const hasContent = (s: any) => !!(s.content && String(s.content).trim() !== "");
export const hasNews = (b: any) => !!(b.announcementsIntro || (b.announcements && b.announcements.length > 0));
export const hasOffering = (b: any) => !!(b.offeringAccount || b.accountNumber || b.bankName);
export const accountText = (b: any) => String(b.accountNumber || b.offeringAccount || "").trim();
export const hasSharing = (b: any) => b.sharingEnabled !== false && Array.isArray(b.sharingQuestions) && b.sharingQuestions.length > 0;
export const hasMotto = (b: any) => b.mottoEnabled !== false && !!b.mottoText;
export const mottoLabel = (b: any) =>
  b.mottoLabelType === "motto" ? "표어" : b.mottoLabelType === "custom" ? (b.mottoCustomLabel || "표어") : "주제 성구";
export const guidesOf = (b: any) => cleanGuides(b.guides);
export const scheduleOf = (b: any): string[] => (Array.isArray(b.scheduleImages) ? b.scheduleImages : []);
export const extraHymnsOf = (b: any): { id: string; youtubeId: string; title: string }[] =>
  b.extraHymnsEnabled && Array.isArray(b.extraHymns) ? b.extraHymns : [];

// 찬양 링크: 이번 주 찬양 화면이 있으면 앱 안에서 이동, 없으면(편집 미리보기 등) 유튜브 새 창
export function praiseLink(b: any, praiseHref: string | undefined, navigate: (to: string) => void) {
  const href = praiseHref || (String(b.youtubeId).startsWith("http") ? b.youtubeId : `https://www.youtube.com/results?search_query=${b.youtubeId}`);
  return praiseHref
    ? { href, onClick: (e: { preventDefault: () => void }) => { e.preventDefault(); navigate(praiseHref); } }
    : { href, target: "_blank", rel: "noreferrer" };
}
