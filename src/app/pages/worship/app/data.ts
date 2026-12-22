// 콘티온 웹(2026-12-16) — 데이터 읽기 · 쓰기
// 폰 앱(stayon_worship, lib/core/cloud.dart)과 같은 Firestore 자리 · 같은 칸 이름을 씀 → 폰과 웹이 같은 콘티를 봄.
//  - worship_users/{uid}: 항상 merge로만 씀(폰 알림 토큰 fcmTokens가 같이 들어 있음)
//  - 콘티(setlists) · 악보(sheets): 앱처럼 문서 통째로 씀(set, merge 없음)
//  - notices 컬렉션에 쓰면 팀원 폰에 실제 알림이 감 — 알림 보내기를 고른 경우에만 씀
import {
  doc, getDoc, setDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, arrayUnion,
  Timestamp, addDoc, updateDoc, writeBatch, getDocs, deleteDoc,
} from "firebase/firestore";
import { db } from "../../../../firebase";
import type { User } from "firebase/auth";

export type Part = "인도" | "건반" | "기타" | "베이스" | "드럼" | "싱어" | "음향";
export const PARTS: Part[] = ["인도", "싱어", "건반", "기타", "베이스", "드럼"]; // 흐름도 "팀 만들기" 순서

export interface Me { nickname?: string; teamId?: string; teamIds?: string[]; mode?: string; start?: string; termsAgreedAt?: unknown; kakaoEmail?: string; kakaoNickname?: string } // termsAgreedAt: 소셜 가입 첫 화면 판단(2026-12-21)
export interface Team { id: string; name: string; church: string; leaderUid: string; inviteCode: string; schedule?: Schedule }
export interface Member { uid: string; name: string; part: string; leader: boolean; canPost?: boolean; joinedAt?: Timestamp | null }
export interface Song { title: string; origKey: string; key: string; note: string; isNew: boolean; hasSheet: boolean; sheetId?: string; form: string[] }
export interface Setlist { id: string; title: string; when: Date; songs: Song[]; who: Record<string, string | null>; playlist: string }
export interface Chord { name: string; x0: number; x1: number; y: number; h: number; unsure?: boolean; alts?: string[] }
export interface SheetPage { url: string; width: number; height: number; chords: Chord[]; analyzed: boolean }
export interface Sheet { id: string; title: string; by: string; origKey: string; key: string; pages: SheetPage[]; updatedAt?: Date }
export interface BoardPost { id: string; title: string; body: string; pinned: boolean; authorUid: string; authorName: string; createdAt?: Date }
export interface Service { id: string; name: string; repeat: "weekly" | "biweekly" | "monthly"; weekday: number; nth: number; hour: number; minute: number; start: string }
export interface Extra { id: string; date: string; name: string; hour: number; minute: number }
export interface Schedule { services: Service[]; extras: Extra[]; offs: string[] }

const meRef = (uid: string) => doc(db, "worship_users", uid);
const teamRef = (t: string) => doc(db, "worship_teams", t);

// 표시 이름: 앱 닉네임 → 가입 이름 → 이메일 앞부분 (cloud.dart:55-60)
// (2026-12-16) 개발 확인용 가짜 화면(?wrdemo)에서는 실제 데이터에 절대 쓰지 않음
const noDemo = () => { if (import.meta.env.DEV && /wrdemo/.test(window.location.search)) throw new Error("demo: 저장 안 함"); };

export const nameOf = (u: User, me?: Me | null) => (me?.nickname || u.displayName || (u.email || "").split("@")[0] || "나").trim();

export async function loadMe(uid: string): Promise<Me> {
  const s = await getDoc(meRef(uid));
  return (s.exists() ? s.data() : {}) as Me;
}

// 앱을 열 때 어느 팀으로 들어갈지(cloud.dart:100-130): start 설정 → teamId → teamIds 첫 번째
export function pickStartTeam(me: Me): { teamId: string | null; personal: boolean } {
  const ids = Array.from(new Set([...(me.teamIds || []), ...(me.teamId ? [me.teamId] : [])]));
  if (me.start === "personal") return { teamId: me.teamId || ids[0] || null, personal: true };
  if (me.start?.startsWith("team:")) {
    const id = me.start.slice(5);
    if (ids.includes(id)) return { teamId: id, personal: false };
  }
  return { teamId: me.teamId || ids[0] || null, personal: false };
}

