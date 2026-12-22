// 콘티온 앱 내려받기(2026-12-19) — 지원 현황 · 스토어 버튼 · QR
//  소개 페이지(WorshipMain) 섹션과 /download 화면이 같이 씀
//  ▶ 출시되면 아래 STORES 의 live 를 true 로, iOS 는 url 에 앱스토어 주소(https://apps.apple.com/app/id번호)를 넣으면 버튼·QR이 바로 켜짐
import { QRCodeSVG } from "qrcode.react";
import { Check, Globe, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

export type StoreKey = "android" | "ios";
export const STORES: Record<StoreKey, { name: string; store: string; url: string; live: boolean; status: string }> = {
  android: {
    name: "Android",
    store: "Google Play",
    url: "https://play.google.com/store/apps/details?id=com.stayon.stayon_worship",
    live: false,
    status: "출시 예정",
  },
  ios: {
    name: "iOS",
    store: "App Store",
    url: "https://apps.apple.com/kr/app/id6848692440", // (2026-12-22) iOS 출시 — 앱스토어 주소(짧게 해서 QR도 단순하게)
    live: true,
    status: "출시 완료",
  },
};
export const WEB_APP_URL = "https://worship.stayon-platform.com/app";

const canOpen = (k: StoreKey) => STORES[k].live && !!STORES[k].url;

function AppleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M16.37 12.62c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-3-.79-1.54.02-2.96.9-3.76 2.28-1.6 2.78-.41 6.9 1.15 9.16.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.76-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.4-.92-2.42-3.65zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.09 1.75-.96 2.79 1.02.08 2.05-.52 2.68-1.27z" />
    </svg>
  );
}
function PlayLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M4.2 2.6 13.6 12l-9.4 9.4c-.33-.2-.55-.57-.55-1.04V3.64c0-.47.22-.84.55-1.04z" fill="#00D7FE" />
      <path d="m16.7 8.9-3.1 3.1-9.4-9.4c.3-.18.7-.2 1.1.02z" fill="#00F076" />
      <path d="m16.7 15.1-11.4 6.28c-.4.22-.8.2-1.1.02l9.4-9.4z" fill="#FF3A44" />
      <path d="m20.3 10.9-3.6-2-3.1 3.1 3.1 3.1 3.6-2c.95-.53.95-1.67 0-2.2z" fill="#FFD500" />
    </svg>
  );
}

/** 스토어 버튼 — 출시 전엔 누를 수 없고 상태를 보여 줌 */
export function StoreButton({ k, className = "" }: { k: StoreKey; className?: string }) {
  const s = STORES[k];
  const on = canOpen(k);
  const inner = (
    <>
      {k === "ios" ? <AppleLogo className="h-6 w-6" /> : <PlayLogo className="h-6 w-6" />}
      <span className="text-left leading-tight">
        <span className="block text-[11px] font-medium opacity-75">{on ? (k === "ios" ? "Download on the" : "GET IT ON") : s.status}</span>
        <span className="block text-[16px] font-bold">{s.store}</span>
      </span>
    </>
  );
  const cls = `inline-flex h-14 min-w-[180px] items-center gap-2.5 rounded-2xl px-4 transition-[background-color,transform] duration-150 ${className}`;
  return on ? (
    <a href={s.url} target="_blank" rel="noreferrer" className={`${cls} bg-[#191F28] text-white hover:bg-black active:scale-[0.97]`}>{inner}</a>
  ) : (
    <span aria-disabled className={`${cls} cursor-not-allowed bg-[#F2F4F6] text-[#8B95A1]`} title={`${s.store} · ${s.status}`}>{inner}</span>
  );
}

