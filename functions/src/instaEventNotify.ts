/* eslint-disable max-len */
import {onDocumentCreated} from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";
import {sendAdminEmail} from "./utils/adminNotify";

// 인스타 이미지 만들기 버튼 알림(2026-12-05).
// /admin/insta 에서 [내려받기]·[저장하기]·[온라인 주보에 적용하기]를 누르면 instaEvents/{id} 가 생김 → 운영자 메일.
// Gmail은 하루 보낼 수 있는 양이 정해져 있어서 같은 교회·같은 버튼은 10분에 한 번만 보냄
// (잠금 문서 instaNotifyLock/{교회 uid}_{버튼}). 기록 자체는 매번 남고 /super 인스타 이미지 화면에서 다 보임.
// 운영자가 직접 눌렀을 때(byOperator)는 메일 안 보냄.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"}[c] as string));
const ACTION_LABEL: Record<string, string> = {download: "내려받기", save: "저장하기", apply: "온라인 주보에 적용하기"};
const SIZE_LABEL: Record<string, string> = {feed: "피드 4:5", square: "정사각형 1:1", story: "스토리 9:16"};
const QUIET_MS = 10 * 60 * 1000;

export const onInstaEvent = onDocumentCreated(
  {document: "instaEvents/{eventId}"},
  async (event) => {
    const e = event.data?.data();
    if (!e || e.byOperator) return;
    const action = String(e.action || "");
    const ownerUid = String(e.ownerUid || "");
    if (!ownerUid || !ACTION_LABEL[action]) return;
    const db = admin.firestore();
    const lockRef = db.collection("instaNotifyLock").doc(`${ownerUid}_${action}`);
    const mine = await db.runTransaction(async (tx) => {
      const at = (await tx.get(lockRef)).data()?.at as admin.firestore.Timestamp | undefined;
      if (at && Date.now() - at.toMillis() < QUIET_MS) return false; // 10분 안에 이미 보냄
      tx.set(lockRef, {at: admin.firestore.Timestamp.now()});
      return true;
    });
    if (!mine) return;
    try {
      const user = (await db.collection("users").doc(ownerUid).get()).data() || {};
      const church = String(user.churchName || e.church || "이름 미등록 교회");
      const pages = Number(e.pages || 1);
      const what = `${String(e.layoutLabel || e.layout || "이미지")}${pages > 1 ? ` ${pages}장` : ""}`;
      const sizes = Array.isArray(e.sizes) && e.sizes.length ? e.sizes.map((k: string) => SIZE_LABEL[k] || k).join(", ") : (SIZE_LABEL[String(e.size)] || String(e.size || ""));
      const rows: [string, string][] = [
        ["교회", church],
        ["누른 버튼", ACTION_LABEL[action]],
        ["이미지", what],
        ["크기", sizes],
      ];
      if (action === "save" && e.name) rows.push(["저장 이름", `${String(e.name)}${e.overwrite ? " (덮어쓰기)" : ""}`]);
      if (action === "apply") rows.push(["적용한 주보", String(e.bulletinDate || e.bulletinId || "")]);
      const title = `📸 ${church} · ${what} · ${ACTION_LABEL[action]}`;
      const html =
        "<div style=\"background:#f2f4f6;padding:30px 15px;font-family:sans-serif\">" +
        "<div style=\"max-width:520px;margin:0 auto;background:#fff;border-radius:24px;padding:32px\">" +
        "<div style=\"width:40px;height:4px;background:#E1306C;margin-bottom:20px\"></div>" +
        `<h2 style="font-size:20px;margin:0 0 6px;line-height:1.4">${esc(title)}</h2>` +
        `<p style="margin:0 0 18px;font-size:13px;color:#8b95a1">${new Date().toLocaleString("ko-KR", {timeZone: "Asia/Seoul"})}</p>` +
        "<table style=\"width:100%;border-collapse:collapse\">" +
        rows.map(([k, v]) => `<tr><td style="padding:9px 0;border-top:1px solid #f2f4f6;font-size:13px;color:#8b95a1;width:96px">${esc(k)}</td><td style="padding:9px 0;border-top:1px solid #f2f4f6;font-size:14px;color:#333d4b;font-weight:600">${esc(v)}</td></tr>`).join("") +
        "</table>" +
        "<p style=\"margin:18px 0 0;font-size:12.5px;color:#8b95a1;line-height:1.6\">같은 교회가 같은 버튼을 10분 안에 또 누르면 메일은 다시 보내지 않아요. 전체 기록과 만든 이미지는 /super › 인스타 이미지에서 볼 수 있어요.</p>" +
        "<a href=\"https://bulletin.stayon-platform.com/super/insta\" style=\"display:inline-block;margin-top:14px;padding:10px 16px;border-radius:12px;background:#2563EB;color:#fff;font-size:13.5px;font-weight:700;text-decoration:none\">기록 보러 가기 →</a>" +
        "</div></div>";
      await sendAdminEmail(`[STAYON 인스타] ${title}`, html);
      console.log(`[인스타 알림] ${ownerUid} ${action}`);
    } catch (err) {
      console.error("[인스타 알림 실패]", ownerUid, action, err);
    }
  }
);
