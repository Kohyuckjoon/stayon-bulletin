/* eslint-disable max-len */
// /super > 회원 탈퇴 현황(2026-12-03)
// [회원 탈퇴]는 회원 정보(users/{uid})만 지우고 로그인 계정(Firebase Authentication)은 남김.
// 이 기능은 "로그인 계정은 있는데 회원 정보가 없는 계정"을 찾아 운영자에게만 돌려줌.
//  - 탈퇴 처리된 계정 + 가입하다 중간에 멈춘 계정(회원 정보 저장 전)이 같이 나옴
//  - 편집 공유 기록(bulletinShares)에 남아 있으면 어느 부서가 공유했는지도 같이 알려 줌
// 읽기만 함 — 아무것도 지우거나 고치지 않음
import {onCall, HttpsError} from "firebase-functions/v2/https";
import * as admin from "firebase-admin";
import * as crypto from "crypto";

const REGION = "asia-northeast3";
// firestore.rules의 isOperator()와 같은 목록
const OPERATORS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];

export const withdrawnMembers = onCall({region: REGION}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 볼 수 있어요.");

  const db = admin.firestore();
  // 회원 정보가 있는 uid 목록(문서 내용은 안 읽음)
  const userIds = new Set((await db.collection("users").select().get()).docs.map((d) => d.id));

  // 편집 공유 기록: 이메일 해시 → 공유한 교회·부서
  const shareMap = new Map<string, string[]>();
  (await db.collection("bulletinShares").get()).docs.forEach((d) => {
    const s = d.data();
    const label = [s.churchName, s.department].filter(Boolean).join(" ") || "이름 미등록";
    ((s.editorHashes || []) as string[]).forEach((h) => shareMap.set(h, [...(shareMap.get(h) || []), label]));
  });

  const rows: Array<Record<string, unknown>> = [];
  let total = 0;
  let pageToken: string | undefined;
  do {
    const res = await admin.auth().listUsers(1000, pageToken);
    res.users.forEach((u) => {
      total++;
      if (userIds.has(u.uid)) return;
      const email = String(u.email || "").toLowerCase();
      const h = email ? crypto.createHash("sha256").update(email, "utf8").digest("hex") : "";
      rows.push({
        uid: u.uid,
        email,
        createdAt: u.metadata.creationTime || "",
        lastSignIn: u.metadata.lastSignInTime || "",
        disabled: u.disabled,
        providers: u.providerData.map((p) => p.providerId),
        sharedBy: h ? shareMap.get(h) || [] : [],
      });
    });
    pageToken = res.pageToken;
  } while (pageToken);

  rows.sort((a, b) => Date.parse(String(b.createdAt)) - Date.parse(String(a.createdAt)));

  // 운영자 강제 탈퇴 명단(2026-12-15) — 로그인 계정까지 지워져 위 목록엔 안 나오므로 따로 돌려줌(이메일은 해시라 없음)
  const removed = (await db.collection("removedMembers").get()).docs.map((d) => {
    const x = d.data();
    const at = x.removedAt?.toDate ? x.removedAt.toDate().toISOString() : "";
    return {uid: String(x.uid || ""), churchName: String(x.churchName || ""), department: String(x.department || ""), removedAt: at};
  }).sort((a, b) => Date.parse(b.removedAt || "0") - Date.parse(a.removedAt || "0"));

  return {total, members: userIds.size, rows, removed};
});
