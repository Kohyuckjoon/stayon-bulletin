// 콘티온 웹(2026-12-16) — 데이터 읽기 · 쓰기
// 폰 앱(stayon_worship, lib/core/cloud.dart)과 같은 Firestore 자리 · 같은 칸 이름을 씀 → 폰과 웹이 같은 콘티를 봄.
//  - worship_users/{uid}: 항상 merge로만 씀(폰 알림 토큰 fcmTokens가 같이 들어 있음)
//  - 콘티(setlists) · 악보(sheets): 앱처럼 문서 통째로 씀(set, merge 없음)
//  - notices 컬렉션에 쓰면 팀원 폰에 실제 알림이 감 — 알림 보내기를 고른 경우에만 씀
import {
  doc, getDoc, setDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, arrayUnion,
  Timestamp, addDoc, updateDoc, writeBatch, getDocs, deleteDoc, increment, runTransaction, arrayRemove, deleteField,
} from "firebase/firestore";
import { db, storage } from "../../../../firebase";
import { ref as storageRef, listAll, deleteObject, type StorageReference } from "firebase/storage"; // (2026-12-26) 팀 삭제
import type { User } from "firebase/auth";

export type Part = "인도" | "건반" | "기타" | "베이스" | "드럼" | "싱어" | "음향";
export const PARTS: Part[] = ["인도", "싱어", "건반", "기타", "베이스", "드럼", "음향"]; // (2026-12-26) 앱 partChoices 처럼 음향 추가 · // 흐름도 "팀 만들기" 순서

export interface Me { nickname?: string; realName?: string; // realName: 실명(선택, 2026-12-26)
  teamId?: string; teamIds?: string[]; mode?: string; start?: string; termsAgreedAt?: unknown; kakaoEmail?: string; kakaoNickname?: string; manualSeen?: boolean } // termsAgreedAt: 소셜 가입 첫 화면 판단(2026-12-21)
export interface Team { id: string; name: string; church: string; leaderUid: string; inviteCode: string; schedule?: Schedule }
export interface Member { uid: string; name: string; part: string; leader: boolean; canPost?: boolean; joinedAt?: Timestamp | null;
  canEditSetlist?: boolean; canDeleteSetlist?: boolean; canDraw?: boolean; realName?: string } // (2026-12-26) 인도자가 켜 주는 팀원 권한(앱 app_state.dart canEditSetlist · canDeleteSetlist · canDraw)
export interface Song { title: string; origKey: string; key: string; note: string; isNew: boolean; hasSheet: boolean; sheetId?: string; form: string[]; youtube?: string } // youtube: 곡마다 영상 주소(앱 2026-12-25 추가, 2026-12-26 웹도 지킴)
export interface Setlist { id: string; title: string; when: Date; songs: Song[]; who: Record<string, string | null>; playlist: string }
export interface Chord { name: string; x0: number; x1: number; y: number; h: number; unsure?: boolean; alts?: string[] }
export interface SheetPage { url: string; width: number; height: number; chords: Chord[]; analyzed: boolean }
export interface Sheet { id: string; title: string; by: string; origKey: string; key: string; pages: SheetPage[]; updatedAt?: Date }
export interface BoardPost { id: string; title: string; body: string; pinned: boolean; authorUid: string; authorName: string; createdAt?: Date; pinOrder?: number } // pinOrder: 고정 순서(앱 2026-12-23)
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

