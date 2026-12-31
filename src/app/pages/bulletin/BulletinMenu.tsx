import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { Menu, X, Home, Church, Users, Clock, Share2, MapPin, Network, Lock, ChevronRight, Landmark, MessageCircleHeart, Newspaper, Megaphone, UsersRound, ImageDown, Cake } from "lucide-react";
import { fetchBirthdayMonth } from "../../../utils/birthdays"; // 이번 달 생일(2026-12-23)
import { fetchPublishedBulletin } from "../../../utils/fetchPublishedBulletin";
import { toast } from "sonner";

// 성도 화면(및 그 하위 메뉴 화면) 우측 상단의 메뉴 버튼 + 우측 슬라이드 시트.
// 항목은 하나씩 순차적으로 여는 중이라, 아직 준비 안 된 항목은 "준비중"으로 잠가 둔다.

type MenuVariant = "over-hero" | "solid";

interface BulletinMenuProps {
  bulletinId: string; // 현재 주보의 :id (교회마다 다름)
  churchLogo?: string;
  variant?: MenuVariant; // over-hero: 어두운 히어로 위 반투명 버튼 / solid: 서브 화면 헤더용
  accent?: string; // 적용된 템플릿의 포인트색 (기본 파랑)
  pastoralColumnsEnabled?: boolean; // false면 "목회 칼럼" 메뉴 항목 자체를 목록에서 뺀다
  officersEnabled?: boolean; // false면 "중직자" 메뉴 항목 자체를 목록에서 뺀다
  snsEnabled?: boolean; // false면 "교회 SNS·유튜브" 메뉴 항목 자체를 목록에서 뺀다
  onSaveImage?: () => void; // (2026-12-11) 있으면 메뉴 맨 아래에 [주보 이미지로 저장] — 주보 홈 화면에서만 넘김
}

// 주보 id → 메뉴에 보일지(2026-12-01): 반·셀 모임 연결 / 교회 소개 / 담임목사 인사말 — 주보 편집에서 "사용 안 함"이거나 내용이 없으면 메뉴에서 뺌
type MenuFlags = { cells: boolean; about: boolean; pastor: boolean; std: boolean; bday?: number }; // std: 스탠다드 이상(요금제 잠금 2026-12-04) · bday: 이번 달 생일 몇 월(없으면 0, 2026-12-23)
const flagsCache = new Map<string, MenuFlags>();
const filled = (on: unknown, v: unknown) => on !== false && String(v ?? "").trim() !== "";
const flagsOf = (b: any): MenuFlags => ({
  std: !b?._noStd,
  cells: !!b?.cellPlanId,
  // AboutPage.tsx와 같은 기준: 교회 소개·비전·사명 중 하나라도 켜져 있고 내용이 있어야
  about: filled(b?.churchIntroEnabled, b?.churchIntro) || filled(b?.churchVisionEnabled, b?.churchVision) || filled(b?.churchMissionEnabled, b?.churchMission),
  // PastorGreetingPage.tsx와 같은 기준: 인사말 켜짐 + 인사말 글이 있어야
  pastor: b?.pastorGreetingEnabled !== false && (String(b?.pastorGreeting?.greetingText ?? "").trim() !== "" || String(b?.pastorGreeting?.content ?? "").trim() !== ""),
});

