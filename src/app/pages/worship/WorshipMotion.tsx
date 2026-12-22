// 콘티온 소개 화면 움직임(2026-12-22) — 토스 소개 화면처럼 화면 속 그림이 스스로 움직이게
//  · GIF 대신 코드로 그려서 글자가 선명하고 가벼움
//  · "움직임 줄이기" 설정을 켠 사람에게는 멈춘 그림으로 보임
import { useEffect, useRef, useState } from "react";
import { Bell, Check, ChevronLeft, ChevronRight, Music } from "lucide-react";

// ── 움직임 정의(한 번만 넣으면 소개 화면 · 사용법 어디서나 씀) ──
export function MotionStyles() {
  return (
    <style>{`
@keyframes wm-float { 0%,100% { transform: translateY(0) rotate(-2deg) } 50% { transform: translateY(-12px) rotate(-2deg) } }
@keyframes wm-cursor { 0% { transform: translate(52px,46px); opacity: 0 } 12% { opacity: 1 } 42% { transform: translate(0,0) } 50% { transform: translate(0,0) scale(.82) } 58% { transform: translate(0,0) scale(1) } 86% { opacity: 1; transform: translate(0,0) } 100% { opacity: 0; transform: translate(0,0) } }
@keyframes wm-ripple { 0%,46% { transform: scale(.7); opacity: 0 } 52% { opacity: .55 } 80% { transform: scale(1.5); opacity: 0 } 100% { opacity: 0 } }
@keyframes wm-press { 0%,48% { transform: scale(1) } 53% { transform: scale(.93) } 62%,100% { transform: scale(1) } }
@keyframes wm-swap-a { 0%,42% { opacity: 1; transform: translateY(0) } 50%,92% { opacity: 0; transform: translateY(-8px) } 100% { opacity: 1; transform: translateY(0) } }
@keyframes wm-swap-b { 0%,42% { opacity: 0; transform: translateY(8px) } 50%,92% { opacity: 1; transform: translateY(0) } 100% { opacity: 0; transform: translateY(8px) } }
@keyframes wm-pages { 0%,20% { transform: translateX(0) } 30%,55% { transform: translateX(-100%) } 65%,90% { transform: translateX(-200%) } 100% { transform: translateX(0) } }
@keyframes wm-drop { 0%,8% { transform: translateY(-120%); opacity: 0 } 18%,70% { transform: translateY(0); opacity: 1 } 80%,100% { transform: translateY(-120%); opacity: 0 } }
@keyframes wm-bar { 0% { width: 8% } 100% { width: 100% } }
@keyframes wm-pop { 0% { transform: scale(.4); opacity: 0 } 60% { transform: scale(1.1); opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
[data-play] .wm-cursor { animation: wm-cursor 2.8s cubic-bezier(.4,0,.2,1) infinite }
[data-play] .wm-ripple { animation: wm-ripple 2.8s ease-out infinite }
[data-play] .wm-press { animation: wm-press 2.8s ease-out infinite }
.wm-float { animation: wm-float 6s ease-in-out infinite }
.wm-swap-a { animation: wm-swap-a 5s ease-in-out infinite }
.wm-swap-b { animation: wm-swap-b 5s ease-in-out infinite }
.wm-pages { animation: wm-pages 7.5s cubic-bezier(.65,0,.35,1) infinite }
.wm-drop { animation: wm-drop 4.5s cubic-bezier(.2,.8,.2,1) infinite }
@keyframes wm-m-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-12px) } }
@keyframes wm-m-shadow { 0%,100% { transform: scaleX(1); opacity: .18 } 50% { transform: scaleX(.78); opacity: .09 } }
@keyframes wm-m-blink { 0%,90% { transform: translate(-50%,-50%) scaleY(0) } 93%,95% { transform: translate(-50%,-50%) scaleY(1) } 98%,100% { transform: translate(-50%,-50%) scaleY(0) } }
@keyframes wm-m-in { 0% { transform: scale(.4) rotate(-12deg); opacity: 0 } 60% { transform: scale(1.08) rotate(3deg); opacity: 1 } 80% { transform: scale(.97) rotate(-1deg) } 100% { transform: scale(1) rotate(0) } }
@keyframes wm-m-jelly { 0% { transform: scale(1,1) } 25% { transform: scale(1.14,.86) translateY(4px) } 45% { transform: scale(.9,1.1) translateY(-14px) } 65% { transform: scale(1.05,.95) } 82% { transform: scale(.98,1.02) } 100% { transform: scale(1,1) } }
@keyframes wm-m-note { 0% { transform: translate(0,0) scale(.6); opacity: 0 } 15% { opacity: 1; transform: translate(calc(var(--dx) * .3), -18px) scale(1) } 100% { transform: translate(var(--dx), -90px) scale(.9) rotate(var(--rot)); opacity: 0 } }
@keyframes wm-m-shine { 0%,78% { transform: translateX(-120%) skewX(-18deg) } 92%,100% { transform: translateX(220%) skewX(-18deg) } }
.wm-m-float { animation: wm-m-float 3.6s ease-in-out infinite }
.wm-m-shadow { animation: wm-m-shadow 3.6s ease-in-out infinite }
.wm-m-blink { animation: wm-m-blink 4.4s linear infinite; transform: translate(-50%,-50%) scaleY(0) }
.wm-m-in { animation: wm-m-in .9s cubic-bezier(.2,.9,.3,1.2) both }
.wm-m-jelly { animation: wm-m-jelly .7s cubic-bezier(.3,.7,.4,1) }
.wm-m-shine { animation: wm-m-shine 6s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) {
  .wm-m-float, .wm-m-shadow, .wm-m-blink, .wm-m-in, .wm-m-jelly, .wm-m-shine { animation: none !important }
  .wm-float, .wm-swap-a, .wm-swap-b, .wm-pages, .wm-drop, [data-play] .wm-cursor, [data-play] .wm-ripple, [data-play] .wm-press { animation: none !important }
  .wm-swap-b { opacity: 0 } .wm-cursor { opacity: 0 }
}
`}</style>
  );
}

