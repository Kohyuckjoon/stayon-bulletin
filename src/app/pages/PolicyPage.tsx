import { useEffect } from "react";

// 이용약관(/terms) · 개인정보처리방침(/privacy) 페이지(2026-11-30)
// 내용은 푸터 팝업과 같고, 개인정보처리방침에 구글 계정 연동(수련회 신청자 구글 시트 내보내기) 안내를 더함.
// 구글 OAuth 앱 게시(브랜딩)에 넣을 공개 주소가 필요해서 만듦
type Sec = { h: string; p: string };

export const TERMS: Sec[] = [
  { h: "제 1 조 (목적)", p: "본 약관은 STAYON(이하 \"회사\")이 제공하는 스테이온 서비스 및 관련 제반 서비스의 이용과 관련하여 회사와 회원과의 권리, 의무 및 책임사항을 규정함을 목적으로 합니다." },
  { h: "제 2 조 (서비스의 제공 및 변경)", p: "회사는 주보 생성, 관리 및 디지털 콘텐츠 제공 서비스를 운영합니다. 회사는 기술적 사양의 변경 등의 경우에는 장차 체결되는 계약에 의해 제공할 서비스의 내용을 변경할 수 있습니다." },
  { h: "제 3 조 (이용계약의 체결)", p: "이용계약은 회원이 본 약관의 내용에 동의하고 이용신청을 하며, 회사가 이를 승낙함으로써 체결됩니다. 유료 서비스의 경우 결제가 완료된 시점부터 서비스 이용 권한이 부여됩니다." },
  { h: "제 4 조 (청약철회 및 환불)", p: "회원은 전자상거래법 등 관련 법령에 따라 결제 후 7일 이내에 청약철회를 할 수 있습니다. 단, 디지털 콘텐츠 특성상 서비스를 이용(주보 생성 등)한 경우에는 청약철회가 제한될 수 있으며 자세한 사항은 별도의 '환불 정책'에 따릅니다." },
  { h: "제 5 조 (정기결제)", p: "회원이 정기결제(월 자동결제) 플랜을 신청한 경우, 최초 결제일을 기준으로 매월 동일한 날짜에 등록된 결제수단으로 자동 결제됩니다. 해당 일자가 없는 달에는 말일에 결제됩니다. 회사는 결제 예정일 3일 전까지 결제 금액과 일자를 회원에게 안내합니다. 회원은 마이페이지에서 언제든지 정기결제를 해지할 수 있으며, 해지 시 다음 결제일부터 청구가 중단되고 이미 결제된 이용 기간은 만료일까지 정상적으로 이용할 수 있습니다. 결제 실패 시 회사는 일정 기간 재결제를 시도하며, 최종적으로 결제에 실패한 경우 서비스 이용이 일시 정지될 수 있습니다. 그 밖의 세부 사항은 별도의 '환불 정책'에 따릅니다." },
];

export const PRIVACY: Sec[] = [
  { h: "1. 개인정보 수집항목", p: "회사는 회원가입 및 서비스 제공을 위해 이메일, 이름, 연락처, 결제정보 등을 수집할 수 있습니다." },
  { h: "2. 개인정보 수집 목적", p: "수집된 정보는 회원 식별, 서비스 제공, 고객 문의 응대, 결제 처리 및 부정 이용 방지를 위해 사용됩니다." },
  { h: "3. 개인정보의 보유 및 이용기간", p: "회사는 원칙적으로 개인정보 수집 및 이용목적이 달성된 후에는 해당 정보를 지체 없이 파기합니다. 단, 관계법령에 의해 보존할 필요가 있는 경우 해당 기간 동안 보관합니다." },
  { h: "4. 개인정보의 제3자 제공", p: "회사는 회원의 동의 없이 개인정보를 외부에 제공하지 않습니다. 단, 결제 처리를 위해 PG사 등에 필요한 정보를 제공할 수 있습니다." },
  { h: "5. 구글 계정 연동(구글 시트 내보내기)", p: "교회 관리자가 수련회 신청자 목록의 [구글 시트로 내보내기]를 사용하면, 관리자 본인의 구글 계정으로 로그인하여 \"이 앱이 만든 파일만 보고 관리\"(drive.file) 권한을 허용하게 됩니다. 회사는 이 권한으로 관리자의 구글 드라이브에 신청자 시트를 만들고 내용을 채우며, 새 신청이 들어올 때 그 시트에 한 줄씩 추가하기 위해 스테이온 서버 계정을 그 시트의 편집자로 공유합니다. 회사는 관리자의 구글 드라이브에 있는 다른 파일에는 접근하지 않으며, 구글로부터 받은 정보를 이 기능 외의 목적으로 사용하거나 제3자에게 제공하지 않습니다. 관리자는 시트의 공유를 해제하거나 구글 계정 설정(보안 > 서드파티 액세스)에서 언제든지 권한을 철회할 수 있습니다." },
];

// (2026-12-18) 가독성: 상자 없이 조항마다 구분선 · 제목 14px · 본문 13px. footer 팝업도 이 본문을 같이 씀
// 글꼴: 약관 화면에서만 Pretendard(웹폰트)를 불러 씀 — 사이트 다른 화면 글꼴은 그대로
const PRETENDARD_CSS = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
export const POLICY_FONT = { fontFamily: '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif' };
export function usePolicyFont() {
  useEffect(() => {
    if (document.querySelector(`link[href="${PRETENDARD_CSS}"]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = PRETENDARD_CSS;
    document.head.appendChild(l);
  }, []);
}

export function PolicyBody({ kind }: { kind: "terms" | "privacy" }) {
  usePolicyFont();
  const list = kind === "terms" ? TERMS : PRIVACY;
  return (
    <div className="divide-y divide-[#F2F4F6]" style={POLICY_FONT}>
      {list.map((s) => (
        <section key={s.h} className="py-4 first:pt-0 last:pb-0">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#191F28]">{s.h}</h2>
          <p className="mt-1.5 text-[13px] leading-[1.7] text-[#4E5968] break-keep">{s.p}</p>
        </section>
      ))}
    </div>
  );
}

export function PolicyPage({ kind }: { kind: "terms" | "privacy" }) {
  const isTerms = kind === "terms";
  useEffect(() => { document.title = `${isTerms ? "이용약관" : "개인정보처리방침"} | 스테이온`; }, [isTerms]);
  return (
    <div className="min-h-screen bg-white" style={POLICY_FONT}>
      <div className="mx-auto max-w-2xl px-5 py-10 sm:py-14">
        <p className="text-[13px] font-bold tracking-wider text-[#3182F6]">STAYON</p>
        <h1 className="mt-1 text-[22px] font-bold tracking-[-0.02em] text-[#191F28]">{isTerms ? "이용약관" : "개인정보처리방침"}</h1>
        <div className="mt-8"><PolicyBody kind={kind} /></div>
        <p className="mt-12 border-t border-gray-100 pt-5 text-[12px] leading-relaxed text-[#8B95A1] break-keep">상호 스테이온(STAYON) · 대표자 고혁준 · 사업자등록번호 861-05-03692 · 고객센터 0502-1937-0615</p>
      </div>
    </div>
  );
}

export const TermsPage = () => <PolicyPage kind="terms" />;
export const PrivacyPage = () => <PolicyPage kind="privacy" />;
