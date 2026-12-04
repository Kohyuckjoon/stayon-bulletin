// 수련회 신청서 주민등록번호 보호(2026-12-01) — 화면 쪽은 src/utils/rrnCrypto.ts
//  - rrnProtectApp: 새 신청서(또는 기존 신청서)에 원래 주민번호가 남아 있으면 암호화해 rrnEnc로 옮기고 가린 값만 남김
//  - retreatRrnReveal: 교회(만든 계정·공유받은 계정)·운영자만 원래 번호 보기.
//    누가 언제 봤는지 retreats/{id}/rrnLogs에 남김
//  - retreatRrnPurge: 매일 새벽, 끝난 지 30일 지난 수련회의 주민번호(암호문) 삭제
//  - retreatRrnMigrate: 운영자 전용. 이미 저장된 신청서에서 원래 주민번호를 찾아(dryRun) 암호화(apply)
// 개인키는 비밀값 RETREAT_RRN_KEY(PEM) — 저장소에 두지 않음
import * as functions from "firebase-functions";
import {onCall, HttpsError} from "firebase-functions/v2/https";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {defineSecret} from "firebase-functions/params";
import * as admin from "firebase-admin";
import * as crypto from "crypto";
import {OPERATOR_EMAILS, OPERATOR_UIDS} from "./grace";

const RRN_KEY = defineSecret("RETREAT_RRN_KEY");
const PUBLIC_KEY_PEM = [
  "-----BEGIN PUBLIC KEY-----",
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2a6uSDRITWwjzIRXaDKj",
  "1+Mo3uBWg/SKNMFUXdfrlGpFy97Fby/RkOaPe2YsCeLxceuQH7e/ui6Jmm99G2Na",
  "Xa/bpoETdCVHfxi1TKObCu3cEAP9pAsPqMDZi2vQGa1TH4I5DHkUCSGJFfeGNoy+",
  "gfHwE3WOOcr2quMs+vGdgTofAYAm0T5oquOtKpsbLUdZvjz3AclTkM5f0GrGws9Y",
  "A2yJE/nO7q3DS+PTG4z4X+rLqem0y4qSwqbq2Qbu4JTspO9DSez1y5/LupiQXta3",
  "J/b46CrMVgEFdkSRamT+eBnZOfWr+HuSYAKWvvymDF9p9nl/Fk0/22ZO4Qh2s88N",
  "wQIDAQAB",
  "-----END PUBLIC KEY-----", "",
].join("\n");
const REGION = "asia-northeast3";
const KEEP_DAYS = 30;

// 주민번호 모양: 앞 6자리(생년월일) + 성별 자리(1~8) + 6자리. 하이픈·띄어쓰기 있어도 됨
const RRN_RE = new RegExp("(\\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\\d|3[01])" +
  "\\s*-?\\s*([1-8])(\\d{6})", "g");
const hasRrn = (s: string) => new RegExp(RRN_RE.source).test(s);
export const maskRrnText = (s: string) => s.replace(
  new RegExp(RRN_RE.source, "g"),
  (_m, y, m, d, g) => `${y}${m}${d}-${g}******`);

const encrypt = (plain: string) => crypto.publicEncrypt(
  {key: PUBLIC_KEY_PEM, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: "sha256"}, Buffer.from(plain, "utf8")).toString("base64");

type AppDoc = admin.firestore.DocumentData & {
  answers?: Record<string, string>; rrnEnc?: Record<string, string>;
  memo?: string;
};

/**
 * 신청서 한 장에서 원래 주민번호를 찾아 바꿀 내용을 만듦(없으면 null).
 * 답변에 있으면 암호화해 rrnEnc[질문id]로, 메모에 있으면 가리기만.
 * @param {AppDoc} a 신청서
 * @return {object|null} update 내용
 */
export function rrnProtectUpdate(a: AppDoc): Record<string, unknown> | null {
  const up: Record<string, unknown> = {};
  for (const [qid, v] of Object.entries(a.answers || {})) {
    const s = String(v ?? "");
    if (!hasRrn(s)) continue;
    up[`rrnEnc.${qid}`] = encrypt(s.trim());
    up[`answers.${qid}`] = maskRrnText(s);
  }
  if (a.memo && hasRrn(String(a.memo))) up.memo = maskRrnText(String(a.memo));
  return Object.keys(up).length ? up : null;
}

/**
 * 이 수련회를 관리할 수 있는 계정인지(만든 계정 · 편집 공유받은 계정 · 운영자).
 * @param {string} uid 요청한 사람 uid
 * @param {string} email 요청한 사람 이메일
 * @param {string} owner 수련회 ownerId
 * @return {Promise<boolean>} 가능 여부
 */