// 화면에 보이는지(보일 때만 움직이게)
export function useInView<T extends HTMLElement>(margin = "0px") {
  const ref = useRef<T | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return [ref, on] as const;
}

// 마우스 화살표 + 누를 때 퍼지는 원(사용법 그림 속 "누를 곳")
export function ClickCursor() {
  return (
    <>
      <span className="wm-ripple pointer-events-none absolute inset-0 rounded-xl bg-[#3182F6]/40 opacity-0" />
      <span className="wm-cursor pointer-events-none absolute left-1/2 top-1/2 z-10 opacity-0">
        <svg width="22" height="22" viewBox="0 0 24 24" className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.25)]">
          <path d="M5 3l14 7.5-6.2 1.6L10.5 19z" fill="#191F28" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </span>
    </>
  );
}

// ── 첫 화면: 떠 있는 폰 — 악보 키가 G ↔ A 로 바뀜 ──
const KEYS = {
  G: ["G", "D/F#", "Em", "C", "Am7", "D"],
  A: ["A", "E/G#", "F#m", "D", "Bm7", "E"],
};
export function HeroPhone() {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [k, setK] = useState<"G" | "A">("G");
  useEffect(() => {
    if (!inView || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setK((v) => (v === "G" ? "A" : "G")), 2600);
    return () => clearInterval(t);
  }, [inView]);
  return (
    <div ref={ref} className="wm-float w-[250px] rounded-[38px] bg-[#191F28] p-2.5 shadow-[0_30px_60px_rgba(15,23,42,0.25)]">
      <div className="h-[500px] overflow-hidden rounded-[30px] bg-white">
        <div className="flex items-center justify-between px-5 pt-4 text-[11px] font-bold text-[#191F28]"><span>9:41</span><span className="h-4 w-16 rounded-full bg-[#191F28]" /><span>100%</span></div>
        <div className="mt-4 flex items-center gap-1 px-4 text-[#8B95A1]"><ChevronLeft className="h-4 w-4" /><span className="text-[12px] font-semibold">주일 2부 예배</span></div>
        <div className="mt-2 flex items-end justify-between px-4">
          <div>
            <p className="text-[11px] font-semibold text-[#8B95A1]">1 / 4</p>
            <p className="text-[16px] font-extrabold tracking-[-0.02em] text-[#191F28]">주 하나님 지으신 모든 세계</p>
          </div>
        </div>
        {/* 키 바꾸기 */}
        <div className="mt-3 flex items-center gap-2 px-4">
          <span className="flex h-8 items-center rounded-full bg-[#F2F4F6] px-3 text-[12px] font-bold text-[#4E5968]">원래 G</span>
          <ChevronRight className="h-4 w-4 text-[#B0B8C1]" />
          <span className="relative flex h-8 min-w-[62px] items-center justify-center rounded-full bg-[#3182F6] px-3 text-[13px] font-extrabold text-white transition-transform duration-300" style={{ transform: k === "A" ? "scale(1.06)" : "scale(1)" }}>
            {k}키
          </span>
        </div>
        {/* 악보 */}
        <div className="mx-4 mt-4 rounded-2xl bg-[#F9FAFB] p-4">
          {[0, 1, 2].map((r) => (
            <div key={r} className={r ? "mt-5" : ""}>
              <div className="flex gap-6 text-[14px] font-extrabold text-[#1B64DA]">
                {[0, 1].map((c) => {
                  const i = r * 2 + c;
                  return (
                    <span key={c} className="relative block h-5 w-14 overflow-hidden">
                      <span className="absolute inset-0 transition-all duration-500" style={{ transitionDelay: `${i * 60}ms`, opacity: k === "G" ? 1 : 0, transform: k === "G" ? "translateY(0)" : "translateY(-12px)" }}>{KEYS.G[i]}</span>
                      <span className="absolute inset-0 transition-all duration-500" style={{ transitionDelay: `${i * 60}ms`, opacity: k === "A" ? 1 : 0, transform: k === "A" ? "translateY(0)" : "translateY(12px)" }}>{KEYS.A[i]}</span>
                    </span>
                  );
                })}
              </div>
              <div className="mt-1.5 space-y-1.5">{[0, 1, 2, 3, 4].map((l) => <div key={l} className="h-px bg-[#D1D6DB]" />)}</div>
            </div>
          ))}
        </div>
        {/* 알림 */}
        <div className="mx-4 mt-4 flex items-center gap-2 rounded-2xl bg-[#191F28] px-3.5 py-3 text-white transition-all duration-500"
          style={{ opacity: k === "A" ? 1 : 0, transform: k === "A" ? "translateY(0)" : "translateY(10px)" }}>
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3182F6]"><Check className="h-3.5 w-3.5" /></span>
          <span className="text-[12px] font-bold">A키로 바꿨어요 · 팀원 4명에게도 보여요</span>
        </div>
      </div>
    </div>
  );
}

