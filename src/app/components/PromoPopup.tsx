import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../../firebase";
import { Building, Check } from "lucide-react";
import { WEBSITE_HOST, websiteUrlWithLogin } from "../../utils/websiteHost";

// 주보 플랫폼 홍보 팝업(2026-11-20). /super > 홍보 팝업에서 켜고 문구·사진·버튼을 바꿈.
// settings/promoPopup 문서 하나에 저장. 주보 첫 화면(/)과 주보 관리 화면(/admin)에만 띄움(성도 화면·교회 홈페이지에는 안 띄움)
export interface PromoPopupData {
  enabled: boolean;
  title: string;
  message: string;
  imageUrl: string;
  buttonText: string;
  linkUrl: string;
  // (2026-12-22) 뜨는 자리: "center" = 화면 가운데(뒤 화면 어둡게) / "corner" = 오른쪽 아래에 작게(뒤 화면 그대로 쓸 수 있음)
  position: "center" | "corner";
  // (2026-12-22) 팝업 번호: 내용을 바꿔 저장할 때마다 새 번호 → 예전 팝업에 "다시 보지 않기"를 누른 사람에게도 새 팝업은 다시 뜸.
  // 번호 없던 예전 팝업은 ""(빈칸)
  version: string;
}

export const PROMO_POPUP_DOC = ["settings", "promoPopup"] as const;

export const PROMO_POPUP_DEFAULT: PromoPopupData = {
  enabled: false,
  // 초등학생도 바로 알 수 있게: 무엇을 해 주는지 한 줄 + 줄마다 ✓ 한 가지씩 + 실제 홈페이지 사진
  title: "우리 교회 홈페이지,\n스테이온이 만들어 드려요",
  message: "10분이면 완성돼요\n주보 내용이 홈페이지에 저절로 올라가요\n지금은 오픈 프로모션으로 무료!\n관리형은 스테이온이 직접 만들어 드려요",
  imageUrl: "/homePageSample.jpg",
  buttonText: "홈페이지 구경하러 가기",
  linkUrl: "https://website.stayon-platform.com/",
  position: "center",
  version: "",
};

export const readPromoPopup = (d: Record<string, unknown> | undefined): PromoPopupData => {
  const s = (k: keyof PromoPopupData) => (typeof d?.[k] === "string" ? (d[k] as string) : (PROMO_POPUP_DEFAULT[k] as string));
  return {
    enabled: d?.enabled === true,
    title: s("title"),
    message: s("message"),
    imageUrl: s("imageUrl"),
    buttonText: s("buttonText"),
    linkUrl: s("linkUrl"),
    position: d?.position === "corner" ? "corner" : "center",
    version: typeof d?.version === "string" ? d.version : "",
  };
};

// 보지 않기(2026-12-08 변경): 기본은 "다시 보지 않기"(누르면 이 브라우저에선 더 안 뜸).
// 가입한 지 30일이 안 된 계정만 "일주일 보지 않기"(7일 뒤 다시 뜸). 이 브라우저에 다시 띄울 시각을 적어 둠
const HIDE_KEY = "stayon_promo_popup_hide_until";
const HIDE_VER_KEY = "stayon_promo_popup_hide_version"; // (2026-12-22) 어느 팝업(번호)에 보지 않기를 눌렀는지. 없으면 ""(번호 없던 예전 팝업)
const HIDE_DAYS = 7;
const FOREVER = 8640000000000000; // "다시 보지 않기" = 사실상 끝없는 시각
const NEW_MEMBER_DAYS = 30;
/** 로그인한 계정이 가입한 지 30일이 안 됐는지(Firebase 로그인 정보의 가입 시각으로 판단) */
const isNewMember = () => {
  const t = Date.parse(auth.currentUser?.metadata.creationTime || "");
  return Number.isFinite(t) && Date.now() - t < NEW_MEMBER_DAYS * 24 * 60 * 60 * 1000;
};
const today = () => new Date().toLocaleDateString("sv-SE");
// (2026-12-22) 지금 팝업(번호)에 보지 않기를 눌렀을 때만 숨김. 다른 번호(새 팝업)면 다시 뜸
const hiddenFor = (version: string) => {
  try {
    const until = Number(localStorage.getItem(HIDE_KEY) || 0);
    const ver = localStorage.getItem(HIDE_VER_KEY) ?? "";
    return Number.isFinite(until) && until > Date.now() && ver === version;
  } catch { return false; }
};

