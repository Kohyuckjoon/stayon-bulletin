// 콘티온 웹(2026-12-16) — 화면 공통 색 · 작은 부품
// 콘티온 웹 화면 전용. 주보 · 홈페이지 화면은 이 파일을 쓰지 않음
import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes, type ButtonHTMLAttributes, type KeyboardEvent as RKeyboardEvent } from "react";

export const W = {
  ink: "#191F28", // 검은 카드 · 버튼
  sub: "#4E5968",
  muted: "#8B95A1",
  line: "#E5E8EB",
  bg: "#F2F4F6", // 화면 바탕
  field: "#F2F4F6", // 입력칸
  blue: "#3A5A8C", // 강조 글자(키 · "3곡")
  blueBg: "#EAF0F8",
};

export function Field({ label, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>{label}</span>
      <input {...p}
        className={`h-12 w-full rounded-xl px-4 text-[16px] outline-none ring-[#191F28]/15 transition focus:ring-2 ${p.className || ""}`}
        style={{ background: W.field, color: W.ink, ...(p.style || {}) }} />
    </label>
  );
}

export function PrimaryBtn({ children, ...p }: { children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p}
      className={`flex h-12 w-full items-center justify-center rounded-xl text-[15px] font-bold text-white transition-[transform,opacity,filter] duration-150 hover:brightness-125 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 ${p.className || ""}`}
      style={{ background: W.ink, ...(p.style || {}) }}>
      {children}
    </button>
  );
}

export function Spinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-gray-200" style={{ borderTopColor: W.ink }} aria-label="불러오는 중" />
    </div>
  );
}

// 로그인 · 가입 화면 틀(2026-12-18 개편): 주보 로그인과 같은 "화면 전체 좌우 나눔" 틀 + 콘티온 색(검정)
//  왼쪽: 로고 · 문구 · 기능 3줄 · 콘티온 화면 그림 / 오른쪽: 돌아가기 + 입력 칸
export function AuthShell({ children, backTo }: { children: ReactNode; backTo: string }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]" style={{ wordBreak: "keep-all", color: W.ink }}>
      <aside className="relative hidden overflow-hidden text-white lg:flex lg:h-screen lg:flex-col lg:px-14 lg:py-12" style={{ background: W.ink }}>
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-white/[0.04]" />
        <div className="flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10"><NoteIcon className="h-5 w-5" /></span>
          <span className="leading-tight"><b className="block text-[18px] font-extrabold tracking-[-0.02em]">STAYON 콘티온</b><span className="text-[11px] font-bold tracking-[0.16em] text-white/45">WORSHIP TEAM</span></span>
        </div>
        <h1 className="mt-16 text-[36px] font-extrabold leading-[1.3] tracking-[-0.03em] animate-in fade-in slide-in-from-bottom-3 duration-700 fill-mode-both" style={{ animationDelay: "100ms" }}>
          찬양팀 악보,<br /><span className="text-white/55">이제 한 곳에서</span>
        </h1>
        <ul className="mt-8 space-y-3.5 text-[15px] font-semibold text-white/85">
          {["악보만 올리면 원하는 키로 코드 변환", "팀원과 함께 넘기는 악보", "이번 주 콘티 · 연습 일정 · 알림"].map((t, i) => (
            <li key={t} className="flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both" style={{ animationDelay: `${250 + i * 100}ms` }}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[12px]">✓</span>{t}
            </li>
          ))}
        </ul>
        <AuthArt />
      </aside>
      <main className="relative flex min-h-screen flex-col px-5 py-6 sm:px-10 sm:py-10 lg:h-screen lg:min-h-0 lg:overflow-y-auto lg:px-16 lg:py-0">
        <a href={backTo} className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold transition-colors hover:text-[#191F28] lg:absolute lg:left-16 lg:top-10" style={{ color: W.sub }}>
          <span aria-hidden>←</span> 돌아가기
        </a>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both">
          <p className="mb-6 flex items-center gap-2 text-[15px] font-extrabold tracking-[-0.02em] lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white" style={{ background: W.ink }}><NoteIcon className="h-4 w-4" /></span> STAYON 콘티온
          </p>
          {children}
        </div>
      </main>
    </div>
  );
}

function NoteIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>;
}

// 왼쪽 아래 그림: 콘티온 화면 모양(이번 주 콘티 카드 + 코드가 붙은 악보) — 그림용, 실제 데이터 아님
function AuthArt() {
  const rows = [["G", "D/F#", "Em", "C"], ["G", "D", "C", "D"], ["Em", "D", "C", "G"]];
  return (
    <div className="relative mt-auto h-[300px] animate-in fade-in slide-in-from-bottom-6 duration-1000 fill-mode-both" style={{ animationDelay: "450ms" }}>
      <div className="absolute bottom-[-40px] left-0 w-[340px] rotate-[-4deg] rounded-3xl bg-white p-6 text-[#191F28] shadow-2xl shadow-black/40">
        <p className="text-[12px] font-bold text-[#8B95A1]">주 하나님 지으신 모든 세계 · <span className="text-[#3A5A8C]">G → A</span></p>
        <div className="mt-4 space-y-4">
          {rows.map((r, i) => (
            <div key={i}>
              <div className="flex justify-between text-[13px] font-extrabold text-[#3A5A8C]">{r.map((c, k) => <span key={k}>{c}</span>)}</div>
              <div className="mt-1.5 h-[6px] rounded-full bg-[#F2F4F6]" />
              <div className="mt-1 h-[6px] w-2/3 rounded-full bg-[#F2F4F6]" />
            </div>
          ))}
        </div>
      </div>
      <div className="absolute bottom-6 left-[290px] w-[250px] rotate-[3deg] rounded-3xl bg-[#2B323C] p-5 shadow-2xl shadow-black/40 ring-1 ring-white/10">
        <p className="text-[11px] font-bold text-white/50">12/21 · 주일 2부</p>
        <p className="mt-1 text-[18px] font-extrabold">이번 주 콘티</p>
        <ol className="mt-3 space-y-2 text-[13px] text-white/80">
          {[["주 하나님 지으신 모든 세계", "A"], ["내 주를 가까이 하게 함은", "D"], ["만복의 근원 하나님", "G"]].map(([t, k], i) => (
            <li key={t} className="flex items-center gap-2"><span className="text-white/40">{i + 1}</span><span className="flex-1 truncate">{t}</span><span className="rounded-md bg-white/10 px-1.5 text-[11px] font-bold">{k}</span></li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// (2026-12-18) 팝업 공통: 열릴 때 스르륵 커지고, 닫힐 때도 스르륵 작아지며 사라짐.
// 닫는 동안(0.2초)에도 내용이 비지 않게 마지막 내용을 붙잡아 둠
export function Modal({ open, onClose, className = "", children }: { open: boolean; onClose: () => void; className?: string; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  const [closing, setClosing] = useState(false);
  const last = useRef<ReactNode>(children);
  if (open) last.current = children;
  useEffect(() => {
    if (open) { setShown(true); setClosing(false); return; }
    if (!shown) return;
    setClosing(true);
    const t = setTimeout(() => { setShown(false); setClosing(false); }, 200);
    return () => clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open && !shown) return null;
  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 duration-200 ${closing ? "animate-out fade-out fill-mode-forwards pointer-events-none" : "animate-in fade-in"}`} onClick={onClose}>
      <div className={`duration-200 ease-out ${closing ? "animate-out fade-out zoom-out-95 slide-out-to-bottom-2 fill-mode-forwards" : "animate-in fade-in zoom-in-95 slide-in-from-bottom-2"} ${className}`} onClick={(e) => e.stopPropagation()}>
        {last.current}
      </div>
    </div>
  );
}

// (2026-12-18) 화면에 들어오면 아래에서 살짝 올라오며 나타남(한 번만). 움직임 줄이기 설정이면 바로 보임
export function Reveal({ children, delay = 0, className = "", as: Tag = "div" }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "section" | "li" }) {
  const ref = useRef<HTMLElement | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref as never} className={`transition-[opacity,transform] duration-700 ease-out ${on ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"} ${className}`} style={{ transitionDelay: on ? `${delay}ms` : "0ms" }}>
      {children}
    </Tag>
  );
}

// (2026-12-18) 비밀번호 칸: 오른쪽 눈 아이콘으로 보이기 · 숨기기
export function PwField({ label, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>{label}</span>
      <span className="relative block">
        <input {...p} type={show ? "text" : "password"}
          className="h-12 w-full rounded-xl px-4 pr-12 text-[16px] outline-none ring-[#191F28]/15 transition focus:ring-2"
          style={{ background: W.field, color: W.ink }} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "비밀번호 숨기기" : "비밀번호 보기"}
          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition-colors hover:bg-black/5" style={{ color: W.muted }}>
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{show && <path d="M3 3l18 18" />}
          </svg>
        </button>
      </span>
    </label>
  );
}

// ── Material 느낌 셀렉 박스(2026-12-19) — 테두리 칸 + 위로 떠오르는 이름표 + 그림자 메뉴(열기·닫기 애니메이션)
//  키보드: Enter/Space/↓ 열기 · ↑↓ 이동 · Enter 고르기 · Esc 닫기. 바깥을 누르면 닫힘
export function MSelect<T extends string>({ label, value, options, onChange, className = "" }: {
  label: string; value: T; options: { value: T; label: ReactNode; hint?: string }[]; onChange: (v: T) => void; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false); // 닫힘 애니메이션 동안 메뉴 유지
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const cur = options.find((o) => o.value === value);
  useEffect(() => {
    if (open) { setShown(true); setHi(Math.max(0, options.findIndex((o) => o.value === value))); return; }
    const t = setTimeout(() => setShown(false), 150);
    return () => clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open]);
  useEffect(() => { // 고른 줄이 보이게
    if (open) (list.current?.children[hi] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  }, [open, hi]);
  const pick = (v: T) => { onChange(v); setOpen(false); };
  const onKey = (e: RKeyboardEvent) => {
    if (e.key === "Escape") { if (open) { e.stopPropagation(); setOpen(false); } return; }
    if (!open && ["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(options.length - 1, h + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(options[hi].value); }
  };
  return (
    <div ref={box} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen(!open)} onKeyDown={onKey} aria-haspopup="listbox" aria-expanded={open}
        className="group relative flex h-14 w-full items-center rounded-xl border bg-white px-4 text-left text-[17px] font-bold outline-none transition-[border-color,box-shadow] duration-200"
        style={{ borderColor: open ? W.ink : "#D1D6DB", boxShadow: open ? `inset 0 0 0 1px ${W.ink}` : undefined, color: W.ink }}>
        <span className="absolute -top-2 left-3 bg-white px-1 text-[12px] font-semibold leading-none transition-colors" style={{ color: open ? W.ink : W.muted }}>{label}</span>
        <span className="min-w-0 flex-1 truncate">{cur?.label}</span>
        {cur?.hint && <span className="mr-2 shrink-0 text-[13px] font-medium" style={{ color: W.muted }}>{cur.hint}</span>}
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 transition-transform duration-200" style={{ transform: open ? "rotate(180deg)" : undefined, color: W.sub }}><path d="M7 10l5 5 5-5z" fill="currentColor" /></svg>
      </button>
      {shown && (
        <ul ref={list} role="listbox"
          className={`absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-[280px] origin-top overflow-y-auto rounded-xl bg-white py-1.5 shadow-[0_2px_4px_rgba(0,0,0,0.06),0_10px_28px_rgba(0,0,0,0.14)] duration-150 ${open ? "animate-in fade-in zoom-in-95 slide-in-from-top-1" : "animate-out fade-out zoom-out-95 fill-mode-forwards"}`}>
          {options.map((o, i) => {
            const sel = o.value === value;
            return (
              <li key={o.value} role="option" aria-selected={sel} onPointerEnter={() => setHi(i)} onClick={() => pick(o.value)}
                className="flex h-12 cursor-pointer items-center gap-3 px-4 text-[16px] transition-colors"
                style={{ background: sel ? "#EEF1F4" : i === hi ? "#F7F8FA" : undefined, fontWeight: sel ? 800 : 500, color: W.ink }}>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.hint && <span className="text-[13px] font-medium" style={{ color: W.muted }}>{o.hint}</span>}
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" style={{ opacity: sel ? 1 : 0 }}><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" fill={W.ink} /></svg>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
