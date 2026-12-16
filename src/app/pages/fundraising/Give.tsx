import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useParams } from "react-router";
import { addDoc, collection, doc, getDocFromServer, getDocs, getDocsFromServer, limit, onSnapshot, orderBy, query, serverTimestamp, where, type DocumentSnapshot, type QuerySnapshot } from "firebase/firestore";
import { QRCodeSVG } from "qrcode.react";
import {
  Backpack, Footprints, Shirt, Gift, Heart, Check, ChevronLeft, ChevronRight, Smartphone, BookOpen, Laptop, Bike, Baby, Sparkles,
} from "lucide-react";
import { db } from "../../../firebase";

// 모금 프로젝트(러브링 등) 성도 화면 — /give/:projectId (시안 01~05) · /give/:projectId/display (시안 06, 9:16 화면)
// QR이 이 주소로 연결됨. 로그인 없이 누구나 봄.
// fundraisers/{pid}(공개)와 wishes(공개)만 읽고, "보냈어요"를 누르면 donations 에 한 줄만 추가(firestore.rules 가 칸·범위 검사).
// 합계(totals)·소원별 모인 금액(raised)·최근 소식(recent)은 서버 함수(fundraiserTotals)가 씀 — 화면에서 고칠 수 없음.
// 주보·결제·정기결제·성도 주보 화면 코드는 쓰지도 고치지도 않음.

interface Bank { name: string; account: string; holder: string; memoGuide: string }
interface RandomGift { enabled: boolean; label: string; desc: string; goal: number | null; showRaised?: boolean }
interface Fund {
  churchName: string; title: string; headline: string; notice: string; startDate: string; endDate: string;
  status: "draft" | "open" | "closed"; bank: Bank; displayMode: "instant" | "confirmed"; randomGift: RandomGift; displayShowQr: boolean;
  totals: { reported: number; confirmed: number; count: number; shown: number; random: number };
  recent: { wishName: string; at?: { toMillis?: () => number } } | null;
}
interface Wish { id: string; name: string; desc: string; imageUrl: string; goal: number; raised: number }

const G = { green: "#1E6B63", greenDark: "#164F49", greenBg: "#E6F2EF", ink: "#191F28", sub: "#4E5968", muted: "#8B95A1", line: "#E5E8EB", bg: "#F5F6F6", red: "#D9665B", redBg: "#FDEDEB", gold: "#E3B055", goldBg: "#FFF8EC", goldInk: "#8A5A00" };
const won = (n: number) => `${Math.round(n || 0).toLocaleString("ko-KR")}원`;
const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
// (2026-12-12) 소원 % 숫자는 목표를 넘으면 101%, 102%…처럼 그대로 올라감. 게이지 막대 길이는 pct(최대 100%)
const pctOver = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
// (2026-12-12) 9:16 소원 칸 금액을 "105만"처럼 짧게(DID에서 한 줄로 크게 보이게). 1만 미만은 그대로
const man = (n: number) => {
  if (n < 10000) return n.toLocaleString("ko-KR");
  const v = Math.round(n / 1000) / 10; // 소수 첫째 자리까지
  return `${v.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만`;
};
const toNum = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;
const dday = (end: string) => {
  if (!end) return "";
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const n = Math.round((new Date(`${end}T00:00:00`).getTime() - t.getTime()) / 86400000);
  return n > 0 ? `D-${n}` : n === 0 ? "D-DAY" : "종료";
};
const mdKo = (s: string) => (s ? `${Number(s.slice(5, 7))}월 ${Number(s.slice(8, 10))}일` : "");
const yearOf = (f: Fund) => (f.startDate || f.endDate || String(new Date().getFullYear())).slice(0, 4);

// 소원 이름으로 고르는 기본 그림(사진이 없을 때)
function WishIcon({ name, className, style }: { name: string; className?: string; style?: CSSProperties }) {
  const n = name.replace(/\s/g, "");
  const I = /가방|백팩/.test(n) ? Backpack : /운동화|신발|구두/.test(n) ? Footprints : /정장|셔츠|외투|코트|패딩|옷|점퍼/.test(n) ? Shirt
    : /책|도서|문제집/.test(n) ? BookOpen : /노트북|컴퓨터|태블릿/.test(n) ? Laptop : /자전거/.test(n) ? Bike : /기저귀|분유|아기/.test(n) ? Baby : Gift;
  return <I className={className} style={style} strokeWidth={1.8} />;
}

// 공개 데이터 실시간 구독
// (2026-12-09) poll: 9:16 화면처럼 오래 켜 두는 화면은 실시간 연결이 조용히 끊길 수 있어서
// 20초마다 서버에서 한 번 더 읽고, 실시간 연결이 오류로 끊기면 다시 붙는다(새로고침 없이 반영).
function useFund(pid: string, poll = false) {
  const [fund, setFund] = useState<Fund | null>(null);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const applyFund = (s: DocumentSnapshot) => {
      if (!s.exists()) {
        // (2026-12-09) 지운 모금의 QR(이미 인쇄된 것) → 관리 화면에서 "이전 QR 연결"한 모금으로 넘김
        getDocs(query(collection(db, "fundraisers"), where("legacyIds", "array-contains", pid), limit(1)))
          .then((q) => {
            if (q.empty) { setMissing(true); return; }
            window.location.replace(window.location.pathname.replace(`/give/${pid}`, `/give/${q.docs[0].id}`) + window.location.search);
          })
          .catch(() => setMissing(true));
        return;
      }
      const d = s.data() as Record<string, any>;
      const t = d.totals || {};
      setFund({
        churchName: d.churchName || "", title: d.title || "", headline: d.headline || "", notice: d.notice || "",
        startDate: d.startDate || "", endDate: d.endDate || "", status: d.status || "draft",
        bank: { name: "", account: "", holder: "", memoGuide: "", ...(d.bank || {}) },
        displayMode: d.displayMode === "confirmed" ? "confirmed" : "instant",
        randomGift: { enabled: false, label: "", desc: "", goal: null, ...(d.randomGift || {}) },
        displayShowQr: d.displayShowQr !== false,
        totals: { reported: Number(t.reported) || 0, confirmed: Number(t.confirmed) || 0, count: Number(t.count) || 0, shown: Number(t.shown) || 0, random: Number(t.random) || 0 },
        recent: d.recent || null,
      });
    };
    const applyWishes = (s: QuerySnapshot) => {
      setWishes(s.docs.filter((x) => x.data().visible !== false).map((x) => {
        const d = x.data();
        return { id: x.id, name: d.name || "", desc: d.desc || "", imageUrl: d.imageUrl || "", goal: Number(d.goal) || 0, raised: Number(d.raised) || 0 };
      }));
    };
    const fRef = doc(db, "fundraisers", pid);
    const wQ = query(collection(db, "fundraisers", pid, "wishes"), orderBy("order"));
    let u1 = () => {}, u2 = () => {};
    let retry: ReturnType<typeof setTimeout> | undefined;
    let gotFund = false;
    const subscribe = () => {
      u1(); u2();
      const again = () => { if (!retry) retry = setTimeout(() => { retry = undefined; subscribe(); }, 5000); };
      u1 = onSnapshot(fRef, (s) => { gotFund = true; applyFund(s); }, () => { if (!poll && !gotFund) setMissing(true); else again(); });
      u2 = onSnapshot(wQ, applyWishes, () => again());
    };
    subscribe();
    const refresh = () => {
      getDocFromServer(fRef).then((s) => { if (s.exists()) applyFund(s); }).catch(() => {});
      getDocsFromServer(wQ).then(applyWishes).catch(() => {});
    };
    const timer = poll ? setInterval(refresh, 20000) : undefined;
    const onWake = () => { if (document.visibilityState === "visible") { refresh(); subscribe(); } };
    if (poll) { window.addEventListener("online", onWake); document.addEventListener("visibilitychange", onWake); }
    return () => {
      u1(); u2();
      if (retry) clearTimeout(retry);
      if (timer) clearInterval(timer);
      if (poll) { window.removeEventListener("online", onWake); document.removeEventListener("visibilitychange", onWake); }
    };
  }, [pid, poll]);
  return { fund, wishes, missing };
}