// (2026-12-26) 앱 Cloud._setInMyTeams: 내가 든 모든 팀의 내 팀원 문서에 같이 적기(한 팀이 실패해도 나머지는 계속)
export async function setInMyTeams(uid: string, me: Me | null, data: Record<string, unknown>, curTeam?: string | null) {
  noDemo();
  const ids = new Set([...(me?.teamIds || []), ...(me?.teamId ? [me.teamId] : []), ...(curTeam ? [curTeam] : [])]);
  for (const id of ids) await setDoc(doc(teamRef(id), "members", uid), data, { merge: true }).catch((e) => console.error(`[팀 ${id}] 이름 저장 실패`, e));
}
// (2026-12-26) 팀원 화면 이름: 실명이 있으면 실명, 없으면 닉네임(앱 memberTitle)
export const memberTitle = (m: { name: string; realName?: string }) => (m.realName || "").trim() || m.name;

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
    // (2026-12-26) 앱이 넣은 곡마다 유튜브 주소 — 예전엔 웹이 이 칸을 몰라서 웹에서 저장하면 지워졌음
    youtube: typeof x.youtube === "string" && x.youtube ? x.youtube : undefined,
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
  if (s.youtube) m.youtube = s.youtube; // (2026-12-26) 앱 _toMap 과 같게: 있을 때만 씀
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
// (2026-12-26) 콘티 지우기(앱 Cloud.removeSetlist) — 인도자 · 개인용 · '콘티 삭제' 권한 받은 팀원만 버튼이 보임
export async function removeSetlist(space: [string, string], id: string) {
  noDemo();
  await deleteDoc(doc(db, ...space, "setlists", id));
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
  // (2026-12-26) 앱에서 지운 악보(deleted: true 표시)는 숨김 — 앱 cloud.dart loadShelf 와 같게
  return onSnapshot(q, (qs) => cb(qs.docs.filter((d) => d.data().deleted !== true).map((d) => toSheet(d.id, d.data()))), () => cb([]));
}
// (2026-12-26) 악보 원래 키 정하기(앱 saveSongOrigKey → Cloud.saveSheet origKey · key)
export const saveSheetKey = (space: [string, string], id: string, origKey: string, key: string) => (noDemo(), 0) || updateDoc(doc(db, ...space, "sheets", id), { origKey, key, updatedAt: serverTimestamp() });
// (2026-12-26) 보관함 악보 지우기(앱 Cloud.deleteSheets): 진짜로 지우지 않고 '지운 표시'만(deleted · deletedAt · deletedBy) → 목록에서 숨김
//  사진 파일은 그대로 둠(앱과 같음). 200개씩 나눠 보냄
export async function deleteSheets(space: [string, string], ids: string[], uid: string) {
  noDemo();
  for (let i = 0; i < ids.length; i += 200) {
    const b = writeBatch(db);
    ids.slice(i, i + 200).forEach((id) => b.set(doc(db, ...space, "sheets", id), { deleted: true, deletedAt: serverTimestamp(), deletedBy: uid }, { merge: true }));
    await b.commit();
  }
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
      return { id: d.id, title: String(x.title || ""), body: String(x.body || ""), pinned: x.pinned === true, authorUid: String(x.authorUid || ""), authorName: String(x.authorName || ""), createdAt: c?.toDate ? c.toDate() : undefined, pinOrder: typeof x.pinOrder === "number" ? x.pinOrder : undefined };
    });
    list.sort(comparePosts);
    cb(list);
  }, () => cb([]));
}
// (2026-12-26) 앱 Cloud.comparePosts: 고정 먼저 → (고정 안) pinOrder 없는 것(옛 고정) 새 것부터 → pinOrder 작은 순 / 나머지는 새 것부터
function comparePosts(a: BoardPost, b: BoardPost) {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  if (a.pinned) {
    const ao = a.pinOrder, bo = b.pinOrder;
    if (ao == null && bo != null) return -1;
    if (ao != null && bo == null) return 1;
    if (ao != null && bo != null && ao !== bo) return ao - bo;
  }
  return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
}
// (2026-12-26) 공지 고정은 5개까지(앱 Cloud.maxPins). 가득 차면 "pinFull" → 화면에서 풀 공지를 고르게 함
export const MAX_PINS = 5;
async function pinnedNow(teamId: string) {
  const q = await getDocs(query(collection(teamRef(teamId), "board"), where("pinned", "==", true)));
  return q.docs.map((d) => ({ id: d.id, order: typeof d.data().pinOrder === "number" ? (d.data().pinOrder as number) : undefined }));
}
const topOrder = (pins: { order?: number }[]) => pins.reduce((m, p) => (p.order != null && p.order < m ? p.order : m), 0) - 1; // 맨 위
// 교회 이름 + 팀 이름(앱 appState.teamLabel): 교회 이름이 없거나 팀 이름이 이미 교회 이름으로 시작하면 팀 이름만
export const teamLabel = (t: { name: string; church?: string } | null) => {
  const c = (t?.church || "").trim(); const n = t?.name || "";
  return !c || n.startsWith(c) ? n : `${c} ${n}`;
};
// 공지 올리기 · 고치기(앱 Cloud.savePost). id가 있으면 고치기. unpinId: 고정 5개일 때 대신 풀 공지
// push=true면 팀원 폰 알림(notices 컬렉션 — 실제 알림 감). 제목은 앱처럼 "📌 교회 팀 · 제목"
export async function savePost(teamId: string, u: User, me: Me | null, o: { id?: string; title: string; body: string; pinned: boolean; wasPinned?: boolean; unpinId?: string; push?: boolean; label?: string }): Promise<"pinFull" | null> {
  noDemo();
  const col = collection(teamRef(teamId), "board");
  const data: Record<string, unknown> = { title: o.title, body: o.body, pinned: o.pinned };
  if (o.pinned && !o.wasPinned) {
    const pins = (await pinnedNow(teamId)).filter((p) => p.id !== o.id && p.id !== o.unpinId);
    if (pins.length >= MAX_PINS) return "pinFull";
    data.pinOrder = topOrder(pins);
  } else if (!o.pinned && o.wasPinned) data.pinOrder = deleteField();
  const b = writeBatch(db);
  if (o.id) b.update(doc(col, o.id), data);
  else b.set(doc(col), { ...data, authorUid: u.uid, authorName: nameOf(u, me), createdAt: serverTimestamp() });
  if (o.pinned && o.unpinId && o.unpinId !== o.id) b.update(doc(col, o.unpinId), { pinned: false, pinOrder: deleteField() });
  await b.commit();
  if (o.push) await addDoc(collection(teamRef(teamId), "notices"), { from: u.uid, fromName: nameOf(u, me), title: o.label ? `📌 ${o.label} · ${o.title}` : `📌 ${o.title}`, body: o.body, type: "setlist", at: serverTimestamp() });
  return null;
}
// (2026-12-26) 목록에서 고정 · 고정 풀기(앱 Cloud.setPinned)
export async function setPinned(teamId: string, id: string, pin: boolean, unpinId?: string): Promise<"pinFull" | null> {
  noDemo();
  const col = collection(teamRef(teamId), "board");
  const b = writeBatch(db);
  if (pin) {
    const pins = (await pinnedNow(teamId)).filter((p) => p.id !== id && p.id !== unpinId);
    if (pins.length >= MAX_PINS) return "pinFull";
    b.update(doc(col, id), { pinned: true, pinOrder: topOrder(pins) });
    if (unpinId) b.update(doc(col, unpinId), { pinned: false, pinOrder: deleteField() });
  } else b.update(doc(col, id), { pinned: false, pinOrder: deleteField() });
  await b.commit();
  return null;
}
// (2026-12-26) 앱 Cloud.savePinOrder: 고정 순서 저장(위에서부터 0, 1, 2 …)
export async function savePinOrder(teamId: string, ids: string[]) {
  noDemo();
  const col = collection(teamRef(teamId), "board");
  const b = writeBatch(db);
  ids.forEach((id, i) => b.update(doc(col, id), { pinOrder: i }));
  await b.commit();
}
// 예전 이름(다른 화면에서 씀): 새 공지 올리기
export const postBoard = async (teamId: string, u: User, me: Me | null, title: string, body: string, pinned: boolean, push: boolean) =>
  savePost(teamId, u, me, { title, body, pinned, push });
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
// (2026-12-26) 팀원 권한 켜기·끄기(앱 Cloud.setMemberPerm) — 콘티 수정 · 콘티 삭제 · 악보에 필기
export type PermField = "canEditSetlist" | "canDeleteSetlist" | "canDraw";
export const setMemberPerm = (teamId: string, uid: string, field: PermField, on: boolean) => (noDemo(), 0) || setDoc(doc(teamRef(teamId), "members", uid), { [field]: on }, { merge: true });
// (2026-12-26) 팀 넘기기(앱 Cloud.transferOwner): 받는 사람을 인도자로 올리고 팀 주인(leaderUid)을 바꿈. 나는 인도자로 남음
export async function transferOwner(teamId: string, myUid: string, toUid: string) {
  noDemo();
  const t = await getDoc(teamRef(teamId));
  if (!t.exists()) throw new Error("이미 지워진 팀이에요");
  if (t.data().leaderUid !== myUid) throw new Error("팀을 만든 사람만 넘길 수 있어요");
  await setDoc(doc(teamRef(teamId), "members", toUid), { leader: true }, { merge: true });
  await setDoc(doc(teamRef(teamId), "members", myUid), { leader: true }, { merge: true });
  await updateDoc(teamRef(teamId), { leaderUid: toUid });
}
// (2026-12-26) 팀 나가기(앱 Cloud.leaveTeam): 이 팀에 남긴 내 필기 · 함께 넘기기 기록 · 내 팀원 기록만 지움. 팀 악보 · 콘티는 그대로
// (2026-12-26) 앱 Cloud.deleteTeam: 만든 사람이 혼자 있을 때만. 콘티(+필기) → 악보 · 알림 → 함께 넘기기 기록 → 사진 → 초대 코드 → 팀원(나는 마지막) → 팀 → 내 정보
async function wipe(c: ReturnType<typeof collection>) {
  for (;;) {
    const q = await getDocs(query(c, limit(200)));
    if (q.empty) return;
    const b = writeBatch(db); q.docs.forEach((d) => b.delete(d.ref)); await b.commit();
  }
}
async function wipeFolder(r: StorageReference) {
  const l = await listAll(r);
  await Promise.all(l.items.map((i) => deleteObject(i).catch((e) => console.warn("[팀 삭제] 사진 지우기 실패", e))));
  for (const p of l.prefixes) await wipeFolder(p);
}
export async function deleteTeam(teamId: string, uid: string) {
  noDemo();
  const team = teamRef(teamId);
  const t = await getDoc(team);
  if (!t.exists()) throw new Error("이미 지워진 팀이에요");
  const d = t.data();
  if (d.leaderUid !== uid) throw new Error("팀을 만든 사람만 팀을 지울 수 있어요");
  const ms = await getDocs(collection(team, "members"));
  if (ms.docs.some((m) => m.id !== uid)) throw new Error("먼저 팀을 다른 인도자에게 넘겨주세요");
  const sets = await getDocs(collection(team, "setlists"));
  for (const x of sets.docs) {
    await wipe(collection(x.ref, "strokes"));
    await wipe(collection(x.ref, "notes")).catch((e) => console.warn("[팀 삭제] 송폼 글자 지우기 실패", e));
    await deleteDoc(x.ref);
  }
  await wipe(collection(team, "sheets"));
  await wipe(collection(team, "notices"));
  await wipe(collection(team, "board")).catch((e) => console.warn("[팀 삭제] 공지 지우기 실패", e));
  const live = doc(team, "live", "session");
  for (const name of ["viewers", "inking", "viewing"]) await wipe(collection(live, name));
  await deleteDoc(live);
  await wipeFolder(storageRef(storage, `worship_teams/${teamId}`)).catch((e) => console.warn("[팀 삭제] 사진 지우기 실패", e));
  const code = String(d.inviteCode || "");
  if (code) await deleteDoc(doc(db, "worship_invites", code)).catch((e) => console.warn("[팀 삭제] 초대 코드 지우기 실패", e));
  await deleteDoc(doc(team, "members", uid));
  await deleteDoc(team);
  const my = (await getDoc(meRef(uid))).data() || {};
  await setDoc(meRef(uid), {
    teamIds: arrayRemove(teamId),
    ...(my.teamId === teamId ? { teamId: deleteField() } : {}),
    ...(my.start === `team:${teamId}` ? { start: deleteField() } : {}),
  }, { merge: true });
}
export async function leaveTeam(teamId: string, uid: string) {
  noDemo();
  const t = await getDoc(teamRef(teamId));
  if (!t.exists()) throw new Error("이미 지워진 팀이에요");
  const owner = t.data().leaderUid;
  if (owner === uid) throw new Error("먼저 팀을 다른 인도자에게 넘겨주세요");
  const ms = await getDocs(collection(teamRef(teamId), "members"));
  const lead = (d: { id: string; data: () => Record<string, unknown> }) => d.data().leader === true || d.id === owner;
  const mine = ms.docs.find((d) => d.id === uid);
  const others = ms.docs.filter((d) => d.id !== uid);
  if (mine && lead(mine) && others.length && !others.some(lead)) throw new Error("먼저 다른 팀원에게 인도자를 넘겨주세요");
  const sets = await getDocs(collection(teamRef(teamId), "setlists"));
  for (const x of sets.docs) {
    const strokes = await getDocs(query(collection(x.ref, "strokes"), where("uid", "==", uid)));
    for (const k of strokes.docs) await deleteDoc(k.ref);
  }
  for (const name of ["viewers", "inking", "viewing"]) await deleteDoc(doc(teamRef(teamId), "live", "session", name, uid)).catch((e) => console.error("[팀 나가기] 실시간 기록 지우기 실패", e));
  await deleteDoc(doc(teamRef(teamId), "members", uid));
  const my = (await getDoc(meRef(uid))).data() || {};
  await setDoc(meRef(uid), {
    teamIds: arrayRemove(teamId),
    ...(my.teamId === teamId ? { teamId: deleteField() } : {}),
    ...(my.start === `team:${teamId}` ? { start: deleteField() } : {}),
  }, { merge: true });
}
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
export interface LiveSession { active: boolean; now: number; semis: number[]; drawAll: boolean; leaderUid: string; leaderName: string; setlist?: string; keyMsg?: { by?: string; song?: string; from?: string; to?: string; id?: number };
  // (2026-12-23) 앱 1.0.3과 같은 칸: 인도자가 보는 장(page, 0부터) · 그 장이 몇 번째 곡 것인지(pageSong) · 인도자 신호(leaderBeat · leaderBeatAt)
  page?: number; pageSong?: number; leaderBeat?: number; leaderBeatAt?: Date;
  /** (2026-12-23) 방이 마지막으로 바뀐 시각(곡 넘김 · 키 등) */
  at?: Date }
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
      ...liveExtra(m),
    } : null, d.metadata.fromCache);
  }, () => cb(null, true));
}
// (2026-12-23) 앱 LiveSession.fromMap 의 새 칸(옛 앱 방이면 없음)
const liveExtra = (m: Record<string, unknown>) => ({
  page: typeof m.page === "number" ? m.page : undefined,
  pageSong: typeof m.pageSong === "number" ? m.pageSong : undefined,
  leaderBeat: typeof m.leaderBeat === "number" ? m.leaderBeat : undefined,
  leaderBeatAt: (m.leaderBeatAt as Timestamp | undefined)?.toDate?.(),
  at: (m.at as Timestamp | undefined)?.toDate?.(),
});
// (2026-12-23) 인도자가 '같이 넘기기'를 누를 때 지금 방 상태를 한 번 봄(앱 Live.peek — 3초 안에 못 받으면 null)
export async function livePeek(teamId: string): Promise<LiveSession | null> {
  try {
    const d = await Promise.race([getDoc(sessionRef(teamId)), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 3000))]);
    const m = d.data();
    return m ? {
      active: m.active === true, now: Number(m.now) || 0, semis: [], drawAll: m.drawAll !== false,
      leaderUid: String(m.leaderUid || ""), leaderName: String(m.leaderName || ""), ...liveExtra(m),
    } : null;
  } catch (e) { console.warn("[함께 넘기기] 방 상태 보기 실패:", e); return null; }
}
// (2026-12-23) 인도자 신호가 살아 있는지(앱 Live.isFresh 와 같은 규칙)
//  - 신호 칸이 없으면(옛 앱 인도자) 살아 있음
//  - 지켜보는 동안 숫자가 바뀌었으면 마지막으로 바뀐 뒤 75초 안이면 살아 있음
//  - 아직 바뀌는 걸 못 봤으면 서버가 적은 leaderBeatAt 이 2분 안인지
let seenBeat: number | null = null; let changedAt = 0;
export function liveIsFresh(s: LiveSession): boolean {
  const b = s.leaderBeat;
  // (2026-12-23) 웹만: 신호 칸이 없는 방(옛 앱 인도자)도 30분 넘게 아무 움직임이 없으면 끝난 방으로 봄
  //  — 옛 앱을 끝내기 없이 닫으면 '넘기는 중'이 계속 남아 홈 띠가 안 사라지던 문제(앱은 그대로 보임)
  if (b === undefined) return !s.at || Math.abs(Date.now() - s.at.getTime()) < 30 * 60000;
  if (seenBeat !== null && b !== seenBeat) changedAt = Date.now();
  seenBeat = b;
  if (changedAt) return Date.now() - changedAt < 75000;
  if (!s.leaderBeatAt) return true;
  return Math.abs(Date.now() - s.leaderBeatAt.getTime()) < 120000;
}
// (2026-12-23) 인도자: 30초마다 신호(앱 Live.leaderBeat)
export const liveLeaderBeat = (teamId: string) =>
  setDoc(sessionRef(teamId), { leaderBeat: increment(1), leaderBeatAt: serverTimestamp() }, { merge: true }).catch((e) => console.warn("[함께 넘기기] 인도자 신호 실패:", e));