// "오늘 하루 보지 않기"를 누른 기록(2026-11-20) → /super > 홍보 팝업에서 봄.
// promoPopupHides/{누른 사람}_{날짜} 하나씩(같은 날 여러 번 눌러도 한 줄). 로그인한 교회는 교회 이름까지,
// 로그인 안 한 방문자는 이 브라우저용 임의 번호로만 남김. 기록 실패해도 팝업 닫기에는 영향 없음
export const PROMO_HIDES = "promoPopupHides";
const VISITOR_KEY = "stayon_visitor_id";
async function logHideToday(kind: "week" | "forever", popup: PromoPopupData) {
  try {
    const user = auth.currentUser;
    let who = user?.uid ?? "";
    if (!who) {
      try {
        who = localStorage.getItem(VISITOR_KEY) || "";
        if (!who) { who = `v_${Math.random().toString(36).slice(2, 12)}`; localStorage.setItem(VISITOR_KEY, who); }
      } catch { who = `v_${Math.random().toString(36).slice(2, 12)}`; }
    }
    let churchName = "";
    if (user) churchName = String((await getDoc(doc(db, "users", user.uid))).data()?.churchName ?? "");
    await setDoc(doc(db, PROMO_HIDES, `${who}_${today()}`), {
      uid: user?.uid ?? null,
      email: user?.email ?? null,
      churchName: churchName || null,
      loggedIn: !!user,
      page: window.location.pathname.startsWith("/admin") ? "/admin" : "/",
      kind, // "week" = 일주일 보지 않기(가입 30일 안 된 계정) · "forever" = 다시 보지 않기(2026-12-08)
      popupVersion: popup.version, // (2026-12-22) 어느 팝업을 닫았는지
      popupTitle: popup.title.replace(/\s+/g, " ").trim().slice(0, 60),
      popupLink: popup.linkUrl.trim().slice(0, 200), // 버튼 주소도 메모로
      date: today(),
      at: serverTimestamp(),
    });
  } catch { /* 기록만 실패 — 무시 */ }
}

