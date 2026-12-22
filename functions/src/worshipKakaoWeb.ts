/* eslint-disable max-len */
// 콘티온 웹 카카오 로그인(2026-12-21)
// 웹은 카카오 화면에 갔다가 "확인 코드(code)"를 들고 /app/login 으로 돌아옴.
// 이 기능은 그 코드를 카카오에 보내 "카카오 표(액세스 토큰)"로 바꿔 줌 — REST API 키 · 클라이언트 시크릿은 서버에만 둠(functions/.env)
//  - step "start": 카카오 로그인 화면 주소를 만들어 줌(REST API 키를 화면 코드에 안 넣으려고)
//  - step "finish": 코드 → 카카오 표
// 받은 카카오 표로 실제 로그인하는 건 앱과 같은 서버 기능 worshipKakaoLogin(stayon_worship 쪽, 이미 배포됨)이 함
//  → 같은 카카오면 앱과 같은 계정, 같은 이메일 계정과 합치기도 앱과 똑같이 동작
// 로그인 정보를 저장하거나 바꾸지 않음(카카오 표만 돌려줌)
import {onCall, HttpsError} from "firebase-functions/v2/https";

const REGION = "asia-northeast3";
// 카카오 개발자 콘솔 › 플랫폼 키 › REST API 키 › 카카오 로그인 리다이렉트 URI 에 등록한 주소만
const REDIRECTS = [
  "https://worship.stayon-platform.com/app/login",
  "http://localhost:5173/app/login",
];

export const worshipKakaoWeb = onCall({region: REGION, timeoutSeconds: 20}, async (req) => {
  const restKey = process.env.KAKAO_REST_KEY || "";
  const secret = process.env.KAKAO_CLIENT_SECRET || "";
  if (!restKey) {
    console.error("[콘티온 웹 카카오] functions/.env 에 KAKAO_REST_KEY 가 없음");
    throw new HttpsError("failed-precondition", "카카오 로그인 준비 중이에요.");
  }
  const step = String(req.data?.step || "");
  const redirectUri = String(req.data?.redirectUri || "");
  if (!REDIRECTS.includes(redirectUri)) throw new HttpsError("invalid-argument", "등록되지 않은 주소예요.");

  if (step === "start") {
    const state = String(req.data?.state || "").slice(0, 100);
    const q = new URLSearchParams({client_id: restKey, redirect_uri: redirectUri, response_type: "code", ...(state ? {state} : {})});
    return {url: `https://kauth.kakao.com/oauth/authorize?${q.toString()}`};
  }

  if (step === "finish") {
    const code = String(req.data?.code || "");
    if (code.length < 10 || code.length > 2000) throw new HttpsError("invalid-argument", "카카오 확인 코드가 없어요.");
    const body = new URLSearchParams({grant_type: "authorization_code", client_id: restKey, redirect_uri: redirectUri, code, ...(secret ? {client_secret: secret} : {})});
    const res = await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: {"Content-Type": "application/x-www-form-urlencoded;charset=utf-8"},
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });
    const j = await res.json().catch(() => ({})) as {access_token?: string; error?: string; error_code?: string};
    if (!res.ok || !j.access_token) {
      console.warn(`[콘티온 웹 카카오] 표 바꾸기 실패 ${res.status} ${j.error || ""} ${j.error_code || ""}`);
      throw new HttpsError("unauthenticated", "카카오 확인에 실패했어요. 다시 시도해 주세요.");
    }
    return {accessToken: j.access_token};
  }

  throw new HttpsError("invalid-argument", "알 수 없는 요청이에요.");
});
