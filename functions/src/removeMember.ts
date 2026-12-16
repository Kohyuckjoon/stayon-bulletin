/* eslint-disable max-len */
// 운영자 강제 탈퇴(2026-12-15)
// - removeMember: /super 회원 목록 [회원 탈퇴] → 회원 정보(users) + 교회·부서 등록 표시(system_check) + 로그인 계정까지 지움
//   탈퇴시킨 이메일은 removedMembers/{이메일 sha256}에 남겨 같은 이메일로 다시 가입·로그인하지 못하게 함(이메일 원문은 저장 안 함)
// - checkRemoved: 로그인·가입 화면에서 "운영자에 의해 탈퇴된 이메일인지"만 알려 줌(그 밖의 정보는 안 돌려줌)
// - onRemovedRejoin: 화면을 우회해 같은 이메일로 다시 가입해도, 회원 정보가 만들어지는 순간 다시 지움
import {onCall, HttpsError} from "firebase-functions/v2/https";
import {onDocumentCreated} from "firebase-functions/v2/firestore";
import {logger} from "firebase-functions";
import * as admin from "firebase-admin";
import * as crypto from "crypto";

const REGION = "asia-northeast3";
// firestore.rules의 isOperator()와 같은 목록
const OPERATORS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];
const hashEmail = (email: string) => crypto.createHash("sha256").update(email.trim().toLowerCase(), "utf8").digest("hex");

export const removeMember = onCall({region: REGION}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 할 수 있어요.");
  const uid = String(req.data?.uid || "");
  if (!uid) throw new HttpsError("invalid-argument", "회원을 찾을 수 없어요.");
  if (uid === req.auth.uid) throw new HttpsError("failed-precondition", "내 계정은 탈퇴시킬 수 없어요.");

  const db = admin.firestore();
  const userRef = db.collection("users").doc(uid);
  const u = (await userRef.get()).data() || {};
  let email = String(u.email || "").toLowerCase();
  let authExists = true;
  try {
    const au = await admin.auth().getUser(uid);
    email = String(au.email || email).toLowerCase();
  } catch {
    authExists = false;
  }
  if (OPERATORS.includes(email)) throw new HttpsError("failed-precondition", "운영자 계정은 탈퇴시킬 수 없어요.");

  // 1) 다시 가입 막기 기록
  if (email) {
    await db.collection("removedMembers").doc(hashEmail(email)).set({
      removedAt: admin.firestore.FieldValue.serverTimestamp(),
      uid,
      churchName: String(u.churchName || ""),
      department: String(u.department || ""),
      by: myEmail,
    });
  }
  // 2) 교회·부서 등록 표시(이 계정이 만든 것만) — 같은 교회·부서로 다른 분이 가입할 수 있게
  if (u.churchName && u.department) {
    const scRef = db.collection("system_check").doc(`${u.churchName}_${u.department}`);
    const sc = await scRef.get();
    if (sc.exists && sc.data()?.registeredUid === uid) await scRef.delete();
  }
  // 3) 회원 정보 · 4) 로그인 계정
  await userRef.delete();
  if (authExists) await admin.auth().deleteUser(uid);
  logger.info("removeMember", {uid, authExists});
  return {ok: true};
});

export const checkRemoved = onCall({region: REGION}, async (req) => {
  const email = String(req.data?.email || "").trim().toLowerCase();
  if (!email || email.length > 200) return {removed: false};
  const snap = await admin.firestore().collection("removedMembers").doc(hashEmail(email)).get();
  return {removed: snap.exists};
});

export const onRemovedRejoin = onDocumentCreated({document: "users/{uid}", region: REGION}, async (event) => {
  const uid = event.params.uid;
  const email = String(event.data?.data()?.email || "").toLowerCase();
  if (!email) return;
  const db = admin.firestore();
  const blocked = await db.collection("removedMembers").doc(hashEmail(email)).get();
  if (!blocked.exists) return;
  const u = event.data?.data() || {};
  if (u.churchName && u.department) {
    const scRef = db.collection("system_check").doc(`${u.churchName}_${u.department}`);
    const sc = await scRef.get();
    if (sc.exists && sc.data()?.registeredUid === uid) await scRef.delete();
  }
  await db.collection("users").doc(uid).delete();
  try {
    await admin.auth().deleteUser(uid);
  } catch {/* 이미 없음 */}
  logger.info("onRemovedRejoin: 탈퇴된 이메일 재가입 차단", {uid});
});
