import { MessageCircle } from "lucide-react";

export const KAKAO_CHANNEL_URL = "http://pf.kakao.com/_xexmExnX/chat";

// (2026-12-22) url: 다른 채널로 보낼 때만(콘티온). 안 주면 지금처럼 주보 채널
export function KakaoChannelButton({ url = KAKAO_CHANNEL_URL }: { url?: string } = {}) {

  return (
    <aside aria-label="고객 지원" className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50">
      {/* 휴대폰(2026-12-08): 글자 없이 작은 동그라미 아이콘만 — 화면을 가리지 않게. PC는 그대로 */}
      <button
        onClick={() => window.open(url, "_blank")}
        className="flex items-center gap-2 bg-[#FEE500] hover:bg-[#fdd835] text-[#3c1e1e] font-black w-11 h-11 justify-center sm:w-auto sm:h-auto sm:justify-start sm:px-5 sm:py-3.5 rounded-full shadow-lg sm:shadow-2xl transition-all hover:scale-105 active:scale-95 cursor-pointer border-0"
        aria-label="카카오 1:1 문의하기"
      >
        <MessageCircle className="w-5 h-5 fill-[#3c1e1e] text-[#3c1e1e]" />
        <span className="hidden sm:inline text-sm tracking-tight">1:1 문의하기</span>
      </button>
    </aside>
  );
}
