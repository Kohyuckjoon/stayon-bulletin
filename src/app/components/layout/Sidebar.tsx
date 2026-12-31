import { useEffect, useState } from "react";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { db } from "../../../firebase";
import { useNavigate, useLocation } from "react-router";
import { Menu, X, FileText, Globe, Music, CreditCard, Megaphone, LayoutGrid, ShieldCheck, type LucideIcon } from "lucide-react";

// /super 하위 전체 페이지에서 공유하는 내비게이션 항목 목록.
// 데스크톱(좌측 고정 사이드바)과 모바일(상단 바 + 슬라이드 메뉴)이 이 배열 하나를 함께 사용한다.
type NavItem = { label: string; path: string; match: (p: string) => boolean };
// (2026-12-21) 메뉴가 많아져서 묶음으로 나눔: 온라인 주보 · 교회 홈페이지 · 콘티온 · 결제·신청 · 알림·홍보 · 그 외 · 회원·보안
// 주소(path)와 화면은 그대로 — 묶음과 순서만 바뀜
const NAV_GROUPS: { title: string; icon: LucideIcon; color: string; items: NavItem[] }[] = [
  { title: "온라인 주보", icon: FileText, color: "#60A5FA", items: [
    { label: "전체 회원 관리", path: "/super/management", match: (p: string) => p.includes("management") || p === "/super" },
    { label: "가입자 현황", path: "/super/auth-users", match: (p: string) => p.includes("auth-users") },
    { label: "주보 발행 관리", path: "/super/bulletins", match: (p: string) => p.includes("bulletins") },
    { label: "편집 공유 현황", path: "/super/shares", match: (p: string) => p.includes("/super/shares") },
    { label: "커스텀 디자인 관리", path: "/super/custom-design", match: (p: string) => p.includes("custom-design") },
    { label: "대시보드 화면 현황", path: "/super/dash-ui", match: (p: string) => p.includes("/super/dash-ui") }, // 구/새 버전(2026-12-11)
    { label: "인스타 이미지", path: "/super/insta", match: (p: string) => p.includes("/super/insta") }, // 인스타 이미지 만들기 기록 · 저장본(2026-12-05)
  ] },
  { title: "교회 홈페이지", icon: Globe, color: "#34D399", items: [
    { label: "사이트 발행 관리", path: "/super/church-sites", match: (p: string) => p.includes("church-sites") },
    { label: "함께하는 교회", path: "/super/partner-churches", match: (p: string) => p.includes("/super/partner-churches") }, // 소개 페이지 교회 직접 넣기(2026-12-29)
  ] },
  { title: "콘티온", icon: Music, color: "#A78BFA", items: [
    { label: "콘티온 가입자", path: "/super/worship-members", match: (p: string) => p.includes("/super/worship-members") }, // 앱·웹 가입자(2026-12-18)
    { label: "콘티 현황", path: "/super/worship-setlists", match: (p: string) => p.includes("/super/worship-setlists") }, // 팀·개인 콘티 · 곡 · 악보(2026-12-25)
  ] },
  { title: "결제 · 신청", icon: CreditCard, color: "#FBBF24", items: [
    { label: "결제 · 정산", path: "/super/payments", match: (p: string) => p.includes("/super/payments") },
    // 신청 관리(2026-11-25): 1년 결제 신청 · 1년 완납 환급 요청 · 1개월 무료 쿠폰 — 처리 대기 건수를 옆에 숫자로
    { label: "신청 관리", path: "/super/requests", match: (p: string) => p.includes("/super/requests") },
  ] },
  { title: "알림 · 홍보", icon: Megaphone, color: "#F472B6", items: [
    { label: "공지사항 관리", path: "/super/notify", match: (p: string) => p.includes("notify") },
    { label: "기능 업데이트 알림", path: "/super/feature-update", match: (p: string) => p.includes("/super/feature-update") },
    { label: "홍보 팝업", path: "/super/promo-popup", match: (p: string) => p.includes("/super/promo-popup") },
    { label: "함께한 이야기 관리", path: "/super/stories", match: (p: string) => p.includes("/super/stories") },
  ] },
  { title: "그 외 서비스", icon: LayoutGrid, color: "#94A3B8", items: [
    { label: "모금 프로젝트 관리", path: "/super/fundraisers", match: (p: string) => p.includes("/super/fundraisers") },
    { label: "광고 설정", path: "/super/ads", match: (p: string) => p.includes("/super/ads") },
    { label: "화면 관리", path: "/super/features", match: (p: string) => p.includes("/super/features") },
  ] },
  { title: "회원 · 보안", icon: ShieldCheck, color: "#F87171", items: [
    { label: "회원 탈퇴 현황", path: "/super/withdrawn", match: (p: string) => p.includes("/super/withdrawn") }, // 2026-12-03
    { label: "개인정보 점검", path: "/super/privacy", match: (p: string) => p.includes("/super/privacy") }, // 수련회 주민번호 암호화(2026-12-01)
  ] },
];
const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export const AdminSidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;
  const [mobileOpen, setMobileOpen] = useState(false);
  // 신청 관리 처리 대기 건수(화면을 옮길 때마다 새로)
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    getCountFromServer(query(collection(db, "refundRequests"), where("status", "==", "requested")))
      .then((r) => setWaiting(r.data().count)).catch(() => {});
  }, [currentPath]);
  const badge = (path: string) => path === "/super/requests" && waiting > 0
    ? <span className="ml-2 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-black text-slate-900">{waiting}</span> : null;

  const activeLabel = NAV_ITEMS.find((item) => item.match(currentPath))?.label || "StayOn Admin";

  const goTo = (path: string) => {
    navigate(path);
    setMobileOpen(false);
  };

  return (
    <>
      {/* 데스크톱: 기존 그대로 좌측 고정 사이드바 */}
      <aside className="w-52 bg-[#0f172a] min-h-screen p-3 text-white hidden md:block flex-shrink-0">
        <div className="mb-4 mt-1 text-[15px] font-bold px-3 tracking-tight">StayOn Admin</div>
        {/* 2026-11-29: 여백 줄여 한 화면에 메뉴가 다 보이게 */}
        {/* (2026-12-21) 묶음 제목: 색 아이콘 + 흰 글씨, 묶음 사이 구분선, 메뉴는 왼쪽 세로줄 안쪽으로 */}
        <nav className="sticky top-3 divide-y divide-white/10">
          {NAV_GROUPS.map((g) => {
            const Icon = g.icon;
            const here = g.items.some((it) => it.match(currentPath));
            return (
              <div key={g.title} className="py-2.5 first:pt-0">
                <p className="mb-1.5 flex items-center gap-2 px-2 text-[13px] font-extrabold" style={{ color: here ? "#fff" : "#E2E8F0" }}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-md" style={{ background: `${g.color}22` }}>
                    <Icon className="h-3.5 w-3.5" style={{ color: g.color }} />
                  </span>
                  {g.title}
                </p>
                <div className="ml-5 space-y-0.5 border-l pl-2" style={{ borderColor: `${g.color}55` }}>
                  {g.items.map((item) => (
                    <div
                      key={item.path}
                      onClick={() => navigate(item.path)}
                      className={`block px-2.5 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer transition-colors ${item.match(currentPath)
                        ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                        : "text-slate-400 hover:bg-white/5 hover:text-white"
                        }`}
                    >
                      {item.label}{badge(item.path)}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      {/* 모바일: 상단 고정 바 + 눌렀을 때 내려오는 메뉴. 사이드바가 안 보이던 자리를 대신한다 */}
      <div className="md:hidden sticky top-0 z-40 bg-[#0f172a] text-white">
        <div className="flex items-center justify-between px-4 h-14">
          <span className="font-bold text-[15px] tracking-tight truncate">{activeLabel}</span>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors shrink-0"
            aria-label="메뉴 열기"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <nav className="max-h-[calc(100dvh-56px)] overflow-y-auto px-3 pb-3 space-y-3 border-t border-white/10 pt-3">
            {NAV_GROUPS.map((g) => (
              <div key={g.title}>
                <p className="mb-1 flex items-center gap-2 px-3 text-[13.5px] font-extrabold text-slate-100">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md" style={{ background: `${g.color}22` }}>
                    <g.icon className="h-3.5 w-3.5" style={{ color: g.color }} />
                  </span>
                  {g.title}
                </p>
                <div className="space-y-1">
                  {g.items.map((item) => (
                    <div
                      key={item.path}
                      onClick={() => goTo(item.path)}
                      className={`px-4 py-2.5 rounded-xl font-medium cursor-pointer transition-colors text-[14px] ${item.match(currentPath)
                        ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                        }`}
                    >
                      {item.label}{badge(item.path)}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        )}
      </div>
    </>
  );
};