export function watchTeam(teamId: string, cb: (t: Team | null) => void, onErr?: (e: unknown) => void) {
  return onSnapshot(teamRef(teamId), (s) => cb(s.exists() ? ({ id: s.id, ...(s.data() as Omit<Team, "id">) }) : null), onErr);
}
export function watchMembers(teamId: string, cb: (m: Member[]) => void, onErr?: (e: unknown) => void) {
  return onSnapshot(collection(teamRef(teamId), "members"), (qs) => {
    cb(qs.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Member, "uid">) })));
  }, onErr);
}

// 역할: 팀 주인(leaderUid) 또는 members.leader=true → 인도자 (cloud.dart:385-398)
export const isLeader = (team: Team | null, members: Member[], uid: string) =>
  !!team && (team.leaderUid === uid || !!members.find((m) => m.uid === uid)?.leader);
export const roleLabel = (team: Team | null, members: Member[], uid: string) => {
  if (!team) return "개인용";
  if (isLeader(team, members, uid)) return "인도자";
  const p = members.find((m) => m.uid === uid)?.part;
  return p ? `팀원(${p})` : "팀원";
};

// ── 팀 만들기 · 들어가기 ──────────────────────────────
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 0/O, 1/I 뺌(앱과 같음)
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => CODE_CHARS[n % CODE_CHARS.length]).join("");

export async function createTeam(u: User, me: Me | null, name: string, church: string, part: Part): Promise<string> {
  noDemo();
  // 웹은 다른 팀 코드와 겹치는지 한 번 확인(앱은 확인 없음 — 겹치면 남의 초대가 덮이므로)
  let code = newCode();
  for (let i = 0; i < 5 && (await getDoc(doc(db, "worship_invites", code))).exists(); i++) code = newCode();
  const ref = doc(collection(db, "worship_teams"));
  const myName = nameOf(u, me);
  await setDoc(ref, { name, church, leaderUid: u.uid, inviteCode: code, createdAt: serverTimestamp() });
  await setDoc(doc(ref, "members", u.uid), { name: myName, part, leader: true, code, joinedAt: serverTimestamp() });
  await setDoc(doc(db, "worship_invites", code), { teamId: ref.id, teamName: name, church, inviter: myName, leaderUid: u.uid, createdAt: serverTimestamp() });
  await setDoc(meRef(u.uid), { teamId: ref.id, teamIds: arrayUnion(ref.id), mode: "team", updatedAt: serverTimestamp() }, { merge: true });
  return ref.id;
}

export interface Invite { code: string; teamId: string; team: string; church: string; inviter: string }
export async function findInvite(raw: string): Promise<Invite | null> {
  const code = raw.trim().toUpperCase();
  if (code.length < 4 || !/^[A-Z0-9]+$/.test(code)) return null;
  const s = await getDoc(doc(db, "worship_invites", code));
  if (!s.exists()) return null;
  const d = s.data();
  return { code, teamId: String(d.teamId || ""), team: String(d.teamName || ""), church: String(d.church || ""), inviter: String(d.inviter || "") };
}

export async function joinTeam(u: User, me: Me | null, inv: Invite) {
  noDemo();
  await setDoc(doc(teamRef(inv.teamId), "members", u.uid), { name: nameOf(u, me), part: "싱어", leader: false, code: inv.code, joinedAt: serverTimestamp() });
  await setDoc(meRef(u.uid), { teamId: inv.teamId, teamIds: arrayUnion(inv.teamId), mode: "team", updatedAt: serverTimestamp() }, { merge: true });
}

export async function switchTeam(uid: string, teamId: string) {
  noDemo();
  await setDoc(meRef(uid), { teamId, mode: "team", updatedAt: serverTimestamp() }, { merge: true });
}

// ── 콘티 ─────────────────────────────────────────────
// 문서 이름 = 예배 날짜·시각(한국 시간) YYYYMMDD-HHmm (cloud.dart:1269)
export function setlistId(d: Date) {
  const k = new Date(d.getTime() + 9 * 3600e3); // KST 성분
  const p = (n: number) => String(n).padStart(2, "0");
  return `${k.getUTCFullYear()}${p(k.getUTCMonth() + 1)}${p(k.getUTCDate())}-${p(k.getUTCHours())}${p(k.getUTCMinutes())}`;
}
export const spacePath = (uid: string, teamId: string | null) => (teamId ? ["worship_teams", teamId] : ["worship_users", uid]) as [string, string];

