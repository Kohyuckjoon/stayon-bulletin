// 주보 편집 공유 — 공유한 이메일이 STAYON에 가입했는지 확인(2026-12-02)
// 회원 정보(users)는 본인·운영자만 볼 수 있어서, 교회 화면의 [편집 공유 설정]은
// 이 서버 기능으로 "가입됨 / 초대 대기"를 알아냄.
//  - 교회(주인 계정): 내 공유 목록(users/{내 uid}.sharedEditors)에 넣은 이메일만 확인 가능
//    → 아무 이메일이나 넣어 가입 여부를 캐내는 일은 막힘
//  - 운영자: /super 편집 공유 현황에서 아무 이메일이나 확인 가능
// 돌려주는 값: { [이메일]: true(가입됨) | false(초대 대기) }. 이메일 말고 다른 회원 정보는 주지 않음
import {onCall, HttpsError} from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

const REGION = "asia-northeast3";
// firestore.rules의 isOperator()와 같은 목록
const OPERATORS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];
const MAX = 50;

export const shareEmailStatus = onCall({region: REGION}, async (req) => {
  const uid = req.auth?.uid;
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const raw = (req.data?.emails || []) as unknown[];
  const emails = Array.from(new Set(raw
    .map((e) => String(e || "").trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))).slice(0, MAX);
  if (!emails.length) return {status: {}};

  let allowed = emails;
  if (!OPERATORS.includes(myEmail)) {
    const mine = ((await admin.firestore().doc(`users/${uid}`).get())
      .data()?.sharedEditors || []) as string[];
    const set = new Set(mine.map((e) => String(e).toLowerCase()));
    allowed = emails.filter((e) => set.has(e));
  }

  // 탈퇴(2026-12-03): /super [회원 탈퇴]는 회원 정보(users)만 지우고 로그인 계정은 남김
  // → 로그인 계정이 있어도 회원 정보가 없으면 "가입됨"이 아니라 withdrawn(탈퇴함)으로 따로 알려 줌
  //   (같은 이메일로 다시 가입할 수 없어서 "초대 대기"로도 보내지 않음)
  const status: Record<string, boolean> = {};
  const withdrawn: string[] = [];
  const db = admin.firestore();
  for (let i = 0; i < allowed.length; i += 100) {
    const chunk = allowed.slice(i, i + 100);
    const res = await admin.auth().getUsers(chunk.map((email) => ({email})));
    const uidOf = new Map(res.users
      .map((u) => [String(u.email || "").toLowerCase(), u.uid] as const));
    const refs = Array.from(uidOf.values()).map((u) => db.doc(`users/${u}`));
    const snaps = refs.length ? await db.getAll(...refs) : [];
    const hasDoc = new Set(snaps.filter((s) => s.exists).map((s) => s.id));
    chunk.forEach((e) => {
      const u = uidOf.get(e);
      status[e] = !!u && hasDoc.has(u);
      if (u && !hasDoc.has(u)) withdrawn.push(e);
    });
  }
  return {status, withdrawn};
});