// (2026-12-23) 인도자: 보는 장 저장(앱 Live.updatePage) — 곡 넘김과 따로. 규칙이 막으면 그 뒤로 안 보냄
let pageRefused = false;
export async function liveUpdatePage(teamId: string, song: number, page: number) {
  if (pageRefused) return;
  try { await setDoc(sessionRef(teamId), { page, pageSong: song }, { merge: true }); }
  catch (e) {
    if ((e as { code?: string })?.code === "permission-denied") pageRefused = true;
    console.warn("[함께 넘기기] 장 저장 실패:", e);
  }
}
// 인도자: 시작(필기 권한 drawAll 은 지난번 그대로 — 안 씀)
export const liveStart = (teamId: string, v: { now: number; semis: number[]; leaderUid: string; leaderName: string; setlist: string }) =>
  setDoc(sessionRef(teamId), { active: true, ...v, startedAt: serverTimestamp(), leaderBeat: increment(1), leaderBeatAt: serverTimestamp(), at: serverTimestamp() }, { merge: true }); // (2026-12-23) 인도자 신호도 같이(앱 Live.start)
// 인도자: 곡 넘김 · 키 바꿈 · 필기 권한(조용히)
export const liveUpdate = (teamId: string, v: { now?: number; semis?: number[]; drawAll?: boolean; keyMsg?: { by: string; song: string; from: string; to: string } }) =>
  setDoc(sessionRef(teamId), {
    ...(v.now !== undefined ? { now: v.now } : {}), ...(v.semis ? { semis: v.semis } : {}),
    ...(v.drawAll !== undefined ? { drawAll: v.drawAll } : {}), ...(v.keyMsg ? { keyMsg: { ...v.keyMsg, id: Date.now() } } : {}),
    at: serverTimestamp(),
  }, { merge: true }).catch((e) => console.warn("[함께 넘기기] 상태 저장 실패:", e));
