import { HelpCircle, ShieldCheck, FileText, RefreshCcw, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { PolicyBody, POLICY_FONT } from "../../pages/PolicyPage"; // (2026-12-18) 약관 본문 같이 씀

export function Footer() {
  const navigate = useNavigate();
  const GOOGLE_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLScE7lXpdZSAO_PMK7XrjMXrFZSYWdss-BpzvMibSJYUDaUR3w/viewform"; // 구글폼 양식
  const KAKAO_CHANNEL_URL = "http://pf.kakao.com/_xexmExnX/chat";

  // 모달 상태 관리. 환불 정책은 더 이상 모달이 아니라 /pricing#refund로
  // 이동시키는 방식으로 바뀌어서 상태 자체가 필요 없어짐(아래에서 제거).
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);

  return (
    // 2026-11-29: 높이·여백을 줄이고 한눈에 읽히게 정리(로고·링크 한 줄 + 사업자 정보 두 줄)
    <footer className="mt-6 bg-white border-t border-gray-100 py-4 sm:py-5">
      <div className="container mx-auto px-4 max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-md bg-gray-900 flex items-center justify-center text-white font-black italic text-[10px] sm:text-[11px]">S</div>
            <span className="font-black text-gray-900 tracking-tighter text-[13px] sm:text-sm">STAYON</span>
          </div>
          {/* (2026-12-18) PC 링크 줄: 버튼마다 12px(공통 버튼 글씨 16px이 먹고 있었음). 색 · 굵기는 그대로 */}
          {/* 휴대폰(2026-12-08): 회색 상자 4개가 투박해서 → 글자 링크 한 줄 + 고객지원 문의만 버튼 */}
          <div className="flex w-full items-center justify-between gap-2 sm:hidden">
            <div className="flex items-center text-[11.5px] font-medium text-gray-500">
              <button onClick={() => setIsTermsModalOpen(true)} className="py-1 text-[11.5px] hover:text-gray-900">이용약관</button>
              <Sep />
              <button onClick={() => setIsPrivacyModalOpen(true)} className="py-1 text-[11.5px] font-semibold text-gray-700 hover:text-gray-900">개인정보처리방침</button>
              <Sep />
              <button onClick={() => navigate("/pricing#refund")} className="py-1 text-[11.5px] hover:text-gray-900">환불 정책</button>
            </div>
          </div>
          <button onClick={() => window.open(KAKAO_CHANNEL_URL, "_blank")} className="sm:hidden flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white py-1.5 text-[11.5px] font-semibold text-gray-700 hover:bg-gray-50">
            <HelpCircle className="w-3.5 h-3.5 text-blue-600" /> 고객지원 문의
          </button>
          <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-x-3.5 sm:gap-y-1 sm:text-[12px]">
            <button onClick={() => setIsTermsModalOpen(true)} className="flex items-center gap-1 text-[12px] text-gray-600 font-semibold hover:text-blue-600">
              <FileText className="w-3 h-3" /> 이용약관
            </button>
            <button onClick={() => setIsPrivacyModalOpen(true)} className="flex items-center gap-1 text-[12px] text-gray-600 font-semibold hover:text-blue-600">
              <ShieldCheck className="w-3 h-3" /> 개인정보처리방침
            </button>
            <button onClick={() => navigate("/pricing#refund")} className="flex items-center gap-1 text-[12px] text-blue-600 font-bold hover:underline">
              <RefreshCcw className="w-3 h-3" /> 환불 정책
            </button>
            <button onClick={() => window.open(KAKAO_CHANNEL_URL, "_blank")} className="flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[12px] text-blue-700 font-bold hover:bg-blue-100">
              <HelpCircle className="w-3 h-3" /> 고객지원 문의
            </button>
          </div>
        </div>
        {/* 휴대폰 가독성(2026-12-08): 사업자 정보를 "이름표 | 값" 한 줄씩. 아래 1:1 문의 버튼에 가리지 않게 여백 */}
        <dl className="sm:hidden mt-2.5 grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 gap-y-1 rounded-lg bg-gray-50 px-3 py-2.5 text-[10.5px] leading-snug">
          {[
            ["상호", "스테이온 (STAYON)"],
            ["대표자", "고혁준"],
            ["사업자등록번호", "861-05-03692"],
            ["통신판매업신고", "제 2026-용인처인-00852 호"],
            ["주소", "경기도 용인시 처인구 경안천로 196-1"],
            ["고객센터", "0502-1937-0615"],
            ["상담 시간", "평일 10:00 - 18:00\n주말 08:30 - 21:00"],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-gray-400 font-medium">{k}</dt>
              <dd className="text-gray-600 font-medium break-keep whitespace-pre-line">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="sm:hidden mt-2 pb-12 text-[10px] text-gray-400">© 2026 STAYON. All rights reserved.</p>

        <div className="hidden sm:block mt-2.5 space-y-0.5 text-[12px] leading-relaxed text-gray-600">
          <p>
            <span className="text-gray-400">상호</span> 스테이온 (STAYON)<Sep />
            <span className="text-gray-400">대표자</span> 고혁준<Sep />
            <span className="text-gray-400">사업자등록번호</span> 861-05-03692<Sep />
            <span className="text-gray-400">통신판매업신고</span> 제 2026-용인처인-00852 호
          </p>
          <p>
            <span className="text-gray-400">주소</span> 경기도 용인시 처인구 경안천로 196-1<Sep />
            <span className="text-gray-400">고객센터</span> 0502-1937-0615 (평일 10:00 - 18:00 | 주말 08:30 - 21:00)
          </p>
          <p className="pt-1 text-[11px] text-gray-400">© 2026 STAYON. All rights reserved.</p>
        </div>
      </div>

      {/* --- 모달 영역 --- */}

      {/* 1. 이용약관 모달 */}
      {isTermsModalOpen && (
        <TermsModal onClose={() => setIsTermsModalOpen(false)} />
      )}

      {/* 2. 개인정보처리방침 모달 */}
      {isPrivacyModalOpen && (
        <PrivacyModal onClose={() => setIsPrivacyModalOpen(false)} />
      )}
    </footer>
  );
}


// 사업자 정보 사이 구분점
function Sep() {
  return <span className="mx-1 sm:mx-1.5 text-gray-300">·</span>;
}

// (2026-12-18) 이용약관 · 개인정보처리방침 팝업 가독성 정리: 색 상자 없이 /terms · /privacy 화면과 같은 본문(PolicyBody)을 씀
// → 팝업과 공개 페이지 문구가 늘 같음(예전 팝업엔 "토스페이먼츠"가 남아 있었고 구글 시트 연동 항목이 빠져 있었음)
function PolicyModal({ title, kind, onClose }: { title: string; kind: "terms" | "privacy"; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200 text-left" onClick={onClose}>
      <div className="bg-white rounded-3xl overflow-hidden max-w-xl w-full max-h-[85vh] shadow-[0_24px_50px_-12px_rgba(0,0,0,0.2)] animate-in zoom-in-95 duration-200 flex flex-col" style={POLICY_FONT} onClick={(e) => e.stopPropagation()}>
        <div className="px-6 sm:px-7 pt-5 pb-4 flex justify-between items-center border-b border-gray-100">
          <h3 className="text-[17px] font-bold text-[#191F28] tracking-[-0.02em]">{title}</h3>
          <button onClick={onClose} aria-label="닫기" className="p-2 -mr-2 hover:bg-gray-50 active:scale-95 rounded-full transition-all">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>
        <div className="px-6 sm:px-7 py-5 overflow-y-auto">
          <PolicyBody kind={kind} />
        </div>
        <div className="p-4 sm:p-5 border-t border-gray-100">
          <button onClick={onClose} className="w-full h-11 bg-[#3182F6] hover:bg-[#1B64DA] text-white font-semibold text-[14px] rounded-2xl active:scale-[0.99] transition-colors">
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

function TermsModal({ onClose }: { onClose: () => void }) {
  return <PolicyModal title="이용약관" kind="terms" onClose={onClose} />;
}

function PrivacyModal({ onClose }: { onClose: () => void }) {
  return <PolicyModal title="개인정보처리방침" kind="privacy" onClose={onClose} />;
}
