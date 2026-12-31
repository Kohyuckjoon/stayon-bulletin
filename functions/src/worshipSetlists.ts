/* eslint-disable max-len */
// /super > 콘티 현황(2026-12-25, 운영자만, 읽기만 — 아무것도 고치거나 지우지 않음)
// 앱(stayon_worship cloud.dart)·웹이 쓰는 자리 그대로 읽음
//  - 팀 콘티: worship_teams/{팀}/setlists/{날짜}   · 개인 콘티: worship_users/{uid}/setlists/{날짜}
//  - 악보: worship_teams/{팀}/sheets · worship_users/{uid}/sheets
//  - 필기 · 글자 메모(팀에 보이는 것): worship_teams/{팀}/setlists/{콘티}/strokes · notes
// 콘티 문서에는 "누가 만들었는지"가 없음(앱 _toMap) → 팀 콘티는 팀 단위로만 셈
// 곡 ↔ 악보 연결: sheetId → 없으면 같은 제목(띄어쓰기 무시) — 웹 보관함(Pages2 usage)과 같은 방식
import {onCall, HttpsError} from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

const REGION = "asia-northeast3";
// firestore.rules의 isOperator()와 같은 목록
const OPERATORS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];

const iso = (v: unknown): string => {
  const t = v as {toDate?: () => Date} | null | undefined;
  return t && typeof t.toDate === "function" ? t.toDate().toISOString() : "";
};
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const ko = (s: string) => s.replace(/\s+/g, "").toLowerCase();

// 경로 worship_teams/{id}/... 또는 worship_users/{id}/... → 어느 공간인지
const spaceOf = (ref: admin.firestore.DocumentReference) => {
  const seg = ref.path.split("/");
  if (seg[0] === "worship_teams") return {kind: "team" as const, id: seg[1]};
  if (seg[0] === "worship_users") return {kind: "user" as const, id: seg[1]};
  return null;
};

type SheetInfo = {id: string; title: string; by: string; origKey: string; key: string; pages: number; thumb: string};

