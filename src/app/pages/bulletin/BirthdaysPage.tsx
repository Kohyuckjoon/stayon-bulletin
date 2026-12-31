import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { ArrowLeft, Cake, ChevronLeft, ChevronRight } from "lucide-react";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
import { fetchPublishedBulletin } from "../../../utils/fetchPublishedBulletin";
import { fetchBirthdayMonth, type BirthdayMonth } from "../../../utils/birthdays";
import { BulletinMenu } from "./BulletinMenu";

// 성도 화면 메뉴 > 이번 달 생일(2026-12-23). 주보 편집 "생일" 탭 명단 중 한국 시간 이번 달 생일자만(서버 birthdayThisMonth)
// 매월 1일 0시에 저절로 다음 달로 바뀜. 날짜 순 · 오늘 생일이면 "오늘" 표시 · 날짜는 "2/14" 모양(2026-12-23)

type Theme = { pageBg: string; headerBg: string; line: string; ink: string; muted: string; accent: string; cardBg: string };
const THEMES: Record<string, Theme> = {
  default: { pageBg: "#f1f5f9", headerBg: "rgba(241,245,249,0.92)", line: "#e2e8f0", ink: "#0f172a", muted: "#64748b", accent: "#2563eb", cardBg: "#ffffff" },
  "warm-ivory": { pageBg: "#FDFAF5", headerBg: "rgba(253,250,245,0.92)", line: "#EEE6D4", ink: "#1F241F", muted: "#8a8272", accent: "#2F5C52", cardBg: "#ffffff" },
  "warm-ivory-open": { pageBg: "#FDFAF5", headerBg: "rgba(253,250,245,0.92)", line: "#EEE6D4", ink: "#1F241F", muted: "#8a8272", accent: "#2F5C52", cardBg: "#ffffff" },
};

export function BirthdaysPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bulletin, setBulletin] = useState<any>(null);
  const [data, setData] = useState<BirthdayMonth | null>(null);
  const [sel, setSel] = useState(1); // (2026-12-23) 0 지난달 · 1 이번 달 · 2 다음 달

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const b = id ? await fetchPublishedBulletin(id) : null;
      const m: BirthdayMonth = b?.authorId ? await fetchBirthdayMonth(String(b.authorId)) : { month: 0, people: [] };
      if (!cancelled) { setBulletin(b); setData(m); }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const t = THEMES[bulletin?.bulletinTemplate as string] || THEMES.default;
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  // (2026-12-23) 지난달 · 이번 달 · 다음 달(서버가 3개월만 보냄). 예전 서버 답이면 이번 달만
  const months = data?.months?.length === 3 ? data.months : data ? [{ year: kst.getUTCFullYear(), month: data.month, people: data.people }] : [];
  const cur = months.length === 3 ? sel : 0;
  const any = months.some((m) => m.people.length > 0);

  return (
    <div className="min-h-screen flex flex-col items-center font-sans animate-in fade-in duration-700" style={{ backgroundColor: t.pageBg }}>
      <div className="w-full max-w-md min-h-screen pb-16" style={{ backgroundColor: t.pageBg }}>
        <div className="sticky top-0 z-40 backdrop-blur-md border-b" style={{ backgroundColor: t.headerBg, borderColor: t.line }}>
          <div className="flex items-center gap-2 px-3 h-14" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
            <button type="button" onClick={() => navigate(id ? `/view/${id}` : "/")} aria-label="홈으로"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 transition-colors shrink-0" style={{ color: t.ink }}>
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-extrabold text-[15px] flex-1 truncate" style={{ color: t.ink }}>이번 달 생일</h1>
          </div>
        </div>

        {id && <BulletinMenu bulletinId={id} churchLogo={bulletin?.churchLogo} variant="solid" accent={t.accent} pastoralColumnsEnabled={bulletin?.pastoralColumnsEnabled === true} officersEnabled={bulletin?.officersEnabled !== false} snsEnabled={bulletin?.snsEnabled !== false} />}

        {!data ? (
          <div className="p-12 text-center font-bold text-sm" style={{ color: t.muted }}>불러오는 중…</div>
        ) : !any ? (
          <div className="p-12 text-center" style={{ color: t.muted }}>
            <Cake className="mx-auto h-9 w-9 opacity-40" />
            <p className="mt-3 font-bold text-sm">이번 달 생일인 사람이 없어요.</p>
          </div>
        ) : (
          <MonthView {...months[cur]} rel={months.length === 3 ? cur - 1 : 0} today={kst.getUTCDate()} t={t}
            onPrev={cur > 0 ? () => setSel(cur - 1) : undefined} onNext={cur < months.length - 1 ? () => setSel(cur + 1) : undefined} />
        )}
      </div>
    </div>
  );
}

