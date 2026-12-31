// 찬양팀 앱 "STAYON 콘티온" 소개 페이지(2026-12-04)
// 주소: worship.stayon-platform.com (bulletin.../worship 도 같은 화면, 검색 대표 주소는 worship 쪽)
// 문구는 앱(stayon_worship)의 소개·온보딩 화면 문구를 그대로 가져옴
import { Music2, Users, ListMusic, ArrowRight, Check, LogOut, Info } from "lucide-react";
import { KakaoChannelButton } from "../../components/KakaoChannelButton";
import { useEffect, useState, type CSSProperties } from "react";
import { Reveal } from "./app/ui"; // (2026-12-18) 화면에 들어오면 스르륵
import { DownloadQr, ReleaseCard } from "./appStores"; // (2026-12-19) 지원 현황 · 스토어 · QR
import { GuideBody } from "./WorshipGuide";
import { MotionStyles, HeroPhone, ArtChord, ArtLive, ArtNotice, ChatOutro, KontionMascot } from "./WorshipMotion"; // (2026-12-22) 토스처럼 움직이는 그림 // (2026-12-22) 사용법 — 이 소개 화면 안에서 바로
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../../firebase";

// (2026-12-22) 콘티온 전용 카카오 채널 "찬양팀 콘티온 플랫폼(STAYON)" — 예전엔 주보 채널(_xexmExnX)
const KAKAO_CHAT = "https://pf.kakao.com/_xlwLDX/chat";

const FEATURES = [
  {
    icon: Music2,
    title: "악보만 올리면 자동 코드 변환",
    desc: "악보 사진을 올리고 원하는 키를 고르면 코드가 알아서 바뀌어요. 더 이상 코드를 일일이 고쳐 적지 않아도 돼요.",
  },
  {
    icon: Users,
    title: "팀원과 함께 넘기는 악보",
    desc: "인도자가 악보를 넘기면 팀원 화면도 같이 넘어가요. 누가 키를 바꿨는지도 바로 알려 드려요.",
  },
  {
    icon: ListMusic,
    title: "콘티 · 연습 일정 · 알림을 한 곳에",
    desc: "이번 주 콘티와 연습 일정을 팀 전체가 같이 보고, 바뀐 내용은 알림으로 받아요.",
  },
];

const CHAT = [
  { name: "김하늘", text: "이번 주 콘티 악보입니다~ 2번은 C로 내렸어요", files: ["빛가운데서서_C키_수정.jpg", "주품에_최종_진짜최종.pdf"] },
  { name: "이준호", text: "혹시 2번 C 버전 다시 올려주실 수 있나요? 저번 파일이 안 열려요 ㅠ" },
  { name: "박서연", text: "저도 노트에 옮기다가 순서 꼬였어요" },
];

// (2026-12-18) 첫 화면 글자들이 차례로 올라오며 나타남(지연 ms)
const rise = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

