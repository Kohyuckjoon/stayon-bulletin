// 콘티온 앱 내려받기 화면(2026-12-19) — worship.stayon-platform.com/download
//  포스터 · 예배 화면 · 현수막에 띄워 두고 휴대폰 카메라로 QR을 찍어 바로 스토어로 가게 하는 화면
//  내용은 소개 페이지의 "휴대폰 카메라로 QR을 찍어 보세요" 섹션과 같음(appStores.tsx)
import { useEffect } from "react";
import { SupportStatus, DownloadQr } from "./appStores";

export function WorshipDownload() {
  useEffect(() => { document.title = "콘티온 앱 받기 | STAYON 콘티온"; }, []);
  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#191F28]" style={{ wordBreak: "keep-all" }}>
      <header className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <a href="/" className="text-[17px] font-extrabold tracking-[-0.02em]">STAYON <span className="text-[#3182F6]">콘티온</span></a>
          <a href="/" className="rounded-xl bg-[#F2F4F6] px-3.5 py-2 text-[13px] font-bold text-[#333D4B] hover:bg-[#E5E8EB]">소개 보기</a>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-12 md:py-16">
        <div className="text-center animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both">
          <h1 className="text-[30px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[40px]">콘티온 앱 받기</h1>
          <p className="mt-3 text-[16px] text-[#4E5968] md:text-[18px]">아이폰은 찍으면 바로 앱스토어로 연결돼요</p>
          <SupportStatus className="mt-6" />
        </div>
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out fill-mode-both" style={{ animationDelay: "150ms" }}>
          <DownloadQr className="mt-10" />
        </div>
      </main>
    </div>
  );
}