// (2026-12-23) 대표 "너무 AI스럽다" → 이번 달 달력(생일인 날 표시) + 날짜별 이름. 지난 날은 옅게, 오늘은 강조
//  (2026-12-23) ‹ › 로 지난달 · 이번 달 · 다음 달 넘기기. rel: -1 지난달(다 옅게) · 0 이번 달 · 1 다음 달
function MonthView({ year, month, people, rel, today: todayRaw, t, onPrev, onNext }: { year: number; month: number; people: { name: string; day: number }[]; rel: number; today: number; t: Theme; onPrev?: () => void; onNext?: () => void }) {
  const today = rel === 0 ? todayRaw : rel < 0 ? 99 : 0; // 지난달은 모든 날이 지난 날
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const byDay = new Map<number, string[]>();
  people.forEach((p) => byDay.set(p.day, [...(byDay.get(p.day) || []), p.name]));
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)];
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const wd = (d: number) => WEEK[new Date(Date.UTC(year, month - 1, d)).getUTCDay()];
  // (2026-12-23) 대표 "가독성" → 글자 위계 정리: 이름이 가장 먼저 읽히게(17px 굵게), 날짜 · 요일은 한 줄 보조(15px),
  //  제목 24px · 설명 15px. 지난 생일도 흐리게 지우지 않고 색만 회색으로
  const label = rel < 0 ? "지난달" : rel > 0 ? "다음 달" : "이번 달";
  return (
    <div className="pb-8">
      <div className="px-5 pt-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[24px] font-bold tracking-tight" style={{ color: t.ink }}>{month}월 생일</h2>
          <div className="flex shrink-0 gap-2">
            {[{ f: onPrev, I: ChevronLeft, l: "지난달" }, { f: onNext, I: ChevronRight, l: "다음 달" }].map(({ f, I, l }) => (
              <button key={l} type="button" aria-label={l} onClick={f} disabled={!f}
                className="flex h-10 w-10 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-30"
                style={{ backgroundColor: t.cardBg, color: t.ink, boxShadow: `inset 0 0 0 1px ${t.line}` }}><I className="h-5 w-5" /></button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-[15px]" style={{ color: t.muted }}>
          {people.length === 0 ? `${label}엔 생일인 사람이 없어요` : `${label} 생일 ${people.length}명`}
        </p>
      </div>

      {/* 달력 */}
      <div className="mx-4 mt-5 rounded-2xl px-2 pb-3 pt-4" style={{ backgroundColor: t.cardBg }}>
        <div className="grid grid-cols-7 text-center text-[13px] font-medium" style={{ color: t.muted }}>
          {WEEK.map((w, i) => <span key={w} className="pb-2" style={i === 0 ? { color: "#E5484D" } : undefined}>{w}</span>)}
        </div>
        <div className="grid grid-cols-7 text-center">
          {cells.map((d, i) => {
            if (d === null) return <span key={`e${i}`} />;
            const has = byDay.has(d); const isToday = rel === 0 && d === today; const past = !!today && d < today;
            return (
              <span key={d} className="flex h-11 items-center justify-center">
                <span className="flex h-9 w-9 items-center justify-center rounded-full text-[15px] tabular-nums"
                  style={has ? { backgroundColor: past ? t.line : t.accent, color: past ? t.ink : "#fff", fontWeight: 700 }
                    : { color: t.ink, opacity: past ? 0.35 : 1, fontWeight: isToday ? 700 : 400, textDecoration: isToday ? "underline" : undefined, textUnderlineOffset: 4 }}>{d}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* 날짜별 이름: 이름(크게) · 날짜 요일(작게) */}
      <ul className="mx-4 mt-4 overflow-hidden rounded-2xl" style={{ backgroundColor: t.cardBg }}>
        {days.map((d, i) => {
          const isToday = rel === 0 && d === today; const past = !!today && d < today;
          return (
            <li key={d} className="flex items-center justify-between gap-3 px-5 py-4" style={{ borderTop: i ? `1px solid ${t.line}` : "none" }}>
              <p className="min-w-0 text-[17px] font-semibold leading-snug break-keep" style={{ color: past ? t.muted : t.ink }}>{byDay.get(d)!.join(", ")}</p>
              <p className="shrink-0 text-[15px] tabular-nums" style={{ color: isToday ? t.accent : t.muted, fontWeight: isToday ? 700 : 400 }}>
                {isToday ? "오늘" : `${month}/${d} ${wd(d)}`}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

