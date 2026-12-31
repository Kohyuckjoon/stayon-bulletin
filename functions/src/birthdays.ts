/* eslint-disable max-len */
// 주보 "이번 달 생일"(2026-12-23)
//  - 명단(이름 + 월·일)은 users/{교회 uid}/birthdays/list 에 둠(화면에서 직접 못 읽는 곳 — 이 서버 기능으로만 읽고 씀)
//  - birthdayRoster: 주보 편집 화면 "생일" 탭에서 명단 읽기 · 저장. 주보 주인 · 편집 공유받은 사람 · 운영자만
//  - birthdayThisMonth: 성도 화면 메뉴 "이번 달 생일". 한국 시간 이번 달 생일자 이름 · 날짜만 돌려줌(전체 명단은 안 보냄)
//    → 매월 1일 0시(한국)에 저절로 다음 달 명단으로 바뀜(주보를 다시 발행할 필요 없음)
//  - 태어난 해는 저장하지 않음(입력은 주민번호 앞 6자리로 받되 월·일만 남김)
//  - (2026-12-23) 켜기/끄기(on): 기본 꺼짐. 켜야만 성도 화면에 나옴(꺼져 있으면 birthdayThisMonth 가 빈 명단)
import {onCall, HttpsError} from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

const REGION = "asia-northeast3";
// firestore.rules의 isOperator()와 같은 목록
const OPERATORS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];
const MAX = 2000;

type Person = {name: string; md: string}; // md: "0615"

const ref = (uid: string) => admin.firestore().doc(`users/${uid}/birthdays/list`);
const validMd = (md: string) => {
  if (!/^\d{4}$/.test(md)) return false;
  const m = Number(md.slice(0, 2));
  const d = Number(md.slice(2));
  const days = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return m >= 1 && m <= 12 && d >= 1 && d <= days[m];
};
const clean = (v: unknown): Person[] => (Array.isArray(v) ? v : [])
  .map((x) => ({name: String((x as Person)?.name ?? "").trim().slice(0, 30), md: String((x as Person)?.md ?? "").trim()}))
  .filter((x) => x.name && validMd(x.md))
  .slice(0, MAX);

/**
 * 주보 주인 · 편집 공유받은 사람 · 운영자인지
 * @param {string} owner 교회 uid
 * @param {string} uid 부른 사람 uid
 * @param {string} email 부른 사람 이메일(소문자)
 * @return {Promise<boolean>} 고칠 수 있으면 true
 */
async function canEdit(owner: string, uid: string, email: string) {
  if (uid === owner || OPERATORS.includes(email)) return true;
  if (!email) return false;
  const u = await admin.firestore().doc(`users/${owner}`).get();
  const list = (u.get("sharedEditors") as string[] | undefined) || [];
  return list.map((e) => String(e).toLowerCase()).includes(email);
}

export const birthdayRoster = onCall({region: REGION}, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const email = String(req.auth?.token?.email || "").toLowerCase();
  const data = (req.data || {}) as {ownerUid?: string; action?: string; people?: unknown; on?: unknown};
  const owner = String(data.ownerUid || "").trim();
  if (!owner || owner.includes("/")) throw new HttpsError("invalid-argument", "교회 정보가 없어요.");
  if (!(await canEdit(owner, uid, email))) throw new HttpsError("permission-denied", "이 교회 생일 명단을 볼 수 없어요.");

  if (data.action === "save") {
    const people = clean(data.people);
    await ref(owner).set({people, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: uid}, {merge: true});
    return {people};
  }
  if (data.action === "setOn") {
    const on = data.on === true;
    await ref(owner).set({on, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: uid}, {merge: true});
    return {on};
  }
  const snap = await ref(owner).get();
  return {people: clean(snap.get("people")), on: snap.get("on") === true};
});

// (2026-12-23) 지난달 · 이번 달 · 다음 달(3개월)까지 — 성도 화면에서 달력 넘기기. 그보다 먼 달은 안 보냄(공개 범위 줄이기)
//  month · people 는 이번 달(메뉴가 씀, 예전 모양 그대로), months 는 3개월
export const birthdayThisMonth = onCall({region: REGION}, async (req) => {
  const owner = String((req.data || {}).ownerUid || "").trim();
  const now = new Date(Date.now() + 9 * 3600 * 1000); // 한국 시간
  const y = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const span = [-1, 0, 1].map((o) => {
    const d = new Date(Date.UTC(y, month - 1 + o, 1));
    return {year: d.getUTCFullYear(), month: d.getUTCMonth() + 1};
  });
  const empty = {month, people: [], months: span.map((s) => ({...s, people: []}))};
  if (!owner || owner.includes("/")) return empty;
  const snap = await ref(owner).get();
  if (snap.get("on") !== true) return empty; // 꺼져 있으면 성도 화면에 안 나옴
  const all = clean(snap.get("people"));
  const of = (m: number) => all
    .filter((p) => Number(p.md.slice(0, 2)) === m)
    .map((p) => ({name: p.name, day: Number(p.md.slice(2))}))
    .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, "ko"));
  const months = span.map((s) => ({...s, people: of(s.month)}));
  return {month, people: months[1].people, months};
});
