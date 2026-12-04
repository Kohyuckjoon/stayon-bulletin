// 수련회 신청자 → 구글 시트 자동 추가(2026-11-30)
// 교회가 구글 시트를 만들어 우리 서버 계정(아래 serviceAccountEmail)을 "편집자"로 공유하고,
// 수련회 설정에 시트 주소(retreats/{id}.sheetUrl)를 넣으면
//  - onRetreatApplication: 새 신청이 들어올 때마다 시트 맨 아래에 한 줄 추가
//  - retreatSheetCheck: [연결 확인] — 쓸 수 있는지 확인, 시트가 비어 있으면
//    제목 줄과 지금까지 신청자를 모두 넣음
// 결과는 retreats/{id}.sheetStatus = { ok, message, at } 에 남겨 설정 화면에 보여 줌
import * as functions from "firebase-functions";
import {onDocumentCreated} from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";
import {google} from "googleapis";
import {sendCustomerEmail} from "./utils/adminNotify";
import {rrnProtectUpdate, maskRrnText} from "./retreatRrn";

type Q = {id: string; label: string};
type App = Record<string, unknown> & {answers?: Record<string, string>};

const sheetIdFrom = (url: string): string =>
  (String(url || "").match(/\/spreadsheets\/d\/([\w-]+)/) || [])[1] || "";

/**
 * 시트 API 클라이언트(서버 계정 권한).
 * @return {Promise<object>} sheets 클라이언트
 */
async function sheetsClient() {
  const auth = new google.auth.GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({version: "v4", auth});
}

/**
 * 이 서버가 쓰는 서비스 계정 이메일(교회가 시트를 공유할 대상).
 * @return {Promise<string>} 이메일
 */
async function serviceAccountEmail(): Promise<string> {
  try {
    const r = await fetch("http://metadata.google.internal/computeMetadata/v1/" +
      "instance/service-accounts/default/email", {
      headers: {"Metadata-Flavor": "Google"},
    });
    if (r.ok) return (await r.text()).trim();
  } catch {/* 로컬 등 */}
  return "";
}

const headRow = (qs: Q[]) => ["신청 시각", "이름", "연락처", "성별", "소속",
  "참석", "입금자명", "입금 확인", ...qs.map((q) => q.label), "하고 싶은 말"];

const kst = (t: unknown): string => {
  const d = (t as admin.firestore.Timestamp)?.toDate?.();
  return d ? d.toLocaleString("ko-KR", {timeZone: "Asia/Seoul"}) : "";
};

const rowOf = (a: App, qs: Q[]) => [
  kst(a.createdAt), String(a.name || ""), String(a.phone || ""),
  String(a.gender || ""), String(a.group || ""), String(a.attendance || ""),
  String(a.depositor || ""), a.paid ? "확인" : "",
  // 주민번호는 시트에 절대 원래 번호로 안 들어가게 한 번 더 가림(2026-12-01)
  ...qs.map((q) => maskRrnText(String(a.answers?.[q.id] || ""))),
  maskRrnText(String(a.memo || "")),
];

/**
 * 첫 번째 탭 이름과 그 탭이 비어 있는지.
 * @param {string} id 시트 ID
 * @return {Promise<object>} { tab: 탭 이름, empty: 비었는지 }
 */
async function firstTab(id: string) {
  const sheets = await sheetsClient();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: id, fields: "sheets.properties.title",
  });
  const tab = meta.data.sheets?.[0]?.properties?.title || "Sheet1";
  const a1 = await sheets.spreadsheets.values.get({
    spreadsheetId: id, range: `'${tab}'!A1:A2`,
  });
  return {tab, empty: !(a1.data.values && a1.data.values.length)};
}

/**
 * 시트 맨 아래에 줄 추가.
 * @param {string} id 시트 ID
 * @param {string} tab 탭 이름
 * @param {Array<Array<string>>} rows 줄들
 * @return {Promise<void>}
 */
async function append(id: string, tab: string, rows: string[][]) {
  const sheets = await sheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: id, range: `'${tab}'!A1`, valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS", requestBody: {values: rows},
  });
}

const friendly = (e: unknown): string => {
  const m = String((e as {message?: string})?.message || e);
  if (/permission|403|caller does not have/i.test(m)) {
    return "시트에 쓸 권한이 없어요. 서버 계정을 시트의 '편집자'로 " +
      "공유했는지 확인해 주세요.";
  }
  if (/not found|404/i.test(m)) {
    return "시트를 찾지 못했어요. 시트 주소를 확인해 주세요.";
  }
  if (/has not been used|disabled|SERVICE_DISABLED/i.test(m)) {
    return "서버에서 구글 시트 기능이 아직 꺼져 있어요(운영자 확인 필요).";
  }
  return "시트에 쓰지 못했어요. 잠시 후 다시 해 주세요.";
};

const setStatus = (rid: string, ok: boolean, message: string) =>
  admin.firestore().doc(`retreats/${rid}`).set({
    sheetStatus: {
      ok, message, at: admin.firestore.FieldValue.serverTimestamp(),
    },
  }, {merge: true});

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) =>
  ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"}[c] as string));

/**
 * 새 신청 알림 메일(2026-11-30). 받는 사람: 수련회 설정의 notifyEmails(최대 5개).
 * 주민등록번호 같은 민감한 질문 답변이 있을 수 있어 질문 답변은 넣지 않음.
 * @param {object} r 수련회 문서
 * @param {object} a 신청서
 * @return {Promise<void>}
 */