// (2026-12-23) 앱 Live.end 와 같게: 서버 방 인도자가 나일 때만 끔(다른 인도자가 이어받았으면 그대로 둠). 서버에 못 닿으면 그냥 끔
export async function liveEnd(teamId: string, me: string) {
  const ref = sessionRef(teamId);
  try {
    await runTransaction(db, async (tx) => {
      const d = await tx.get(ref);
      const lu = d.data()?.leaderUid;
      if (typeof lu === "string" && lu && lu !== me) return;
      tx.set(ref, { active: false, at: serverTimestamp() }, { merge: true });
    });
    return;
  } catch (e) { console.warn("[함께 넘기기] 끝내기 확인 실패 → 그냥 끔:", e); }
  await setDoc(ref, { active: false, at: serverTimestamp() }, { merge: true }).catch((e) => console.warn("[함께 넘기기] 끝내기 실패:", e));
}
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
// (2026-12-26) 앱 Live.viewing / watchViewing: 악보 보기를 연 동안 40초마다 "보는 중"(live/session/viewing/{계정})
export async function liveViewing(teamId: string, uid: string, name: string, setlist: string | null, on: boolean) {
  const ref = doc(sessionRef(teamId), "viewing", uid);
  try { if (on) await setDoc(ref, { name, setlist, at: serverTimestamp() }); else await deleteDoc(ref); }
  catch (e) { console.warn("[실시간] 보는 중 표시 실패:", e); }
}
export function watchViewing(teamId: string, me: string, setlist: string | null, cb: (at: Date[]) => void) {
  return onSnapshot(collection(sessionRef(teamId), "viewing"), (q) => cb(q.docs.filter((d) => d.id !== me && d.data().setlist === setlist).map((d) => (d.data().at as Timestamp | undefined)?.toDate?.() || new Date())), () => cb([]));
}
// 15초 넘게 신호가 없거나 나갔으면 연결 끊김(앱 LiveViewer.online)
export const viewerOnline = (v: LiveViewer) => v.mode !== "left" && (!v.at || Date.now() - v.at.getTime() < 15000);