async function canRun(uid: string, email: string, owner: string) {
  if (OPERATOR_UIDS.includes(uid) || OPERATOR_EMAILS.includes(email)) {
    return true;
  }
  if (uid === owner) return true;
  if (!owner || !email) return false;
  const shared = ((await admin.firestore().doc(`users/${owner}`).get())
    .data()?.sharedEditors || []) as string[];
  return shared.includes(email);
}

// { retreatId, appId, qid } → { value }
export const retreatRrnReveal = onCall(
  {region: REGION, secrets: [RRN_KEY]},
  async (req) => {
    if (!req.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const rid = String(req.data?.retreatId || "");
    const aid = String(req.data?.appId || "");
    const qid = String(req.data?.qid || "");
    if (!rid || !aid || !qid) {
      throw new HttpsError("invalid-argument", "잘못된 요청이에요.");
    }
    const db = admin.firestore();
    const r = (await db.doc(`retreats/${rid}`).get()).data();
    if (!r) throw new HttpsError("not-found", "수련회를 찾을 수 없어요.");
    const email = String(req.auth.token.email || "").toLowerCase();
    if (!(await canRun(req.auth.uid, email, String(r.ownerId || "")))) {
      throw new HttpsError("permission-denied", "이 수련회를 관리하는 계정이 아니에요.");
    }
    const a = (await db.doc(`retreats/${rid}/applications/${aid}`).get())
      .data() as AppDoc | undefined;
    const enc = a?.rrnEnc?.[qid];
    if (!enc) {
      throw new HttpsError("not-found",
        "저장된 번호가 없어요(보관 기간이 지나 삭제됐을 수 있어요).");
    }
    const value = crypto.privateDecrypt(
      {key: RRN_KEY.value(), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256"}, Buffer.from(enc, "base64")).toString("utf8");
    await db.collection(`retreats/${rid}/rrnLogs`).add({
      uid: req.auth.uid, email, appId: aid, qid,
      at: admin.firestore.FieldValue.serverTimestamp(),
    });
    return {value};
  },
);

// 매일 04:10(한국 시간): 끝난 지 30일 지난 수련회의 주민번호 암호문 삭제(가린 값은 "삭제됨"으로)
export const retreatRrnPurge = onSchedule(
  {schedule: "10 4 * * *", timeZone: "Asia/Seoul", region: REGION},
  async () => {
    const db = admin.firestore();
    const cut = new Date(Date.now() + 9 * 3600e3 - KEEP_DAYS * 86400e3)
      .toISOString().slice(0, 10);
    const rs = await db.collection("retreats").get();
    let n = 0;
    for (const r of rs.docs) {
      const end = String(r.data().endDate || r.data().startDate || "");
      if (!end || end >= cut) continue;
      const apps = await r.ref.collection("applications").get();
      for (const a of apps.docs) {
        const enc = (a.data() as AppDoc).rrnEnc;
        if (!enc || !Object.keys(enc).length) continue;
        const up: Record<string, unknown> = {
          rrnEnc: admin.firestore.FieldValue.delete(),
        };
        for (const qid of Object.keys(enc)) {
          up[`answers.${qid}`] = "(보관 기간이 지나 삭제됨)";
        }
        await a.ref.update(up);
        n++;
      }
    }
    functions.logger.info(`retreatRrnPurge: ${n}건 삭제`);
  },
);

// 운영자 전용: { apply?: boolean }
//   → { found: [{retreat, church, count}], total, applied }
export const retreatRrnMigrate = onCall({region: REGION}, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const email = String(req.auth.token.email || "").toLowerCase();
  const op = OPERATOR_UIDS.includes(req.auth.uid) ||
    OPERATOR_EMAILS.includes(email);
  if (!op) {
    throw new HttpsError("permission-denied", "운영자만 쓸 수 있어요.");
  }
  const apply = req.data?.apply === true;
  const db = admin.firestore();
  const rs = await db.collection("retreats").get();
  const found: {retreat: string; church: string; count: number}[] = [];
  let total = 0;
  for (const r of rs.docs) {
    const apps = await r.ref.collection("applications").get();
    let count = 0;
    for (const a of apps.docs) {
      const up = rrnProtectUpdate(a.data() as AppDoc);
      if (!up) continue;
      count++;
      if (apply) await a.ref.update(up);
    }
    if (count) {
      found.push({retreat: String(r.data().title || "수련회"),
        church: String(r.data().churchName || ""), count});
      total += count;
    }
  }
  return {found, total, applied: apply};
});
