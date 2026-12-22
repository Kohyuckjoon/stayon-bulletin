// 콘티온 웹(2026-12-16) — worship.stayon-platform.com/app/... 의 시작점
// 로그인 상태 · 내 팀을 한 번 읽고, 그 아래 화면(/app/login, /app/signup, /app 홈 …)을 나눠 보여 줌.
// 주보 · 홈페이지 화면과 따로 떼어 내 불러옴(routes.tsx lazyPage) — 주보 쪽엔 실리지 않음
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation, Link } from "react-router";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, sendPasswordResetEmail, signOut, type User } from "firebase/auth";
import { startKakao, finishKakao, googleLogin, inAppBrowser, socialMsg, needsWelcome, socialKind, kakaoReturnPurpose } from "./social"; // 카카오 · 구글 로그인(2026-12-21)
import { auth, db } from "../../../../firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore"; // (2026-12-21) 웹 가입 교회 정보 저장
import { isWorshipHost, WORSHIP_ORIGIN } from "../../../../utils/worshipHost";
import { AuthShell, Field, PrimaryBtn, PwField, Spinner, W } from "./ui";
import { applyKeepLogin, defaultKeepLogin, saveKeepLogin } from "../../../../utils/keepLogin"; // (2026-12-18) 로그인 상태 유지(주보 로그인과 같은 방식)
import { loadMe, type Me } from "./data";
import { AuthCtx } from "./authCtx";
import { SpaceProvider } from "./Space";
import { Home, Join, InvitePage, NoticePage, TeamCreate } from "./Screens";
import { ChordFlow } from "./ChordFlow"; // (2026-12-16)
import { Library, SheetOnly, SchedulePage, ScheduleRule, MePage, MembersPage } from "./Pages2"; // (2026-12-16)
import { SetlistDetail, SetlistFull, SetlistEdit, Viewer, WorshipMode } from "./Setlist"; // 예배 모드(2026-12-21)
import { WorshipPolicy } from "./WorshipPolicy";
import { InboxPage, NotifySettingsPage } from "./Notify";
import { MyInfoPage, AccountDeletePage, FlipSettingPage, ManualPage, ManualFlowPage, KakaoLinkReturn } from "./Account"; // 계정 · 설정 · 사용법(2026-12-21) // 알림함 · 알림 설정(2026-12-21) // (2026-12-18) 약관 · 처리방침(로그인 없이)


// 앱과 같은 오류 문구(lib/core/auth.dart:79-105 요약)
const authMsg = (code: string) => ({
  "auth/invalid-credential": "이메일 또는 비밀번호가 맞지 않아요.",
  "auth/wrong-password": "이메일 또는 비밀번호가 맞지 않아요.",
  "auth/user-not-found": "가입된 이메일이 아니에요.",
  "auth/invalid-email": "이메일 주소를 다시 확인해 주세요.",
  "auth/email-already-in-use": "이미 가입된 이메일이에요. 로그인해 주세요.",
  "auth/weak-password": "비밀번호는 6자 이상으로 해 주세요.",
  "auth/too-many-requests": "잠시 후 다시 시도해 주세요.",
  "auth/network-request-failed": "인터넷 연결을 확인해 주세요.",
} as Record<string, string>)[code] || "잠시 후 다시 시도해 주세요.";
const errCode = (e: unknown) => String((e as { code?: string })?.code || "");

// 개발 확인용(localhost + ?wrdemo): 로그인 없이 가짜 데이터로 화면 보기. 배포본엔 안 실림
const DemoSpace = import.meta.env.DEV ? lazy(() => import("./demo").then((m) => ({ default: m.DemoSpace }))) : null;

