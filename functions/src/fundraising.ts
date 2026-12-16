/* eslint-disable max-len */
// 모금 프로젝트(러브링 등) 합계 계산 — 결제·정기결제·주보 함수와 완전히 별개.
// 성도가 "보냈어요"(donations 추가)하거나 담당자가 확인·반려·수정·삭제하면
// 다시 계산해서
//   fundraisers/{pid}.totals  { reported, confirmed, count, shown, random }
//   fundraisers/{pid}/wishes/{wid}.raised
//   fundraisers/{pid}.recent  { wishName, at }
//     (새 입금 알림일 때만 — 9:16 화면 "방금 ○○에 사랑이…")
// 를 씀. 이 칸들은 firestore.rules 에서 화면이 못 고치게 막혀 있어 서버(관리자 권한)만 씀.
// 게이지 기준(displayMode): instant = 대기+확인 모두 반영 / confirmed = 확인된 것만 반영
import * as admin from "firebase-admin";
import {
  onDocumentWritten,
  onDocumentUpdated,
} from "firebase-functions/v2/firestore";
import {logger} from "firebase-functions";
import {sendCustomerEmail} from "./utils/adminNotify";

const REGION = "asia-northeast3";

/**
 * 한 프로젝트의 합계·소원별 모인 금액을 다시 계산해서 저장.
 * @param {string} pid 프로젝트 id
 * @param {string | null} recentWishId 새로 들어온 입금 알림의 소원(최근 소식용)
 * @return {Promise<object | null>} 새 합계(입금 알림 메일에 씀)
 */
async function recompute(pid: string, recentWishId: string | null) {
  const db = admin.firestore();
  const pRef = db.doc(`fundraisers/${pid}`);
  const [pSnap, dSnap, wSnap] = await Promise.all([
    pRef.get(),
    pRef.collection("donations").get(),
    pRef.collection("wishes").get(),
  ]);
  if (!pSnap.exists) return null;
  const mode = pSnap.get("displayMode") === "confirmed" ?
    "confirmed" : "instant";
  let reported = 0;
  let confirmed = 0;
  let count = 0;
  const raised: Record<string, number> = {};
  dSnap.forEach((d) => {
    const x = d.data();
    if (x.status === "rejected") return;
    const amt = Number(x.amount) || 0;
    reported += amt;
    count += 1;
    if (x.status === "confirmed") confirmed += amt;
    const counts = mode === "confirmed" ? x.status === "confirmed" : true;
    if (counts) {
      const wid = String(x.wishId || "");
      raised[wid] = (raised[wid] || 0) + amt;
    }
  });
  const shown = Object.values(raised).reduce((a, b) => a + b, 0);

  const batch = db.batch();
  wSnap.forEach((w) => {
    const next = raised[w.id] || 0;
    if (Number(w.get("raised") || 0) !== next) {
      batch.update(w.ref, {raised: next});
    }
  });
  const patch: Record<string, unknown> = {
    totals: {reported, confirmed, count, shown, random: raised.random || 0},
  };
  if (recentWishId) {
    const wishName = recentWishId === "random" ?
      (pSnap.get("randomGift.label") || "랜덤 선물") :
      (wSnap.docs.find((w) => w.id === recentWishId)?.get("name") || "");
    if (wishName) {
      patch.recent = {
        wishName,
        at: admin.firestore.FieldValue.serverTimestamp(),
      };
    }
  }
  batch.update(pRef, patch);
  await batch.commit();
  // 목표 = 성도 화면에 보이는 소원들의 목표 합(관리 화면 "목표"와 같게)
  const goal = wSnap.docs
    .filter((w) => w.get("visible") !== false)
    .reduce((a, w) => a + (Number(w.get("goal")) || 0), 0);
  const wishNames: Record<string, string> = {
    random: String(pSnap.get("randomGift.label") || "랜덤 선물"),
  };
  wSnap.forEach((w) => {
    wishNames[w.id] = String(w.get("name") || "");
  });
  return {
    reported, confirmed, count, goal, wishNames,
    title: String(pSnap.get("title") || "모금"),
    churchName: String(pSnap.get("churchName") || ""),
  };
}

const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) =>
  ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"}[c] as string));

/**
 * 새 입금 알림 메일(2026-12-14) — 성도가 "보냈어요"를 누르면 이 프로젝트 담당자들에게.
 * 받는 사람: fundraisers/{pid}/meta/acl 의 ownerUid(그 계정 이메일) + managerEmails.
 * 은행 입금을 직접 보는 게 아니라 성도의 "보냈어요" 알림 기준.
 * @param {string} pid 프로젝트 id
 * @param {FirebaseFirestore.DocumentData} d 새 입금 알림
 * @param {object} t 새 합계(recompute 결과)
 */