export function WorshipMain() {
  // 로그인 버튼(2026-12-16): 로그인 안 했으면 [로그인], 했으면 [내 팀으로] → 콘티온 웹(/app)
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (u) => setSignedIn(!!u)), []);
  // (2026-12-19) 로그아웃: 버튼이 스르륵 사라진 다음 로그아웃 → [내 팀으로]가 [로그인]으로 부드럽게 바뀜
  const [leaving, setLeaving] = useState(false);
  const logout = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => { void auth.signOut().finally(() => setLeaving(false)); }, 220);
  };
  return (
    <div className="min-h-screen bg-white text-[#191F28]" style={{ wordBreak: "keep-all" }}>
      <MotionStyles />
      {/* (2026-12-22) 맨 위 안내 띠: 웹 버전은 일부 기능 미지원(빨간 글씨) — 스크롤해도 맨 위에 고정, 그 아래 메뉴 줄도 고정 */}
      <div className="sticky top-0 z-40 flex h-9 items-center justify-center border-b border-[#FFE0E3] bg-[#FFF1F2] px-5 text-center text-[12.5px] font-bold text-[#F04452] md:text-[13px]">
        <span className="mr-2 shrink-0 rounded-full bg-[#F04452] px-2 py-0.5 text-[11px] font-bold text-white">개발 중</span>
        {/* 휴대폰은 한 줄에 들어가게 짧게(띠 높이가 고정이라 두 줄이 되면 메뉴와 겹침) */}
        <span className="truncate md:hidden">웹 버전은 12월 안에 모두 공개돼요</span>
        <span className="hidden md:inline">지금 개발 중이라 일부 기능이 지원되지 않을 수 있어요 · 웹 버전은 12월 안에 모두 공개돼요</span>
      </div>
      {/* 상단 */}
      <header className="sticky top-9 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        {/* (2026-12-22) 휴대폰: 로고는 "콘티온"만, 로그아웃은 아이콘 — 버튼이 두 줄로 꺾이지 않게 */}
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:px-5">
          <p className="shrink-0 whitespace-nowrap text-[17px] font-extrabold tracking-[-0.02em]">
            <span className="hidden sm:inline">STAYON </span><span className="text-[#3182F6]">콘티온</span>
          </p>
          <div className="flex items-center gap-1.5 whitespace-nowrap sm:gap-2">
            {/* (2026-12-22) 사용법 — 이 화면 아래 사용법 칸으로 */}
            <a href="#guide" className="rounded-xl bg-[#F2F4F6] px-3 py-2 text-[13px] font-bold text-[#333D4B] hover:bg-[#E5E8EB] sm:px-3.5">사용법</a>
            <a href={KAKAO_CHAT} target="_blank" rel="noreferrer"
              className="rounded-xl bg-[#F2F4F6] px-3 py-2 text-[13px] font-bold text-[#333D4B] hover:bg-[#E5E8EB] sm:px-3.5">문의하기</a>
            {/* (2026-12-19) 로그인한 상태면 로그아웃도 — 누르면 이 화면 그대로, 버튼만 [로그인]으로 바뀜 */}
            {signedIn && (
              <button type="button" onClick={logout} aria-label="로그아웃"
                className={`rounded-xl px-2 py-2 sm:px-3 text-[13px] font-bold text-[#8B95A1] transition-colors hover:bg-[#F2F4F6] hover:text-[#4E5968] duration-200 ${leaving ? "animate-out fade-out zoom-out-95 fill-mode-forwards pointer-events-none" : "animate-in fade-in zoom-in-95"}`}><LogOut className="h-[18px] w-[18px] sm:hidden" /><span className="hidden sm:inline">로그아웃</span></button>
            )}
            <a href={signedIn ? "/app" : "/app/login"}
              className="shrink-0 overflow-hidden rounded-xl bg-[#191F28] px-3 py-2 text-[13px] sm:px-3.5 font-bold text-white transition-colors hover:bg-black">
              <span key={signedIn ? "in" : "out"} className={`inline-block duration-200 ${leaving ? "animate-out fade-out slide-out-to-top-2 fill-mode-forwards" : "animate-in fade-in slide-in-from-bottom-2"}`}>{signedIn ? "내 팀으로" : "로그인"}</span>
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* 첫 화면 */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-14 md:pt-16">
          {/* (2026-12-22) 왼쪽 문구 · 시작 버튼, 오른쪽 출시 현황 카드(휴대폰에선 위아래) */}
          <div className="grid items-center gap-10 text-center md:grid-cols-2 md:text-left">
            <div className="relative">
              {/* (2026-12-22) 콘티온 아이콘 캐릭터 — 둥실 · 깜빡 · 마우스 따라 기울기 · 누르면 통통 + 음표
                  넓은 화면(lg~): 제목 오른쪽 위 빈자리 / 그보다 좁으면 제목과 겹치지 않게 위에 */}
              <div className="mb-5 flex justify-center md:justify-start lg:absolute lg:right-[8%] lg:-top-16 lg:mb-0"><KontionMascot size={116} /></div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3FF] px-3 py-1 text-[13px] font-bold text-[#1B64DA] animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both" style={rise(0)}>
                🎉 오픈 기념 · 팀 플랜 모든 기능 무료
              </span>
              <h1 className="mt-5 text-[34px] font-extrabold leading-[1.25] tracking-[-0.03em] md:text-[48px] animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both" style={rise(100)}>
                찬양팀 악보,<br />코드 변환부터 공유까지
              </h1>
              <p className="mx-auto mt-5 max-w-[460px] text-[17px] leading-relaxed text-[#4E5968] md:mx-0 md:text-[19px] animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both" style={rise(200)}>
                아직도 찬양팀 악보 코드, 일일이 수작업하세요?{" "}<br className="hidden md:block" />
                이젠 STAYON 콘티온과 함께하세요.
              </p>
              <div className="mt-8 flex justify-center md:justify-start animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both" style={rise(300)}>
                {/* (2026-12-22) 두 버튼이 같은 곳(/app)이라 하나로 — 로그인 전 "웹에서 바로 시작하기", 로그인 후 "내 팀으로 가기" */}
                <a href="/app"
                  className="inline-flex h-[58px] w-full max-w-[300px] items-center justify-center gap-1.5 rounded-2xl bg-[#3182F6] px-7 text-[17px] font-bold sm:w-[240px] text-white transition-[background-color,transform] duration-150 hover:bg-[#1B64DA] active:scale-[0.97]">
                  {signedIn ? "내 팀으로 가기" : "웹에서 바로 시작하기"} <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
            {/* (2026-12-22) 출시 현황: 웹 · iOS · Android 한 줄씩 + 바로 열기/받기 + QR */}
            {/* (2026-12-22) 오른쪽: 떠 있는 폰(키가 G ↔ A 로 바뀜) 앞에 출시 현황 카드가 겹쳐 있음. 휴대폰 화면에선 카드만 */}
            <div className="relative mx-auto w-full max-w-[400px] md:mx-0 md:h-[560px] md:max-w-none animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both" style={rise(380)}>
              <div className="absolute right-2 top-0 hidden md:block lg:right-8"><HeroPhone /></div>
              <div className="relative z-10 md:absolute md:bottom-0 md:left-0 md:w-[330px]"><ReleaseCard /></div>
            </div>
          </div>

          {/* (2026-12-22) ?v=2: Cloudflare가 영상을 압축(br)해서 잘라 보내 가끔 재생이 멈췄음 → firebase.json에 no-transform(압축 금지)을 붙이고, 예전 압축본 대신 새로 받도록 주소를 바꿈 */}
          {/* (2026-12-16) 기능 소개 영상 — 키 변경 예시 카드 자리. 소리 없음 · 자동 재생 · 반복, 뜨기 전엔 첫 장면 그림 */}
          <div style={rise(450)} className="animate-in fade-in zoom-in-[0.97] duration-1000 ease-out fill-mode-both relative left-1/2 mt-14 w-[min(1440px,calc(100vw-40px))] -translate-x-1/2 overflow-hidden rounded-3xl bg-white shadow-[0_12px_40px_rgba(0,0,0,0.08)] ring-1 ring-slate-100">
            <video src="/worship_banner.mp4?v=2" poster="/worship_banner_poster.jpg" autoPlay muted loop playsInline preload="metadata"
              aria-label="콘티온 기능 소개 영상" className="block aspect-video w-full" />
          </div>
        </section>

        {/* 이런 적 있으시죠 */}
        <section className="bg-[#F9FAFB] py-16 md:py-24">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-5 md:grid-cols-2">
            <Reveal>
              <p className="text-[15px] font-bold text-[#3182F6]">이런 적 있으시죠?</p>
              <h2 className="mt-2 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[36px]">
                카톡으로 받고, 내려받고,<br />노트에 옮기고…
              </h2>
              <p className="mt-4 text-[16px] leading-relaxed text-[#4E5968]">
                리더가 악보 작업해서 올려 주는 찬양팀. 연습하다 보면 팀원이 코드를 바꿔서 다시 공유받을 때도 있죠.
                콘티온에서는 한 번 올린 악보를 팀 전체가 바로 같이 봐요.
              </p>
            </Reveal>
            <Reveal delay={150} className="rounded-3xl bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-slate-100">
              {CHAT.map((m, i) => (
                <Reveal key={m.name} delay={300 + i * 180} className="mb-4 last:mb-0">
                  <p className="text-[12px] font-bold text-[#8B95A1]">{m.name}</p>
                  <p className="mt-1 inline-block rounded-2xl rounded-tl-md bg-[#F2F4F6] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#333D4B]">{m.text}</p>
                  {m.files?.map((f) => (
                    <p key={f} className="mt-1.5 w-fit rounded-xl bg-[#FFF4E6] px-3 py-1.5 text-[12.5px] font-semibold text-[#B45309]">📎 {f}</p>
                  ))}
                </Reveal>
              ))}
              <ChatOutro />
            </Reveal>
          </div>
        </section>

        {/* 기능 */}
        <section id="features" className="mx-auto max-w-5xl scroll-mt-28 px-5 py-16 md:py-24">
          <Reveal>
            <p className="text-center text-[15px] font-bold text-[#3182F6]">콘티온으로 할 수 있는 것</p>
            <h2 className="mt-2 text-center text-[28px] font-extrabold tracking-[-0.03em] md:text-[36px]">악보 준비가 쉬워져요</h2>
          </Reveal>
          {/* (2026-12-22) 토스 카드처럼 높낮이를 달리해 하나씩 올라오고, 카드 위 그림이 스스로 움직임 */}
          <div className="mt-10 grid gap-4 md:grid-cols-3 md:items-start">
            {FEATURES.map(({ title, desc }, i) => {
              const Art = [ArtChord, ArtLive, ArtNotice][i];
              return (
                <Reveal key={title} delay={i * 160} className={`overflow-hidden rounded-3xl bg-[#F9FAFB] ring-1 ring-slate-100 ${["", "md:mt-12", "md:mt-5"][i]}`}>
                  <div className="h-[210px] bg-gradient-to-b from-[#EEF4FF] to-[#F9FAFB]"><Art /></div>
                  <div className="p-6 pt-4">
                    <h3 className="text-[18px] font-extrabold tracking-[-0.02em]">{title}</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-[#4E5968]">{desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* 쓰는 방법 */}
        <section className="bg-[#F9FAFB] py-16 md:py-24">
          <div className="mx-auto max-w-5xl px-5">
            <Reveal>
              <p className="text-center text-[15px] font-bold text-[#3182F6]">어떻게 쓸 건가요?</p>
              <h2 className="mt-2 text-center text-[28px] font-extrabold tracking-[-0.03em] md:text-[36px]">혼자도, 팀이랑도</h2>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Reveal className="rounded-3xl bg-white p-7 ring-1 ring-slate-100">
                <p className="text-[28px]">🎸</p>
                <h3 className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">혼자 쓸래요</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#4E5968]">악보 사진을 올려서 코드만 바꿔 볼 수 있어요.</p>
              </Reveal>
              <Reveal delay={150} className="rounded-3xl bg-white p-7 ring-2 ring-[#3182F6]">
                <p className="text-[28px]">🙌</p>
                <h3 className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">찬양팀이랑 같이 쓸래요</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#4E5968]">악보와 콘티를 팀원들과 함께 보고 같이 필기해요.</p>
                <ul className="mt-4 space-y-2">
                  {["팀을 만든 사람이 인도자가 돼요", "인도자가 팀원을 초대할 수 있어요", "초대받은 팀원은 바로 악보를 볼 수 있어요", "개인용 ↔ 팀용은 언제든 바꿀 수 있어요"].map((t) => (
                    <li key={t} className="flex items-start gap-2 text-[14.5px] font-semibold text-[#333D4B]">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3182F6]" />{t}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        {/* (2026-12-22) 사용법 — 할 일을 누르면 누를 곳을 그림으로(웹 /app/manual 과 같은 내용) */}
        <section id="guide" className="scroll-mt-28 py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="text-center text-[15px] font-bold text-[#3182F6]">사용법</p>
              <h2 className="mt-2 text-center text-[28px] font-extrabold tracking-[-0.03em] md:text-[36px]">무엇을 해 볼까요?</h2>
              <p className="mt-3 text-center text-[16px] text-[#4E5968]">하고 싶은 일을 누르면, 누를 곳을 그림으로 알려 드려요</p>
            </Reveal>
            <div className="mt-10"><GuideBody /></div>
          </div>
        </section>

        {/* (2026-12-19) 휴대폰으로 받기 — QR(웹 · Android · iOS). 같은 화면이 /download 에도 있음 */}
        <section id="download" className="scroll-mt-28 py-16 md:py-24">
          <div className="mx-auto max-w-5xl px-5">
            <Reveal>
              <p className="text-center text-[15px] font-bold text-[#3182F6]">웹 · Android · iOS 모두 지원</p>
              <h2 className="mt-2 text-center text-[28px] font-extrabold tracking-[-0.03em] md:text-[36px]">휴대폰 카메라로 QR을 찍어 보세요</h2>
              <p className="mt-3 text-center text-[16px] text-[#4E5968]">아이폰은 찍으면 바로 앱스토어로 연결돼요</p>
            </Reveal>
            <Reveal delay={150}><DownloadQr className="mt-10" /></Reveal>
          </div>
        </section>

        {/* 마지막 */}
        <section className="mx-auto max-w-5xl px-5 py-20 text-center">
          <Reveal>
          <h2 className="text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[36px]">
            오픈 기념,<br />팀 플랜 모든 기능 무료
          </h2>
          {/* (2026-12-19) 출시 소식 받기 → 지금 웹에서 바로 시작 */}
          <p className="mt-4 text-[16px] text-[#4E5968]">지금 웹에서 바로 시작해 보세요.</p>
          <a href="/app"
            className="mt-7 inline-flex items-center gap-1.5 rounded-2xl bg-[#3182F6] px-7 py-4 text-[16px] font-bold text-white transition-[background-color,transform] duration-150 hover:bg-[#1B64DA] active:scale-[0.97]">
            웹에서 바로 시작하기 <ArrowRight className="h-4 w-4" />
          </a>
          </Reveal>
        </section>

        {/* (2026-12-22) 베타 테스트 안내 — 지금은 무료, 나중에 일부 유료 · 코드 변환은 포인트 · 더 필요하면 1:1 문의 */}
        <section className="mx-auto max-w-3xl px-5 pb-10">
          <div className="rounded-3xl bg-[#F9FAFB] px-6 py-7 md:px-8">
            <p className="flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.02em] text-[#191F28]">
              <Info className="h-5 w-5 shrink-0 text-[#3182F6]" /> 지금은 베타 테스트 기간이에요
            </p>
            <ul className="mt-4 space-y-2.5 text-[15px] leading-relaxed text-[#4E5968]">
              {[
                <>지금은 <b className="font-bold text-[#191F28]">모든 기능을 무료</b>로 쓸 수 있어요.</>,
                <>베타 테스트가 끝나면 일부 기능이 유료로 바뀔 수 있어요.</>,
                <>코드 변환을 할 때는 <b className="font-bold text-[#191F28]">포인트</b>가 쓰여요.</>,
                <>포인트가 더 필요하시면 1:1 문의로 알려 주세요. 베타 테스트 기간에는 <b className="font-bold text-[#191F28]">포인트를 추가로 드려요.</b></>,
              ].map((t, i) => (
                <li key={i} className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#B0B8C1]" /><span>{t}</span></li>
              ))}
            </ul>
            <a href={KAKAO_CHAT} target="_blank" rel="noreferrer"
              className="mt-5 inline-flex items-center gap-1 rounded-xl bg-white px-4 py-2.5 text-[14px] font-bold text-[#333D4B] ring-1 ring-[#E5E8EB] hover:bg-[#F2F4F6]">
              포인트 추가 요청하기 ›
            </a>
          </div>
        </section>
        {/* (2026-12-22) 다른 스테이온 서비스 — 카드 두 개(온라인 주보: stay.stayon-platform.com 화면 사진 → 주보 플랫폼, 교회 홈페이지) */}
        <section className="mx-auto max-w-3xl px-5 pb-16">
          <Reveal>
          <p className="text-[14px] font-semibold text-[#8B95A1]">STAYON이 만든 다른 서비스</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[
              { href: "https://bulletin.stayon-platform.com/", img: "/bulletin-sample.webp", title: "온라인 주보", host: "bulletin.stayon-platform.com" },
              { href: "https://website.stayon-platform.com/", img: "/homePageSample.jpg", title: "교회 홈페이지", host: "website.stayon-platform.com" },
            ].map(c => (
              <a key={c.href} href={c.href} target="_blank" rel="noopener noreferrer"
                className="group block overflow-hidden rounded-2xl bg-[#F2F4F6] transition-transform duration-200 active:scale-[0.98]">
                <div className="aspect-[4/3] overflow-hidden">
                  <img src={c.img} alt={c.title} loading="lazy"
                    className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]" />
                </div>
                <div className="px-4 py-3">
                  <p className="text-[15px] font-bold text-[#191F28]">{c.title}</p>
                  <p className="mt-0.5 hidden text-[12px] text-[#8B95A1] md:block">{c.host}</p>
                </div>
              </a>
            ))}
          </div>
          </Reveal>
        </section>
      </main>

      {/* (2026-12-22) 오른쪽 아래 카카오 1:1 문의(주보·홈페이지와 같은 버튼) */}
      <KakaoChannelButton url={KAKAO_CHAT} />

      <footer className="border-t border-slate-100 pb-24 pt-8 md:pb-20">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-5 text-[13px] text-[#8B95A1] md:flex-row md:justify-between">
          <p>© STAYON · 스테이온</p>
          <nav className="flex flex-wrap justify-center gap-4 font-semibold">
            <a href="https://bulletin.stayon-platform.com/" className="hover:text-[#4E5968]">온라인 주보</a>
            <a href="https://website.stayon-platform.com/" className="hover:text-[#4E5968]">교회 홈페이지</a>
            <a href="https://place.stayon-platform.com/" className="hover:text-[#4E5968]">수련회 장소</a>
            {/* (2026-12-18) 콘티온 약관 · 처리방침(앱스토어 심사용). 예전엔 주보 처리방침으로 연결됐음 */}
            <a href="/app/terms" className="hover:text-[#4E5968]">이용약관</a>
            <a href="/app/privacy" className="font-bold text-[#4E5968] hover:text-[#191F28]">개인정보처리방침</a>
          </nav>
        </div>
        {/* (2026-12-18) 사업자 정보 — 이 화면에선 주보 공통 footer를 숨겨서 여기로 옮김 */}
        <p className="mx-auto mt-4 flex max-w-5xl flex-wrap justify-center gap-x-2.5 gap-y-1 px-5 text-[12px] leading-relaxed text-[#8B95A1] md:justify-start">
          {["상호 스테이온(STAYON)", "대표자 고혁준", "사업자등록번호 861-05-03692", "통신판매업신고 제 2026-용인처인-00852 호", "주소 경기도 용인시 처인구 경안천로 196-1", "고객센터 0502-1937-0615"].map((t) => (
            <span key={t} className="whitespace-nowrap">{t}</span>
          ))}
        </p>
      </footer>
    </div>
  );
}
