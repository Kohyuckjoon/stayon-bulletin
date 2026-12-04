/* eslint-disable max-len */
import {onDocumentCreated} from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";
import * as crypto from "crypto";
import {sendAdminEmail} from "./utils/adminNotify";

// 편집자 가입 알림(2026-12-02)
// 편집자 계정(users/{uid}.accountType === "editor", 교회·부서 없이 공유받은 주보만 편집)이 생기면 운영자 메일:
//   "✍️ 시냇가에심은교회 장년부의 초대로 홍길동님이 편집자로 가입했습니다"
// 초대한 부서는 화면이 보낸 값을 믿지 않고, 서버가 bulletinShares(이메일 해시)에서 직접 찾음.
// 일반 교회 가입(JOIN 메일)은 예전 그대로 — 여기서는 편집자 계정만 처리하고 나머지는 바로 끝냄

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"}[c] as string));

export const onEditorJoin = onDocumentCreated(
  {document: "users/{uid}"},
  async (event) => {
    const u = event.data?.data();
    if (!u || u.accountType !== "editor") return;
    const db = admin.firestore();
    const email = String(u.email || "").trim().toLowerCase();
    const name = String(u.userName || "이름 미입력");
    try {
      const h = crypto.createHash("sha256").update(email, "utf8").digest("hex");
      const shares = email ? await db.collection("bulletinShares").where("editorHashes", "array-contains", h).get() : null;
      const inviters = await Promise.all((shares?.docs || []).map(async (d) => {
        const s = d.data();
        const ownerUid = String(s.ownerUid || d.id);
        const o = (await db.collection("users").doc(ownerUid).get()).data() || {};
        return {
          label: [o.churchName || s.churchName, o.department || s.department].filter(Boolean).join(" ") || "이름 미등록 교회",
          ownerName: String(o.userName || ""),
          ownerEmail: String(o.email || ""),
        };
      }));
      const who = inviters.length ? inviters.map((x) => x.label).join(", ") : "(초대한 부서를 찾지 못함)";
      const title = `✍️ ${who}의 초대로 ${name}님이 편집자로 가입했습니다`;
      const row = (k: string, v: string) =>
        `<tr><td style="padding:9px 0;border-top:1px solid #f2f4f6;font-size:13px;color:#8b95a1;width:110px">${esc(k)}</td>` +
        `<td style="padding:9px 0;border-top:1px solid #f2f4f6;font-size:14px;color:#333d4b;font-weight:600">${esc(v || "-")}</td></tr>`;
      const inviterRows = inviters.map((x) => row("초대한 부서", `${x.label}${x.ownerName ? ` · ${x.ownerName}` : ""}${x.ownerEmail ? ` (${x.ownerEmail})` : ""}`)).join("");
      const html =
        "<div style=\"background:#f2f4f6;padding:30px 15px;font-family:sans-serif\">" +
        "<div style=\"max-width:520px;margin:0 auto;background:#fff;border-radius:24px;padding:32px\">" +
        "<div style=\"width:40px;height:4px;background:#7C3AED;margin-bottom:20px\"></div>" +
        `<h2 style="font-size:20px;margin:0 0 6px;line-height:1.4">${esc(title)}</h2>` +
        "<p style=\"margin:0 0 18px;font-size:13px;color:#8b95a1\">교회·부서 없이 공유받은 주보만 편집하는 계정이에요(요금·결제 없음).</p>" +
        "<table style=\"width:100%;border-collapse:collapse\">" +
        inviterRows +
        row("가입자 성함", name) +
        row("연락처", String(u.phone || "")) +
        row("이메일", email) +
        row("가입 일시", new Date().toLocaleString("ko-KR", {timeZone: "Asia/Seoul"})) +
        "</table></div></div>";
      await sendAdminEmail(`[STAYON 편집자 가입] ${title}`, html);
      console.log(`[편집자 가입 알림] ${event.params.uid} · 초대 ${inviters.length}곳`);
    } catch (e) {
      console.error("[편집자 가입 알림 실패]", event.params.uid, e);
    }
  }
);