async function notifyNewDonation(
  pid: string,
  d: FirebaseFirestore.DocumentData,
  t: NonNullable<Awaited<ReturnType<typeof recompute>>>
) {
  const db = admin.firestore();
  const acl = (await db.doc(`fundraisers/${pid}/meta/acl`).get()).data() || {};
  const emails = new Set<string>();
  ((acl.managerEmails || []) as unknown[]).forEach((e) => {
    const v = String(e || "").trim().toLowerCase();
    if (v.includes("@")) emails.add(v);
  });
  if (acl.ownerUid) {
    const u = await db.doc(`users/${acl.ownerUid}`).get().catch(() => null);
    const v = String(u?.get("email") || "").trim().toLowerCase();
    if (v.includes("@")) emails.add(v);
  }
  // 운영자 메일도 같이 받음(2026-12-15)
  emails.add("stayon.platform@gmail.com");
  const to = [...emails].slice(0, 10);
  if (to.length === 0) {
    logger.info("fundraiser notify: no recipients", {pid});
    return;
  }
  const amount = Number(d.amount) || 0;
  const name = String(d.name || "").trim();
  const who = name ?
    (d.anonymous ? `${name} (성도 화면엔 익명으로 표시)` : name) :
    "익명";
  const wish = t.wishNames[String(d.wishId || "")] || "-";
  const pct = t.goal > 0 ? Math.round((t.reported / t.goal) * 100) : 0;
  const now = new Date().toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
  const url = `https://bulletin.stayon-platform.com/admin/fundraising/${pid}#monitor`;
  const row = (k: string, v: string, strong = false) =>
    `<tr><td style="padding:10px 0;color:#8B95A1;font-size:14px;width:110px">${k}</td>` +
    `<td style="padding:10px 0;color:#191F28;font-size:15px;${strong ? "font-weight:800" : ""}">${v}</td></tr>`;
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif;max-width:520px;margin:0 auto;padding:24px">
  <p style="margin:0;color:#3182F6;font-size:13px;font-weight:700">${esc(t.churchName)} · ${esc(t.title)}</p>
  <h1 style="margin:8px 0 4px;font-size:22px;color:#191F28">새 입금 알림이 왔어요</h1>
  <p style="margin:0 0 20px;color:#4E5968;font-size:14px">${esc(who)}님이 <b>${won(amount)}</b>을 보냈다고 알려 주셨어요.</p>
  <table style="width:100%;border-collapse:collapse;border-top:1px solid #E5E8EB;border-bottom:1px solid #E5E8EB">
    ${row("입금자", esc(who), true)}
    ${row("보낸 금액", won(amount), true)}
    ${row("소원 항목", esc(wish))}
    ${row("알린 시각", now)}
  </table>
  <div style="margin:20px 0;padding:18px;border-radius:14px;background:#F2F4F6">
    <p style="margin:0;color:#4E5968;font-size:13px">지금까지 모인 금액 (${t.count}건)</p>
    <p style="margin:6px 0 0;font-size:24px;font-weight:800;color:#191F28">${won(t.reported)}` +
    (t.goal > 0 ? ` <span style="font-size:14px;color:#8B95A1;font-weight:600">/ 목표 ${won(t.goal)} · ${pct}%</span>` : "") +
    `</p>
    <p style="margin:6px 0 0;color:#8B95A1;font-size:13px">재정부 확인 완료 ${won(t.confirmed)}</p>
  </div>
  <a href="${url}" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#191F28;color:#fff;font-weight:700;font-size:15px;text-decoration:none">관리 화면에서 확인하기</a>
  <p style="margin:16px 0 0;color:#8B95A1;font-size:12px;line-height:1.6">은행 입금을 직접 확인한 것이 아니라, 성도가 "보냈어요"를 누른 알림이에요. 실제 입금은 통장에서 확인한 뒤 관리 화면에서 [확인]을 눌러 주세요.</p>
</div>`;
  await sendCustomerEmail(
    to.join(","),
    `[러브링] ${who}님 ${won(amount)} 입금 알림 · 누적 ${won(t.reported)}`,
    html
  );
}

// 입금 알림이 추가·수정·삭제될 때
export const fundraiserTotals = onDocumentWritten(
  {document: "fundraisers/{pid}/donations/{did}", region: REGION},
  async (event) => {
    const before = event.data?.before;
    const after = event.data?.after;
    const isNew = !before?.exists && !!after?.exists;
    const wishId = isNew ? String(after?.get("wishId") || "") : null;
    const t = await recompute(event.params.pid, wishId || null);
    // (2026-12-14) 새 입금 알림이면 담당자들에게 메일
    if (isNew && t && after) {
      try {
        await notifyNewDonation(event.params.pid, after.data() || {}, t);
      } catch (e) {
        logger.error("fundraiser notify email failed", e);
      }
    }
  }
);

// 담당자가 게이지 기준(즉시/확인 후)을 바꿨을 때 — 그 칸이 바뀐 경우에만(자기 자신이 쓴 totals 변경엔 반응 안 함)
export const fundraiserModeChange = onDocumentUpdated(
  {document: "fundraisers/{pid}", region: REGION},
  async (event) => {
    const b = event.data?.before.get("displayMode");
    const a = event.data?.after.get("displayMode");
    if (b === a) return;
    await recompute(event.params.pid, null);
  }
);
