// 콘티온 웹 카카오 · 구글 로그인(2026-12-21)
// - 카카오: [카카오로 시작하기] → 카카오 화면 → /app/login?code=… 로 돌아옴
//     → worshipKakaoWeb(우리 서버, 코드 → 카카오 표) → worshipKakaoLogin(앱과 같은 서버 기능, 카카오 표 → 로그인 표) → 로그인
//     앱과 같은 카카오면 같은 계정. 같은 이메일 계정과 합치기도 앱과 똑같이 서버가 처리
// - 구글: 구글 로그인 창(팝업). 카카오톡 · 인스타 · 네이버 앱 안 브라우저는 구글이 막아서 안내만
// 처음 온 사람(약관 동의 기록 없음)은 WorshipApp 의 Welcome 화면에서 교회 정보 · 동의를 받음(앱 가입 화면과 같은 규칙)
import { GoogleAuthProvider, signInWithCustomToken, signInWithPopup, type User } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "../../../../firebase";
import type { Me } from "./data";

const fns = () => getFunctions(auth.app, "asia-northeast3");
const redirectUri = () => `${window.location.origin}/app/login`;
const KEY = "wr_kakao_web"; // 카카오 화면에 다녀오는 동안 기억할 것(state · 돌아갈 곳)

/** 카카오 화면으로 보냄. purpose "link" = 로그인한 계정에 카카오 연결(내 정보 › 로그인 연결) */
export async function startKakao(from?: string, purpose: "login" | "link" = "login") {
  const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
  sessionStorage.setItem(KEY, JSON.stringify({ state, from: from || "", purpose }));
  const r = await httpsCallable(fns(), "worshipKakaoWeb")({ step: "start", redirectUri: redirectUri(), state });
  window.location.assign((r.data as { url: string }).url);
}

/** 카카오에서 돌아온 이유(로그인 / 연결). 돌아온 게 아니면 null */
export function kakaoReturnPurpose(): "login" | "link" | null {
  const q = new URLSearchParams(window.location.search);
  if (!q.get("code") && !q.get("error")) return null;
  try { return (JSON.parse(sessionStorage.getItem(KEY) || "{}").purpose as "login" | "link") || "login"; } catch { return "login"; }
}

/** 카카오에서 받은 코드 → 카카오 표(액세스 토큰) */
export async function kakaoTokenFromCode(code: string, state: string | null): Promise<{ accessToken: string; from: string }> {
  let saved: { state?: string; from?: string } = {};
  try { saved = JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { /* 없음 */ }
  sessionStorage.removeItem(KEY);
  if (!saved.state || saved.state !== state) throw Object.assign(new Error("state"), { code: "wr/state" });
  const t = await httpsCallable(fns(), "worshipKakaoWeb")({ step: "finish", redirectUri: redirectUri(), code });
  return { accessToken: (t.data as { accessToken: string }).accessToken, from: saved.from || "" };
}

/** 카카오에서 돌아왔을 때: 로그인까지. 성공하면 돌아갈 곳(없으면 "") */
export async function finishKakao(code: string, state: string | null): Promise<string> {
  const { accessToken, from } = await kakaoTokenFromCode(code, state);
  const l = await httpsCallable(fns(), "worshipKakaoLogin", { timeout: 20000 })({ accessToken });
  await signInWithCustomToken(auth, (l.data as { token: string }).token);
  return from;
}

/** 구글 로그인 창 */
export async function googleLogin() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  await signInWithPopup(auth, p);
}

/** 앱 안 브라우저(구글이 로그인을 막는 곳) */
export const inAppBrowser = () => /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|band/i.test(navigator.userAgent);

/** 소셜 로그인 오류 → 사람이 읽는 말 */
export function socialMsg(e: unknown): string {
  const code = String((e as { code?: string })?.code || "");
  const details = (e as { details?: { email?: string } })?.details;
  if (code === "functions/already-exists") {
    return details?.email
      ? `${details.email} 은(는) 이미 가입된 이메일이에요. 그 이메일로 로그인해 주세요.`
      : "이미 가입된 이메일이에요. 이메일로 로그인해 주세요.";
  }
  if (code === "functions/failed-precondition") return "카카오 로그인 준비 중이에요. 잠시 후 다시 해 주세요.";
  if (code === "wr/state") return "카카오 로그인이 중간에 끊겼어요. 다시 눌러 주세요.";
  if (code === "auth/popup-blocked") return "로그인 창이 막혔어요. 브라우저에서 팝업을 허용해 주세요.";
  if (code === "auth/account-exists-with-different-credential") return "이미 다른 방법으로 가입된 이메일이에요. 그 방법으로 로그인해 주세요.";
  if (code === "auth/unauthorized-domain") return "구글 로그인 준비 중이에요. 잠시 후 다시 해 주세요.";
  if (code === "auth/network-request-failed") return "인터넷 연결을 확인해 주세요.";
  if (code === "auth/user-disabled") return "사용할 수 없는 계정이에요. 문의해 주세요.";
  return "로그인하지 못했어요. 잠시 후 다시 해 주세요.";
}

/** 처음 온 소셜 가입자인지(앱 social_auth.dart isExistingMember 와 같은 기준의 반대)
 *  동의 기록 · 이메일(비밀번호) 로그인 · 팀 중 하나라도 있으면 기존 회원 */
export function needsWelcome(u: User | null | undefined, me: Me | null): boolean {
  if (!u || !me) return false;
  if (me.termsAgreedAt) return false;
  if (u.providerData.some((p) => p.providerId === "password")) return false;
  if (me.teamId) return false;
  if (Array.isArray(me.teamIds) && me.teamIds.length) return false;
  return true;
}

/** 가입 방법 이름(운영자 화면 · 가입 알림 메일) */
export const socialKind = (u: User): "kakao" | "google" | "apple" =>
  u.uid.startsWith("kakao:") ? "kakao" : u.providerData.some((p) => p.providerId === "apple.com") ? "apple" : "google";