// 팝업 카드 모양(실제 화면과 /super 미리보기가 같이 씀)
export function PromoPopupCard({ data, onGo, onClose, onHideToday, hideLabel = "다시 보지 않기", compact = false }: {
  data: PromoPopupData;
  compact?: boolean; // (2026-12-22) 오른쪽 아래 작은 카드: 여백·글씨를 조금 줄임
  onGo?: () => void;
  onClose?: () => void;
  onHideToday?: () => void;
  hideLabel?: string; // "다시 보지 않기"(기본) / "일주일 보지 않기"(가입 30일 안 된 계정)
}) {
  // 토스 스타일(2026-11-20 개편): 흰 카드 · 큰 굵은 제목 · 회색 설명 · 꽉 찬 파란 버튼 1개 · 아래 회색 글자 버튼 2개.
  // 색 띠·검은 × 버튼·칸 나눔 선 없이 여백으로만 정리. 사진이 없으면 연파랑 둥근 칸에 건물 아이콘
  return (
    <div className={compact
      ? "relative w-full bg-white rounded-[24px] px-5 pt-5 pb-2"
      : "relative w-full bg-white rounded-t-[28px] sm:rounded-[28px] shadow-[0_12px_48px_rgba(0,23,51,0.18)] px-6 pt-3 sm:pt-7 pb-[max(12px,env(safe-area-inset-bottom))] sm:pb-3 sm:px-7"}>
      {/* 휴대폰: 아래에서 올라오는 시트라는 걸 알 수 있게 손잡이 */}
      {!compact && <div className="sm:hidden mx-auto mb-5 h-1 w-10 rounded-full bg-[#E5E8EB]" />}
      {data.imageUrl
        ? <img src={data.imageUrl} alt="" className={`block w-full rounded-2xl border border-[#F2F4F6] aspect-[16/9] object-cover object-top ${compact ? "mb-4" : "mb-5"}`} />
        : (
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F3FF]">
            <Building className="h-7 w-7 text-[#3182F6]" strokeWidth={2.2} />
          </div>
        )}
      {data.title.trim() && <p className={`${compact ? "text-[19px]" : "text-[22px]"} font-bold leading-[1.4] tracking-[-0.02em] text-[#191F28] whitespace-pre-line break-keep`}>{data.title}</p>}
      {/* 설명(2026-11-20 가독성 개편): 한 줄마다 연회색 둥근 칸 하나씩 — 굵은 본문 한 줄.
          줄 끝에 (괄호)가 있으면 괄호 안 내용을 아래에 작은 파란 글씨로 따로 보여 줌
          예) "한 달 9,900원부터(현재 오픈 프로모션 무료 사용 가능)" → 본문 "한 달 9,900원부터" + 아래 "현재 오픈 프로모션 무료 사용 가능" */}
      {data.message.trim() && (
        // (2026-12-22) 팝업이 너무 길어서: 줄마다 회색 상자 → 회색 판 하나에 체크 + 글만 촘촘히
        <ul className={`${compact ? "mt-3.5 space-y-2" : "mt-4 space-y-2.5"} rounded-2xl bg-[#F9FAFB] px-4 py-3.5`}>
          {data.message.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => {
            const m = l.match(/^(.+?)\s*[(（]([^()（）]+)[)）]\s*$/);
            const main = m ? m[1] : l;
            const sub = m ? m[2] : "";
            return (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-[2px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#3182F6]">
                  <Check className="h-3 w-3 text-white" strokeWidth={3.4} />
                </span>
                <span className="min-w-0">
                  <span className={`block ${compact ? "text-[14px]" : "text-[15px]"} font-semibold leading-[1.4] text-[#191F28] break-keep`}>{main}</span>
                  {sub && <span className="mt-0.5 block text-[13px] font-semibold leading-[1.4] text-[#3182F6] break-keep">{sub}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {data.buttonText.trim() && data.linkUrl.trim() && (
        <button type="button" onClick={onGo}
          className={`${compact ? "mt-4 h-12 text-[16px]" : "mt-6 h-14 text-[17px]"} w-full rounded-2xl bg-[#3182F6] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#1B64DA] active:scale-[0.98]`}>
          {data.buttonText}
        </button>
      )}
      <div className="mt-1.5 flex items-center justify-between">
        <button type="button" onClick={onHideToday}
          className="h-11 rounded-xl px-2 text-[14px] font-medium text-[#8B95A1] transition-colors hover:bg-[#F2F4F6] hover:text-[#4E5968]">{hideLabel}</button>
        <button type="button" onClick={onClose}
          className="h-11 rounded-xl px-3 text-[14px] font-semibold text-[#4E5968] transition-colors hover:bg-[#F2F4F6]">닫기</button>
      </div>
    </div>
  );
}

// 화면에 붙이는 팝업: 들어오자마자 뜸. PC는 가운데 카드, 휴대폰은 아래에서 올라오는 카드
export function PromoPopup() {
  const [data, setData] = useState<PromoPopupData | null>(null);
  const [open, setOpen] = useState(false);
  // 로그인 정보는 조금 늦게 올 수 있어서 따로 지켜봄 → 가입 30일 안 됐으면 "일주일 보지 않기"
  const [newMember, setNewMember] = useState(isNewMember);
  useEffect(() => onAuthStateChanged(auth, () => setNewMember(isNewMember())), []);

  useEffect(() => {
    // 배포 때 첫 화면을 미리 찍는 자동 브라우저(prerender)에선 띄우지 않음 — 팝업·스크롤 잠금이 HTML에 박히지 않게
    if (typeof navigator !== "undefined" && navigator.webdriver) return;
    let alive = true;
    getDoc(doc(db, ...PROMO_POPUP_DOC))
      .then((snap) => {
        const d = readPromoPopup(snap.data());
        if (!alive || !d.enabled || !(d.title.trim() || d.message.trim() || d.imageUrl)) return;
        if (hiddenFor(d.version)) return; // (2026-12-22) 이 팝업(번호)에 보지 않기를 누른 사람만 안 띄움
        setData(d);
        setOpen(true); // 들어오자마자 바로 띄움(2026-11-20: 2.5초 기다림 없앰. 설정값을 읽는 아주 짧은 시간만 걸림)
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // 팝업이 떠 있는 동안 뒤 화면이 스크롤되지 않게 잠금(아이폰은 overflow:hidden만으론 안 막혀서 body를 그 자리에 고정)
  useEffect(() => {
    if (!open || data?.position === "corner") return; // 오른쪽 아래 작은 팝업은 뒤 화면을 그대로 쓸 수 있게 잠그지 않음
    const y = window.scrollY;
    const s = document.body.style;
    Object.assign(s, { position: "fixed", top: `-${y}px`, left: "0", right: "0", overflow: "hidden" });
    return () => {
      // 닫을 때는 "원래 값"이 아니라 완전히 풀어 줌 — 원래 값이 이미 잠금 상태였으면(미리 찍은 HTML에 박힌 잠금 등)
      // 그 잠금으로 되돌아가 스크롤이 계속 안 되던 문제(2026-11-25)
      Object.assign(s, { position: "", top: "", left: "", right: "", overflow: "" });
      window.scrollTo(0, y);
    };
  }, [open, data?.position]);

  if (!data || !open) return null;

  const close = () => setOpen(false);
  const hideToday = () => {
    try {
      localStorage.setItem(HIDE_KEY, String(newMember ? Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000 : FOREVER));
      localStorage.setItem(HIDE_VER_KEY, data.version);
    } catch { /* 저장 못 해도 닫기만 */ }
    close();
    void logHideToday(newMember ? "week" : "forever", data);
  };
  const go = async () => {
    const url = data.linkUrl.trim();
    close();
    // website 주소로 가면 로그인을 이어 줌(다시 로그인 안 해도 되게)
    try {
      const u = new URL(url, window.location.origin);
      if (u.host === WEBSITE_HOST) {
        window.location.href = await websiteUrlWithLogin(null, `${u.pathname}${u.search}`);
        return;
      }
      if (u.origin === window.location.origin) { window.location.href = u.href; return; }
    } catch { /* 주소가 이상하면 그대로 */ }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const hideLabel = newMember ? "일주일 보지 않기" : "다시 보지 않기";
  // (2026-12-22) 오른쪽 아래: 뒤 화면 어둡게 안 함 · 카드만 오른쪽 아래(휴대폰은 아래쪽 가운데)에 살짝 떠 있음
  if (data.position === "corner") {
    return (
      <div role="dialog" aria-label="안내"
        className="fixed z-[9000] inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px] animate-in fade-in slide-in-from-bottom-4 duration-300">
        {/* 그림자·테두리는 스크롤 상자 자체에 — 안쪽 카드에 주면 스크롤 상자가 그림자를 잘라 모서리에 회색 네모가 보였음 */}
        <div className="max-h-[calc(100dvh-24px)] sm:max-h-[calc(100dvh-48px)] overflow-y-auto overscroll-contain rounded-[24px] bg-white shadow-[0_16px_48px_rgba(0,23,51,0.22)] ring-1 ring-black/5">
          <PromoPopupCard data={data} compact onGo={go} onClose={close} onHideToday={hideToday} hideLabel={hideLabel} />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9000] flex items-end sm:items-center justify-center bg-black/45 sm:p-6 overscroll-contain animate-in fade-in duration-300"
      onClick={close} role="dialog" aria-modal="true">
      {/* 화면이 작아 팝업이 넘치면 팝업 안에서만 스크롤 */}
      <div className="w-full sm:max-w-[400px] max-h-[100dvh] sm:max-h-[calc(100dvh-48px)] overflow-y-auto overscroll-contain animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-4 duration-300" onClick={(e) => e.stopPropagation()}>
        <PromoPopupCard data={data} onGo={go} onClose={close} onHideToday={hideToday} hideLabel={hideLabel} />
      </div>
    </div>
  );
}
