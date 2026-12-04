// 찬양팀 앱 "STAYON 워십레디" 소개 페이지(2026-12-04)
// 주소: worship.stayon-platform.com (bulletin.../worship 도 같은 화면, 검색 대표 주소는 worship 쪽)
// 문구는 앱(stayon_worship)의 소개·온보딩 화면 문구를 그대로 가져옴
import { Music2, Users, ListMusic, ArrowRight, Check } from "lucide-react";

const KAKAO_CHAT = "http://pf.kakao.com/_xexmExnX/chat";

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

export function WorshipMain() {
  return (
    <div className="min-h-screen bg-white text-[#191F28]" style={{ wordBreak: "keep-all" }}>
      {/* 상단 */}
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <p className="text-[17px] font-extrabold tracking-[-0.02em]">
            STAYON <span className="text-[#3182F6]">워십레디</span>
          </p>
          <a href={KAKAO_CHAT} target="_blank" rel="noreferrer"
            className="rounded-xl bg-[#F2F4F6] px-3.5 py-2 text-[13px] font-bold text-[#333D4B] hover:bg-[#E5E8EB]">문의하기</a>
        </div>
      </header>

      <main>
        {/* 첫 화면 */}
        <section className="mx-auto max-w-5xl px-5 pb-16 pt-16 text-center md:pt-24">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3FF] px-3 py-1 text-[13px] font-bold text-[#1B64DA]">
            🎉 오픈 기념 · 팀 플랜 모든 기능 무료
          </span>
          <h1 className="mt-5 text-[34px] font-extrabold leading-[1.25] tracking-[-0.03em] md:text-[52px]">
            찬양팀 악보,<br />코드 변환부터 공유까지
          </h1>
          <p className="mx-auto mt-5 max-w-[520px] text-[17px] leading-relaxed text-[#4E5968] md:text-[19px]">
            아직도 찬양팀 악보 코드, 일일이 수작업하세요?<br className="hidden md:block" />
            이젠 STAYON 워십레디와 함께하세요.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
            <a href={KAKAO_CHAT} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#3182F6] px-6 py-3.5 text-[16px] font-bold text-white transition-colors hover:bg-[#1B64DA]">
              출시 소식 받기 <ArrowRight className="h-4 w-4" />
            </a>
            <a href="#features" className="rounded-2xl bg-[#F2F4F6] px-6 py-3.5 text-[16px] font-bold text-[#333D4B] hover:bg-[#E5E8EB]">기능 살펴보기</a>
          </div>

          {/* 키 변경 예시 카드 */}
          <div className="mx-auto mt-14 max-w-[420px] rounded-3xl bg-[#F9FAFB] p-6 text-left ring-1 ring-slate-100">
            <p className="text-[13px] font-bold text-[#8B95A1]">함께 넘기는 중 · 청년부 찬양팀 (7)</p>
            <p className="mt-2 text-[20px] font-extrabold tracking-[-0.02em]">빛 가운데 서서</p>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex-1 rounded-2xl bg-white p-3 text-center ring-1 ring-slate-100">
                <p className="text-[12px] font-bold text-[#8B95A1]">원래 키</p>
                <p className="mt-1 text-[26px] font-extrabold text-[#4E5968]">D</p>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[#B0B8C1]" />
              <div className="flex-1 rounded-2xl bg-[#3182F6] p-3 text-center">
                <p className="text-[12px] font-bold text-white/80">바꾼 키</p>
                <p className="mt-1 text-[26px] font-extrabold text-white">C</p>
              </div>
            </div>
            <p className="mt-4 rounded-xl bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#4E5968] ring-1 ring-slate-100">
              🔔 김하늘님이 키를 D → C로 바꿨어요
            </p>
          </div>
        </section>

        {/* 이런 적 있으시죠 */}
        <section className="bg-[#F9FAFB] py-16 md:py-24">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-5 md:grid-cols-2">
            <div>
              <p className="text-[15px] font-bold text-[#3182F6]">이런 적 있으시죠?</p>
              <h2 className="mt-2 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[36px]">
                카톡으로 받고, 내려받고,<br />노트에 옮기고…
              </h2>
              <p className="mt-4 text-[16px] leading-relaxed text-[#4E5968]">
                리더가 악보 작업해서 올려 주는 찬양팀. 연습하다 보면 팀원이 코드를 바꿔서 다시 공유받을 때도 있죠.
                워십레디에서는 한 번 올린 악보를 팀 전체가 바로 같이 봐요.
              </p>
            </div>
            <div className="rounded-3xl bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-slate-100">
              {CHAT.map((m) => (
                <div key={m.name} className="mb-4 last:mb-0">
                  <p className="text-[12px] font-bold text-[#8B95A1]">{m.name}</p>
                  <p className="mt-1 inline-block rounded-2xl rounded-tl-md bg-[#F2F4F6] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#333D4B]">{m.text}</p>
                  {m.files?.map((f) => (
                    <p key={f} className="mt-1.5 w-fit rounded-xl bg-[#FFF4E6] px-3 py-1.5 text-[12.5px] font-semibold text-[#B45309]">📎 {f}</p>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 기능 */}
        <section id="features" className="mx-auto max-w-5xl scroll-mt-16 px-5 py-16 md:py-24">
          <p className="text-center text-[15px] font-bold text-[#3182F6]">워십레디로 할 수 있는 것</p>
          <h2 className="mt-2 text-center text-[28px] font-extrabold tracking-[-0.03em] md:text-[36px]">악보 준비가 쉬워져요</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-3xl bg-[#F9FAFB] p-6 ring-1 ring-slate-100">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#3182F6]"><Icon className="h-5 w-5" /></span>
                <h3 className="mt-4 text-[18px] font-extrabold tracking-[-0.02em]">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#4E5968]">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 쓰는 방법 */}
        <section className="bg-[#F9FAFB] py-16 md:py-24">
          <div className="mx-auto max-w-5xl px-5">
            <p className="text-center text-[15px] font-bold text-[#3182F6]">어떻게 쓸 건가요?</p>
            <h2 className="mt-2 text-center text-[28px] font-extrabold tracking-[-0.03em] md:text-[36px]">혼자도, 팀이랑도</h2>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <div className="rounded-3xl bg-white p-7 ring-1 ring-slate-100">
                <p className="text-[28px]">🎸</p>
                <h3 className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">혼자 쓸래요</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#4E5968]">악보 사진을 올려서 코드만 바꿔 볼 수 있어요.</p>
              </div>
              <div className="rounded-3xl bg-white p-7 ring-2 ring-[#3182F6]">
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
              </div>
            </div>
          </div>
        </section>

        {/* 마지막 */}
        <section className="mx-auto max-w-5xl px-5 py-20 text-center">
          <h2 className="text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[36px]">
            오픈 기념,<br />팀 플랜 모든 기능 무료
          </h2>
          <p className="mt-4 text-[16px] text-[#4E5968]">출시 소식을 가장 먼저 알려 드릴게요.</p>
          <a href={KAKAO_CHAT} target="_blank" rel="noreferrer"
            className="mt-7 inline-flex items-center gap-1.5 rounded-2xl bg-[#3182F6] px-7 py-4 text-[16px] font-bold text-white transition-colors hover:bg-[#1B64DA]">
            출시 소식 받기 <ArrowRight className="h-4 w-4" />
          </a>
        </section>
      </main>

      <footer className="border-t border-slate-100 py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-5 text-[13px] text-[#8B95A1] md:flex-row md:justify-between">
          <p>© STAYON · 스테이온</p>
          <nav className="flex flex-wrap justify-center gap-4 font-semibold">
            <a href="https://bulletin.stayon-platform.com/" className="hover:text-[#4E5968]">온라인 주보</a>
            <a href="https://website.stayon-platform.com/" className="hover:text-[#4E5968]">교회 홈페이지</a>
            <a href="https://place.stayon-platform.com/" className="hover:text-[#4E5968]">수련회 장소</a>
            <a href="https://bulletin.stayon-platform.com/privacy" className="hover:text-[#4E5968]">개인정보처리방침</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