/** 지원 현황: 웹 지원 완료 · Android · iOS */
export function SupportStatus({ className = "" }: { className?: string }) {
  const Row = ({ label, status, done }: { label: string; status: string; done?: boolean }) => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] ring-1 ring-slate-200">
      <span className="font-bold text-[#191F28]">{label}</span>
      <span className={done ? "inline-flex items-center gap-0.5 font-bold text-[#1B64DA]" : "font-semibold text-[#8B95A1]"}>
        {done && <Check className="h-3.5 w-3.5" />}{status}
      </span>
    </span>
  );
  return (
    <div className={`flex flex-wrap items-center justify-center gap-2 ${className}`}>
      <Row label="웹" status="출시 완료" done />
      <Row label={STORES.android.name} status={STORES.android.live ? "출시 완료" : STORES.android.status} done={STORES.android.live} />
      <Row label={STORES.ios.name} status={STORES.ios.live ? "출시 완료" : STORES.ios.status} done={STORES.ios.live} />
    </div>
  );
}

/** QR 카드 — 휴대폰 카메라로 찍으면 바로 스토어(웹은 콘티온 웹)로 */
function QrCard({ title, status, url, on, children }: { title: string; status: string; url: string; on: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-white p-6 text-center ring-1 ring-slate-100 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
      <p className="text-[18px] font-extrabold tracking-[-0.02em]">{title}</p>
      <p className={`mt-1 text-[13px] font-bold ${on ? "text-[#1B64DA]" : "text-[#8B95A1]"}`}>{status}</p>
      <div className="relative mt-5 rounded-2xl bg-white p-3 ring-1 ring-slate-100">
        {url ? <QRCodeSVG value={url} size={168} level="M" fgColor="#191F28" className={on ? "" : "opacity-15 blur-[2px]"} />
          : <div className="h-[168px] w-[168px] rounded-lg bg-[repeating-linear-gradient(45deg,#F2F4F6_0_8px,#fff_8px_16px)]" />}
        {!on && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="rounded-full bg-[#191F28] px-3 py-1.5 text-[13px] font-bold text-white shadow-lg">{status.split(" · ")[0]}</span>
          </span>
        )}
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

/** 웹 링크 복사(2026-12-22) — 눌러서 복사 → 카카오톡 대화방에 붙여넣어 보내기 */
export function ShareWebLink({ className = "" }: { className?: string }) {
  const [done, setDone] = useState(false);
  // 카톡에 붙여넣으면 한 줄 소개 + 링크 → 카톡이 링크 미리보기(콘티온 표지 · "찬양팀 악보 공유 · 코드 변환")를 붙여 줌
  const text = `찬양팀 악보 공유 · 코드 변환, STAYON 콘티온\n${WEB_APP_URL}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 오래된 브라우저 · 앱 안 브라우저: 숨은 칸에 넣고 복사
      const t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      const ok = document.execCommand("copy");
      t.remove();
      if (!ok) { toast.error("복사하지 못했어요. 주소를 길게 눌러 복사해 주세요: " + WEB_APP_URL); return; }
    }
    setDone(true);
    toast.success("웹 링크를 복사했어요. 카카오톡 대화방에 붙여넣어 보내 주세요");
    setTimeout(() => setDone(false), 2200);
  };
  return (
    <button type="button" onClick={() => void copy()}
      className={`inline-flex h-14 min-w-[200px] items-center justify-center gap-1.5 rounded-2xl px-5 text-[16px] font-bold transition-[background-color,transform] duration-150 active:scale-[0.97] ${done ? "bg-[#E8F3FF] text-[#1B64DA]" : "bg-[#3182F6] text-white hover:bg-[#1B64DA]"} ${className}`}>
      {done ? <><Check className="h-4 w-4" />링크를 복사했어요</> : "웹 URL 링크 공유하기"}
    </button>
  );
}

/** QR 섹션 — iOS · Android (2026-12-22: 웹 칸은 뺌)
 *  Android 앱이 나오기 전에는 QR 을 막아 두고(준비 중), 대신 웹 링크를 복사해 카톡으로 보내게
 *  STORES.android.live 를 true 로 바꾸면 자동으로 플레이스토어 QR · 버튼으로 바뀜 */
export function DownloadQr({ className = "" }: { className?: string }) {
  const androidOn = canOpen("android");
  return (
    <div className={`mx-auto grid max-w-3xl gap-4 md:grid-cols-2 ${className}`}>
      <QrCard title={STORES.ios.name} status={STORES.ios.live ? "App Store에서 받기" : STORES.ios.status} url={STORES.ios.url} on={canOpen("ios")}>
        <StoreButton k="ios" />
      </QrCard>
      {androidOn ? (
        <QrCard title={STORES.android.name} status="Google Play에서 받기" url={STORES.android.url} on>
          <StoreButton k="android" />
        </QrCard>
      ) : (
        <QrCard title={STORES.android.name} status="준비 중 · 출시 전까지는 웹으로 써요" url={STORES.android.url} on={false}>
          <ShareWebLink />
        </QrCard>
      )}
    </div>
  );
}

/** (2026-12-22) 첫 화면 오른쪽 출시 현황 카드 — 웹 · iOS · Android 한 줄씩, 바로 열기/받기 */
export function ReleaseCard({ className = "" }: { className?: string }) {
  const rows: { k: "web" | StoreKey; name: string; icon: ReactNode; live: boolean; status: string; href: string; action: string }[] = [
    { k: "web", name: "웹", icon: <Globe className="h-5 w-5" />, live: true, status: "출시 완료", href: "/app", action: "열기" },
    { k: "ios", name: STORES.ios.name, icon: <AppleLogo className="h-5 w-5" />, live: canOpen("ios"), status: STORES.ios.live ? "출시 완료" : STORES.ios.status, href: STORES.ios.url, action: "받기" },
    { k: "android", name: STORES.android.name, icon: <PlayLogo className="h-5 w-5" />, live: canOpen("android"), status: STORES.android.live ? "출시 완료" : STORES.android.status, href: STORES.android.url, action: "받기" },
  ];
  return (
    <div className={`rounded-3xl bg-white p-6 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06),0_10px_30px_rgba(15,23,42,0.08)] ${className}`}>
      <p className="text-[13px] font-semibold text-[#8B95A1]">지금 쓸 수 있는 곳</p>
      <p className="mt-1 text-[20px] font-bold tracking-[-0.02em] text-[#191F28]">웹 · 아이폰에서 바로 써요</p>
      <ul className="mt-5 divide-y divide-[#F2F4F6]">
        {rows.map((r) => {
          const inner = (
            <>
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${r.live ? "bg-[#F2F4F6] text-[#191F28]" : "bg-[#F9FAFB] text-[#B0B8C1]"}`}>{r.icon}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[16px] font-bold ${r.live ? "text-[#191F28]" : "text-[#8B95A1]"}`}>{r.name}</span>
                <span className={`mt-0.5 inline-flex items-center gap-0.5 text-[13px] font-semibold ${r.live ? "text-[#3182F6]" : "text-[#8B95A1]"}`}>
                  {r.live && <Check className="h-3.5 w-3.5" />}{r.status}
                </span>
              </span>
              {r.live
                ? <span className="inline-flex h-9 items-center gap-0.5 rounded-full bg-[#E8F3FF] px-3.5 text-[14px] font-bold text-[#1B64DA] transition-colors group-hover:bg-[#D6E8FF]">{r.action}<ChevronRight className="h-4 w-4" /></span>
                : null}
            </>
          );
          return (
            <li key={r.k}>
              {r.live
                ? <a href={r.href} {...(r.k === "web" ? {} : { target: "_blank", rel: "noreferrer" })} className="group -mx-2 flex items-center gap-3.5 rounded-2xl px-2 py-3.5 transition-colors hover:bg-[#F9FAFB]">{inner}</a>
                : <div className="-mx-2 flex items-center gap-3.5 px-2 py-3.5">{inner}</div>}
            </li>
          );
        })}
      </ul>
      <a href="#download" className="mt-3 flex items-center justify-center gap-0.5 rounded-2xl bg-[#F9FAFB] py-3 text-[14px] font-bold text-[#4E5968] transition-colors hover:bg-[#F2F4F6]">휴대폰 카메라로 QR 찍어서 받기<ChevronRight className="h-4 w-4" /></a>
    </div>
  );
}