export function WorshipApp() {
  // bulletin 등 다른 주소로 /app 을 열면 worship 주소로(개발 중 localhost는 그대로)
  const wrongHost = !isWorshipHost() && !import.meta.env.DEV;
  useEffect(() => {
    if (wrongHost) window.location.replace(`${WORSHIP_ORIGIN}${window.location.pathname}${window.location.search}`);
  }, [wrongHost]);

  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null>(null);
  const reloadMe = async () => { if (auth.currentUser) setMe(await loadMe(auth.currentUser.uid).catch(() => ({}))); };
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    if (u) setMe(await loadMe(u.uid).catch(() => ({})));
    else setMe(null);
    setUser(u);
  }), []);

  if (DemoSpace && /wrdemo/.test(window.location.search)) {
    return <Suspense fallback={<Spinner />}><DemoSpace empty={/wrdemo=empty/.test(window.location.search)}><Inside /></DemoSpace></Suspense>;
  }
  if (wrongHost || user === undefined) return <Spinner />;
  // (2026-12-21) 카카오 · 구글로 처음 온 사람: 교회 정보 · 약관 동의부터(앱 가입 화면과 같음). 약관 · 처리방침 화면은 그대로 열림
  if (user && needsWelcome(user, me)) {
    return (
      <AuthCtx.Provider value={{ user, me, reloadMe }}>
        <Routes>
          <Route path="privacy" element={<WorshipPolicy kind="privacy" />} />
          <Route path="terms" element={<WorshipPolicy kind="terms" />} />
          <Route path="*" element={<Welcome user={user} onDone={reloadMe} />} />
        </Routes>
      </AuthCtx.Provider>
    );
  }
  return (
    <AuthCtx.Provider value={{ user, me, reloadMe }}>
      <Routes>
        <Route path="privacy" element={<WorshipPolicy kind="privacy" />} /> {/* (2026-12-18) 앱스토어 심사용 공개 주소 */}
        <Route path="terms" element={<WorshipPolicy kind="terms" />} />
        {/* (2026-12-21) 로그인한 채로 카카오에서 돌아오면(내 정보 › 카카오 연결하기) 연결 마무리 */}
        <Route path="login" element={user ? (kakaoReturnPurpose() === "link" ? <KakaoLinkReturn /> : <Navigate to="/app" replace />) : <Login />} />
        <Route path="signup" element={user ? <Navigate to="/app" replace /> : <Signup />} />
        <Route path="*" element={user ? <SpaceProvider user={user} me={me}><Inside /></SpaceProvider> : <Navigate to="/app/login" replace state={{ from: window.location.pathname }} />} />
      </Routes>
    </AuthCtx.Provider>
  );
}

// 돌아가기: 콘티온 소개 화면(worship 주소는 "/", 다른 주소에선 /worship)
const introPath = () => (isWorshipHost() ? "/" : "/worship");