const Loading = ({ text = "불러오는 중…" }: { text?: string }) => (
  <div className="flex min-h-[100dvh] items-center justify-center text-sm" style={{ background: G.bg, color: G.muted }}>{text}</div>
);
const GBar = ({ value, color = G.green, track = "#E3E7E8", h = "h-2.5" }: { value: number; color?: string; track?: string; h?: string }) => (
  <div className={`${h} w-full overflow-hidden rounded-full`} style={{ background: track }}>
    <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${value}%`, background: color }} />
  </div>
);
const PrimaryBtn = ({ children, onClick, disabled, light }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; light?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled}
    className="h-14 w-full rounded-2xl text-[17px] font-bold transition-transform active:scale-[0.98] disabled:opacity-40"
    style={light ? { background: "white", color: G.green } : { background: G.green, color: "white" }}>{children}</button>
);

// 은행 버튼: 누르면 계좌번호 복사 + (알려진 경우) 은행 앱 열기. 은행마다 앱을 여는 방식이 달라 실기기 확인 필요
// (2026-12-13) android: 구글 플레이에서 직접 확인한 앱 이름(패키지) → intent 주소로 앱을 엶(앱이 없으면 플레이 스토어)
//               ios: 인터넷 자료 기준 후보(공식 확인 안 됨) — 실기기에서 안 열리면 그 줄만 지우기
type BankApp = { name: string; scheme?: string; android?: string; ios?: string };
const BANK_APPS: BankApp[] = [
  { name: "토스", scheme: "supertoss://" },
  { name: "카카오뱅크", scheme: "kakaobank://" },
  { name: "KB국민", scheme: "kbbank://" },
  { name: "신한", android: "com.shinhan.sbanking" },              // 신한 슈퍼SOL
  { name: "우리", android: "com.wooribank.smart.npib", ios: "NewSmartPib://" }, // 우리WON뱅킹
  { name: "하나", android: "com.hanabank.oqf" },                  // 새 하나원큐
  { name: "NH농협", android: "nh.smart.banking" },                // NH스마트뱅킹
  { name: "BNK부산", android: "kr.co.busanbank.mbp" }, // (2026-12-13) 아이폰 kftc-bs-app:// 실기기에서 안 열려 뺌 → 안내 팝업
  { name: "IBK기업", android: "com.ibk.android.ionebank", ios: "ionebank://" }, // i-ONE Bank 개인
  { name: "새마을금고", android: "com.smg.spbs" },                // MG더뱅킹
  // (2026-12-13) 우체국 버튼 뺌 — 다시 쓰려면 주석만 풀기
  // { name: "우체국", android: "com.epost.psf.sdsi", ios: "com.epost.psf.sd://" }, // 우체국뱅킹
  { name: "그 외 은행" },
];
// 지금 휴대폰에서 이 은행 앱을 여는 주소(없으면 "")
const bankAppUrl = (b: BankApp) => {
  if (b.scheme) return b.scheme;
  const ua = navigator.userAgent;
  if (/Android/i.test(ua) && b.android) return `intent://#Intent;package=${b.android};end`;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (ios && b.ios) return b.ios;
  return "";
};