export const worshipSetlists = onCall({region: REGION, timeoutSeconds: 120, memory: "512MiB"}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 볼 수 있어요.");
  const db = admin.firestore();

  // 서로 기다릴 필요 없는 읽기는 한꺼번에 시작
  const [setSnap, sheetSnap, strokeSnap, noteSnap, teamSnap, userSnap] = await Promise.all([
    db.collectionGroup("setlists").get(),
    db.collectionGroup("sheets").get(),
    db.collectionGroup("strokes").select().get().catch(() => null),
    db.collectionGroup("notes").select().get().catch(() => null),
    db.collection("worship_teams").select("name", "church", "leaderUid").get(),
    db.collection("worship_users").select("nickname", "churchName").get(),
  ]);

  // 악보: 공간별로 id · 제목으로 찾기
  const sheetById = new Map<string, SheetInfo>(); // "team:팀/악보id"
  const sheetByTitle = new Map<string, SheetInfo>(); // "team:팀/제목"
  const sheetCount = new Map<string, number>(); // "team:팀"
  sheetSnap.docs.forEach((d) => {
    const sp = spaceOf(d.ref);
    if (!sp || d.ref.parent.parent?.parent.id !== (sp.kind === "team" ? "worship_teams" : "worship_users")) return;
    const x = d.data();
    const pages = Array.isArray(x.pages) ? (x.pages as Array<Record<string, unknown>>) : [];
    const origKey = str(x.origKey) || "C";
    const info: SheetInfo = {
      id: d.id, title: str(x.title), by: str(x.by), origKey, key: str(x.key) || origKey,
      pages: pages.length, thumb: pages[0] && typeof pages[0].url === "string" ? pages[0].url : "",
    };
    const k = `${sp.kind}:${sp.id}`;
    sheetById.set(`${k}/${d.id}`, info);
    if (info.title && !sheetByTitle.has(`${k}/${ko(info.title)}`)) sheetByTitle.set(`${k}/${ko(info.title)}`, info);
    sheetCount.set(k, (sheetCount.get(k) || 0) + 1);
  });

  // 팀 콘티 필기 · 메모 수: worship_teams/{팀}/setlists/{콘티}/strokes|notes/{id}
  const inkCount = (snap: admin.firestore.QuerySnapshot | null) => {
    const m = new Map<string, number>();
    snap?.docs.forEach((d) => {
      const seg = d.ref.path.split("/");
      if (seg.length === 6 && seg[0] === "worship_teams" && seg[2] === "setlists") {
        const k = `${seg[1]}/${seg[3]}`;
        m.set(k, (m.get(k) || 0) + 1);
      }
    });
    return m;
  };
  const strokes = inkCount(strokeSnap);
  const notes = inkCount(noteSnap);

  const teamInfo = new Map<string, {name: string; church: string; leaderUid: string}>();
  teamSnap.docs.forEach((d) => {
    const x = d.data();
    teamInfo.set(d.id, {name: str(x.name) || "이름 없는 팀", church: str(x.church), leaderUid: str(x.leaderUid)});
  });
  const userInfo = new Map<string, {name: string; church: string}>();
  userSnap.docs.forEach((d) => {
    const x = d.data();
    userInfo.set(d.id, {name: str(x.nickname), church: str(x.churchName)});
  });

  const setlists: Array<Record<string, unknown>> = [];
  const userIds = new Set<string>();
  setSnap.docs.forEach((d) => {
    const sp = spaceOf(d.ref);
    // 콘티온 자리(worship_teams/{id}/setlists · worship_users/{id}/setlists)만
    if (!sp || d.ref.path.split("/").length !== 4) return;
    const x = d.data();
    const k = `${sp.kind}:${sp.id}`;
    const songs = (Array.isArray(x.songs) ? (x.songs as Array<Record<string, unknown>>) : []).map((g) => {
      const title = str(g.title);
      const sheetId = str(g.sheetId);
      const byId = sheetId ? sheetById.get(`${k}/${sheetId}`) : undefined;
      const sheet = byId || (!sheetId && title ? sheetByTitle.get(`${k}/${ko(title)}`) : undefined) || null;
      const origKey = str(g.origKey);
      return {
        title, origKey, key: str(g.key) || origKey, note: str(g.note), isNew: g.isNew === true,
        form: Array.isArray(g.form) ? (g.form as unknown[]).map(String) : [],
        sheet, link: byId ? "id" : sheet ? "title" : sheetId ? "missing" : "",
      };
    });
    const whoRaw = (x.who && typeof x.who === "object" ? x.who : {}) as Record<string, unknown>;
    const who: Record<string, string> = {};
    Object.entries(whoRaw).forEach(([p, n]) => {
      if (str(n)) who[p] = str(n);
    });
    if (sp.kind === "user") userIds.add(sp.id);
    const t = sp.kind === "team" ? teamInfo.get(sp.id) : undefined;
    setlists.push({
      id: d.id, space: sp.kind, spaceId: sp.id,
      spaceName: sp.kind === "team" ? (t?.name || "지워진 팀") : (userInfo.get(sp.id)?.name || ""),
      church: sp.kind === "team" ? (t?.church || "") : (userInfo.get(sp.id)?.church || ""),
      title: str(x.title) || "예배", when: iso(x.when), updatedAt: iso(x.updatedAt),
      songs, who, playlist: str(x.playlist),
      strokes: sp.kind === "team" ? (strokes.get(`${sp.id}/${d.id}`) || 0) : null,
      notes: sp.kind === "team" ? (notes.get(`${sp.id}/${d.id}`) || 0) : null,
    });
  });

  // 개인 공간 주인 이름: 닉네임 없으면 로그인 계정(이름 → 이메일)
  const emails = new Map<string, string>();
  const ids = Array.from(userIds);
  for (let i = 0; i < ids.length; i += 100) {
    const r = await admin.auth().getUsers(ids.slice(i, i + 100).map((uid) => ({uid}))).catch(() => null);
    r?.users.forEach((u) => {
      emails.set(u.uid, u.email || "");
      if (!userInfo.get(u.uid)?.name && u.displayName) userInfo.set(u.uid, {name: u.displayName, church: userInfo.get(u.uid)?.church || ""});
    });
  }
  setlists.forEach((s) => {
    if (s.space === "user") {
      const uid = String(s.spaceId);
      s.spaceName = userInfo.get(uid)?.name || (emails.get(uid) || "").split("@")[0] || "이름 없음";
      s.email = emails.get(uid) || "";
    }
  });

  const teams = Array.from(teamInfo.entries()).map(([id, t]) => ({
    id, name: t.name, church: t.church, sheets: sheetCount.get(`team:${id}`) || 0,
    leaderName: userInfo.get(t.leaderUid)?.name || "",
  }));
  const users = ids.map((uid) => ({
    uid, name: userInfo.get(uid)?.name || (emails.get(uid) || "").split("@")[0] || "이름 없음",
    email: emails.get(uid) || "", church: userInfo.get(uid)?.church || "", sheets: sheetCount.get(`user:${uid}`) || 0,
  }));
  return {setlists, teams, users, at: new Date().toISOString()};
});