// ── 로그인 ──────────────────────────────────────────
function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const navigate = useNavigate();
  const loc = useLocation();
  const [keep, setKeep] = useState(defaultKeepLogin);
  const submit = async () => {
    setErr(""); setInfo("");
    if (!email.trim() || !pw) { setErr("이메일과 비밀번호를 넣어 주세요."); return; }
    setBusy(true);
    try {
      saveKeepLogin(keep);
      await applyKeepLogin().catch(() => {});
      await signInWithEmailAndPassword(auth, email.trim(), pw);
      // (2026-12-19) 소개 화면에서 [로그인]으로 왔으면 로그인 뒤 소개 화면으로(거기서 [내 팀으로]).
      //  초대 링크 · 악보 주소처럼 가려던 곳이 있으면 그곳으로
      navigate((loc.state as { from?: string } | null)?.from || introPath(), { replace: true });
    } catch (e) { setErr(authMsg(errCode(e))); } finally { setBusy(false); }
  };
  // (2026-12-21) 카카오에서 돌아왔을 때(/app/login?code=…): 주소의 코드를 지우고 로그인까지
  const [kakaoBusy, setKakaoBusy] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const code = q.get("code");
    const kErr = q.get("error");
    if (!code && !kErr) return;
    window.history.replaceState(null, "", window.location.pathname);
    if (kErr) { setErr(kErr === "access_denied" ? "카카오 로그인을 취소했어요." : "카카오 로그인에 실패했어요. 다시 해 주세요."); return; }
    setKakaoBusy(true);
    void (async () => {
      try {
        await applyKeepLogin().catch(() => {});
        const from = await finishKakao(code!, q.get("state"));
        navigate(from || "/app", { replace: true });
      } catch (e) { console.error("[카카오 로그인]", e); setErr(socialMsg(e)); setKakaoBusy(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reset = async () => {
    setErr(""); setInfo("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setErr("비밀번호를 찾을 이메일 주소를 먼저 넣어 주세요."); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); setInfo("비밀번호를 바꾸는 메일을 보냈어요. 메일함을 확인해 주세요."); }
    catch (e) { setErr(authMsg(errCode(e))); }
  };
  return (
    <AuthShell backTo={introPath()}>
      <h2 className="text-[26px] font-extrabold tracking-[-0.03em] sm:text-[30px]" style={{ color: W.ink }}>다시 만나서 반가워요 👋</h2>
      <p className="mt-2 text-[15px]" style={{ color: W.sub }}>STAYON 계정으로 로그인하세요</p>
      <form className="mt-8 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="이메일" type="email" autoComplete="email" placeholder="example@church.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PwField label="비밀번호" autoComplete="current-password" placeholder="비밀번호 입력" value={pw} onChange={(e) => setPw(e.target.value)} />
        <div className="flex items-center justify-between pt-1 text-[14px]">
          <label className="flex cursor-pointer select-none items-center gap-2 font-medium" style={{ color: keep ? W.ink : W.sub }}>
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-[18px] w-[18px] accent-[#191F28]" />
            로그인 상태 유지
          </label>
          <button type="button" onClick={reset} className="font-semibold transition-colors hover:text-[#191F28]" style={{ color: W.sub }}>비밀번호 찾기</button>
        </div>
        {err && <p className="text-[13px] font-semibold text-[#F04452] animate-in fade-in slide-in-from-top-1">{err}</p>}
        {info && <p className="text-[13px] font-semibold text-[#1E9E57] animate-in fade-in slide-in-from-top-1">{info}</p>}
        <PrimaryBtn type="submit" disabled={busy || kakaoBusy} className="!h-14 !text-[16px]">{busy ? "로그인하는 중…" : "로그인"}</PrimaryBtn>
      </form>
      {/* 카카오 · 구글(2026-12-21) */}
      <SocialButtons keep={keep} from={(loc.state as { from?: string } | null)?.from} kakaoBusy={kakaoBusy} onError={setErr} />
      <div className="mt-8 border-t pt-7 text-center" style={{ borderColor: W.line }}>
        <p className="text-[14px]" style={{ color: W.muted }}>아직 계정이 없으신가요?</p>
        <Link to="/app/signup" className="mt-3 flex h-14 items-center justify-center rounded-xl border-2 text-[16px] font-bold transition-[background-color,transform] duration-150 hover:bg-[#F9FAFB] active:scale-[0.98]" style={{ borderColor: W.line, color: W.ink }}>이메일로 가입하기</Link>
      </div>
      <p className="mt-6 text-center text-[12px] leading-relaxed" style={{ color: W.muted }}>스테이온 주보 · 콘티온 앱과 같은 계정이에요.</p>
    </AuthShell>
  );
}

// ── 카카오 · 구글 버튼(2026-12-21) — 로그인 · 가입 화면 공통 ──
function SocialButtons({ keep, from, kakaoBusy, onError }: { keep?: boolean; from?: string; kakaoBusy?: boolean; onError: (m: string) => void }) {
  const [busy, setBusy] = useState<"" | "kakao" | "google">("");
  const [inApp] = useState(inAppBrowser);
  const kakao = async () => {
    onError(""); setBusy("kakao");
    try { if (keep !== undefined) saveKeepLogin(keep); await startKakao(from); } // 성공하면 카카오 화면으로 넘어감
    catch (e) { console.error("[카카오 로그인]", e); onError(socialMsg(e)); setBusy(""); }
  };
  const google = async () => {
    onError("");
    if (inApp) { onError("카카오톡 · 인스타그램 안에서는 구글 로그인이 안 돼요. 오른쪽 위 ⋮ → '다른 브라우저로 열기'를 눌러 주세요."); return; }
    setBusy("google");
    try {
      if (keep !== undefined) saveKeepLogin(keep);
      await applyKeepLogin().catch(() => {});
      await googleLogin(); // 로그인되면 WorshipApp 이 알아서 다음 화면으로
    } catch (e) {
      const c = String((e as { code?: string })?.code || "");
      if (c !== "auth/popup-closed-by-user" && c !== "auth/cancelled-popup-request") { console.error("[구글 로그인]", e); onError(socialMsg(e)); }
    } finally { setBusy(""); }
  };
  const k = busy === "kakao" || kakaoBusy;
  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3 text-[13px]" style={{ color: W.muted }}>
        <span className="h-px flex-1" style={{ background: W.line }} />또는<span className="h-px flex-1" style={{ background: W.line }} />
      </div>
      <div className="space-y-2.5">
        <button type="button" onClick={() => void kakao()} disabled={!!busy || kakaoBusy}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#FEE500] text-[16px] font-bold text-[#191919] transition-[filter,transform] duration-150 hover:brightness-[0.97] active:scale-[0.98] disabled:opacity-60">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#191919" d="M12 3C6.48 3 2 6.48 2 10.77c0 2.77 1.86 5.2 4.66 6.57-.2.75-.74 2.7-.85 3.12-.13.52.19.51.4.37.17-.11 2.65-1.8 3.72-2.53.67.1 1.36.15 2.07.15 5.52 0 10-3.48 10-7.68S17.52 3 12 3z" /></svg>
          {k ? "카카오로 들어가는 중…" : "카카오로 시작하기"}
        </button>
        <button type="button" onClick={() => void google()} disabled={!!busy || kakaoBusy}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-xl border-2 bg-white text-[16px] font-bold transition-[background-color,transform] duration-150 hover:bg-[#F9FAFB] active:scale-[0.98] disabled:opacity-60"
          style={{ borderColor: W.line, color: W.ink }}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
          {busy === "google" ? "구글 창에서 로그인해 주세요…" : "Google로 시작하기"}
        </button>
      </div>
    </div>
  );
}

// ── 카카오 · 구글로 처음 온 사람: 이름 · 교회 정보 · 약관 동의(2026-12-21) — 앱 가입 화면(소셜)과 같은 칸 · 같은 규칙 ──
//   저장하면 worship_users.termsAgreedAt · signupMethod(kakao/google) → 운영자에게 가입 알림 메일(worshipSocialSignupMail)
function Welcome({ user, onDone }: { user: User; onDone: () => Promise<void> }) {
  const [name, setName] = useState(user.displayName || "");
  const c = useChurchForm();
  const [agree, setAgree] = useState({ age: false, terms: false, privacy: false });
  const all = agree.age && agree.terms && agree.privacy;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    setErr("");
    if (!name.trim()) return setErr("이름을 넣어 주세요.");
    const ce = c.check(); if (ce) return setErr(ce);
    if (!all) return setErr("필수 항목에 모두 동의해 주세요.");
    setBusy(true);
    try {
      if (name.trim() !== user.displayName) await updateProfile(user, { displayName: name.trim() }).catch(() => {});
      await setDoc(doc(db, "worship_users", user.uid), {
        ...c.value(), churchInfoAt: serverTimestamp(), termsAgreedAt: serverTimestamp(), ageOver14: true, signupMethod: socialKind(user),
      }, { merge: true });
      await onDone();
    } catch (e) { console.error("[소셜 가입]", e); setErr("저장하지 못했어요. 잠시 후 다시 해 주세요."); setBusy(false); }
  };
  return (
    <AuthShell backTo={introPath()}>
      <h2 className="text-[26px] font-extrabold tracking-[-0.03em] sm:text-[30px]" style={{ color: W.ink }}>환영해요! 거의 다 됐어요</h2>
      <p className="mt-2 text-[15px]" style={{ color: W.sub }}>처음 한 번만 교회 정보를 알려 주세요</p>
      <form className="mt-8 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="이름" placeholder="예: 홍길동" value={name} onChange={(e) => setName(e.target.value)} />
        <ChurchFields f={c} />
        <Agreements agree={agree} setAgree={setAgree} />
        {err && <p className="text-[13px] font-semibold text-[#F04452]">{err}</p>}
        <PrimaryBtn type="submit" disabled={busy || !all} className="!h-14 !text-[16px]">{busy ? "저장하는 중…" : "시작하기"}</PrimaryBtn>
      </form>
      <button type="button" onClick={() => void signOut(auth)} className="mx-auto mt-5 block text-[13px] font-semibold underline" style={{ color: W.muted }}>
        다음에 할게요(로그아웃)
      </button>
    </AuthShell>
  );
}

// (2026-12-21) 웹 가입 교회 정보 — 앱(lib/core/church_info.dart · widgets/church_form.dart)과 같은 칸 · 같은 규칙
//   worship_users/{uid}.churchName(띄어쓰기 없이) · seniorPastorName(이름만) · department → 가입 알림 메일·운영자 화면에 나옴
const DEPTS = ["장년부", "청년1부", "청년2부", "청년부", "대학청년부", "중등부", "고등부", "중고등부", "초등부", "유치부", "유초등부", "영아부"];
const cleanChurch = (v: string) => v.replace(/\s+/g, "");
const cleanPastor = (v: string) => {
  let t = v.trim();
  for (const w of ["담임목사님", "담임목사", "목사님", "목사", "님"]) {
    if (t.endsWith(w) && t.length > w.length) { t = t.slice(0, -w.length).trim(); break; }
  }
  return t;
};

// 교회 정보 칸(2026-12-21): 이메일 가입 · 카카오/구글 첫 화면(Welcome)이 같이 씀. 셋 다 필수(앱과 같음)
type DeptState = { dept: string | null; self: boolean; custom: string };
function useChurchForm() {
  const [church, setChurch] = useState("");
  const [pastor, setPastor] = useState("");
  const [d, setD] = useState<DeptState>({ dept: null, self: false, custom: "" });
  const deptValue = d.self ? d.custom.trim() : (d.dept || "");
  return {
    church, setChurch, pastor, setPastor, d, setD,
    check: () => (!cleanChurch(church) ? "교회 이름을 넣어 주세요." : !cleanPastor(pastor) ? "담임목사님 이름을 넣어 주세요." : !deptValue ? "부서를 골라 주세요." : ""),
    value: () => ({ churchName: cleanChurch(church), seniorPastorName: cleanPastor(pastor), department: deptValue }),
  };
}
function ChurchFields({ f }: { f: ReturnType<typeof useChurchForm> }) {
  const { d, setD } = f;
  return (
    <div className="space-y-3 rounded-2xl border p-4" style={{ borderColor: W.line }}>
      <p className="text-[15px] font-bold" style={{ color: W.ink }}>교회 정보</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Field label="교회 이름" placeholder="예: 스테이온교회" value={f.church} onChange={(e) => f.setChurch(e.target.value)} />
          <p className="mt-1.5 text-[12.5px]" style={{ color: W.muted }}>띄어쓰기 없이 붙여서 저장돼요</p>
        </div>
        <div>
          <Field label="담임목사님 이름" placeholder="예: 홍길동" value={f.pastor} onChange={(e) => f.setPastor(e.target.value)} />
          <p className="mt-1.5 text-[12.5px]" style={{ color: W.muted }}>이름만 써주세요.</p>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[13px] font-bold" style={{ color: W.sub }}>부서</p>
        <div className="flex flex-wrap gap-1.5">
          {DEPTS.map((x) => {
            const on = !d.self && d.dept === x;
            return (
              <button key={x} type="button" onClick={() => setD({ ...d, dept: x, self: false })}
                className="h-9 rounded-full border px-3 text-[13.5px] font-semibold transition-colors"
                style={on ? { background: W.ink, borderColor: W.ink, color: "#fff" } : { borderColor: W.line, color: W.sub }}>{x}</button>
            );
          })}
          <button type="button" onClick={() => setD({ ...d, dept: null, self: true })}
            className="h-9 rounded-full border px-3 text-[13.5px] font-semibold transition-colors"
            style={d.self ? { background: W.ink, borderColor: W.ink, color: "#fff" } : { borderColor: W.line, color: W.sub }}>+ 직접 쓰기</button>
        </div>
        {d.self && (
          <div className="mt-2">
            <Field label="" placeholder="부서 이름" value={d.custom} onChange={(e) => setD({ ...d, custom: e.target.value })} />
            <p className="mt-1.5 text-[12.5px]" style={{ color: W.muted }}>목록에 없으면 직접 써 주세요 (예: 찬양팀, 청년3부)</p>
          </div>
        )}
      </div>
    </div>
  );
}
// 필수 동의 3개(2026-12-21 공통으로 뺌)
type Agree = { age: boolean; terms: boolean; privacy: boolean };
function Agreements({ agree, setAgree }: { agree: Agree; setAgree: (a: Agree) => void }) {
  const all = agree.age && agree.terms && agree.privacy;
  const Check = ({ k, label, href }: { k: keyof Agree; label: ReactNode; href?: string }) => (
    <label className="flex cursor-pointer items-center gap-2 text-[14px]" style={{ color: W.sub }}>
      <input type="checkbox" checked={agree[k]} onChange={(e) => setAgree({ ...agree, [k]: e.target.checked })} className="h-4 w-4 accent-[#191F28]" />
      <span>{label}</span>
      {href && <a href={href} target="_blank" rel="noreferrer" className="ml-auto text-[12px] underline" style={{ color: W.muted }}>보기</a>}
    </label>
  );
  return (
    <div className="space-y-2.5 rounded-2xl border p-4" style={{ borderColor: W.line }}>
      <label className="flex cursor-pointer items-center gap-2 text-[15px] font-bold" style={{ color: W.ink }}>
        <input type="checkbox" checked={all} onChange={(e) => setAgree({ age: e.target.checked, terms: e.target.checked, privacy: e.target.checked })} className="h-4 w-4 accent-[#191F28]" />
        모두 동의하기
      </label>
      <Check k="age" label="만 14세 이상이에요 (필수)" />
      <Check k="terms" label="서비스 이용약관 (필수)" href="/app/terms" />
      <Check k="privacy" label="개인정보 처리방침 (필수)" href="/app/privacy" />
    </div>
  );
}

// ── 이메일 가입 (앱 signup.dart와 같은 확인: 이메일 형식 · 비밀번호 6자 이상 · 필수 동의 3개) ──
function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [agree, setAgree] = useState<Agree>({ age: false, terms: false, privacy: false });
  const c = useChurchForm(); // 교회 정보(2026-12-21)
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const navigate = useNavigate();
  const all = agree.age && agree.terms && agree.privacy;
  const submit = async () => {
    setErr("");
    if (!name.trim()) return setErr("이름을 넣어 주세요.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErr("이메일 주소를 다시 확인해 주세요.");
    if (pw.length < 6) return setErr("비밀번호는 6자 이상으로 해 주세요.");
    if (pw !== pw2) return setErr("비밀번호가 서로 달라요.");
    const ce = c.check(); if (ce) return setErr(ce);
    if (!all) return setErr("필수 항목에 모두 동의해 주세요.");
    setBusy(true);
    try {
      const u = await createUserWithEmailAndPassword(auth, email.trim(), pw);
      await updateProfile(u.user, { displayName: name.trim() });
      // 교회 정보 · 동의 기록(2026-12-21). 앱과 같은 자리(merge — 알림 토큰 등 다른 칸은 그대로). 실패해도 가입은 그대로 진행
      await setDoc(doc(db, "worship_users", u.user.uid), {
        ...c.value(), churchInfoAt: serverTimestamp(), termsAgreedAt: serverTimestamp(), ageOver14: true, signupMethod: "email",
      }, { merge: true }).catch((e) => console.error("[가입] 교회 정보 저장 실패:", e));
      await u.user.reload();
      navigate("/app", { replace: true });
    } catch (e) { setErr(authMsg(errCode(e))); } finally { setBusy(false); }
  };
  return (
    <AuthShell backTo={introPath()}>
      <h2 className="text-[26px] font-extrabold tracking-[-0.03em] sm:text-[30px]" style={{ color: W.ink }}>이메일로 가입해요</h2>
      <p className="mt-2 text-[15px]" style={{ color: W.sub }}>가입하면 주보 · 콘티온을 한 계정으로 써요</p>
      <form className="mt-8 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="이름" placeholder="예: 홍길동" value={name} onChange={(e) => setName(e.target.value)} />
          <Field label="이메일" type="email" autoComplete="email" placeholder="이메일 주소" value={email} onChange={(e) => setEmail(e.target.value)} />
          <PwField label="비밀번호" autoComplete="new-password" placeholder="6자 이상" value={pw} onChange={(e) => setPw(e.target.value)} />
          <PwField label="비밀번호 확인" autoComplete="new-password" placeholder="한 번 더 입력" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </div>
        <ChurchFields f={c} />
        <Agreements agree={agree} setAgree={setAgree} />
        {err && <p className="text-[13px] font-semibold text-[#F04452]">{err}</p>}
        <PrimaryBtn type="submit" disabled={busy || !all} className="!h-14 !text-[16px]">{busy ? "가입하는 중…" : "가입하기"}</PrimaryBtn>
      </form>
      {/* 카카오 · 구글로도 가입(2026-12-21) — 처음이면 교회 정보 · 동의 화면으로 이어짐 */}
      <SocialButtons onError={setErr} />
      <p className="mt-6 text-center text-[14px]" style={{ color: W.muted }}>이미 계정이 있나요? <Link to="/app/login" className="font-bold" style={{ color: W.ink }}>로그인</Link></p>
    </AuthShell>
  );
}

// ── 로그인한 뒤 화면들 ───────────────────────────────
function Inside() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="join/:code" element={<Join />} />
      <Route path="invite" element={<InvitePage />} />
      <Route path="notice" element={<NoticePage />} />
      <Route path="notify" element={<InboxPage />} />
      <Route path="notify/settings" element={<NotifySettingsPage />} />
      <Route path="me/info" element={<MyInfoPage />} />
      <Route path="account/delete" element={<AccountDeletePage />} />
      <Route path="settings/flip" element={<FlipSettingPage />} />
      <Route path="manual" element={<ManualPage />} />
      <Route path="manual/:i" element={<ManualFlowPage />} />
      <Route path="library" element={<Library />} />
      <Route path="sheet/:id" element={<SheetOnly />} />
      <Route path="schedule" element={<SchedulePage />} />
      <Route path="schedule/rule" element={<ScheduleRule />} />
      <Route path="me" element={<MePage />} />
      <Route path="members" element={<MembersPage />} />
      <Route path="team/new" element={<TeamCreate />} />
      <Route path="viewer" element={<Viewer />} />
      <Route path="worship" element={<WorshipMode />} />
      <Route path="chord" element={<ChordFlow />} />
      <Route path="setlist/new" element={<SetlistEdit />} />
      <Route path="setlist/:id" element={<SetlistDetail />} />
      <Route path="setlist/:id/full" element={<SetlistFull />} />
      <Route path="setlist/:id/edit" element={<SetlistEdit />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
