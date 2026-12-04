// 온라인 주보 ↔ 교회 홈페이지 "교회 정보" 연결 — 1단계: 항목마다 "어디서 언제 고쳤는지" 기록(2026-12-01)
//  - 저장 위치: infoSync/{교회 계정 uid} = { fields: { [항목]: { at, by, h_bulletin?, h_site? } } }
//  - 각 쪽이 저장할 때, 그 쪽 값이 지난번 그 쪽 값과 달라진 항목만 at(시각)·by(어느 쪽)를 새로 씀
//    (양쪽 값의 생김새가 달라서 서로 비교하지 않고, "그 쪽이 고쳤는지"만 봄)
//  - 처음 보는 항목은 기록만 해 두고 "고쳤다"고 하지 않음(at 없음)
//  - 2단계(다음 작업): 더 최근에 고친 쪽 내용을 반대쪽에 보여 주기 · 저장 전 확인 창
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { db } from "../firebase";

export type SyncSide = "bulletin" | "site";
export const SIDE_LABEL: Record<SyncSide, string> = { bulletin: "온라인 주보", site: "교회 홈페이지" };

// 양쪽에 다 있는 항목(연결표)
export const SHARED_KEYS = {
  logo: "교회 로고",
  address: "교회 주소",
  contact: "교회 전화 · 이메일",
  intro: "교회 소개",
  motto: "표어",
  vision: "비전",
  mission: "사명",
  pastor: "담임목사(이름 · 직분 · 사진)",
  greeting: "담임목사 인사말",
  worship: "예배 시간 · 장소",
  staff: "섬기는 분(교역자)",
  officers: "중직자",
  sns: "유튜브 · 인스타그램 · 네이버 밴드",
} as const;
export type SharedKey = keyof typeof SHARED_KEYS;

export type FieldStamp = { at?: Timestamp | null; by?: SyncSide; h_bulletin?: string; h_site?: string };
export type SyncDoc = { fields?: Partial<Record<SharedKey, FieldStamp>> };

const t = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

// 짧은 지문(같은 값이면 같은 글자) — 내용을 저장하지 않으려고 해시만 남김
function hash(v: unknown): string {
  const str = JSON.stringify(v ?? null);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return `${str.length.toString(36)}${(h >>> 0).toString(36)}`;
}

/** 온라인 주보(발행 내용) → 연결 항목 값 */
export function bulletinShared(b: any): Record<SharedKey, unknown> {
  const g = b?.pastorGreeting || {};
  const sp = b?.seniorPastor || {};
  return {
    logo: t(b?.churchLogo),
    address: [t(b?.churchAddress), t(b?.churchAddressDetail)],
    contact: [t(g.churchPhone), t(g.email)],
    intro: t(b?.churchIntro),
    motto: [t(b?.mottoText), t(b?.mottoReference)],
    vision: t(b?.churchVision),
    mission: t(b?.churchMission),
    pastor: [t(sp.name), t(sp.role), t(sp.photoUrl)],
    greeting: [t(g.greetingText), t(g.content)],
    worship: [arr(b?.sundayServices), b?.sundayEveningService ?? null, b?.midweekServices ?? null],
    staff: arr(b?.ministers).map((m) => [t(m?.role), t(m?.name), t(m?.phone), t(m?.photoUrl || m?.photoURL)]),
    officers: arr(b?.officers).map((o) => [t(o?.position), t(o?.name), t(o?.duty), t(o?.photoUrl)]),
    sns: [t(b?.youtubeChannelUrl), t(b?.snsInstagram), t(b?.snsBand)],
  };
}

/** 교회 홈페이지(편집 화면 저장 내용) → 연결 항목 값 */
export function siteShared(p: any): Record<SharedKey, unknown> {
  return {
    logo: t(p?.logoUrl),
    address: [t(p?.address), t(p?.locationDetail)],
    contact: [t(p?.phone), t(p?.email)],
    intro: t(p?.intro),
    motto: [t(p?.mottoText), t(p?.mottoReference)],
    vision: t(p?.vision),
    mission: t(p?.mission),
    pastor: [t(p?.pastor), t(p?.pastorRole), t(p?.pastorPhotoUrl)],
    greeting: [t(p?.pastorTagline), t(p?.pastorMessage)],
    worship: arr(p?.worshipServices).map((w) => [t(w?.group), t(w?.title), t(w?.time), t(w?.place), t(w?.note)]),
    staff: arr(p?.staffMembers).map((m) => [t(m?.role), t(m?.name), t(m?.phone), t(m?.photoUrl)]),
    officers: arr(p?.layLeaders).map((o) => [t(o?.role), t(o?.name), t(o?.department), t(o?.photoUrl)]),
    sns: [t(p?.youtubeLink), t(p?.instagramLink), t(p?.bandLink)],
  };
}

/** 저장할 때 부름: 그 쪽에서 달라진 항목만 "여기서 지금 고침"으로 기록. 실패해도 저장에는 영향 없음 */
export async function recordEdits(ownerId: string, side: SyncSide, values: Record<SharedKey, unknown>): Promise<SharedKey[]> {
  if (!ownerId) return [];
  const ref = doc(db, "infoSync", ownerId);
  const cur = ((await getDoc(ref)).data() as SyncDoc | undefined)?.fields || {};
  const hk = side === "bulletin" ? "h_bulletin" : "h_site";
  const up: Record<string, unknown> = {};
  const changed: SharedKey[] = [];
  (Object.keys(SHARED_KEYS) as SharedKey[]).forEach((k) => {
    const h = hash(values[k]);
    const prev = cur[k]?.[hk];
    if (prev === h) return;
    up[k] = prev === undefined
      ? { [hk]: h } // 처음 보는 값: 기록만
      : { [hk]: h, at: serverTimestamp(), by: side };
    if (prev !== undefined) changed.push(k);
  });
  if (Object.keys(up).length) await setDoc(ref, { fields: up, updatedAt: serverTimestamp() }, { merge: true });
  return changed;
}

/** 편집 화면에서 실시간으로 읽기 */
export function watchSync(ownerId: string, cb: (d: SyncDoc) => void): () => void {
  if (!ownerId) return () => {};
  return onSnapshot(doc(db, "infoSync", ownerId), (s) => cb((s.data() as SyncDoc) || {}), () => cb({}));
}

/** "12월 1일 오후 2:32" */
export function stampText(ts?: Timestamp | null): string {
  const d = ts?.toDate?.();
  if (!d) return "";
  const h = d.getHours();
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? "오전" : "오후"} ${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, "0")}`;
}
