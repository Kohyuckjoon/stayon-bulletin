// 주보 편집 공유(2026-11-29): 다른 계정(교회 부서)이 공유해 준 주보를 내 계정으로 편집
// - 공유한 쪽: users/{내 uid}.sharedEditors = [이메일…](본인·운영자·공유받은 사람만 읽음)
//              bulletinShares/{내 uid} = { ownerUid, churchName, department, editorHashes: [이메일 해시…] } — 공유받은 사람이 찾는 용도(이메일 원문은 두지 않음)
// - 공유받은 쪽: 대시보드 ▾ 메뉴에서 그 부서로 전환하면, 이 브라우저에 "지금 편집 중인 계정"을 기억해 두고
//                주보 대시보드·편집 화면이 그 계정(actingUid) 기준으로 주보를 읽고 저장함
import { collection, doc, getDocs, query, where, setDoc, arrayUnion, arrayRemove, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";

const key = (me: string) => `stayon_act_as_${me}`;

/** 지금 주보를 편집하는 대상 계정 uid(공유받아 전환했으면 그 계정, 아니면 내 계정) */
export function actingUid(): string {
  const me = auth.currentUser?.uid || "";
  if (!me) return "";
  try { return localStorage.getItem(key(me)) || me; } catch { return me; }
}

/** 공유받은 계정으로 전환(null이면 내 계정으로 돌아감) */
export function setActingUid(owner: string | null) {
  const me = auth.currentUser?.uid;
  if (!me) return;
  try {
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
