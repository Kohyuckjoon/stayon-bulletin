// 콘티온 웹 계정 화면(2026-12-21) — 앱과 같은 화면 · 같은 데이터 · 같은 서버 기능(앱 쪽 함수를 그대로 부름)
//  - 내 정보 자세히(/app/me/info): 닉네임 · 로그인한 계정 · 로그인 연결(카카오 · Google · 이메일) — 앱 account.dart MyInfoScreen
//      연결: 카카오 worshipKakaoLink / Google linkWithPopup / 이메일 linkWithCredential
//      끊기: 카카오 worshipKakaoUnlink / 그 밖 unlink
//      이미 다른 콘티온 계정이면 합치기: worshipMergeAccounts(preview → keep) — 앱 account_link.dart 와 같은 순서 · 같은 문구
//  - 회원 탈퇴(/app/account/delete): 앱 Cloud.deleteAccount 와 같은 순서(팀 정리 확인 → 팀에서 나옴 → 콘티 · 악보 · 필기 → 사진 → 내 정보 → (고르면) 로그인 계정)
//      ※ 웹만 다른 점: 스테이온 주보에서도 쓰는 계정이면 "로그인 계정까지 삭제"를 막음(주보 회원 · 결제 정보 보호)
//  - 함께 넘기기 설정(/app/settings/flip): worship_users.flipStyle(0 · 1 · 2) — 앱 FlipSettingScreen
//  - 사용법(/app/manual, /app/manual/:i): 앱 manual.dart 와 같은 6가지 흐름 · 같은 그림(앱 화면 기준) · 다 보면 worship_users.manualSeen
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { GuideBody } from "../WorshipGuide"; // (2026-12-22) 웹 사용법
import { initializeApp, getApps } from "firebase/app";
import {
  getAuth, signInWithCredential, signInWithEmailAndPassword, signOut, linkWithPopup, linkWithCredential, unlink,
  GoogleAuthProvider, EmailAuthProvider, signInWithCustomToken, sendPasswordResetEmail, deleteUser, type AuthCredential, type User,
} from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { ref, listAll, deleteObject, type StorageReference } from "firebase/storage";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import { auth, db, storage } from "../../../../firebase";
import { Page } from "./Screens";
import { useSpace } from "./Space";
import { useWr } from "./authCtx";
import { setInMyTeams } from "./data"; // (2026-12-26) 닉네임 · 실명을 모든 팀에
import { Field, PrimaryBtn, Spinner, W } from "./ui";
import { kakaoTokenFromCode, startKakao } from "./social";

const fns = () => getFunctions(auth.app, "asia-northeast3");
const call = <T,>(name: string, data: unknown) => httpsCallable(fns(), name, { timeout: 120000 })(data).then((r) => r.data as T);
const code = (e: unknown) => String((e as { code?: string })?.code || "");

type Method = "kakao" | "google.com" | "apple.com" | "password";
export const METHOD_NAME: Record<string, string> = { kakao: "카카오", "google.com": "Google", "apple.com": "Apple", password: "이메일" };
const ROW_NAME: Record<string, string> = { kakao: "카카오", "google.com": "Google", "apple.com": "Apple", password: "이메일 · 비밀번호" };
const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };

/** 지금 어느 방법으로 들어왔는지(앱 signedInVia: 로그인 표의 provider → signInProvider) */
export function useVia(u: User | null) {
  const [via, setVia] = useState("");
  useEffect(() => {
    if (!u) return;
    void u.getIdTokenResult().then((r) => {
      const c = r.claims as { provider?: string; firebase?: { sign_in_provider?: string } };
      setVia(c.provider === "kakao" ? "kakao" : c.firebase?.sign_in_provider || "");
    }).catch(() => {});
  }, [u]);
  return via;
}
/** 내 계정에 연결된 로그인 방법(앱 linkedMethods) */
const linkedMethods = (u: User, kakaoId?: unknown) => {
  const s = new Set<string>(u.providerData.map((p) => p.providerId));
  if (u.uid.startsWith("kakao:") || kakaoId) s.add("kakao");
  return s;
};

// 합치기 확인용 두 번째 로그인 자리(앱 'merge-check') — 지금 로그인은 그대로 두고 다른 계정의 로그인 표만 받음
const mergeAuth = () => getAuth(getApps().find((a) => a.name === "merge-check") || initializeApp(auth.app.options, "merge-check"));
async function otherIdToken(cred: AuthCredential) {
  const a = mergeAuth();
  const r = await signInWithCredential(a, cred);
  const t = await r.user.getIdToken();
  await signOut(a).catch(() => {});
  return t;
}