// 화면 공통 틀(바깥에 둬야 입력 중에 칸이 다시 만들어지지 않음)
const StepHeader = ({ n, back }: { n: number; back: () => void }) => (
  <div className="sticky top-0 z-10 bg-white/95 px-5 pt-4 backdrop-blur">
    <div className="flex items-center justify-between">
      <button type="button" aria-label="뒤로" onClick={back} className="-ml-2 flex h-10 w-10 items-center justify-center"><ChevronLeft className="h-7 w-7" style={{ color: G.ink }} /></button>
      <span className="text-[15px] font-bold" style={{ color: G.sub }}>{n} / 3</span>
    </div>
    <div className="mt-3 h-1.5 w-full rounded-full" style={{ background: G.line }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(n / 3) * 100}%`, background: G.green }} />
    </div>
  </div>
);
const Shell = ({ children, white, footer, toast }: { children: React.ReactNode; white?: boolean; footer?: React.ReactNode; toast: string }) => (
  <div className="min-h-[100dvh]" style={{ background: white ? "white" : G.bg }}>
    <div className="mx-auto max-w-[480px] pb-32">{children}</div>
    {footer && <div className="fixed inset-x-0 bottom-0 z-20" style={{ background: white ? "linear-gradient(transparent, white 30%)" : `linear-gradient(transparent, ${G.bg} 30%)` }}><div className="mx-auto max-w-[480px] px-5 pb-6 pt-6">{footer}</div></div>}
    {toast && (
      <div className="fixed inset-x-0 bottom-28 z-30 flex justify-center px-5">
        <div className="flex w-full max-w-[440px] items-center gap-3 rounded-2xl px-5 py-4 text-[15px] font-semibold text-white shadow-xl animate-in slide-in-from-bottom-2 duration-200" style={{ background: G.ink }}>
          <Check className="h-5 w-5 shrink-0" style={{ color: "#6FD3B8" }} /> {toast}
        </div>
      </div>
    )}
  </div>
);

type Step = "main" | "bank" | "guide" | "amount" | "thanks" | "done";

// ── 성도 화면 ─────────────────────────────
export function GivePage() {
  const { projectId = "" } = useParams();
  const { fund, wishes, missing } = useFund(projectId);
  const [step, setStep] = useState<Step>("main");
  const [target, setTarget] = useState<string>(""); // 소원 id 또는 "random"
  const [bankApp, setBankApp] = useState("");
  const [noAppBank, setNoAppBank] = useState(""); // (2026-12-13) 앱으로 못 여는 은행 이름 → 안내 팝업
  const [toast, setToast] = useState("");
  const [amount, setAmount] = useState(0);
  const [name, setName] = useState("");
  const [anon, setAnon] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ before: number; after: number; goal: number; amount: number; totalAfter: number } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);
  useEffect(() => { if (fund) document.title = `${fund.title} | ${fund.churchName}`; }, [fund]);

  const goalTotal = useMemo(() => wishes.reduce((a, w) => a + w.goal, 0), [wishes]);
  if (missing) return <Loading text="모금 페이지를 찾을 수 없어요." />;
  if (!fund) return <Loading />;

  const isRandom = target === "random";
  const wish = wishes.find((w) => w.id === target);
  const targetName = isRandom ? (fund.randomGift.label || "랜덤 선물") : wish?.name || "";
  const memo = fund.bank.memoGuide || `${fund.title} + 이름`;
  const accountText = `${fund.bank.name} ${fund.bank.account}`.trim();
  const open = fund.status === "open";
  const shown = fund.totals.shown || fund.totals.reported;

  const flash = (t: string) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  };
  const choose = (id: string) => {
    if (!open) { flash(fund.status === "draft" ? "아직 모금이 시작되지 않았어요." : "모금이 마감되었어요."); return; }
    setTarget(id);
    setAmount(0);
    setStep("bank");
  };
  const anyWish = () => {
    if (fund.randomGift.enabled) return choose("random");
    const next = wishes.find((w) => w.goal === 0 || w.raised < w.goal) || wishes[0];
    if (next) choose(next.id);
  };
  const copyAccount = async () => {
    try { await navigator.clipboard.writeText(accountText); return true; } catch { return false; }
  };
  const pickBank = async (b: BankApp) => {
    const appUrl = bankAppUrl(b);
    setBankApp(b.name);
    const ok = await copyAccount();
    flash(ok ? (appUrl ? `계좌번호를 복사했어요. ${b.name}${((c) => c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 > 0)(b.name.charCodeAt(b.name.length - 1)) ? "을" : "를"} 여는 중…` : "계좌번호를 복사했어요. 은행 앱을 열어 주세요") : "복사가 안 됐어요. 계좌번호를 길게 눌러 복사해 주세요");
    if (appUrl) {
      // 앱이 열리면 이 화면은 뒤로 감. 돌아왔을 때 안내 화면이 보이도록 먼저 바꿔 둠
      window.setTimeout(() => setStep("guide"), 400);
      // (2026-12-13) 안드로이드: 2초 지나도 화면이 그대로면(앱이 안 열림) 안내 팝업.
      // 아이폰은 사파리가 "앱에서 열까요?"를 먼저 물어서 시간으로 판단하면 잘못 뜰 수 있어 뺌
      const isAndroid = /Android/i.test(navigator.userAgent);
      let left = !isAndroid;
      const onHide = () => { if (document.visibilityState === "hidden") left = true; };
      document.addEventListener("visibilitychange", onHide);
      window.addEventListener("pagehide", onHide);
      window.setTimeout(() => {
        document.removeEventListener("visibilitychange", onHide);
        window.removeEventListener("pagehide", onHide);
        if (!left && document.visibilityState === "visible") setNoAppBank(b.name);
      }, 2000);
      window.location.href = appUrl;
    } else {
      setNoAppBank(b.name); // (2026-12-13) 이 휴대폰에서는 앱으로 못 여는 은행
      window.setTimeout(() => setStep("guide"), 900);
    }
  };
  const submit = async () => {
    if (amount < 1000) { flash("보낸 금액을 1,000원 이상으로 적어 주세요."); return; }
    if (amount > 10000000) { flash("한 번에 1,000만 원까지 알려 주실 수 있어요."); return; }
    setSending(true);
    try {
      const data: Record<string, unknown> = { wishId: target, amount: Math.round(amount), anonymous: anon || !name.trim(), status: "pending", createdAt: serverTimestamp() };
      if (name.trim()) data.name = name.trim().slice(0, 20);
      await addDoc(collection(db, "fundraisers", projectId, "donations"), data);
      // 게이지는 서버가 곧 반영. 감사 화면은 바로 보여 주려고 화면에서 미리 계산(즉시 반영 모드일 때만 더함)
      const counts = fund.displayMode === "instant";
      const before = isRandom ? fund.totals.random : wish?.raised || 0;
      const goal = isRandom ? (fund.randomGift.goal || 0) : wish?.goal || 0;
      const after = before + (counts ? amount : 0);
      setSent({ before, after, goal, amount, totalAfter: shown + (counts ? amount : 0) });
      setStep(goal > 0 && after >= goal && before < goal ? "done" : "thanks");
    } catch (e) {
      console.error(e);
      flash(open ? "알림을 보내지 못했어요. 잠시 후 다시 눌러 주세요." : "모금이 열려 있지 않아요.");
    } finally {
      setSending(false);
    }
  };

  // 01 메인
  if (step === "main") {
    const p = pctOver(shown, goalTotal); // (2026-12-12) 전체 %도 100% 넘으면 그대로(막대는 최대 100%)
    return (
      <Shell toast={toast} footer={open && (wishes.length > 0 || fund.randomGift.enabled) ? <PrimaryBtn onClick={anyWish}>아무 소원이나 함께하기</PrimaryBtn> : undefined}>
        <div className="px-5 pt-6">
          <div className="flex items-center justify-between gap-3">
            <p className="truncate text-[17px] font-black" style={{ color: G.green }}>{fund.churchName}</p>
            {fund.endDate && <span className="shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-bold" style={{ background: G.greenBg, color: G.green }}>{dday(fund.endDate)} · {mdKo(fund.endDate)}까지</span>}
          </div>
          <p className="mt-7 text-[15px] font-bold" style={{ color: G.red }}>{fund.title} 프로젝트 {yearOf(fund)}</p>
          <h1 className="mt-2 whitespace-pre-line break-keep text-[26px] font-black leading-[1.35] tracking-[-0.01em]" style={{ color: G.ink, wordBreak: "keep-all" }}>{fund.headline || `${fund.title}에\n함께해 주세요`}</h1>
          {!open && <p className="mt-4 rounded-2xl px-4 py-3 text-sm font-semibold" style={{ background: G.goldBg, color: G.goldInk }}>{fund.status === "draft" ? "모금 준비 중이에요. 곧 시작돼요." : "모금이 마감되었어요. 함께해 주셔서 감사합니다."}</p>}
          <div className="mt-6 rounded-[24px] bg-white p-6">
            <p className="text-[15px]" style={{ color: G.sub }}>지금까지 함께 모은 사랑</p>
            <p className="mt-3"><span className="text-[34px] font-black tabular-nums" style={{ color: G.ink }}>{won(shown)}</span>{goalTotal > 0 && <span className="ml-2 text-[15px]" style={{ color: G.muted }}>/ {won(goalTotal)}</span>}</p>
            {goalTotal > 0 && <div className="mt-4"><GBar value={Math.min(100, p)} h="h-3" /></div>}
            <div className="mt-3 flex justify-between text-[14px]">
              <span style={{ color: G.sub }}>{goalTotal > 0 && <><b style={{ color: G.green }}>{p}%</b> 채워졌어요</>}</span>
              <span style={{ color: G.sub }}>함께한 성도 {fund.totals.count}명</span>
            </div>
          </div>

          <h2 className="mt-9 text-[21px] font-black" style={{ color: G.ink }}>어떤 선물을 보낼까요?</h2>
          <p className="mt-1 text-[15px]" style={{ color: G.sub }}>하나를 누르면 바로 보낼 수 있어요</p>
          <div className="mt-4 space-y-3">
            {wishes.map((w) => {
              const wp = pctOver(w.raised, w.goal); const full = w.goal > 0 && w.raised >= w.goal;
              return (
                <button key={w.id} type="button" onClick={() => choose(w.id)} className="flex w-full items-center gap-4 rounded-[22px] bg-white p-4 text-left transition-transform active:scale-[0.99]">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl" style={{ background: full ? G.redBg : G.greenBg, color: full ? G.red : G.green }}>
                    {w.imageUrl ? <img src={w.imageUrl} alt="" className="h-full w-full object-cover" /> : <WishIcon name={w.name} className="h-7 w-7" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[16px] font-black" style={{ color: G.ink }}>{w.name}</span>
                      {/* (2026-12-12) 모금 완료 뱃지 숨김 — 다시 쓰려면 주석 풀기
                      {full ? <span className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold text-white" style={{ background: G.red }}>모금 완료</span>
                        : w.goal > 0 && <span className="shrink-0 text-[15px] font-black" style={{ color: G.green }}>{wp}%</span>} */}
                      {w.goal > 0 && <span className="shrink-0 text-[15px] font-black" style={{ color: full ? G.red : G.green }}>{wp}%</span>}
                    </span>
                    {w.goal > 0 && <span className="mt-2 block"><GBar value={Math.min(100, wp)} color={full ? G.red : G.green} /></span>}
                    <span className="mt-2 block text-[13px] tabular-nums" style={{ color: G.sub }}>{won(w.raised)}{w.goal > 0 && ` / ${won(w.goal)}`}</span>
                  </span>
                </button>
              );
            })}
            {/* (2026-12-12) 마음담기(랜덤 선물) — 점선 칸 → 금색으로 꽉 찬 눈에 띄는 버튼 + 은은한 빛 지나감 + [바로 보내기] */}
            {fund.randomGift.enabled && (
              <button type="button" onClick={() => choose("random")} className="lr-heart-btn relative mt-1 flex w-full items-center gap-4 overflow-hidden rounded-[22px] p-4 text-left transition-transform active:scale-[0.98]"
                style={{ background: "linear-gradient(135deg, #F6C35B 0%, #E9A23B 55%, #DB8A2C 100%)", boxShadow: "0 10px 24px -8px rgba(219,138,44,0.65), inset 0 1px 0 rgba(255,255,255,0.45)" }}>
                <style>{`@keyframes lrHeartShine{0%{transform:translateX(-120%) skewX(-18deg)}55%,100%{transform:translateX(320%) skewX(-18deg)}}@media (prefers-reduced-motion: reduce){.lr-heart-btn .lr-shine{display:none}}`}</style>
                <span className="lr-shine pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.38), transparent)", animation: "lrHeartShine 3.6s ease-in-out infinite" }} aria-hidden />
                <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ background: "rgba(255,255,255,0.95)", color: "#C27417", boxShadow: "0 4px 10px rgba(150,90,10,0.18)" }}><Gift className="h-7 w-7" strokeWidth={2} /></span>
                <span className="relative min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2"><span className="text-[17px] font-black text-white" style={{ textShadow: "0 1px 2px rgba(120,70,0,0.25)" }}>{fund.randomGift.label || "랜덤 선물"}</span><span className="rounded-full px-2.5 py-0.5 text-xs font-black" style={{ background: "rgba(255,255,255,0.92)", color: "#B4650F" }}>어디든 OK</span></span>
                  {fund.randomGift.desc && <span className="mt-1 block text-[14px] font-semibold leading-snug" style={{ color: "rgba(255,255,255,0.95)" }}>{fund.randomGift.desc}</span>}
                  {fund.randomGift.showRaised !== false && <span className="mt-1 block text-[13px] font-semibold" style={{ color: "rgba(255,255,255,0.85)" }}>지금까지 {won(fund.totals.random)} 모였어요</span>}
                </span>
                <span className="relative flex shrink-0 items-center gap-0.5 rounded-full bg-white px-3 py-2 text-[13px] font-black" style={{ color: "#B4650F" }}>보내기<ChevronRight className="h-4 w-4" /></span>
              </button>
            )}
          </div>
          {fund.notice && <p className="mt-6 whitespace-pre-line text-[14px] leading-relaxed" style={{ color: G.muted }}>{fund.notice}</p>}
        </div>
      </Shell>
    );
  }

  // 02 은행 고르기
  if (step === "bank") {
    return (
      <Shell toast={toast} white>{/* (2026-12-13) 송금 전이라 큰 [다 보냈어요] 뺌 → 안내 화면에만. 예전: footer={<PrimaryBtn onClick={() => setStep("amount")}>다 보냈어요</PrimaryBtn>} */}
        <StepHeader n={2} back={() => setStep("main")} />
        <div className="px-5 pt-6">
          <p className="text-[15px] font-bold" style={{ color: G.green }}>{targetName}</p>
          <h1 className="mt-2 text-[26px] font-black" style={{ color: G.ink }}>쓰는 은행을 눌러주세요</h1>
          <p className="mt-2 text-[15px] leading-relaxed" style={{ color: G.sub }}>계좌번호가 자동으로 복사되고 은행 앱이 열려요.<br />앱에서 <b style={{ color: G.ink }}>붙여넣기</b>만 하면 돼요.</p>
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl px-5 py-4" style={{ background: "#F2F5F4" }}>
            <div className="min-w-0">
              <p className="text-[13px]" style={{ color: G.sub }}>보낼 곳 · 예금주 {fund.bank.holder || fund.churchName}</p>
              <p className="mt-1 break-all text-[18px] font-black" style={{ color: G.ink }}>{accountText || "계좌 준비 중"}</p>
            </div>
            <button type="button" onClick={async () => flash((await copyAccount()) ? "계좌번호를 복사했어요" : "복사가 안 됐어요")} className="shrink-0 rounded-xl px-4 py-2.5 text-[15px] font-bold" style={{ background: G.greenBg, color: G.green }}>복사</button>
          </div>
          <p className="mt-3 text-[14px]" style={{ color: G.sub }}>받는 분 통장 표시는 <b style={{ color: G.red }}>{memo.replace("이름", "내 이름")}</b>으로 적어주세요</p>
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            {BANK_APPS.map((b) => (
              <button key={b.name} type="button" onClick={() => pickBank(b)} className="h-[72px] rounded-2xl border-2 text-[15px] font-bold transition-colors active:scale-[0.98]"
                style={bankApp === b.name ? { borderColor: G.green, background: G.greenBg, color: G.ink } : { borderColor: G.line, background: "white", color: b.name === "그 외 은행" ? G.sub : G.ink }}>
                {b.name}
              </button>
            ))}
          </div>
          {/* (2026-12-13) 은행을 안 누르고 [복사]로 직접 보낸 성도용 */}
          <div className="mt-8 pb-10 text-center">
            <button type="button" onClick={() => setStep("amount")} className="px-3 py-2 text-[15px] font-bold underline underline-offset-4" style={{ color: G.sub }}>이미 보냈어요 →</button>
          </div>
        </div>
      </Shell>
    );
  }

  // 02-1 은행 앱 안내
  if (step === "guide") {
    const app = BANK_APPS.find((b) => b.name === bankApp);
    const appName = bankApp && bankApp !== "그 외 은행" ? bankApp : "은행";
    return (
      <Shell toast={toast} white footer={<div className="space-y-2.5">
        {app && bankAppUrl(app) && <button type="button" onClick={() => pickBank(app)} className="h-14 w-full rounded-2xl text-[17px] font-bold" style={{ background: "#F2F4F6", color: G.ink }}>{appName} 다시 열기</button>}
        <PrimaryBtn onClick={() => setStep("amount")}>다 보냈어요</PrimaryBtn>
      </div>}>
        <StepHeader n={2} back={() => setStep("bank")} />
        {/* (2026-12-13) 은행 앱으로 연결 안 될 때 안내 */}
        {noAppBank && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.45)" }} onClick={() => setNoAppBank("")}>
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center" onClick={(e) => e.stopPropagation()}>
              {/* (2026-12-13) 경고 표시: 빨간 느낌표 + "연결이 지원되지 않아요" 빨간색 */}
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full text-[30px] font-black text-white" style={{ background: "#E5484D" }} aria-hidden>!</span>
              <p className="text-[19px] font-black leading-snug" style={{ color: G.ink }}>{(() => { const n = noAppBank === "그 외 은행" ? "이 은행" : ["새마을금고", "우체국"].includes(noAppBank) ? noAppBank : `${noAppBank}은행`; const c = n.charCodeAt(n.length - 1); return `${n}${(c - 0xac00) % 28 > 0 ? "은" : "는"}`; })()}<br />앱으로 바로 <span style={{ color: "#E5484D" }}>연결이 지원되지 않아요</span></p>
              <p className="mt-3 text-[15px] leading-relaxed" style={{ color: G.sub }}>계좌번호는 복사해 두었어요.<br />은행 앱에서 입금한 뒤<br />러브링으로 돌아와 이어서 작성해 주세요.</p>
              <button type="button" onClick={() => setNoAppBank("")} className="mt-5 h-12 w-full rounded-2xl text-[16px] font-bold text-white" style={{ background: G.green }}>확인</button>
            </div>
          </div>
        )}
        <div className="px-5 pt-8">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: G.greenBg, color: G.green }}><Smartphone className="h-8 w-8" strokeWidth={1.8} /></span>
          <h1 className="mt-6 text-[26px] font-black leading-snug" style={{ color: G.ink }}>{appName} 앱에서<br />계좌이체를 진행해주세요</h1>
          <p className="mt-3 text-[15px]" style={{ color: G.sub }}>다 보내고 이 화면으로 돌아오면 돼요</p>
          <div className="mt-6 rounded-[20px] border-2 p-5" style={{ borderColor: G.green, background: "#F4FAF8" }}>
            <p className="flex items-center gap-2 text-[15px] font-bold" style={{ color: G.green }}><Check className="h-5 w-5" /> 계좌번호가 복사됐어요</p>
            <p className="mt-2 break-all text-[19px] font-black" style={{ color: G.ink }}>{accountText}</p>
            <p className="mt-1 text-[14px]" style={{ color: G.sub }}>받는 분 {fund.bank.holder || fund.churchName}</p>
          </div>
          <ol className="mt-7 space-y-5">
            {[<>{appName}에서 <b>보내기</b>를 눌러요</>, <>계좌번호 칸을 꾹 눌러 <b>붙여넣기</b></>, <>금액 입력 후 받는 분 통장 표시에<br /><b style={{ color: G.red }}>{memo.replace("이름", "내 이름")}</b></>].map((t, i) => (
              <li key={i} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: G.green }}>{i + 1}</span>
                <span className="pt-1 text-[16px] leading-relaxed" style={{ color: G.ink }}>{t}</span>
              </li>
            ))}
          </ol>
        </div>
      </Shell>
    );
  }

  // 03 알려주기 · 입금 확인
  if (step === "amount") {
    return (
      <Shell toast={toast} white footer={<PrimaryBtn onClick={submit} disabled={sending || amount < 1000}>{sending ? "보내는 중…" : amount >= 1000 ? `${won(amount)} 보냈어요` : "보낸 금액을 적어 주세요"}</PrimaryBtn>}>
        <StepHeader n={3} back={() => setStep("guide")} />
        <div className="px-5 pt-6">
          <p className="text-[15px] font-bold" style={{ color: G.green }}>{targetName}</p>
          <h1 className="mt-2 text-[26px] font-black leading-snug" style={{ color: G.ink }}>얼마를 보냈는지<br />알려주세요</h1>
          <p className="mt-7 text-[14px]" style={{ color: G.sub }}>보낸 금액</p>
          <div className="mt-1 flex items-end border-b-2 pb-2" style={{ borderColor: G.green }}>
            <input value={amount ? amount.toLocaleString("ko-KR") : ""} onChange={(e) => setAmount(Math.min(10000000, toNum(e.target.value)))} inputMode="numeric" placeholder="0" autoFocus
              className="min-w-0 flex-1 bg-transparent text-[36px] font-black tabular-nums outline-none" style={{ color: G.ink }} />
            <span className="pb-1.5 text-[22px] font-black" style={{ color: G.ink }}>원</span>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[10000, 30000, 50000, 100000].map((v) => (
              <button key={v} type="button" onClick={() => setAmount((a) => Math.min(10000000, a + v))} className="h-12 rounded-xl text-[15px] font-bold active:scale-[0.97]" style={{ background: "#F2F4F6", color: G.ink }}>+{v / 10000}만</button>
            ))}
          </div>
          <p className="mt-7 text-[14px]" style={{ color: G.sub }}>이름 (통장에 적은 이름)</p>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 20))} placeholder="ex. 김은혜" className="mt-2 w-full rounded-2xl border px-4 py-4 text-[16px] outline-none focus:border-[#1E6B63]" style={{ borderColor: G.line }} />
          <label className="mt-4 flex cursor-pointer items-center gap-3 text-[15px]" style={{ color: G.ink }}>
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="h-5 w-5 accent-[#1E6B63]" />
            화면에는 이름 없이 보여주세요
          </label>
          <p className="mt-6 rounded-2xl p-4 text-[14px] leading-relaxed" style={{ background: "#F4F6F6", color: G.sub }}>
            {fund.displayMode === "instant" ? "알려주시면 모금 화면에 바로 반영돼요." : "알려주시면 재정부 확인 후 모금 화면에 반영돼요."}<br />실제 입금은 재정부에서 한 번 더 확인해요.
          </p>
        </div>
      </Shell>
    );
  }

  // 04 감사 · 게이지 상승
  if (step === "thanks" && sent) {
    const bp = pctOver(sent.before, sent.goal); const ap = pctOver(sent.after, sent.goal); const remain = Math.max(0, sent.goal - sent.after); // (2026-12-12) 숫자는 100% 넘어도 그대로, 막대는 최대 100%
    return (
      <Shell toast={toast} white footer={<PrimaryBtn onClick={() => { setStep("main"); setSent(null); }}>다른 소원도 보기</PrimaryBtn>}>
        <div className="flex flex-col items-center px-5 pt-16 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-full animate-in zoom-in-50 duration-500" style={{ background: G.redBg }}><Heart className="h-11 w-11" fill={G.red} stroke={G.red} /></span>
          <h1 className="mt-6 text-[26px] font-black" style={{ color: G.ink }}>고마워요{name.trim() && !anon ? `, ${name.trim()} 성도님` : ""}!</h1>
          <p className="mt-2 text-[15px]" style={{ color: G.sub }}>{won(sent.amount)}의 사랑이 더해졌어요</p>
        </div>
        <div className="mt-8 px-5">
          <div className="rounded-[22px] p-5" style={{ background: "#F4F6F6" }}>
            <div className="flex items-center justify-between"><p className="text-[16px] font-black" style={{ color: G.ink }}>{targetName}</p>{sent.goal > 0 && <p className="text-[22px] font-black" style={{ color: G.green }}>{ap}%</p>}</div>
            {sent.goal > 0 ? (
              <>
                <div className="relative mt-3 h-3 w-full overflow-hidden rounded-full" style={{ background: "#E3E7E8" }}>
                  <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-1000 ease-out" style={{ width: `${Math.min(100, ap)}%`, background: "#8FC7BB" }} />
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, bp)}%`, background: G.green }} />
                </div>
                <div className="mt-2 flex justify-between text-[13px]"><span style={{ color: G.sub }}>{bp}% → <b style={{ color: G.green }}>{ap}%</b></span><span className="tabular-nums" style={{ color: G.sub }}>{won(sent.after)} / {won(sent.goal)}</span></div>
                {remain > 0 && <p className="mt-3 text-[15px] font-bold" style={{ color: G.red }}>{won(remain)}만 더 모이면 완성돼요!</p>}
              </>
            ) : <p className="mt-2 text-[14px] tabular-nums" style={{ color: G.sub }}>지금까지 {won(sent.after)} 모였어요</p>}
            {fund.displayMode === "confirmed" && <p className="mt-2 text-[13px]" style={{ color: G.muted }}>재정부 확인 후 게이지에 반영돼요</p>}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-[18px] border px-5 py-4" style={{ borderColor: G.line }}>
            <span className="text-[15px]" style={{ color: G.sub }}>전체 모금</span>
            <span className="text-[15px] tabular-nums"><b style={{ color: G.ink }}>{won(sent.totalAfter)}</b>{goalTotal > 0 && <span style={{ color: G.sub }}> · {pctOver(sent.totalAfter, goalTotal)}%</span>}</span>
          </div>
        </div>
      </Shell>
    );
  }

  // 05 모금 완료
  if (step === "done" && sent) return <DoneScreen fund={fund} name={targetName} goal={sent.goal} onNext={() => { setStep("main"); setSent(null); }} />;
  return <Loading />;
}