function toSong(x: Record<string, unknown>): Song {
  const origKey = String(x.origKey ?? "");
  return {
    title: String(x.title ?? ""), origKey, key: String(x.key ?? (origKey || "C")), note: String(x.note ?? ""),
    isNew: x.isNew === true, hasSheet: x.hasSheet !== false, sheetId: x.sheetId ? String(x.sheetId) : undefined,
    form: Array.isArray(x.form) ? (x.form as unknown[]).map(String) : [],
  };
}
export function toSetlist(id: string, d: Record<string, unknown>): Setlist {
  const w = d.when as Timestamp | undefined;
  return {
    id, title: String(d.title || "주일예배"), when: w?.toDate ? w.toDate() : new Date(),
    songs: Array.isArray(d.songs) ? (d.songs as Record<string, unknown>[]).map(toSong) : [],
    who: (d.who as Record<string, string | null>) || {}, playlist: String(d.playlist || ""),
  };
}
export function songToMap(s: Song) {
  const m: Record<string, unknown> = { title: s.title, origKey: s.origKey, key: s.key, note: s.note, isNew: s.isNew, hasSheet: s.hasSheet, form: s.form };
  if (s.sheetId) m.sheetId = s.sheetId;
  return m;
}
export async function saveSetlist(space: [string, string], s: Omit<Setlist, "id">, oldId?: string) {
  noDemo();
  const id = setlistId(s.when);
  await setDoc(doc(db, ...space, "setlists", id), {
    title: s.title.trim() || "주일예배", when: Timestamp.fromDate(s.when), songs: s.songs.map(songToMap),
    who: { 인도: null, 건반: null, 기타: null, 드럼: null, 싱어: null, ...s.who }, playlist: s.playlist, updatedAt: serverTimestamp(),
  });
  if (oldId && oldId !== id) await deleteDoc(doc(db, ...space, "setlists", oldId));
  return id;
}

const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
// 이번 주 콘티 = 오늘 0시 이후 가장 가까운 콘티 (cloud.dart:348-365)
export function watchThisWeek(space: [string, string], cb: (s: Setlist | null) => void) {
  const q = query(collection(db, ...space, "setlists"), where("when", ">=", Timestamp.fromDate(today0())), orderBy("when"), limit(1));
  return onSnapshot(q, (qs) => cb(qs.empty ? null : toSetlist(qs.docs[0].id, qs.docs[0].data())), () => cb(null));
}
// 1년 전 달 첫날부터 전부(달력 · 지난 콘티 · 다가오는 콘티)
export function watchSetlists(space: [string, string], cb: (s: Setlist[]) => void) {
  const from = new Date(); from.setFullYear(from.getFullYear() - 1, from.getMonth(), 1); from.setHours(0, 0, 0, 0);
  const q = query(collection(db, ...space, "setlists"), where("when", ">=", Timestamp.fromDate(from)), orderBy("when"));
  return onSnapshot(q, (qs) => cb(qs.docs.map((d) => toSetlist(d.id, d.data()))), () => cb([]));
}
export function watchSetlist(space: [string, string], id: string, cb: (s: Setlist | null) => void) {
  return onSnapshot(doc(db, ...space, "setlists", id), (s) => cb(s.exists() ? toSetlist(s.id, s.data()) : null), () => cb(null));
}