async function notifyByEmail(r: admin.firestore.DocumentData, a: App) {
  const to = ((r.notifyEmails || []) as string[])
    .map((e) => String(e).trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    .slice(0, 5);
  if (!to.length) return;
  const title = String(r.title || "수련회");
  const count = Number(r.appCount || 0);
  const rows = [["이름", a.name], ["연락처", a.phone], ["성별", a.gender],
    ["소속", a.group], ["참석", a.attendance], ["입금자명", a.depositor],
    ["신청 시각", kst(a.createdAt)]].filter(([, v]) => String(v ?? "").trim())
    .map(([k, v]) => "<tr><td style=\"padding:6px 0;color:#8b95a1;" +
      `font-size:13px;width:90px">${k}</td><td style="padding:6px 0;` +
      `color:#333d4b;font-size:14px">${esc(v)}</td></tr>`).join("");
  const html = "<div style=\"font-family:sans-serif;max-width:480px\">" +
    "<p style=\"font-size:16px;font-weight:700;color:#191f28\">" +
    `${esc(title)}에 새 신청이 들어왔어요</p>` +
    `<table style="border-collapse:collapse;width:100%">${rows}</table>` +
    "<p style=\"margin-top:14px;font-size:13px;color:#4e5968\">" +
    `지금까지 신청 <b>${count}명</b> · 질문 답변은 스테이온 수련회 ` +
    `설정의 신청자 목록${r.sheetUrl ? "이나 구글 시트" : ""}에서 확인해 ` +
    "주세요.</p></div>";
  const [first, ...cc] = to;
  await sendCustomerEmail(first, `[${title}] 새 신청 · ${String(a.name || "")}`,
    html, cc);
}

export const onRetreatApplication = onDocumentCreated(
  {document: "retreats/{rid}/applications/{aid}", region: "asia-northeast3"},
  async (event) => {
    let a = event.data?.data() as App | undefined;
    if (!a) return;
    const rid = event.params.rid;
    // 주민번호 보호(2026-12-01): 원래 번호가 남아 있으면(예전 화면·다른 질문 칸에 적은 경우) 먼저 암호화하고 가린 값으로
    try {
      const up = rrnProtectUpdate(a);
      if (up && event.data) {
        await event.data.ref.update(up);
        a = (await event.data.ref.get()).data() as App;
      }
    } catch (e) {
      functions.logger.error("retreat rrn protect failed", e);
    }
    const r = (await admin.firestore().doc(`retreats/${rid}`).get()).data();
    if (!r) return;
    try {
      await notifyByEmail(r, a);
    } catch (e) {
      functions.logger.error("retreat notify email failed", e);
    }
    const id = sheetIdFrom(String(r.sheetUrl || ""));
    if (!id) return;
    const qs = ((r.form?.questions || []) as Q[]);
    try {
      const {tab, empty} = await firstTab(id);
      const row = rowOf(a, qs);
      await append(id, tab, empty ? [headRow(qs), row] : [row]);
      await setStatus(rid, true, "새 신청이 시트에 추가되고 있어요.");
    } catch (e) {
      functions.logger.error("retreat sheet append failed", e);
      await setStatus(rid, false, friendly(e));
    }
  },
);

// GET  → { serviceAccount } (시트를 공유할 이메일 안내용)
// POST { retreatId, sheetUrl } + Authorization: Bearer <ID 토큰> → 연결 확인
export const retreatSheetCheck = functions.https.onRequest(
  {region: "asia-northeast3", cors: true},
  async (req, res) => {
    const sa = await serviceAccountEmail();
    if (req.method === "GET") {
      res.json({serviceAccount: sa});
      return;
    }
    try {
      const token = String(req.headers.authorization || "")
        .replace(/^Bearer\s+/i, "");
      if (!token) {
        res.status(401).json({error: "로그인이 필요합니다."});
        return;
      }
      const user = await admin.auth().verifyIdToken(token);
      const rid = String(req.body?.retreatId || "");
      const id = sheetIdFrom(String(req.body?.sheetUrl || ""));
      if (!rid || !id) {
        res.status(400).json({error: "구글 시트 주소를 확인해 주세요."});
        return;
      }
      const db = admin.firestore();
      const r = (await db.doc(`retreats/${rid}`).get()).data();
      if (!r) {
        res.status(404).json({error: "수련회를 찾을 수 없어요."});
        return;
      }
      // 이 수련회를 만든 교회 계정이거나, 그 교회에서 편집을 공유받은 계정만
      const owner = String(r.ownerId || "");
      const shared = owner ? ((await db.doc(`users/${owner}`).get())
        .data()?.sharedEditors || []) as string[] : [];
      const email = String(user.email || "").toLowerCase();
      if (user.uid !== owner && !(email && shared.includes(email))) {
        res.status(403).json({error: "이 수련회를 관리하는 계정이 아니에요."});
        return;
      }
      const qs = ((r.form?.questions || []) as Q[]);
      const {tab, empty} = await firstTab(id);
      let added = 0;
      if (empty) {
        const apps = await db.collection(`retreats/${rid}/applications`)
          .orderBy("createdAt", "asc").get();
        const rows = apps.docs.map((d) => rowOf(d.data() as App, qs));
        await append(id, tab, [headRow(qs), ...rows]);
        added = rows.length;
      }
      await db.doc(`retreats/${rid}`).set({sheetUrl: String(req.body.sheetUrl)},
        {merge: true});
      await setStatus(rid, true, empty ?
        `연결됐어요. 지금까지 신청자 ${added}명을 넣었어요.` :
        "연결됐어요. 새 신청부터 시트에 추가돼요.");
      res.json({ok: true, added, empty, tab});
    } catch (e) {
      functions.logger.warn("retreatSheetCheck failed", e);
      res.status(400).json({error: friendly(e), serviceAccount: sa});
    }
  },
);