export function BulletinMenu({ bulletinId, churchLogo, variant = "over-hero", accent = "#2563eb", pastoralColumnsEnabled = false, officersEnabled = true, snsEnabled = true, onSaveImage }: BulletinMenuProps) {
  const [open, setOpen] = useState(false); // 사용자 의도(열림/닫힘)
  const [mounted, setMounted] = useState(false); // DOM 유지 여부 (닫는 애니메이션 동안 남겨둠)
  const [show, setShow] = useState(false); // transform 구동 (열림=제자리, 닫힘=우측 밖)
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // 열 때: 마운트(우측 밖 상태로) → 다음 프레임 2번 뒤에 show=true → 브라우저가 시작 상태를
  //        먼저 그린 뒤에 트랜지션이 걸려서 "스르륵" 등장이 확실히 재생된다.
  // 닫을 때: show=false로 우측 밖으로 밀어내고 300ms 뒤 언마운트.
  useEffect(() => {
    if (open) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setShow(true));
      });
      return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); };
    }
    setShow(false);
    if (mounted) {
      const t = setTimeout(() => setMounted(false), 420);
      return () => clearTimeout(t);
    }
  }, [open, mounted]);

  // 메뉴가 떠 있는 동안엔 뒤 화면이 스크롤되지 않게 잠근다(html·body 둘 다). 닫히면 원래대로.
  useEffect(() => {
    if (!mounted) return;
    const b = document.body.style.overflow;
    const h = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = b;
      document.documentElement.style.overflow = h;
    };
  }, [mounted]);

  const base = `/view/${bulletinId}`;
  // 반·셀 모임(2026-11-30): 주보에 편성표를 연결했을 때만 메뉴에 보임. 화면마다 props를 늘리지 않으려고 메뉴가 직접 확인(주보 id별로 한 번만 읽음)
  // 아직 못 읽었으면 반·셀 모임만 숨기고 나머지는 보임(읽고 나면 바로 맞춰짐)
  const [flags, setFlags] = useState<MenuFlags>(() => flagsCache.get(bulletinId) ?? { cells: false, about: true, pastor: true, std: true });
  useEffect(() => {
    if (!bulletinId) return;
    const hit = flagsCache.get(bulletinId);
    if (hit) { setFlags(hit); return; }
    let dead = false;
    fetchPublishedBulletin(bulletinId).then(async (b) => {
      if (!b) return;
      const f = flagsOf(b);
      flagsCache.set(bulletinId, f);
      if (!dead) setFlags(f);
      // (2026-12-23) 이번 달 생일자가 있을 때만 "이번 달 생일"(서버가 이번 달 사람만 알려 줌)
      if (!f.std || !b.authorId) return;
      const m = await fetchBirthdayMonth(String(b.authorId));
      const f2 = { ...f, bday: (m.months || [m]).some((x) => x.people.length) ? m.month : 0 }; // 3개월 중 한 명이라도 있으면
      flagsCache.set(bulletinId, f2);
      if (!dead) setFlags(f2);
    }).catch(() => {});
    return () => { dead = true; };
  }, [bulletinId]);

  const items: {
    key: string;
    label: string;
    sub?: string;
    icon: any;
    to?: string;
    ready: boolean;
    active?: boolean;
  }[] = [
    { key: "home", label: "홈", icon: Home, to: base, ready: true, active: pathname === base },
    { key: "about", label: "교회 소개", sub: "우리 교회 이야기", icon: Church, to: `${base}/about`, ready: true, active: pathname === `${base}/about` },
    { key: "pastor-greeting", label: "담임목사 인사말", sub: "인사말 · 연락처", icon: MessageCircleHeart, to: `${base}/pastor`, ready: true, active: pathname === `${base}/pastor` },
    { key: "team", label: "섬기시는 분", sub: "담임 목사 · 부교역자", icon: Users, to: `${base}/team`, ready: true, active: pathname === `${base}/team` },
    { key: "officers", label: "중직자", sub: "장로 · 권사 · 안수집사", icon: Landmark, to: `${base}/officers`, ready: true, active: pathname === `${base}/officers` },
    { key: "column", label: "목회 칼럼", sub: "지난 칼럼 모아보기", icon: Newspaper, to: `${base}/column`, ready: true, active: pathname === `${base}/column` },
    { key: "church-news", label: "지난 교회 소식", sub: "교회 소식 모아보기", icon: Megaphone, to: `${base}/church-news`, ready: true, active: pathname === `${base}/church-news` },
    { key: "groups", label: "반 · 셀 모임", sub: "이름으로 내 반 찾기", icon: UsersRound, to: `${base}/groups`, ready: true, active: pathname === `${base}/groups` },
    { key: "birthdays", label: "이번 달 생일", sub: "지난달 · 이번 달 · 다음 달", icon: Cake, to: `${base}/birthdays`, ready: true, active: pathname === `${base}/birthdays` }, // (2026-12-23)
    { key: "location", label: "오시는 길", sub: "약도 · 주소 · 길찾기", icon: MapPin, to: `${base}/location`, ready: true, active: pathname === `${base}/location` },
    // { key: "history", label: "교회 연혁", icon: Clock, ready: false }, // 준비중이라 메뉴에서 임시로 숨김
    { key: "sns", label: "교회 SNS · 유튜브", sub: "블로그 · 인스타그램 · 쓰레드", icon: Share2, to: `${base}/sns`, ready: true, active: pathname === `${base}/sns` },
    // { key: "org", label: "부서 · 기관 조직도", icon: Network, ready: false }, // 준비중이라 메뉴에서 임시로 숨김
  ].filter((item) => (item.key !== "column" || pastoralColumnsEnabled) && (item.key !== "officers" || officersEnabled) && (item.key !== "sns" || snsEnabled) && (item.key !== "groups" || flags.cells) && (item.key !== "birthdays" || !!flags.bday) && (item.key !== "about" || flags.about) && (item.key !== "pastor-greeting" || flags.pastor)
    // 요금제 잠금(2026-12-04): 스탠다드 미만이면 홈·지난 교회 소식만
    && (flags.std || item.key === "home" || item.key === "church-news"));

  const go = (item: (typeof items)[number]) => {
    if (!item.ready) {
      toast("준비 중인 기능이에요. 곧 열릴게요!");
      return;
    }
    setOpen(false);
    // 시트가 어느 정도 닫힌 뒤에 화면을 바꿔서 전환이 뚝 끊기지 않게 한다.
    if (item.to && item.to !== pathname) setTimeout(() => navigate(item.to!), 260);
  };

  return (
    <>
      {/* 우측 상단 메뉴 버튼 */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="메뉴 열기"
        className={`fixed top-4 right-4 z-[55] w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
          variant === "over-hero"
            ? "bg-black/35 text-white backdrop-blur-md border border-white/20 hover:bg-black/50"
            : "bg-white text-slate-700 shadow-lg border border-slate-200 hover:bg-slate-50"
        }`}
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 16px)" }}
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* 오버레이 + 우측 시트 */}
      {mounted && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true">
          <div
            className={`absolute inset-0 bg-black/50 overscroll-none transition-opacity duration-[420ms] ${show ? "opacity-100" : "opacity-0"}`}
            onClick={() => setOpen(false)}
            onTouchMove={(e) => e.preventDefault()}
          />
          <div
            className={`absolute top-0 right-0 h-full w-[82%] max-w-[340px] bg-white shadow-2xl flex flex-col transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              show ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-slate-100" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 20px)" }}>
              <div className="min-w-0 flex items-center gap-2.5">
                {churchLogo ? (
                  <img src={churchLogo} alt="교회 로고" className="max-h-8 w-auto max-w-[140px] object-contain" />
                ) : (
                  <p className="text-base font-extrabold text-slate-900">메뉴</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="닫기"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto py-2">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => go(item)}
                    className={`w-full flex items-center gap-3.5 px-5 py-3.5 text-left transition-colors ${
                      item.active ? "" : "hover:bg-slate-50"
                    } ${item.ready ? "" : "opacity-55"}`}
                    style={item.active ? { backgroundColor: `${accent}12` } : undefined}
                  >
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        item.active ? "text-white" : "bg-slate-100 text-slate-500"
                      }`}
                      style={item.active ? { backgroundColor: accent } : undefined}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold" style={{ color: item.active ? accent : "#1e293b" }}>
                        {item.label}
                      </span>
                      {item.sub && <span className="block text-[11px] text-slate-400 font-medium mt-0.5">{item.sub}</span>}
                    </span>
                    {item.ready ? (
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                    ) : (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded-full">
                        <Lock className="w-2.5 h-2.5" /> 준비중
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* (2026-12-11) 주보 이미지로 저장 */}
            {onSaveImage && (
              <div className="px-4 pt-3 pb-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => { setOpen(false); setTimeout(onSaveImage, 300); }}
                  className="w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:brightness-95"
                  style={{ backgroundColor: `${accent}12` }}
                >
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white" style={{ backgroundColor: accent }}>
                    <ImageDown className="w-[18px] h-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold" style={{ color: accent }}>주보 이미지로 저장</span>
                    <span className="block text-[11px] text-slate-400 font-medium mt-0.5">이번 주 주보를 사진 한 장으로</span>
                  </span>
                </button>
              </div>
            )}

            <p className="px-5 py-4 text-[10px] text-slate-300 font-medium border-t border-slate-100">
              STAYON 온라인 주보
            </p>
          </div>
        </div>
      )}
    </>
  );
}