// ── 악보 ─────────────────────────────────────────────
export function toSheet(id: string, d: Record<string, unknown>): Sheet {
  const pages = Array.isArray(d.pages) ? (d.pages as Record<string, unknown>[]).map((p) => ({
    url: String(p.url || ""), width: Number(p.width) || 1000, height: Number(p.height) || 1400,
    chords: Array.isArray(p.chords) ? (p.chords as Record<string, unknown>[]).map((c) => ({
      name: String(c.name || "?"), x0: Number(c.x0) || 0, x1: Number(c.x1) || 0, y: Number(c.y) || 0, h: Number(c.h) || 10,
      unsure: c.unsure === true ? true : undefined, alts: Array.isArray(c.alts) ? (c.alts as unknown[]).map(String) : undefined,
    })) : [],
    analyzed: p.analyzed !== false,
  })) : [];
  const u = d.updatedAt as Timestamp | undefined;
  return { id, title: String(d.title || ""), by: String(d.by || ""), origKey: String(d.origKey || "C"), key: String(d.key || d.origKey || "C"), pages, updatedAt: u?.toDate ? u.toDate() : undefined };
}
export function watchSheets(space: [string, string], cb: (s: Sheet[]) => void) {
  const q = query(collection(db, ...space, "sheets"), orderBy("updatedAt", "desc"), limit(200));
  return onSnapshot(q, (qs) => cb(qs.docs.map((d) => toSheet(d.id, d.data()))), () => cb([]));
}
// 곡 → 악보: sheetId, 없으면 띄어쓰기 뺀 제목이 같은 악보 (app_state.dart:191-202)
export const sheetForSong = (song: Song, sheets: Sheet[]) => {
  if (song.sheetId) { const s = sheets.find((x) => x.id === song.sheetId); if (s) return s; }
  const t = song.title.replace(/\s+/g, "");
  return sheets.find((x) => x.title.replace(/\s+/g, "") === t) || null;
};

// ── 팀 공지(board) ───────────────────────────────────
export function watchBoard(teamId: string, cb: (p: BoardPost[]) => void) {
  const q = query(collection(teamRef(teamId), "board"), orderBy("createdAt", "desc"), limit(50));
  return onSnapshot(q, (qs) => {
    const list = qs.docs.map((d) => {
      const x = d.data(); const c = x.createdAt as Timestamp | undefined;
      return { id: d.id, title: String(x.title || ""), body: String(x.body || ""), pinned: x.pinned === true, authorUid: String(x.authorUid || ""), authorName: String(x.authorName || ""), createdAt: c?.toDate ? c.toDate() : undefined };
    });
    list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
    cb(list);
  }, () => cb([]));
}
// 공지 올리기: 고정이면 다른 고정은 풂(cloud.dart:312-317). push=true면 팀원 폰 알림(notices 컬렉션 — 실제 알림 감)
export async function postBoard(teamId: string, u: User, me: Me | null, title: string, body: string, pinned: boolean, push: boolean, others: BoardPost[]) {
  noDemo();
  if (pinned) {
    const b = writeBatch(db);
    others.filter((p) => p.pinned).forEach((p) => b.update(doc(teamRef(teamId), "board", p.id), { pinned: false }));
    await b.commit();
  }
  await addDoc(collection(teamRef(teamId), "board"), { title, body, pinned, authorUid: u.uid, authorName: nameOf(u, me), createdAt: serverTimestamp() });
  if (push) await addDoc(collection(teamRef(teamId), "notices"), { from: u.uid, fromName: nameOf(u, me), title: `📌 ${title}`, body, type: "setlist", at: serverTimestamp() });
}
export const updateBoard = (teamId: string, id: string, v: Partial<Pick<BoardPost, "title" | "body" | "pinned">>) => (noDemo(), 0) || updateDoc(doc(teamRef(teamId), "board", id), v);
export const deleteBoard = (teamId: string, id: string) => (noDemo(), 0) || deleteDoc(doc(teamRef(teamId), "board", id));

export { getDocs };

// ── 예배 일정 · 팀원 권한 · 내 팀 목록(2026-12-16) ─────────────
// 예배 일정: 팀 문서 schedule 칸에 통째로(merge) — cloud.dart saveSchedule
export const saveSchedule = (teamId: string, sc: Schedule) => (noDemo(), 0) ||
  setDoc(teamRef(teamId), { schedule: { services: sc.services, extras: sc.extras, offs: sc.offs } }, { merge: true });
