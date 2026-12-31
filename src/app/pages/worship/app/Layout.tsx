// 콘티온 웹(2026-12-16) — 왼쪽 메뉴 + 오른쪽 화면 틀 (흐름도 "홈 (인도자)" 모양)
import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import { Home, FileText, CalendarDays, User, UserPlus, Music, ChevronDown, LogOut, Bell } from "lucide-react";
import { auth } from "../../../../firebase";
import { W } from "./ui";

export type SideTeam = { name: string; church: string; role: string } | null;

const MENU = [
  { to: "/app", label: "홈", icon: Home, end: true },
  { to: "/app/library", label: "보관함", icon: FileText },
  { to: "/app/schedule", label: "예배 일정", icon: CalendarDays },
  { to: "/app/notify", label: "알림", icon: Bell, wide: true }, // 알림함(2026-12-21) — 넓은 화면 왼쪽 메뉴에만. 휴대폰은 위 종 버튼
  { to: "/app/me", label: "내 정보", icon: User },
  { to: "/app/invite", label: "팀원 초대하기", icon: UserPlus },
];

export function Layout({ team, onTeamClick, children, tip }: { team: SideTeam; onTeamClick?: () => void; children: ReactNode; tip?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen" style={{ background: W.bg, color: W.ink, wordBreak: "keep-all" }}>
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col bg-white px-4 py-6 lg:flex">
        <p className="px-2 text-[20px] font-extrabold tracking-[-0.02em]">콘티온</p>
        <button type="button" onClick={onTeamClick}
          className="mt-5 rounded-2xl px-3.5 py-3 text-left transition hover:brightness-[0.98]" style={{ background: W.bg }}>
          <span className="flex items-center gap-1 text-[14px] font-extrabold">{team?.name || "개인용"} <ChevronDown className="h-4 w-4" /></span>
          {team && <span className="mt-0.5 block text-[12px]" style={{ color: W.muted }}>{[team.church, team.role].filter(Boolean).join(" · ")}</span>}
        </button>
        <nav className="mt-4 space-y-1">
          {/* (2026-12-26) 앱처럼 팀원 초대는 인도자만(팀원에게는 안 보임) */}
          {MENU.filter((m) => m.to !== "/app/invite" || !team || team.role === "인도자").map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] transition ${isActive ? "font-bold" : "hover:bg-[#F7F8FA]"}`}
              style={({ isActive }) => ({ background: isActive ? W.bg : undefined, color: isActive ? W.ink : W.sub })}>
              <Icon className="h-[18px] w-[18px]" /> {label}
            </NavLink>
          ))}
        </nav>
        {tip}
        <button type="button" onClick={() => navigate("/app/viewer")}
          className="mt-auto flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-bold text-white" style={{ background: W.ink }}>
          <Music className="h-4 w-4" /> 이번 주 악보 보기
        </button>
        {/* (2026-12-19) 로그아웃 — 예전엔 내 정보 맨 아래에만 있어서 찾기 어려웠음 */}
        <button type="button" onClick={() => void auth.signOut().then(() => navigate("/app/login"))}
          className="mt-2 flex h-10 items-center justify-center gap-1.5 rounded-xl text-[14px] font-semibold transition-colors hover:bg-[#F7F8FA]" style={{ color: W.muted }}>
          <LogOut className="h-4 w-4" /> 로그아웃
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* (2026-12-18) 휴대폰 · 태블릿: 위에 팀 이름 + 이번 주 악보, 아래에 메뉴 탭 */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-white/90 px-4 backdrop-blur lg:hidden" style={{ borderColor: W.line }}>
          <button type="button" onClick={onTeamClick} className="flex min-w-0 items-center gap-1 text-left">
            <span className="truncate text-[17px] font-extrabold tracking-[-0.02em]">{team?.name || "개인용"}</span>
            <ChevronDown className="h-4 w-4 shrink-0" style={{ color: W.muted }} />
          </button>
          <span className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => navigate("/app/notify")} title="알림" className="flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95" style={{ color: W.sub }}>
              <Bell className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => navigate("/app/viewer")}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold text-white transition-transform active:scale-95" style={{ background: W.ink }}>
              <Music className="h-3.5 w-3.5" /> 이번 주 악보
            </button>
          </span>
        </header>
        <main className="min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:py-8">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" style={{ borderColor: W.line }}>
        {MENU.filter((m) => !m.wide && (m.to !== "/app/invite" || !team || team.role === "인도자")).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors active:scale-95"
            style={({ isActive }) => ({ color: isActive ? W.ink : W.muted })}>
            <Icon className="h-[22px] w-[22px]" /> {label === "팀원 초대하기" ? "초대" : label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