function DoneScreen({ fund, name, goal, onNext }: { fund: Fund; name: string; goal: number; onNext: () => void }) {
  useEffect(() => {
    let stop = false;
    // @ts-ignore (2026-12-12) 꽃가루 라이브러리에 타입 설명 파일이 없어 에디터 빨간 줄만 끔. 동작에는 영향 없음
    import("canvas-confetti").then(({ default: confetti }) => {
      if (stop) return;
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.35 }, colors: ["#F2C36B", "#F4A39A", "#FFFFFF", "#8FC7BB"] });
      window.setTimeout(() => !stop && confetti({ particleCount: 80, spread: 110, origin: { y: 0.3 } }), 600);
    }).catch(() => {});
    return () => { stop = true; };
  }, []);
  return (
    <div className="min-h-[100dvh]" style={{ background: G.green }}>
      <div className="mx-auto flex min-h-[100dvh] max-w-[480px] flex-col items-center px-6 pb-8 pt-20 text-center text-white">
        <span className="flex h-28 w-28 items-center justify-center rounded-full bg-white animate-in zoom-in-50 duration-500"><Check className="h-14 w-14" style={{ color: G.green }} strokeWidth={2.6} /></span>
        <p className="mt-8 text-[16px] font-bold text-white/85">{name}</p>
        <h1 className="mt-2 text-[30px] font-black">모금이 완료되었어요!</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-white/85">성도님들의 사랑이 모여<br />한 아이의 겨울이 따뜻해져요</p>
        <div className="mt-8 w-full rounded-[22px] p-5" style={{ background: "rgba(255,255,255,0.14)" }}>
          <GBar value={100} color="white" track="rgba(255,255,255,0.25)" h="h-3" />
          <div className="mt-3 flex justify-between text-[15px] font-bold"><span>100%</span><span className="tabular-nums">{won(goal)} / {won(goal)}</span></div>
        </div>
        {fund.endDate && <p className="mt-6 text-[15px] text-white/85">선물은 {mdKo(fund.endDate)}에 전해져요</p>}
        <div className="mt-auto w-full pt-10"><PrimaryBtn light onClick={onNext}>아직 남은 소원 보기</PrimaryBtn></div>
      </div>
    </div>
  );
}