export const newScheduleId = () => (Date.now() * 1000).toString(36);
// 인도자 지정 · 공지 쓰기 권한 · 내보내기 (cloud.dart setMemberLeader / setMemberCanPost / removeMember)
export const setMemberLeader = (teamId: string, uid: string, leader: boolean) => (noDemo(), 0) || setDoc(doc(teamRef(teamId), "members", uid), { leader }, { merge: true });
export const setMemberCanPost = (teamId: string, uid: string, on: boolean) => (noDemo(), 0) || setDoc(doc(teamRef(teamId), "members", uid), { canPost: on }, { merge: true });
export const removeMember = (teamId: string, uid: string) => (noDemo(), 0) || deleteDoc(doc(teamRef(teamId), "members", uid));
// 앱 첫 화면: 'personal' 또는 'team:팀ID' (cloud.dart saveStart)
export const saveStart = (uid: string, value: string) => (noDemo(), 0) || setDoc(meRef(uid), { start: value }, { merge: true });

export interface MyTeam { id: string; name: string; church: string; leader: boolean; count: number }
export async function loadMyTeams(uid: string, me: Me | null): Promise<MyTeam[]> {
  const ids = Array.from(new Set([...(me?.teamIds || []), ...(me?.teamId ? [me.teamId] : [])]));
  const out = await Promise.all(ids.map(async (id) => {
    try {
      const t = await getDoc(teamRef(id));
      if (!t.exists()) return null;
      const ms = await getDocs(collection(teamRef(id), "members"));
      const mine = ms.docs.find((d) => d.id === uid);
      if (!mine) return null; // 내보내진 팀
      const d = t.data();
      return { id, name: String(d.name || ""), church: String(d.church || ""), leader: d.leaderUid === uid || mine.data().leader === true, count: ms.size };
    } catch { return null; }
  }));
  return out.filter((x): x is MyTeam => !!x);
}

// ── 필기 읽기(2026-12-18) — 앱(lib/core/live.dart)이 저장한 필기를 웹 악보 위에 그대로 보여 줌(읽기만, 웹에서 쓰기는 아직 없음)
//  - 팀에 보이는 필기: worship_teams/{팀}/setlists/{콘티}/strokes  (song=곡 제목, page=쪽)
//  - 나만 보는 콘티 필기: worship_users/{나}/strokes  (setlist=콘티, song, page)
//  - 나만 보는 악보 필기(보관함 악보 보기): worship_users/{나}/strokes  (sheet=악보, page)
//  - pts: [x, y, x, y, …] 악보 그림 원래 크기 기준 좌표 · color: ARGB 숫자 · hl: 형광펜
export interface Ink { id: string; song: string; page: number; color: number; hl: boolean; pts: number[]; uid?: string; name?: string; shared?: boolean }
const toInk = (id: string, m: Record<string, unknown>, shared = false): Ink => ({
  id,
  uid: String(m.uid || ""),
  name: String(m.name || ""),
  shared,
  song: String(m.song || ""),
  page: Number(m.page) || 0,
  color: typeof m.color === "number" ? m.color : 0xFFF03E3E,
  hl: m.hl === true,
  pts: Array.isArray(m.pts) ? (m.pts as unknown[]).map(Number) : [],
});

export function watchSetlistInk(teamId: string | null, uid: string, setlistId: string, cb: (ink: Ink[]) => void) {
  let team: Ink[] = [];
  let mine: Ink[] = [];
  const emit = () => cb([...team, ...mine]);
  const off: Array<() => void> = [];
  if (teamId) {
    off.push(onSnapshot(collection(teamRef(teamId), "setlists", setlistId, "strokes"),
      (q) => { team = q.docs.map((d) => toInk(d.id, d.data(), true)); emit(); }, () => { team = []; emit(); }));
  }
  off.push(onSnapshot(query(collection(meRef(uid), "strokes"), where("setlist", "==", setlistId)),
    (q) => { mine = q.docs.map((d) => toInk(d.id, d.data())); emit(); }, () => { mine = []; emit(); }));
  return () => off.forEach((f) => f());
}

export function watchSheetInk(uid: string, sheetId: string, cb: (ink: Ink[]) => void) {
  return onSnapshot(query(collection(meRef(uid), "strokes"), where("sheet", "==", sheetId)),
    (q) => cb(q.docs.map((d) => toInk(d.id, d.data()))), () => cb([]));
}