// ── 작은 확인 창 ──
function Dialog({ title, body, children, onClose }: { title: string; body?: ReactNode; children: ReactNode; onClose?: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-[440px] rounded-3xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="whitespace-pre-line text-[19px] font-extrabold leading-snug tracking-[-0.02em]">{title}</h3>
        {body && <div className="mt-2 whitespace-pre-line text-[14.5px] leading-relaxed" style={{ color: W.sub }}>{body}</div>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
function Btns({ cancel = "취소", ok, onCancel, onOk, danger, busy }: { cancel?: string; ok: string; onCancel?: () => void; onOk: () => void; danger?: boolean; busy?: boolean }) {
  return (
    <div className="flex gap-2">
      {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="h-12 flex-1 rounded-xl text-[15px] font-bold" style={{ background: W.bg, color: W.sub }}>{cancel}</button>}
      <button type="button" disabled={busy} onClick={onOk} className="h-12 flex-1 rounded-xl text-[15px] font-bold text-white disabled:opacity-60" style={{ background: danger ? "#F04452" : W.ink }}>{ok}</button>
    </div>
  );
}
type Ask = { title: string; body?: ReactNode; ok: string; danger?: boolean; cancel?: boolean; resolve: (v: boolean) => void };
export function useAsk() { // (2026-12-26) 콘티 지우기 확인 창에도 같이 씀
  const [ask, setAsk] = useState<Ask | null>(null);
  const confirm = (a: Omit<Ask, "resolve">) => new Promise<boolean>((resolve) => setAsk({ ...a, resolve }));
  const ui = ask && (
    <Dialog title={ask.title} body={ask.body} onClose={() => { ask.resolve(false); setAsk(null); }}>
      <Btns ok={ask.ok} danger={ask.danger} onCancel={ask.cancel === false ? undefined : () => { ask.resolve(false); setAsk(null); }} onOk={() => { ask.resolve(true); setAsk(null); }} />
    </Dialog>
  );
  return { confirm, ui };
}
const shortMail = (e: string) => (e.length > 30 ? `${e.slice(0, 14)}…${e.slice(-14)}` : e);

// ── 계정 합치기(앱 account_link.dart MergeChoose) ──
type Proof = { kakaoToken?: string; otherIdToken?: string };
type Sum = { uid: string; nickname?: string; email?: string; methods?: string[]; teams?: string[]; sheets?: number; setlists?: number; points?: number };
function MergeDialog({ proof, via, onClose, onDone }: { proof: Proof; via: "kakao" | "google.com" | null; onClose: () => void; onDone: (names: string) => void }) {
  const [sum, setSum] = useState<{ me: Sum; other: Sum } | null>(null);
  const [err, setErr] = useState("");
  const [keep, setKeep] = useState<"me" | "other">("me");
  const [step, setStep] = useState<"choose" | "confirm">("choose");
  const [busy, setBusy] = useState(false);
  const weight = (x: Sum) => (x.teams?.length || 0) * 100 + (x.sheets || 0) + (x.setlists || 0);
  useEffect(() => {
    call<{ me: Sum; other: Sum }>("worshipMergeAccounts", { ...proof, preview: true })
      .then((r) => { setSum(r); setKeep(weight(r.other) > weight(r.me) ? "other" : "me"); })
      .catch((e) => { console.error("[합치기] 미리보기", e); setErr("합칠 계정을 불러오지 못했어요. 잠시 후 다시 해주세요"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const viaName = via ? METHOD_NAME[via] : "이메일";
  const merge = async () => {
    setBusy(true);
    try {
      const r = await call<{ ok: boolean; token?: string | null }>("worshipMergeAccounts", { ...proof, keep, via });
      if (r.token) await signInWithCustomToken(auth, r.token);
      const names = [...new Set([...(sum?.me.methods || []), ...(sum?.other.methods || [])])].map((m) => METHOD_NAME[m] || m).join(" · ");
      onDone(names);
    } catch (e) { console.error("[합치기]", e); setErr("합치지 못했어요. 잠시 후 다시 해주세요"); setBusy(false); }
  };
  if (err) return <Dialog title="계정 합치기" body={err} onClose={onClose}><Btns ok="확인" onOk={onClose} /></Dialog>;
  if (!sum) return <Dialog title="계정을 불러오는 중…" onClose={onClose}><Spinner /></Dialog>;
  const Card = ({ k, label, x }: { k: "me" | "other"; label: string; x: Sum }) => (
    <button type="button" onClick={() => setKeep(k)} className="w-full rounded-2xl border-2 p-4 text-left transition" style={{ borderColor: keep === k ? W.ink : W.line }}>
      <span className="flex items-center justify-between"><b className="text-[15px]">{label}</b>{keep === k && <span className="rounded-full px-2 py-0.5 text-[12px] font-bold text-white" style={{ background: W.ink }}>남길 계정</span>}</span>
      <span className="mt-2 grid grid-cols-[64px_1fr] gap-y-1 text-[13px]" style={{ color: W.sub }}>
        <span>닉네임</span><span className="font-semibold" style={{ color: W.ink }}>{x.nickname || "—"}</span>
        <span>로그인</span><span>{(x.methods || []).map((m) => METHOD_NAME[m] || m).join(" · ") || "—"}{x.email ? ` · ${shortMail(x.email)}` : ""}</span>
        <span>팀</span><span>{(x.teams || []).join(", ") || "없음"}</span>
        <span>악보 · 콘티</span><span>악보 {x.sheets || 0}곡 · 콘티 {x.setlists || 0}개</span>
        <span>포인트</span><span>{x.points || 0}P</span>
      </span>
    </button>
  );
  const keepLabel = keep === "me" ? "지금 계정" : `${viaName}로 만든 계정`;
  return step === "choose" ? (
    <Dialog title={`이 ${viaName} 계정으로 만든\n콘티온 계정이 따로 있어요`} body="두 계정을 하나로 합치시겠습니까? 남길 계정을 골라 주세요. 다른 계정의 팀 · 악보 · 콘티 · 포인트가 남길 계정으로 옮겨져요.">
      <div className="space-y-2.5"><Card k="me" label="지금 계정" x={sum.me} /><Card k="other" label={`${viaName}로 만든 계정`} x={sum.other} /></div>
      <div className="mt-4"><Btns ok="다음" onCancel={onClose} onOk={() => setStep("confirm")} /></div>
    </Dialog>
  ) : (
    <Dialog title="정말 합칠까요?" body={`${keepLabel}에 다른 계정의 팀 · 악보 · 콘티 · 포인트를 옮겨요. 합치면 되돌리기 어려워요.`}>
      <Btns cancel="다시 고르기" ok={busy ? "합치는 중…" : "합치기"} busy={busy} onCancel={() => setStep("choose")} onOk={() => void merge()} />
    </Dialog>
  );
}

// ── 카카오에서 돌아왔을 때(연결하기) — WorshipApp 이 /app/login?code=… 에서 보여 줌 ──
export function KakaoLinkReturn() {
  const navigate = useNavigate();
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const c = q.get("code"); const st = q.get("state");
    window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      if (!c) { navigate("/app/me/info", { replace: true, state: { msg: "카카오 연결을 취소했어요" } }); return; }
      let token = "";
      try {
        token = (await kakaoTokenFromCode(c, st)).accessToken;
        await call("worshipKakaoLink", { accessToken: token });
        navigate("/app/me/info", { replace: true, state: { linked: "kakao" } });
      } catch (e) {
        const k = code(e); const d = (e as { details?: { hasData?: boolean; emptyKakao?: boolean } })?.details;
        if (token && (k === "functions/already-exists" || d?.emptyKakao || d?.hasData)) navigate("/app/me/info", { replace: true, state: { merge: { kakaoToken: token }, via: "kakao" } });
        else if (k === "functions/not-found") navigate("/app/me/info", { replace: true, state: { msg: "카카오 연결은 준비 중이에요. 잠시 후 다시 해주세요" } });
        else { console.error("[카카오 연결]", e); navigate("/app/me/info", { replace: true, state: { msg: "카카오을(를) 연결하지 못했어요. 잠시 후 다시 해주세요".replace("카카오을(를)", "카카오를") } }); }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Spinner />;
}

// ── 내 정보 자세히(앱 MyInfoScreen) ──
export function MyInfoPage() {
  const s = useSpace();
  const { reloadMe } = useWr();
  const navigate = useNavigate();
  const loc = useLocation();
  const u = s.user;
  const via = useVia(u);
  const { confirm, ui } = useAsk();
  const [, force] = useState(0);
  const me = s.me as (typeof s.me & { kakaoId?: unknown; kakaoEmail?: string; kakaoNickname?: string }) | null;
  const methods = linkedMethods(u, me?.kakaoId);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [nick, setNick] = useState<string | null>(null);
  const [real, setReal] = useState<string | null>(null); // (2026-12-26) 실명 쓰기 창
  const [emailLink, setEmailLink] = useState(false);
  const [merge, setMerge] = useState<{ proof: Proof; via: "kakao" | "google.com" | null } | null>(null);
  const [busy, setBusy] = useState("");

  // 카카오 연결 화면에서 돌아온 결과
  useEffect(() => {
    const st = loc.state as { linked?: string; msg?: string; merge?: Proof; via?: "kakao" } | null;
    if (!st) return;
    if (st.linked) { void reloadMe().then(() => afterLinked(st.linked!)); }
    if (st.msg) setMsg({ t: st.msg });
    if (st.merge) void askMerge(st.merge, st.via || "kakao");
    navigate(loc.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const afterLinked = async (m: string) => {
    await u.reload().catch(() => {}); await reloadMe(); force((n) => n + 1);
    setMsg({ t: `✓ ${METHOD_NAME[m]} 연결됐어요. 다음부터 ${METHOD_NAME[m]}로도 들어올 수 있어요`, ok: true });
    await confirm({ title: "연동됐어요", body: `다음부터는 ${METHOD_NAME[m]} 로그인으로 이용하실 수 있습니다.`, ok: "확인", cancel: false });
  };
  const askMerge = async (proof: Proof, v: "kakao" | "google.com" | null) => {
    const ok = await confirm({ title: "기존에 스테이온 아이디로 가입하신 게 있으시네요!", body: "통합하시겠어요?\n다음 화면에서 남길 계정을 고르면 하나로 합쳐져요.", ok: "통합하기" });
    if (ok) setMerge({ proof, via: v });
  };
  const linkErr = (m: string, e: unknown) => {
    const k = code(e); const who = METHOD_NAME[m];
    if (k.includes("provider-already-linked")) return `이미 ${who}${josa(who, "이", "가")} 연결돼 있어요`;
    if (k.includes("requires-recent-login")) return "보안을 위해 로그아웃 후 다시 로그인하고 연결해 주세요";
    return `${who}${josa(who, "을", "를")} 연결하지 못했어요. 잠시 후 다시 해주세요`;
  };

  const connect = async (m: Method) => {
    setMsg(null);
    const ok = await confirm({ title: "해당 계정과 연동하여 사용하시겠습니까?", body: `${({ kakao: "카카오", "google.com": "구글", "apple.com": "애플", password: "이메일" } as Record<string, string>)[m]} 계정을 지금 콘티온 계정에 연결해요.`, ok: "연동하기" });
    if (!ok) return;
    if (m === "kakao") { try { await startKakao("/app/me/info", "link"); } catch (e) { setMsg({ t: linkErr(m, e) }); } return; }
    if (m === "password") { setEmailLink(true); return; }
    if (m === "google.com") {
      setBusy(m);
      try {
        await linkWithPopup(u, new GoogleAuthProvider());
        await afterLinked(m);
      } catch (e) {
        const k = code(e);
        if (k === "auth/popup-closed-by-user" || k === "auth/cancelled-popup-request") { /* 닫음 */ }
        else if (k === "auth/credential-already-in-use" || k === "auth/email-already-in-use" || k === "auth/account-exists-with-different-credential") {
          const cred = GoogleAuthProvider.credentialFromError(e as never);
          try {
            if (!cred) throw e;
            const t = await otherIdToken(cred);
            await askMerge({ otherIdToken: t }, "google.com");
          } catch (e2) {
            if (code(e2) === "auth/account-exists-with-different-credential") setMsg({ t: "그 Google 이메일로 가입한 스테이온 계정은 이메일 · 비밀번호 계정이에요. 그 계정으로 로그인한 뒤 카카오 [연결하기]를 눌러 주세요" });
            else setMsg({ t: "기존에 스테이온 아이디로 가입하신 게 있으시네요! [연결하기]를 한 번 더 누르면 통합할 수 있어요" });
          }
        } else { console.error("[Google 연결]", e); setMsg({ t: linkErr(m, e) }); }
      } finally { setBusy(""); }
    }
  };
  const disconnect = async (m: Method) => {
    setMsg(null);
    if (methods.size <= 1) { setMsg({ t: "로그인 방법이 하나뿐이라 끊을 수 없어요" }); return; }
    if (m === "kakao" && u.uid.startsWith("kakao:")) { setMsg({ t: "카카오로 만든 계정이라 카카오 연결은 끊을 수 없어요" }); return; }
    const name = METHOD_NAME[m];
    const ok = await confirm({ title: `${name} 연결을 끊을까요?`, body: `끊으면 ${name}(으)로는 이 계정에 들어올 수 없어요. 다른 방법으로는 계속 들어와요.`, ok: "끊기", danger: true });
    if (!ok) return;
    setBusy(m);
    try {
      if (m === "kakao") await call("worshipKakaoUnlink", {});
      else await unlink(u, m);
      await u.reload().catch(() => {}); await reloadMe(); force((n) => n + 1);
      setMsg({ t: `${name} 연결을 끊었어요`, ok: true });
    } catch (e) { console.error("[연결 끊기]", e); setMsg({ t: "연결을 끊지 못했어요. 잠시 후 다시 해주세요" }); } finally { setBusy(""); }
  };
  const resetPw = async () => {
    const em = u.email || "";
    const ok = await confirm({ title: "비밀번호를 다시 정할까요?", body: `${em} 로 비밀번호 재설정 메일을 보내드려요.\n메일 속 링크에서 새 비밀번호를 정하면 돼요.`, ok: "메일 보내기" });
    if (!ok) return;
    try { await sendPasswordResetEmail(auth, em); setMsg({ t: "메일을 보냈어요. 메일함을 확인해주세요", ok: true }); }
    catch { setMsg({ t: "메일을 보내지 못했어요. 잠시 후 다시 해주세요" }); }
  };

  const nickname = me?.nickname || u.displayName || "";
  const kakaoLabel = me?.kakaoEmail || (me?.kakaoNickname ? `${me.kakaoNickname} (카카오)` : "카카오로 연결됨");
  const methodList = [...methods].filter((m) => METHOD_NAME[m]).map((m) => METHOD_NAME[m]);
  const Row = ({ label, value, onClick }: { label: string; value?: ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick} disabled={!onClick} className="flex w-full items-center justify-between gap-3 border-b py-4 text-left text-[16px] last:border-0 disabled:cursor-default" style={{ borderColor: W.line }}>
      <span>{label}</span><span className="flex min-w-0 items-center gap-1 truncate text-[14px]" style={{ color: W.muted }}>{value}{onClick && <ChevronRight className="h-4 w-4 shrink-0" />}</span>
    </button>
  );
  return (
    <Page>
      <button type="button" onClick={() => navigate("/app/me")} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />내 정보</button>
      <h1 className="mt-3 text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">내 정보</h1>
      {msg && <p className={`mt-4 rounded-2xl px-4 py-3 text-[14px] font-semibold ${msg.ok ? "text-[#1E9E57]" : "text-[#F04452]"}`} style={{ background: "#fff" }}>{msg.t}</p>}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <div className="space-y-4 self-start">
          <div className="rounded-3xl bg-white px-6 py-3">
            <p className="pt-2 text-[14px] font-bold" style={{ color: W.muted }}>콘티온 프로필</p>
            <Row label="닉네임" value={nickname || "—"} onClick={() => setNick(nickname)} />
            {/* (2026-12-26) 앱 account.dart '실명 (선택)': 쓰면 팀원 화면에 실명이 먼저 보임, 비우면 닉네임 */}
            <Row label="실명 (선택)" value={me?.realName || "—"} onClick={() => setReal(me?.realName || "")} />
          </div>
          <p className="px-1 text-[13px]" style={{ color: W.muted }}>닉네임은 콘티온 안에서만 보여요. 실명을 쓰면 팀원들에게 실명이 먼저 보여요</p>
          <div className="rounded-3xl bg-white px-6 py-3">
            <p className="pt-2 text-[14px] font-bold" style={{ color: W.muted }}>로그인한 계정</p>
            <Row label="지금 로그인" value={METHOD_NAME[via] || (via ? via : "…")} />
            {via === "kakao" && methods.has("kakao") && <Row label="카카오 계정" value={kakaoLabel} />}
            {(u.email || !methods.has("kakao")) && <Row label="이메일" value={u.email ? shortMail(u.email) : "없음"} />}
            {via !== "kakao" && methods.has("kakao") && <Row label="카카오 계정" value={kakaoLabel} />}
            <Row label={methodList.length > 1 ? "연결된 로그인" : "로그인 방법"} value={methodList.join(" · ") || "—"} />
            {methods.has("password") && <Row label="비밀번호 재설정" onClick={() => void resetPw()} />}
          </div>
          <p className="px-1 text-[13px]" style={{ color: W.muted }}>
            {methodList.length > 1 ? `${methodList.join(" · ")} 중 어느 걸로 들어와도 이 계정으로 들어와요` : "로그인 계정은 스테이온(STAYON) 주보와 같이 쓰는 계정이라 여기서 바꿀 수 없어요"}
          </p>
        </div>
        <div className="space-y-4 self-start">
          <div className="rounded-3xl bg-white px-6 py-3">
            <p className="pt-2 text-[14px] font-bold" style={{ color: W.muted }}>로그인 연결</p>
            {(["kakao", "google.com", "password"] as Method[]).map((m) => {
              const on = methods.has(m);
              return (
                <div key={m} className="flex items-center justify-between gap-3 border-b py-4 last:border-0" style={{ borderColor: W.line }}>
                  <span className="flex items-center gap-2 text-[16px]">{ROW_NAME[m]}
                    {via === m && <span className="rounded-full px-2 py-0.5 text-[11.5px] font-bold" style={{ background: "#E8F3FF", color: "#3182F6" }}>지금 로그인</span>}</span>
                  {on
                    ? <button type="button" disabled={!!busy} onClick={() => void disconnect(m)} className="flex items-center gap-1 text-[14px] font-bold text-[#1E9E57]"><Check className="h-4 w-4" />연결됨</button>
                    : <button type="button" disabled={!!busy} onClick={() => void connect(m)} className="rounded-full px-3.5 py-1.5 text-[13.5px] font-bold disabled:opacity-50" style={{ background: W.bg, color: W.ink }}>{busy === m ? "연결하는 중…" : "연결하기"}</button>}
                </div>
              );
            })}
          </div>
          <p className="px-1 text-[13px] leading-relaxed" style={{ color: W.muted }}>한 사람이 카카오 · Google · 이메일 중 어느 걸로 들어와도 같은 콘티온 계정으로 들어와요. ✓ 연결됨을 누르면 연결을 끊을 수 있어요</p>
        </div>
      </div>
      {real !== null && <NickDialog real value={real} onClose={() => setReal(null)} onSaved={async (v) => { setReal(null); await reloadMe(); setMsg({ t: v ? "실명을 저장했어요" : "실명을 지웠어요 · 닉네임으로 보여요", ok: true }); }} />}
      {nick !== null && <NickDialog value={nick} onClose={() => setNick(null)} onSaved={async () => { setNick(null); await reloadMe(); setMsg({ t: "닉네임을 바꿨어요", ok: true }); }} />}
      {emailLink && <EmailLinkDialog user={u} onClose={() => setEmailLink(false)}
        onLinked={async () => { setEmailLink(false); await afterLinked("password"); }}
        onMerge={async (t) => { setEmailLink(false); await askMerge({ otherIdToken: t }, null); }} />}
      {merge && <MergeDialog proof={merge.proof} via={merge.via} onClose={() => setMerge(null)} onDone={async (names) => {
        setMerge(null); await reloadMe();
        await confirm({ title: "하나로 합쳤어요", body: `다음부터는 ${names} 어느 쪽으로 들어와도 같은 계정이에요.`, ok: "확인", cancel: false });
        window.location.assign("/app");
      }} />}
      {ui}
    </Page>
  );
}

function NickDialog({ value, onClose, onSaved, real }: { value: string; onClose: () => void; onSaved: (v: string) => void; real?: boolean }) {
  const s = useSpace();
  const [v, setV] = useState(value);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const n = v.trim();
    if (!real && !n) return setErr("닉네임을 한 글자 이상 써주세요");
    if (n.length > 12) return setErr(real ? "실명은 12글자까지 쓸 수 있어요" : "닉네임은 12글자까지 쓸 수 있어요");
    setBusy(true);
    try {
      // 앱 Cloud.saveNickname · saveRealName: 내 정보 + (2026-12-26) 내가 든 모든 팀의 팀원 이름(예전엔 지금 팀 하나만)
      await setDoc(doc(db, "worship_users", s.user.uid), { [real ? "realName" : "nickname"]: n, updatedAt: serverTimestamp() }, { merge: true });
      await setInMyTeams(s.user.uid, s.me, real ? { realName: n } : { name: n }, s.teamId);
      onSaved(n);
    } catch (e) { console.error("[닉네임]", e); setErr("저장하지 못했어요. 잠시 후 다시 해주세요"); setBusy(false); }
  };
  return (
    <Dialog title={real ? "실명 쓰기" : "닉네임 바꾸기"} onClose={onClose}>
      <Field label="" placeholder={real ? "비워 두면 닉네임으로 보여요" : "콘티온에서 쓸 이름"} value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      {err && <p className="mt-2 text-[13px] font-semibold text-[#F04452]">{err}</p>}
      <div className="mt-4"><Btns ok={busy ? "바꾸는 중…" : "바꾸기"} busy={busy} onCancel={onClose} onOk={() => void save()} /></div>
    </Dialog>
  );
}

function EmailLinkDialog({ user, onClose, onLinked, onMerge }: { user: User; onClose: () => void; onLinked: () => void; onMerge: (otherIdToken: string) => void }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setErr("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErr("이메일 주소를 다시 확인해 주세요");
    if (pw.length < 6) return setErr("비밀번호는 6자 이상으로 써주세요");
    setBusy(true);
    try {
      await linkWithCredential(user, EmailAuthProvider.credential(email.trim(), pw));
      onLinked();
    } catch (e) {
      const k = code(e);
      if (k === "auth/email-already-in-use" || k === "auth/credential-already-in-use") {
        try {
          const a = mergeAuth();
          const r = await signInWithEmailAndPassword(a, email.trim(), pw);
          const t = await r.user.getIdToken(); await signOut(a).catch(() => {});
          onMerge(t);
        } catch (e2) {
          const k2 = code(e2);
          setErr(k2 === "auth/too-many-requests" ? "여러 번 틀려서 잠시 막혔어요. 조금 뒤에 다시 해주세요" : "비밀번호가 맞지 않아요. 아래 [비밀번호를 잊으셨나요?]로 새로 정할 수 있어요");
          setBusy(false);
        }
      } else if (k === "auth/too-many-requests") { setErr("여러 번 틀려서 잠시 막혔어요. 조금 뒤에 다시 해주세요"); setBusy(false); }
      else if (k === "auth/requires-recent-login") { setErr("보안을 위해 로그아웃 후 다시 로그인하고 연결해 주세요"); setBusy(false); }
      else { console.error("[이메일 연결]", e); setErr("이메일을(를) 연결하지 못했어요. 잠시 후 다시 해주세요".replace("이메일을(를)", "이메일을")); setBusy(false); }
    }
  };
  const forgot = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErr("비밀번호를 찾을 이메일 주소를 먼저 넣어 주세요");
    try { await sendPasswordResetEmail(auth, email.trim()); setErr("비밀번호를 바꾸는 메일을 보냈어요. 메일함을 확인해 주세요"); } catch { setErr("메일을 보내지 못했어요. 잠시 후 다시 해주세요"); }
  };
  return (
    <Dialog title="이메일 · 비밀번호 연결" body="연결하면 이메일과 비밀번호로도 이 계정에 들어올 수 있어요." onClose={() => { if (!busy) onClose(); }}>
      <div className="space-y-3">
        <Field label="이메일" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="비밀번호 (6자 이상)" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      </div>
      <button type="button" onClick={() => void forgot()} className="mt-2 text-[13px] font-semibold underline" style={{ color: W.muted }}>비밀번호를 잊으셨나요?</button>
      {err && <p className="mt-2 text-[13px] font-semibold text-[#F04452]">{err}</p>}
      <div className="mt-4"><Btns ok={busy ? "연결하는 중…" : "연결하기"} busy={busy} onCancel={onClose} onOk={() => void go()} /></div>
    </Dialog>
  );
}

// ── 회원 탈퇴(앱 account.dart AccountDeleteScreen + Cloud.deleteAccount) ──
async function deleteCollection(path: [string, ...string[]]) {
  for (;;) {
    const q = await getDocs(query(collection(db, ...path), limit(300)));
    if (q.empty) return;
    const b = writeBatch(db); q.docs.forEach((d) => b.delete(d.ref)); await b.commit();
  }
}
async function deleteFolder(r: StorageReference): Promise<void> {
  const l = await listAll(r);
  await Promise.all(l.items.map((i) => deleteObject(i).catch(() => {})));
  for (const p of l.prefixes) await deleteFolder(p);
}
export function AccountDeletePage() {
  const s = useSpace();
  const navigate = useNavigate();
  const { confirm, ui } = useAsk();
  const [scope, setScope] = useState(0);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [bulletin, setBulletin] = useState<boolean | null>(null); // 스테이온 주보에서도 쓰는 계정인지(웹만)
  const uid = s.user.uid;
  useEffect(() => {
    getDoc(doc(db, "users", uid)).then((d) => setBulletin(d.exists())).catch(() => setBulletin(true)); // 모르면 막는 쪽
  }, [uid]);
  const myTeamIds = useMemo(() => [...new Set([...(s.me?.teamId ? [s.me.teamId] : []), ...(s.me?.teamIds || [])])], [s.me]);
  const leaderTeam = s.team && s.team.leaderUid === uid ? s.team : null;
  const name = s.myName;
  const go = async () => {
    setErr("");
    if (leaderTeam && s.members.some((m) => m.uid !== uid)) { setErr("인도자 권한을 먼저 다른 팀원에게 넘겨주세요"); return; }
    const ok = await confirm({ title: "정말 탈퇴할까요?", body: "되돌릴 수 없어요", ok: "탈퇴하기", danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      // 내가 만든 팀이 있으면 먼저 정리(앱과 같음)
      for (const t of myTeamIds) {
        const d = (await getDoc(doc(db, "worship_teams", t)).catch(() => null))?.data();
        if (!d || d.leaderUid !== uid) continue;
        const ms = await getDocs(collection(db, "worship_teams", t, "members"));
        const tn = String(d.name || "팀");
        setErr(ms.docs.some((m) => m.id !== uid) ? `'${tn}' 팀을 먼저 다른 인도자에게 넘겨주세요 (팀원 · 권한 관리 › 팀 넘기기)` : `'${tn}' 팀을 먼저 삭제해 주세요 (팀원 · 권한 관리 › 팀 삭제)`);
        setBusy(false); return;
      }
      for (const t of myTeamIds) await deleteDoc(doc(db, "worship_teams", t, "members", uid)).catch((e) => console.warn("[탈퇴] 팀 나가기 실패", e));
      for (const c of ["setlists", "sheets", "strokes"]) await deleteCollection(["worship_users", uid, c]);
      await deleteFolder(ref(storage, `worship_users/${uid}`)).catch((e) => console.warn("[탈퇴] 사진 지우기 실패", e));
      await deleteDoc(doc(db, "worship_users", uid));
      if (scope === 1 && bulletin === false) await deleteUser(s.user);
      await signOut(auth);
      window.alert("탈퇴했어요. 그동안 고마웠어요");
      window.location.assign("/app/login");
    } catch (e) {
      const k = code(e);
      setErr(k === "auth/requires-recent-login" ? "보안을 위해 로그아웃 후 다시 로그인하고 탈퇴해주세요" : `탈퇴하지 못했어요 (${k || "오류"})`);
      setBusy(false);
    }
  };
  if (!s.ready || bulletin === null) return <Spinner />;
  const Radio = ({ v, title, sub, disabled }: { v: number; title: string; sub: string; disabled?: boolean }) => (
    <label className={`flex items-start gap-3 rounded-2xl border-2 p-4 ${disabled ? "opacity-50" : "cursor-pointer"}`} style={{ borderColor: scope === v ? W.ink : W.line }}>
      <input type="radio" checked={scope === v} disabled={disabled} onChange={() => setScope(v)} className="mt-1 h-4 w-4 accent-[#191F28]" />
      <span><b className="block text-[15.5px]">{title}</b><span className="text-[13.5px]" style={{ color: W.sub }}>{sub}</span></span>
    </label>
  );
  return (
    <Page>
      <button type="button" onClick={() => navigate(-1)} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
      <h1 className="mt-3 text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">회원 탈퇴</h1>
      <div className="mt-5 max-w-xl space-y-4">
        <p className="whitespace-pre-line text-[22px] font-extrabold leading-snug">{`${name}님,\n정말 탈퇴할까요?`}</p>
        <div className="rounded-3xl bg-white p-5 text-[14.5px] leading-relaxed">
          <p className="font-bold">탈퇴하면 아래 내용이 모두 지워지고 되돌릴 수 없어요</p>
          <p className="mt-2" style={{ color: W.sub }}>· 내 보관함에 올린 악보와 필기<br />· 개인 메모, 알림 설정<br />· 팀에서 내 이름과 파트 정보</p>
        </div>
        {leaderTeam && (
          <button type="button" onClick={() => navigate("/app/members")} className="flex w-full items-center justify-between rounded-3xl p-5 text-left" style={{ background: "#FFF4E6" }}>
            <span><b className="block text-[15px] text-[#E8590C]">인도자로 있는 팀이 있어요</b><span className="text-[13.5px]" style={{ color: W.sub }}>{leaderTeam.name} 인도자 권한을 먼저 넘겨주세요</span></span>
            <span className="text-[14px] font-bold text-[#E8590C]">넘기기 ›</span>
          </button>
        )}
        <p className="pt-2 text-[15px] font-bold">어디서 탈퇴할까요?</p>
        <Radio v={0} title="콘티온 기록만 지울래요" sub="로그인 계정은 남아서 다시 가입 없이 들어올 수 있어요" />
        <Radio v={1} title="로그인 계정까지 삭제" sub={bulletin ? "스테이온 주보에서도 쓰는 계정이라 여기서는 콘티온 기록만 지울 수 있어요" : "콘티온 기록과 로그인 계정을 모두 지워요"} disabled={bulletin} />
        <label className="flex cursor-pointer items-center gap-2 pt-1 text-[15px]">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="h-5 w-5 accent-[#F04452]" /> 위 내용을 모두 확인했어요
        </label>
        {err && <p className="text-[13.5px] font-semibold text-[#F04452]">{err}</p>}
        <button type="button" disabled={!checked || busy} onClick={() => void go()} className="h-14 w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-40" style={{ background: "#F04452" }}>{busy ? "탈퇴하는 중…" : "탈퇴하기"}</button>
      </div>
      {ui}
    </Page>
  );
}

// ── 함께 넘기기 설정(앱 FlipSettingScreen) — worship_users.flipStyle ──
export const FLIP_LABELS = ["손가락 따라 밀기", "바로 바뀌기", "스르륵 바뀌기"];
export function FlipSettingPage() {
  const s = useSpace();
  const { reloadMe } = useWr();
  const navigate = useNavigate();
  const cur = Math.max(0, Math.min(2, Number((s.me as { flipStyle?: number } | null)?.flipStyle) || 0));
  const [v, setV] = useState(cur);
  const pick = async (n: number) => {
    setV(n);
    await setDoc(doc(db, "worship_users", s.user.uid), { flipStyle: n }, { merge: true }).catch((e) => console.warn("[함께 넘기기] 저장 실패", e));
    await reloadMe();
  };
  const opts = [
    { t: FLIP_LABELS[0], sub: "끄는 대로 악보가 밀리고 옆 곡이 따라 들어와요", badge: "추천" },
    { t: FLIP_LABELS[1], sub: "밀고 손을 떼면 바로 다음 곡이 떠요" },
    { t: FLIP_LABELS[2], sub: "지금 악보가 흐려지며 다음 곡이 나타나요" },
  ];
  return (
    <Page>
      <button type="button" onClick={() => navigate(-1)} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
      <h1 className="mt-3 text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">함께 넘기기</h1>
      <div className="mt-6 max-w-xl rounded-3xl bg-white p-5">
        <p className="text-[16px] font-bold">곡을 넘길 때 움직임</p>
        <p className="mt-0.5 text-[13.5px]" style={{ color: W.muted }}>전체 화면에서 옆으로 밀어 곡을 넘길 때 보이는 모양이에요</p>
        <div className="mt-4 space-y-2">
          {opts.map((o, n) => (
            <button key={n} type="button" onClick={() => void pick(n)} className="flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition" style={{ borderColor: v === n ? W.ink : W.line }}>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2" style={{ borderColor: v === n ? W.ink : W.line }}>{v === n && <span className="h-2.5 w-2.5 rounded-full" style={{ background: W.ink }} />}</span>
              <span><span className="flex items-center gap-1.5 text-[15.5px] font-bold">{o.t}{o.badge && <span className="rounded-full px-1.5 py-0.5 text-[11px] font-bold" style={{ background: "#E8F3FF", color: "#3182F6" }}>{o.badge}</span>}</span>
                <span className="text-[13.5px]" style={{ color: W.sub }}>{o.sub}</span></span>
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 max-w-xl whitespace-pre-line px-1 text-[13px] leading-relaxed" style={{ color: W.muted }}>{"내 계정에 저장돼서, 다른 폰 · 태블릿에서 로그인해도 똑같이 적용돼요.\n팀원 화면에는 영향이 없어요."}</p>
    </Page>
  );
}

// ── 사용법 ──
const markManualSeen = (uid: string) => setDoc(doc(db, "worship_users", uid), { manualSeen: true }, { merge: true }).catch(() => {});
// (2026-12-22) 웹 사용법: 앱 캡처 대신 웹 화면을 단순하게 그린 사용법(소개 주소 /guide 와 같은 내용, WorshipGuide.tsx)
export function ManualPage() {
  const s = useSpace();
  const [params] = useSearchParams();
  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">사용법</h1>
      <p className="mt-2 text-[16px]" style={{ color: W.sub }}>하고 싶은 일을 누르면, 누를 곳을 그림으로 알려 드려요</p>
      <div className="mt-5"><GuideBody initial={params.get("t") || undefined} onFinish={() => { if (s.user?.uid) void markManualSeen(s.user.uid); }} /></div>
    </Page>
  );
}
// 예전 주소 /app/manual/:i → 같은 주제로
export function ManualFlowPage() {
  const { i } = useParams();
  const old = ["start", "chord", "setlist", "ink", "live", "invite"][Number(i) || 0] || "start";
  return <Navigate to={`/app/manual?t=${old}`} replace />;
}