// ── 06 교회 입구 9:16 화면 ─────────────────────────────
// 화면(모니터) 크기에 맞춰 9:16 판을 꽉 차게 그리고, 크기는 모두 판 너비 기준(1u = 판 너비의 1%)이라 어떤 모니터에서도 같은 비율.
// 새로고침 없이 실시간으로 게이지·최근 소식이 바뀜
// 구형 TV·사이니지 브라우저 대응(2026-12-01): 삼성 사이니지(Tizen, 삼성 인터넷 6)는 cqw·dvh·aspect-ratio·@layer(Tailwind 클래스)를
// 몰라서 화면이 깨졌음 → 이 화면만 Tailwind 클래스 없이 인라인 스타일 + 픽셀(창 크기로 직접 계산)로 그림. 모양은 그대로
// (2026-12-13) 숫자 촤라락: 값이 바뀌면 이전 값에서 새 값까지 1.6초 동안 올라감(끝에서 천천히).
// 처음 열 때는 애니메이션 없이 현재 값 그대로
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [v, setV] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    const start = cur.current;
    if (start === value) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1600);
      const n = Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3)));
      cur.current = n; setV(n);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(v)}</>;
}
const plain = (n: number) => String(n);

export function GiveDisplay() {
  const { projectId = "" } = useParams();
  const { fund, wishes, missing } = useFund(projectId, true); // (2026-12-09) 오래 켜 두는 화면: 20초마다 서버 확인
  const [pulse, setPulse] = useState(0);
  const lastRecent = useRef<number>(0);
  // 판 크기: 창 안에 들어가는 가장 큰 9:16
  const boardW = () => Math.min(window.innerWidth, (window.innerHeight * 9) / 16);
  const [W, setW] = useState(boardW);
  useEffect(() => {
    const on = () => setW(boardW());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  useEffect(() => {
    const t = fund?.recent?.at?.toMillis?.() || 0;
    if (t && lastRecent.current && t !== lastRecent.current) setPulse((p) => p + 1);
    lastRecent.current = t;
  }, [fund?.recent]);
  useEffect(() => { if (fund) document.title = `${fund.title} · ${fund.churchName}`; }, [fund]);
  // (2026-12-12) 소원 사진: 하나씩 뜨지 않게 다 받은 뒤 한꺼번에 디졸브로 보여 줌(최대 4초 기다림)
  const imgKey = wishes.slice(0, 6).map((w) => w.imageUrl).filter(Boolean).join("|");
  const [imgsReady, setImgsReady] = useState("");
  useEffect(() => {
    if (!imgKey) { setImgsReady(imgKey); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; setImgsReady(imgKey); } };
    const urls = imgKey.split("|");
    let left = urls.length;
    urls.forEach((src) => { const im = new Image(); im.onload = im.onerror = () => { left -= 1; if (left <= 0) finish(); }; im.src = src; });
    const t = window.setTimeout(finish, 4000);
    return () => { done = true; window.clearTimeout(t); };
  }, [imgKey]);
  const imgsShown = imgsReady === imgKey;
  // (2026-12-09) 내용이 9:16 판보다 길면(소원 4개 + 랜덤 선물 + 최근 소식 + QR 등) 위 초록 카드가
  // 눌려서 글자가 잘렸음 → 칸은 줄어들지 않게 하고, 넘치면 전체 크기(k)를 판에 맞게 줄인다.
  const colRef = useRef<HTMLDivElement | null>(null);
  const [k, setK] = useState(1);
  const fitKey = `${W}|${wishes.length}|${fund?.randomGift.enabled}|${fund?.randomGift.showRaised}|${!!fund?.recent?.wishName}|${fund?.displayShowQr}|${fund?.headline}`;
  useLayoutEffect(() => { setK(1); }, [fitKey]);
  useLayoutEffect(() => {
    const el = colRef.current;
    if (!el) return;
    const over = el.scrollHeight - el.clientHeight;
    if (over > 1 && k > 0.6) setK((v) => Math.max(0.6, v * (el.clientHeight / el.scrollHeight) * 0.995));
  });
  if (missing) return <Loading text="모금 페이지를 찾을 수 없어요." />;
  if (!fund) return <Loading />;
  const u = (n: number) => `${((n * W * k) / 100).toFixed(2)}px`; // 판 너비의 n% (k: 넘칠 때만 1보다 작아짐)
  const goal = wishes.reduce((a, w) => a + w.goal, 0);
  const shown = fund.totals.shown || fund.totals.reported;
  const p = pctOver(shown, goal); // (2026-12-12) 전체 %도 100% 넘으면 그대로(동그라미는 꽉 찬 채로)
  const url = `${window.location.origin}/give/${projectId}`;
  const row: CSSProperties = { display: "flex", alignItems: "center" };
  const num: CSSProperties = { fontVariantNumeric: "tabular-nums" };
  const ell: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  const P = (st: CSSProperties = {}): CSSProperties => ({ margin: 0, ...st });
  return (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", background: "#E7EBEC", fontFamily: "sans-serif", WebkitFontSmoothing: "antialiased" }}> {/* fixed: 구형 브라우저의 기본 여백(body margin)과 상관없이 화면 꽉 채움 */}
      <div style={{ position: "relative", overflow: "hidden", width: `${W}px`, height: `${(W * 16) / 9}px`, background: "linear-gradient(180deg, #D9E4E1 0%, #C6D6D2 100%)", boxSizing: "border-box" }}> {/* (2026-12-12) 실제 DID에서 흰 카드가 묻히지 않게 바탕을 한 단계 진하게 */}
        <style>{`
          @keyframes lrBreath { 0%,100%{transform:scale(1)} 50%{transform:scale(1.035)} }
          @keyframes lrGlow { 0%,100%{opacity:.35} 50%{opacity:.9} }
          @keyframes lrShine { 0%{transform:translateX(-140%) skewX(-18deg)} 55%,100%{transform:translateX(260%) skewX(-18deg)} }
          @keyframes lrFloat { 0%{transform:translateY(${u(4)}) scale(.7);opacity:0} 12%{opacity:.5} 80%{opacity:.35} 100%{transform:translateY(-${u(120)}) scale(1.15);opacity:0} }
          @keyframes lrNudge { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-${u(1.1)})} }
          @keyframes lrUp { 0%{transform:translateY(${u(2)});opacity:0} 100%{transform:translateY(0);opacity:1} }
          @keyframes lrPulse { 0%,100%{opacity:1} 50%{opacity:.45} }
        `}</style>
        {/* 배경에서 천천히 떠오르는 하트들(은은하게 반복) */}
        <div style={{ pointerEvents: "none", position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0, overflow: "hidden" }} aria-hidden>
          {[{l:12,d:"0s",dur:"9s",sz:5,c:"rgba(216,102,91,0.16)"},{l:44,d:"3.2s",dur:"11s",sz:3.6,c:"rgba(30,107,99,0.14)"},{l:72,d:"1.6s",dur:"10s",sz:4.6,c:"rgba(227,176,85,0.18)"},{l:86,d:"5s",dur:"12s",sz:3,c:"rgba(216,102,91,0.12)"}].map((h,i)=>(
            <Heart key={i} style={{ position: "absolute", bottom: 0, left:u(h.l), width:u(h.sz), height:u(h.sz), color:h.c, fill:h.c, animation:`lrFloat ${h.dur} ease-in ${h.d} infinite` }} />
          ))}
        </div>
        <style>{`.lr-col > * { flex-shrink: 0 }`}</style>
        <div ref={colRef} className="lr-col" style={{ position: "relative", zIndex: 10, display: "flex", flexDirection: "column", height: "100%", overflow: "hidden", boxSizing: "border-box", padding: `${u(4.8)} ${u(6)} ${u(4.5)}` }}>
          <p style={P({ color: G.green, fontSize: u(3), fontWeight: 900, letterSpacing: "0.14em" })}>{fund.title.toUpperCase()} {yearOf(fund)}</p>
          <h1 style={P({ marginTop: u(1), whiteSpace: "pre-line", wordBreak: "keep-all", fontWeight: 900, lineHeight: 1.16, color: G.ink, fontSize: u(6.9) })}>{fund.headline || `${fund.title}에\n함께해 주세요`}</h1>
          <div style={{ ...row, position: "relative", marginTop: u(2.4), overflow: "hidden", borderRadius: u(5), color: "white", background: "linear-gradient(145deg, #1C5C55 0%, #123F3A 100%)", padding: `${u(4.2)} ${u(5)}`, boxShadow: `0 ${u(1.4)} ${u(3.6)} rgba(18,63,58,0.3)` }}>
            <span style={{ pointerEvents: "none", position: "absolute", top: 0, bottom: 0, width: "40%", left: 0, background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.14), transparent)", animation: "lrShine 7s ease-in-out infinite" }} aria-hidden />
            <div style={{ position: "relative", flexShrink: 0, width: u(27), height: u(27), marginRight: u(4.8), animation: "lrBreath 4.5s ease-in-out infinite" }}>
              <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ display: "block", transform: "rotate(-90deg)" }}>
                <circle cx="50" cy="50" r="43" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="8.5" />
                <circle cx="50" cy="50" r="43" fill="none" stroke="#FFFFFF" strokeWidth="8.5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 43} strokeDashoffset={2 * Math.PI * 43 * (1 - Math.min(p, 100) / 100)} style={{ transition: "stroke-dashoffset 1.1s ease-out", filter: `drop-shadow(0 0 ${u(1.2)} rgba(255,255,255,0.65))`, animation: "lrGlow 3s ease-in-out infinite" }} />
              </svg>
              <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ ...num, fontWeight: 900, lineHeight: 1, fontSize: u(p >= 1000 ? 6.4 : 8.4) }}><CountUp value={p} format={plain} /><span style={{ fontSize: u(4.4) }}>%</span></span>
              </div>
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={P({ fontWeight: 700, fontSize: u(3.6), color: "#BFE3DA" })}>함께 모은 사랑</p>
              <p style={P({ ...num, marginTop: u(0.8), fontWeight: 900, lineHeight: 1, fontSize: u(6.6) })}><CountUp value={shown} format={won} /></p>
              {/* (2026-12-12) 목표 금액 숨김 — 다시 보이려면 아래 줄 주석만 풀기
              <p style={P({ ...num, marginTop: u(1), fontWeight: 700, fontSize: u(3.2), color: "rgba(255,255,255,0.72)" })}>목표 {won(goal)}</p> */}
              <span style={{ ...row, display: "inline-flex", marginTop: u(2), borderRadius: 999, fontWeight: 700, background: "rgba(255,255,255,0.14)", fontSize: u(3), padding: `${u(1.1)} ${u(2.8)}` }}>
                <Heart style={{ width: u(3.2), height: u(3.2), marginRight: u(1.4) }} fill="#FFB4A8" color="#FFB4A8" /><CountUp value={fund.totals.count} format={plain} />명이 함께했어요
              </span>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridGap: u(1.8), marginTop: u(1.8) }}>
            {wishes.slice(0, 6).map((w, _i, shownWishes) => {
              const wp = pctOver(w.raised, w.goal); const full = w.goal > 0 && w.raised >= w.goal; // (2026-12-12) 100% 넘으면 101%…
              // (2026-12-12) 보이는 소원이 모두 100%를 넘으면 카드 전체를 파란색으로(% 숫자만 빨간색 유지)
              const allFull = shownWishes.some((x) => x.goal > 0) && shownWishes.every((x) => x.goal <= 0 || x.raised >= x.goal);
              const t = allFull
                ? { bg: "#EEF5FF", line: "rgba(49,130,246,0.5)", shadow: "rgba(49,130,246,0.22)", tile: "#E1EDFF", tileInk: "#2563EB", tileLine: "rgba(49,130,246,0.3)", bar: "#3182F6" }
                : full
                  ? { bg: "#FFF5F3", line: "rgba(200,75,66,0.45)", shadow: "rgba(200,75,66,0.2)", tile: G.redBg, tileInk: "#C84B42", tileLine: "rgba(200,75,66,0.25)", bar: "#C84B42" }
                  : { bg: "white", line: "rgba(28,92,85,0.38)", shadow: "rgba(16,24,32,0.14)", tile: G.greenBg, tileInk: G.green, tileLine: "rgba(28,92,85,0.18)", bar: G.greenDark };
              return (
                <div key={w.id} style={{ position: "relative", minWidth: 0, borderRadius: u(4), padding: u(2.6), background: t.bg, boxSizing: "border-box", boxShadow: `0 ${u(0.8)} ${u(2.4)} ${t.shadow}`, transition: "background .6s" }}> {/* (2026-12-12) 테두리 선 뺌 — 바탕이 진해서 흰 칸만으로도 구분됨 */}
                  {/* (2026-12-12) 왼쪽: 소원 이름 크게 + % / 오른쪽: 둥근 사진(없으면 아이콘) */}
                  {/* 모금 완료 뱃지는 숨김(2026-12-12) — 다시 쓰려면:
                  {full && <span style={{ borderRadius: 999, fontWeight: 900, color: "white", background: "#C84B42", fontSize: u(2.3), padding: `${u(0.8)} ${u(2.2)}` }}>모금 완료</span>} */}
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: u(2) }}>{/* (2026-12-12) 이름을 위쪽에 */}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p style={P({ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "keep-all", fontWeight: 800, color: G.ink, fontSize: u(w.name.length > 5 ? 3.7 : 4.3), lineHeight: 1.25, letterSpacing: "-0.01em" })}>{w.name}</p>
                    </div>
                    <span style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: u(3), width: u(w.imageUrl ? 14.5 : 11.5), height: u(w.imageUrl ? 13.5 : 11.5), background: w.imageUrl ? "white" : t.tile, color: t.tileInk, boxSizing: "border-box", /* (2026-12-12) 사진은 가로로 조금 넓게, 테두리 선 없앰 */ boxShadow: `0 ${u(0.5)} ${u(1.4)} rgba(16,24,32,0.12)` }}>
                      {w.imageUrl ? <img src={w.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" /* (2026-12-12) 자르지 않고 통째로. 예전 cover */, display: "block", borderRadius: "inherit" /* (2026-12-12) 나타나는 동안에도 둥글게 */, opacity: imgsShown ? 1 : 0, transition: "opacity .7s ease" }} /> : <WishIcon name={w.name} style={{ width: u(6), height: u(6) }} />}
                    </span>
                  </div>
                  <div style={{ marginTop: u(1.4), overflow: "hidden", borderRadius: 999, height: u(2.4), background: "#CDD8D5" }}>
                    <div style={{ height: "100%", borderRadius: 999, width: `${Math.min(100, wp)}%`, transition: "width 1s", background: t.bar }} />
                  </div>
                  {/* (2026-12-12) 금액: "105만 / 100만원"처럼 짧게 한 줄로, 모인 금액은 진하게 · 목표는 옅게. % 는 원래대로 오른쪽 아래 */}
                  <div style={{ marginTop: u(1.4), display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: u(1.5) }}>
                    <span style={{ ...num, minWidth: 0, whiteSpace: "nowrap", lineHeight: 1.2, letterSpacing: "-0.02em", fontSize: u(Math.min(3.1, 49 / Math.max(1, won(w.raised).length + won(w.goal).length + 2))) }}>{/* (2026-12-12) 한 줄 유지: 길면 글자만 작게 */}
                      {/* (2026-12-12) 모인 금액만 "1,050,000원" 형식으로. 예전: <b>{man(w.raised)}</b> / {man(w.goal)}원 */}
                      <b style={{ fontWeight: 900, color: G.ink }}>{won(w.raised)}</b>
                      {w.goal > 0 && <span style={{ fontWeight: 600, color: G.sub }}> / {won(w.goal)}</span>}
                    </span>
                    {w.goal > 0 && <span style={{ ...num, flexShrink: 0, fontWeight: 900, lineHeight: 1, color: full ? "#C84B42" : G.greenDark, fontSize: u(4.2) }}>{wp}%</span>}
                  </div>
                </div>
              );
            })}
          </div>
          {/* (2026-12-12) 마음담기 — 성도 화면과 같은 금색으로 꽉 찬 칸 + 빛 지나감 */}
          {fund.randomGift.enabled && (
            <div style={{ ...row, position: "relative", overflow: "hidden", marginTop: u(1.8), borderRadius: u(4), background: "linear-gradient(135deg, #E9A53A 0%, #D98A22 55%, #C4721A 100%)" /* (2026-12-12) 글씨가 잘 보이게 더 진한 금색. 예전 #F6C35B→#E9A23B→#DB8A2C */, boxSizing: "border-box", padding: `${u(2.6)} ${u(3.2)}`, boxShadow: `0 ${u(1)} ${u(2.8)} rgba(219,138,44,0.45), inset 0 ${u(0.25)} 0 rgba(255,255,255,0.45)` }}>
              {/* (2026-12-12) 빛 지나감 제거 */}
              {/* <span style={{ pointerEvents: "none", position: "absolute", top: 0, bottom: 0, width: "35%", left: 0, background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)", animation: "lrShine 4.5s ease-in-out infinite" }} aria-hidden /> */}
              <span style={{ position: "relative", display: "flex", flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: u(2.4), width: u(7.4), height: u(7.4), marginRight: u(3), background: "rgba(255,255,255,0.95)", color: "#C27417", boxShadow: `0 ${u(0.6)} ${u(1.4)} rgba(150,90,10,0.2)` }}><Gift style={{ width: u(4.4), height: u(4.4) }} strokeWidth={2} /></span>
              <div style={{ position: "relative", minWidth: 0, flex: 1 }}>
                <p style={P({ ...row })}><span style={{ fontWeight: 900, color: "white", fontSize: u(4.3), marginRight: u(1.5), textShadow: `0 ${u(0.25)} ${u(0.7)} rgba(90,45,0,0.45)` }}>{fund.randomGift.label || "랜덤 선물"}</span><span style={{ borderRadius: 999, fontWeight: 900, background: "rgba(255,255,255,0.92)", color: "#B4650F", fontSize: u(2.3), padding: `${u(0.6)} ${u(1.8)}` }}>어디든 OK</span></p>
                {fund.randomGift.desc && <p style={P({ ...ell, marginTop: u(0.8), fontWeight: 700, color: "white", fontSize: u(3), textShadow: `0 ${u(0.2)} ${u(0.6)} rgba(90,45,0,0.45)` })}>{fund.randomGift.desc}</p>}
              </div>
              {fund.randomGift.showRaised !== false && <div style={{ position: "relative", textAlign: "right", marginLeft: u(3) }}><p style={P({ ...num, fontWeight: 900, color: "white", fontSize: u(4.8), textShadow: `0 ${u(0.25)} ${u(0.7)} rgba(90,45,0,0.45)` })}>{won(fund.totals.random)}</p><p style={P({ fontWeight: 700, color: "white", fontSize: u(2.8), textShadow: `0 ${u(0.2)} ${u(0.6)} rgba(90,45,0,0.45)` })}>모였어요</p></div>}
            </div>
          )}
          {fund.recent?.wishName && (
            <div key={pulse} style={{ ...row, marginTop: u(1.8), borderRadius: u(4), background: "white", border: `${u(0.45)} solid rgba(28,92,85,0.32)`, boxSizing: "border-box", padding: `${u(2.5)} ${u(3.5)}`, boxShadow: `0 ${u(0.8)} ${u(2.4)} rgba(16,24,32,0.12)`, animation: "lrUp .5s ease-out" }}>
              <Heart style={{ width: u(4), height: u(4), marginRight: u(2.5), color: "#C84B42", flexShrink: 0, animation: pulse ? "lrPulse 2s ease-in-out infinite" : undefined }} fill="#C84B42" />
              <p style={P({ fontWeight: 700, color: G.ink, fontSize: u(3.8) })}>방금 <span style={{ color: G.green }}>{fund.recent.wishName}</span>에 사랑이 더해졌어요!</p>
            </div>
          )}
          {fund.displayShowQr && (<>
            <div style={{ flex: 1, minHeight: u(3.5) }} />
            <div style={{ ...row, borderRadius: u(4.5), background: "white", border: `${u(0.45)} solid rgba(28,92,85,0.32)`, boxSizing: "border-box", padding: u(3), boxShadow: `0 ${u(1)} ${u(3)} rgba(16,24,32,0.14)`, animation: "lrNudge 3.2s ease-in-out infinite" }}>
              <div style={{ flexShrink: 0, borderRadius: u(1.5), background: "white", width: u(18), height: u(18), marginRight: u(4) }}>
                <QRCodeSVG value={url} style={{ width: "100%", height: "100%", display: "block" }} marginSize={0} level="M" />
              </div>
              <div>
                <p style={P({ fontWeight: 900, lineHeight: 1.25, color: G.ink, fontSize: u(5.6) })}>휴대폰 카메라로<br />찍어보세요</p>
                <p style={P({ marginTop: u(1.5), fontWeight: 700, color: G.sub, fontSize: u(3.2) })}>앱 설치 없이 바로 함께할 수 있어요</p>
              </div>
            </div></>
          )}
        </div>
        {!fund.displayShowQr && <Sparkles style={{ position: "absolute", bottom: u(4), right: u(4), width: u(6), height: u(6), color: "#C9D6D3" }} />}
      </div>
    </div>
  );
}

export default GivePage;