// ── 필기 쓰기(2026-12-18) — 앱 Live.addStroke / removeStroke(lib/core/live.dart)와 같은 자리 · 같은 칸
//  - 팀 화면: 팀에 보이는 필기(worship_teams/{팀}/setlists/{콘티}/strokes) — 앱 기본값 "팀에 보이기"
//  - 개인 화면: 나만 보는 필기(worship_users/{나}/strokes, setlist 칸에 콘티 ID)
export const PEN_COLOR = 0xFFF03E3E; // 앱 펜 기본색(PenToolbar.colors.first)
const inkCol = (teamId: string | null, uid: string, setlistId: string) =>
  teamId ? collection(teamRef(teamId), "setlists", setlistId, "strokes") : collection(meRef(uid), "strokes");

export function addInk(teamId: string | null, uid: string, name: string, setlistId: string, x: { song: string; page: number; hl: boolean; pts: number[]; color?: number; id?: string }) {
  noDemo();
  const col = inkCol(teamId, uid, setlistId);
  const ref = x.id ? doc(col, x.id) : doc(col);
  void setDoc(ref, {
    uid, name, song: x.song, page: x.page, color: x.color ?? PEN_COLOR, hl: x.hl, pts: x.pts,
    ...(teamId ? {} : { setlist: setlistId }),
    at: serverTimestamp(),
  }).catch((e) => console.error("[필기] 저장 실패", e));
  return ref.id;
}

export function removeInk(k: Ink, teamId: string | null, uid: string, setlistId: string) {
  noDemo();
  const col = k.shared && teamId ? collection(teamRef(teamId), "setlists", setlistId, "strokes") : collection(meRef(uid), "strokes");
  void deleteDoc(doc(col, k.id)).catch((e) => console.error("[필기] 지우기 실패", e));
}

// ── 송폼 글자(2026-12-19) — 웹 전용. 앱 필기(strokes)와 겹치지 않게 notes에 따로 저장(앱은 아직 안 읽음)
//  - 팀 화면: worship_teams/{팀}/setlists/{콘티}/notes/{글자 ID}
//  - 개인 화면: worship_users/{나}/notes/{글자 ID} (setlist 칸에 콘티 ID)
//  - x, y: 악보 그림 원래 크기 기준 글자 칸 왼쪽 위 자리
export interface Note { id: string; song: string; page: number; text: string; x: number; y: number; bg?: string; size?: number; uid?: string; name?: string; shared?: boolean }
// 송폼 글자 크기(2026-12-19): 기본 크기에 곱하는 값 — 작게 · 보통 · 크게 · 아주 크게
export const NOTE_SIZES = [0.8, 1, 1.35, 1.8];
// 송폼 글자 배경색(2026-12-19): 칸 이름 → [배경, 글자색, 테두리]
export const NOTE_BG: Record<string, [string, string, string]> = {
  white: ["rgba(255,255,255,0.94)", "#191F28", "#191F28"],
  yellow: ["#FFF3BF", "#5C4400", "#F5C518"],
  blue: ["#E8F3FF", "#1B64DA", "#3182F6"],
  pink: ["#FFE3EC", "#C2255C", "#F06595"],
  green: ["#E6FCF5", "#087F5B", "#20C997"],
  ink: ["#191F28", "#FFFFFF", "#191F28"],
};
const toNote = (id: string, m: Record<string, unknown>, shared: boolean): Note => ({
  id, shared,
  uid: String(m.uid || ""), name: String(m.name || ""),
  song: String(m.song || ""), page: Number(m.page) || 0,
  text: String(m.text || ""), x: Number(m.x) || 0, y: Number(m.y) || 0,
  bg: typeof m.bg === "string" && NOTE_BG[m.bg] ? m.bg : "white",
  size: NOTE_SIZES.includes(Number(m.size)) ? Number(m.size) : 1,
});
const noteCol = (shared: boolean, teamId: string | null, uid: string, setlistId: string) =>
  shared && teamId ? collection(teamRef(teamId), "setlists", setlistId, "notes") : collection(meRef(uid), "notes");