// ── 기능 카드 그림 ──
// 1) 코드 변환: 코드가 G → A 로 바뀌었다 돌아옴
export function ArtChord() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="w-[220px] rounded-2xl bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-[#8B95A1]">은혜</span>
          <span className="relative flex h-6 w-12 items-center justify-center overflow-hidden rounded-full bg-[#E8F3FF] text-[11px] font-extrabold text-[#1B64DA]">
            <span className="wm-swap-a absolute">G키</span><span className="wm-swap-b absolute opacity-0">A키</span>
          </span>
        </div>
        {[0, 1].map((r) => (
          <div key={r} className="mt-3">
            <div className="flex gap-5 text-[13px] font-extrabold text-[#1B64DA]">
              {[0, 1, 2].map((c) => {
                const i = (r * 3 + c) % 6;
                return (
                  <span key={c} className="relative block h-5 w-10">
                    <span className="wm-swap-a absolute" style={{ animationDelay: `${i * 70}ms` }}>{KEYS.G[i]}</span>
                    <span className="wm-swap-b absolute opacity-0" style={{ animationDelay: `${i * 70}ms` }}>{KEYS.A[i]}</span>
                  </span>
                );
              })}
            </div>
            <div className="mt-1 space-y-1">{[0, 1, 2].map((l) => <div key={l} className="h-px bg-[#E5E8EB]" />)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
// 2) 함께 넘기기: 인도자 화면과 팀원 화면이 같이 넘어감
function MiniPages({ big }: { big?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-xl bg-white shadow-[0_6px_18px_rgba(15,23,42,0.08)] ${big ? "w-[118px]" : "w-[70px]"}`}>
      <div className="wm-pages flex">
        {["1", "2", "3"].map((n) => (
          <div key={n} className={`w-full shrink-0 ${big ? "p-3" : "px-2 py-1.5"}`}>
            <p className={`font-extrabold text-[#191F28] ${big ? "text-[11px]" : "text-[8px]"}`}>{n}번 곡</p>
            <div className={`mt-1.5 ${big ? "space-y-1.5" : "space-y-1"}`}>{(big ? [0, 1, 2, 3] : [0, 1]).map((l) => <div key={l} className="h-px bg-[#D1D6DB]" />)}</div>
            <p className={`mt-1.5 font-bold text-[#3182F6] ${big ? "text-[10px]" : "text-[7px]"}`}>{n} / 3</p>
          </div>
        ))}
      </div>
    </div>
  );
}
export function ArtLive() {
  return (
    <div className="flex h-full items-center justify-center gap-4">
      <div className="text-center"><MiniPages big /><p className="mt-2 text-[11px] font-bold text-[#191F28]">인도자</p></div>
      <div className="grid gap-2">
        {["하늘", "준호", "서연"].map((n) => (
          <div key={n} className="flex items-center gap-1.5"><MiniPages /><span className="text-[10px] font-semibold text-[#8B95A1]">{n}</span></div>
        ))}
      </div>
    </div>
  );
}
// 3) 콘티 · 알림: 위에서 알림이 내려옴
export function ArtNotice() {
  return (
    <div className="relative flex h-full items-center justify-center">
      <div className="w-[210px] rounded-2xl bg-white p-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
        <p className="text-[11px] font-bold text-[#8B95A1]">이번 주 콘티 · 12월 28일</p>
        {["주 하나님 지으신 모든 세계", "은혜", "주님의 마음을 가진 자"].map((t, i) => (
          <div key={t} className="mt-2 flex items-center justify-between text-[11.5px]">
            <span className="truncate font-semibold text-[#191F28]">{i + 1}. {t}</span><span className="ml-2 shrink-0 font-bold text-[#3182F6]">A</span>
          </div>
        ))}
      </div>
      <div className="absolute left-1/2 top-2 w-[230px] -translate-x-1/2">
        <div className="wm-drop flex items-center gap-2 rounded-2xl bg-[#191F28]/95 px-3 py-2.5 text-white shadow-lg">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#3182F6]"><Bell className="h-3.5 w-3.5" /></span>
          <span className="min-w-0"><span className="block text-[10px] text-white/60">콘티온 · 지금</span><span className="block truncate text-[11.5px] font-bold">이번 주 콘티가 올라왔어요</span></span>
        </div>
      </div>
    </div>
  );
}

// ── "이런 적 있으시죠?" 끝에: 콘티온이면 이렇게 정리 ──
export function ChatOutro() {
  // 대화가 다 올라온 뒤(약 1.2초) 파란 카드가 올라옴
  const [ref, inView] = useInView<HTMLDivElement>("0px 0px -10% 0px");
  const [show, setShow] = useState(false);
  useEffect(() => { if (!inView || show) return; const t = setTimeout(() => setShow(true), 1200); return () => clearTimeout(t); }, [inView, show]);
  return (
    <div ref={ref} className={`mt-4 rounded-2xl bg-[#3182F6] p-4 text-white transition-all duration-700 ease-out ${show ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}>
      <p className="flex items-center gap-1.5 text-[12px] font-bold text-white/80"><Music className="h-3.5 w-3.5" />콘티온이면</p>
      <p className="mt-1 text-[15px] font-extrabold">악보 한 번 올리면 팀 전체가 같은 걸 봐요</p>
      <div className="mt-3 flex items-center gap-2">
        <span className="flex -space-x-1">
          {["하", "준", "서", "민"].map((n, i) => (
            <span key={n} className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[#1B64DA] ring-2 ring-[#3182F6]"
              style={show ? { animation: `wm-pop .5s ${700 + i * 120}ms both` } : { opacity: 0 }}>{n}</span>
          ))}
        </span>
        <span className="text-[12px] font-bold text-white/90">4명이 같은 악보 · A키로 보는 중</span>
      </div>
    </div>
  );
}

// ── 콘티온 아이콘 캐릭터(2026-12-22) — 둥실 떠 있고, 눈을 깜빡이고, 마우스 쪽으로 고개를 기울이고, 누르면 통통 튀며 음표가 올라감
//  그림 한 장(public/kontion_icon.png, 앱 아이콘 원본을 줄인 것)이라 펜 · 음표처럼 그림 안 일부만 따로 움직이진 않음
const NOTES = ["♪", "♫", "♩", "♬"];
export function KontionMascot({ size = 112, className = "" }: { size?: number; className?: string }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [jelly, setJelly] = useState(false);
  const [notes, setNotes] = useState<{ id: number; ch: string; dx: number; rot: number }[]>([]);
  // 마우스 쪽으로 살짝 기울기(마우스가 있는 기기 · 움직임 줄이기 아닐 때만)
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: fine)").matches || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = box.current; if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 500));
        const dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 400));
        setTilt({ x: -dy * 12, y: dx * 16 });
      });
    };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);
  const poke = () => {
    setJelly(false); requestAnimationFrame(() => setJelly(true));
    const id = Date.now();
    setNotes((n) => [...n.slice(-5), { id, ch: NOTES[Math.floor(Math.random() * NOTES.length)], dx: Math.round(Math.random() * 80 - 40), rot: Math.round(Math.random() * 40 - 20) }]);
    setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), 1300);
  };
  const lid = Math.max(1.5, size * 0.014);
  return (
    <div ref={box} className={`relative inline-block select-none ${className}`} style={{ width: size }}>
      {/* 누르면 올라가는 음표 */}
      {notes.map((n) => (
        <span key={n.id} className="pointer-events-none absolute left-1/2 top-2 z-20 font-black text-[#3182F6]"
          style={{ fontSize: size * 0.26, animation: "wm-m-note 1.2s ease-out forwards", ["--dx" as string]: `${n.dx}px`, ["--rot" as string]: `${n.rot}deg` }}>{n.ch}</span>
      ))}
      <div className="wm-m-float">
        <div style={{ transform: `perspective(700px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transition: "transform .35s cubic-bezier(.2,.8,.2,1)" }}>
          <div className="wm-m-in">
            <button type="button" onClick={poke} aria-label="콘티온"
              onAnimationEnd={(e) => { if (e.animationName === "wm-m-jelly") setJelly(false); }}
              className={`relative block w-full overflow-hidden rounded-[24%] shadow-[0_18px_40px_rgba(49,130,246,0.35)] transition-[filter] duration-200 hover:brightness-105 ${jelly ? "wm-m-jelly" : ""}`}>
              <img src="/kontion_icon.png" alt="" draggable={false} className="block w-full" width={size} height={size} />
              {/* 눈 깜빡임: 눈 위치에 눈꺼풀을 잠깐 덮음(감은 눈 선 포함) */}
              {[38.5, 61.1].map((left) => (
                <span key={left} className="wm-m-blink absolute rounded-full" style={{ left: `${left}%`, top: "27.9%", width: "10.5%", height: "10.5%", background: "radial-gradient(circle at 50% 35%, #F7F8FB, #E9ECF2)" }}>
                  <span className="absolute left-[14%] right-[14%] top-[38%] h-[28%] rounded-b-full" style={{ borderBottom: `${lid}px solid #1E2235` }} />
                </span>
              ))}
              {/* 가끔 반짝 */}
              <span className="wm-m-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
            </button>
          </div>
        </div>
      </div>
      <div className="wm-m-shadow mx-auto mt-3 h-2.5 w-[62%] rounded-full bg-[#191F28] blur-[4px]" />
    </div>
  );
}
