// 주보 편집 공유(2026-11-29): 다른 계정(교회 부서)이 공유해 준 주보를 내 계정으로 편집
// - 공유한 쪽: users/{내 uid}.sharedEditors = [이메일…](본인·운영자·공유받은 사람만 읽음)
//              bulletinShares/{내 uid} = { ownerUid, churchName, department, editorHashes: [이메일 해시…] } — 공유받은 사람이 찾는 용도(이메일 원문은 두지 않음)
// - 공유받은 쪽: 대시보드 ▾ 메뉴에서 그 부서로 전환하면, 이 브라우저에 "지금 편집 중인 계정"을 기억해 두고
//                주보 대시보드·편집 화면이 그 계정(actingUid) 기준으로 주보를 읽고 저장함
import { collection, doc, getDoc, getDocs, query, where, setDoc, arrayUnion, arrayRemove, serverTimestamp } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth, db } from "../firebase";
import { isOperatorEmail } from "./operator";

const key = (me: string) => `stayon_act_as_${me}`;

// (2026-12-13) 운영자 대신 편집은 "그 탭에서만": /super [주보 편집]이 /admin?actAs={교회 uid} 로 새 탭을 열면
// 그 탭(sessionStorage)에만 기억 → 탭을 닫거나 새로 로그인해 /admin을 열면 운영자 자기 계정.
// (예전엔 localStorage라 브라우저에 계속 남아, 다음에 /admin을 열어도 그 교회가 나왔음)
const OP_KEY = "stayon_op_act_as";
try {
  const p = new URLSearchParams(window.location.search);
  const a = p.get("actAs");
  if (a) {
    sessionStorage.setItem(OP_KEY, a);
    p.delete("actAs");
    const q = p.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (q ? `?${q}` : "") + window.location.hash);
  }
} catch { /* 무시 */ }

/** 지금 주보를 편집하는 대상 계정 uid(공유받아 전환했으면 그 계정, 아니면 내 계정) */
export function actingUid(): string {
  const me = auth.currentUser?.uid || "";
  if (!me) return "";
  try {
    // 운영자: 이 탭에서 고른 교회만(브라우저에 남은 예전 기록은 무시)
    if (isOperatorEmail(auth.currentUser?.email)) return sessionStorage.getItem(OP_KEY) || me;
    return localStorage.getItem(key(me)) || me;
  } catch { return me; }
}

/** 공유받은 계정으로 전환(null이면 내 계정으로 돌아감) */
export function setActingUid(owner: string | null) {
  const me = auth.currentUser?.uid;
  if (!me) return;
  try {
    if (isOperatorEmail(auth.currentUser?.email)) { // (2026-12-13) 운영자는 이 탭에서만
      localStorage.removeItem(key(me)); // 예전에 남은 기록도 정리
      if (!owner || owner === me) sessionStorage.removeItem(OP_KEY);
      else sessionStorage.setItem(OP_KEY, owner);
      return;
    }
    if (!owner || owner === me) localStorage.removeItem(key(me));
    else localStorage.setItem(key(me), owner);
  } catch { /* 저장 못 하면 내 계정 그대로 */ }
}

export function isActingShared(): boolean {
  const me = auth.currentUser?.uid;
  return !!me && actingUid() !== me;
}

export const normEmail = (e: string) => e.trim().toLowerCase();