export function watchSetlistNotes(teamId: string | null, uid: string, setlistId: string, cb: (n: Note[]) => void) {
  let team: Note[] = [];
  let mine: Note[] = [];
  const emit = () => cb([...team, ...mine]);
  const off: Array<() => void> = [];
  if (teamId) {
    off.push(onSnapshot(collection(teamRef(teamId), "setlists", setlistId, "notes"),
      (q) => { team = q.docs.map((d) => toNote(d.id, d.data(), true)); emit(); }, () => { team = []; emit(); }));
  }
  off.push(onSnapshot(query(collection(meRef(uid), "notes"), where("setlist", "==", setlistId)),
    (q) => { mine = q.docs.map((d) => toNote(d.id, d.data(), false)); emit(); }, () => { mine = []; emit(); }));
  return () => off.forEach((f) => f());
}

// 새로 만들기 · 고치기 · 되돌리기 모두 문서 통째로 씀. 돌려주는 값: 글자 ID
export function saveNote(teamId: string | null, uid: string, setlistId: string, n: Omit<Note, "id"> & { id?: string }) {
  noDemo();
  const shared = n.shared ?? !!teamId;
  const col = noteCol(shared, teamId, uid, setlistId);
  const ref = n.id ? doc(col, n.id) : doc(col);
  void setDoc(ref, {
    uid: n.uid || uid, name: n.name || "", song: n.song, page: n.page, text: n.text, x: n.x, y: n.y, bg: n.bg || "white", size: n.size || 1,
    ...(shared && teamId ? {} : { setlist: setlistId }),
    at: serverTimestamp(),
  }).catch((e) => console.error("[송폼] 저장 실패", e));
  return ref.id;
}

export function removeNote(n: Note, teamId: string | null, uid: string, setlistId: string) {
  noDemo();
  void deleteDoc(doc(noteCol(!!n.shared, teamId, uid, setlistId), n.id)).catch((e) => console.error("[송폼] 지우기 실패", e));
}

// ── 알림(2026-12-21) — 앱 cloud.dart sendNotice · loadInbox 와 같은 자리 · 같은 칸 ──
// 팀원에게 알리기: worship_teams/{팀}/notices 에 글을 남기면 서버 기능(worshipNoticePush, 앱 쪽)이 팀원 폰으로 보냄
export async function sendNotice(teamId: string, u: User, me: Me | null, title: string, body: string) {
  noDemo();
  await addDoc(collection(teamRef(teamId), "notices"), { from: u.uid, fromName: nameOf(u, me), title, body, type: "setlist", at: serverTimestamp() });
}
export interface InboxItem { type: "setlist" | "members"; title: string; body: string; at: Date }
// 알림함: 팀 notices 최근 30개 + 최근 60일 안에 들어온 팀원(나 빼고), 최근 것부터(cloud.dart loadInbox)
export async function loadInbox(teamId: string, uid: string): Promise<InboxItem[]> {
  const out: InboxItem[] = [];
  try {
    const ns = await getDocs(query(collection(teamRef(teamId), "notices"), orderBy("at", "desc"), limit(30)));
    ns.docs.forEach((d) => {
      const m = d.data(); const at = (m.at as Timestamp | undefined)?.toDate?.();
      if (at) out.push({ type: "setlist", title: String(m.title || "새 콘티가 올라왔어요"), body: String(m.body || ""), at });
    });
  } catch (e) { console.warn("[알림함] 콘티 알림 불러오기 실패:", e); }
  try {
    const from = Date.now() - 60 * 864e5;
    const ms = await getDocs(collection(teamRef(teamId), "members"));
    ms.docs.forEach((d) => {
      if (d.id === uid) return;
      const at = (d.data().joinedAt as Timestamp | undefined)?.toDate?.();
      if (!at || at.getTime() < from) return;
      out.push({ type: "members", title: `${String(d.data().name || "새 팀원")}님이 팀에 들어왔어요`, body: "팀원 목록에서 파트를 정해 주세요", at });
    });
  } catch (e) { console.warn("[알림함] 팀원 불러오기 실패:", e); }
  return out.sort((a, b) => b.at.getTime() - a.at.getTime());
}

// ── 함께 넘기기(2026-12-21) — 앱 lib/core/live.dart 와 같은 자리 · 같은 칸 ──
//   worship_teams/{팀}/live/session : active, now(지금 곡 번호), semis(곡별 키 반음), drawAll, leaderUid, leaderName, setlist(콘티 ID), keyMsg, startedAt, at
//   worship_teams/{팀}/live/session/viewers/{계정} : name, mode(following · alone · left), song(보는 곡 번호), at — 팀원이 5초마다
export interface LiveSession { active: boolean; now: number; semis: number[]; drawAll: boolean; leaderUid: string; leaderName: string; setlist?: string; keyMsg?: { by?: string; song?: string; from?: string; to?: string; id?: number } }
export interface LiveViewer { uid: string; name: string; mode: string; at?: Date; song?: number }
const sessionRef = (t: string) => doc(teamRef(t), "live", "session");
export function watchLive(teamId: string, cb: (s: LiveSession | null, offline: boolean) => void) {
  return onSnapshot(sessionRef(teamId), { includeMetadataChanges: true }, (d) => {
    const m = d.data();
    cb(m ? {
      active: m.active === true, now: Number(m.now) || 0,
      semis: Array.isArray(m.semis) ? (m.semis as unknown[]).map((v) => Number(v) || 0) : [],
      drawAll: m.drawAll !== false, leaderUid: String(m.leaderUid || ""), leaderName: String(m.leaderName || ""),
      setlist: typeof m.setlist === "string" ? m.setlist : undefined,
      keyMsg: m.keyMsg && typeof m.keyMsg === "object" ? m.keyMsg as LiveSession["keyMsg"] : undefined,
    } : null, d.metadata.fromCache);
  }, () => cb(null, true));
}
// 인도자: 시작(필기 권한 drawAll 은 지난번 그대로 — 안 씀)
export const liveStart = (teamId: string, v: { now: number; semis: number[]; leaderUid: string; leaderName: string; setlist: string }) =>
  setDoc(sessionRef(teamId), { active: true, ...v, startedAt: serverTimestamp(), at: serverTimestamp() }, { merge: true });
// 인도자: 곡 넘김 · 키 바꿈 · 필기 권한(조용히)
export const liveUpdate = (teamId: string, v: { now?: number; semis?: number[]; drawAll?: boolean; keyMsg?: { by: string; song: string; from: string; to: string } }) =>
  setDoc(sessionRef(teamId), {
    ...(v.now !== undefined ? { now: v.now } : {}), ...(v.semis ? { semis: v.semis } : {}),
    ...(v.drawAll !== undefined ? { drawAll: v.drawAll } : {}), ...(v.keyMsg ? { keyMsg: { ...v.keyMsg, id: Date.now() } } : {}),
    at: serverTimestamp(),
  }, { merge: true }).catch((e) => console.warn("[함께 넘기기] 상태 저장 실패:", e));
export const liveEnd = (teamId: string) =>
  setDoc(sessionRef(teamId), { active: false, at: serverTimestamp() }, { merge: true }).catch((e) => console.warn("[함께 넘기기] 끝내기 실패:", e));
// 팀원: "나 아직 있어요"(앱 Live.beat — 규칙이 song 을 막으면 이름 · 상태만)
let songRefused = false;
export async function liveBeat(teamId: string, uid: string, name: string, mode: "following" | "alone" | "left", song?: number) {
  const ref = doc(sessionRef(teamId), "viewers", uid);
  const base = { name, mode, at: serverTimestamp() };
  try { await setDoc(ref, { ...base, ...(song !== undefined && !songRefused ? { song } : {}) }); }
  catch (e) {
    if ((e as { code?: string })?.code === "permission-denied" && song !== undefined && !songRefused) {
      songRefused = true;
      await setDoc(ref, base).catch((e2) => console.warn("[함께 넘기기] 연결 신호 실패:", e2));
    } else console.warn("[함께 넘기기] 연결 신호 실패:", e);
  }
}
export function watchViewers(teamId: string, cb: (l: LiveViewer[]) => void) {
  return onSnapshot(collection(sessionRef(teamId), "viewers"), (q) => cb(q.docs.map((d) => {
    const m = d.data(); const at = (m.at as Timestamp | undefined)?.toDate?.();
    return { uid: d.id, name: String(m.name || "팀원"), mode: String(m.mode || "following"), at, song: typeof m.song === "number" ? m.song : undefined };
  })), () => cb([]));
}
// 15초 넘게 신호가 없거나 나갔으면 연결 끊김(앱 LiveViewer.online)
export const viewerOnline = (v: LiveViewer) => v.mode !== "left" && (!v.at || Date.now() - v.at.getTime() < 15000);