export async function emailHash(email: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normEmail(email)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type SharedAccount = { ownerUid: string; churchName: string; department: string };

/** 나에게 편집을 공유해 준 계정 목록 */
export async function fetchSharedWithMe(): Promise<SharedAccount[]> {
  const email = auth.currentUser?.email;
  if (!email) return [];
  const h = await emailHash(email);
  const snap = await getDocs(query(collection(db, "bulletinShares"), where("editorHashes", "array-contains", h)));  return snap.docs.map((d) => {
    const x = d.data();
    return { ownerUid: String(x.ownerUid || d.id), churchName: String(x.churchName || ""), department: String(x.department || "") };
  }).filter((x) => x.ownerUid !== auth.currentUser?.uid);
}

/** 편집 공유 최대 인원(2026-12-03). 주보 · 홈페이지 공유 창은 같은 목록(users.sharedEditors)을 씀 → 합쳐서 3명.
 *  이미 넘게 공유한 계정은 그대로 두고 새로 추가만 막음 */
export const SHARE_LIMIT = 3;

/** 내 계정 편집 공유에 이메일 추가/삭제 */
export async function updateShare(op: "add" | "remove", email: string, info: { churchName: string; department: string }) {
  const me = auth.currentUser?.uid;
  if (!me) throw new Error("로그인이 필요합니다.");
  const e = normEmail(email);
  const h = await emailHash(e);
  const f = op === "add" ? arrayUnion : arrayRemove;
  await setDoc(doc(db, "users", me), { sharedEditors: f(e) }, { merge: true });
  await setDoc(doc(db, "bulletinShares", me), {
    ownerUid: me, churchName: info.churchName || "", department: info.department || "",
    editorHashes: f(h), updatedAt: serverTimestamp(),
  }, { merge: true });
}

// ─────────────────────────────────────────────────────────────
// 편집자 계정(2026-12-02): 교회·부서 없이, 공유받은 주보만 편집하는 계정
//  - users/{uid}.accountType === "editor" (자기 주보·체험·결제 없음)
//  - 가입: /signup?editor=1&email=… 또는 [무료 시작]에서 초대받은 이메일이면 편집자로 가입
//  - 교회·부서 중복 검사(system_check)를 하지 않음 → 이미 등록된 부서의 주보도 같이 편집 가능
// ─────────────────────────────────────────────────────────────

/** 이 이메일로 편집 초대(공유)한 부서 목록 — 로그인 전(가입 화면)에서도 사용 */
export async function fetchInvitesFor(email: string): Promise<SharedAccount[]> {
  const e = normEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return [];
  const h = await emailHash(e);
  const snap = await getDocs(query(collection(db, "bulletinShares"), where("editorHashes", "array-contains", h)));
  return snap.docs.map((d) => {
    const x = d.data();
    return { ownerUid: String(x.ownerUid || d.id), churchName: String(x.churchName || ""), department: String(x.department || "") };
  });
}

/** 공유한 이메일이 가입했는지(true 가입됨 / false 초대 대기). 확인 못 하면 빈 객체 */
// 공유한 이메일 상태: true 가입됨 · false 초대 대기(아직 가입 전) · "withdrawn" 탈퇴함(로그인 계정만 남고 회원 정보 없음, 2026-12-03)
export type ShareState = boolean | "withdrawn";
export async function fetchShareStatus(emails: string[]): Promise<Record<string, ShareState>> {
  if (!emails.length) return {};
  try {
    const fn = httpsCallable<{ emails: string[] }, { status: Record<string, boolean>; withdrawn?: string[] }>(getFunctions(auth.app, "asia-northeast3"), "shareEmailStatus");
    const d = (await fn({ emails })).data;
    const out: Record<string, ShareState> = { ...(d.status || {}) };
    (d.withdrawn || []).forEach((e) => { out[e] = "withdrawn"; });
    return out;
  } catch { return {}; }
}

/** 편집자 초대 가입 주소(예전 모양, 이메일이 주소에 보임) — 지금은 createEditorInvite의 짧은 코드 링크를 씀 */
export function editorInviteUrl(email: string): string {
  return `${window.location.origin}/signup?editor=1&email=${encodeURIComponent(normEmail(email))}`;
}

// 짧은 초대 링크(2026-12-02): /invite/코드 — 주소에 이메일이 드러나지 않음
//  editorInvites/{코드} = { ownerUid, churchName, department, emailHash, email }
//  2026-12-03: 가입 화면에 이메일을 미리 채우려고 email 원문도 저장. 보안 규칙에서 목록 읽기는 막고
//  코드를 아는 사람만 한 건 읽기 가능(코드 10자리 — 짐작으로 찾기 어려움)
//  코드는 (공유한 계정 + 초대 이메일)로 늘 같게 만들어서, 링크를 여러 번 복사해도 문서가 쌓이지 않음.
//  가입할 때 실제 권한은 bulletinShares(공유 목록)로 다시 확인 — 이 문서는 화면 안내·이메일 확인용
export type EditorInvite = { ownerUid: string; churchName: string; department: string; emailHash: string; email: string };

export async function createEditorInvite(email: string, info: { churchName: string; department: string }): Promise<string> {
  const me = auth.currentUser?.uid;
  if (!me) throw new Error("로그인이 필요합니다.");
  const h = await emailHash(email);
  const code = (await emailHash(`${me}:${h}`)).slice(0, 10);
  await setDoc(doc(db, "editorInvites", code), {
    ownerUid: me, churchName: info.churchName || "", department: info.department || "",
    emailHash: h, email: normEmail(email), updatedAt: serverTimestamp(),
  });
  return `${window.location.origin}/invite/${code}`;
}

export async function fetchEditorInvite(code: string): Promise<EditorInvite | null> {
  if (!/^[0-9a-f]{6,20}$/.test(code)) return null;
  const d = await getDoc(doc(db, "editorInvites", code));
  if (!d.exists()) return null;
  const x = d.data();
  return { ownerUid: String(x.ownerUid || ""), churchName: String(x.churchName || ""), department: String(x.department || ""), emailHash: String(x.emailHash || ""), email: String(x.email || "") };
}
