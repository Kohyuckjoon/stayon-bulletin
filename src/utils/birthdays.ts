// 주보 "이번 달 생일"(2026-12-23) — 서버(birthdayThisMonth)가 한국 시간 이번 달 생일자 이름 · 날짜만 돌려줌
// 메뉴(보일지)와 생일 화면이 같은 결과를 같이 씀(교회마다 한 번만 부름)
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "../firebase";

type People = { name: string; day: number }[];
// (2026-12-23) months: 지난달 · 이번 달 · 다음 달(서버가 3개월만 보냄)
export type BirthdayMonth = { month: number; people: People; months?: { year: number; month: number; people: People }[] };
const cache = new Map<string, Promise<BirthdayMonth>>();

export function fetchBirthdayMonth(ownerUid: string): Promise<BirthdayMonth> {
  if (!ownerUid) return Promise.resolve({ month: 0, people: [] });
  let p = cache.get(ownerUid);
  if (!p) {
    p = httpsCallable<{ ownerUid: string }, BirthdayMonth>(getFunctions(auth.app, "asia-northeast3"), "birthdayThisMonth")({ ownerUid })
      .then((r) => ({ month: r.data.month || 0, people: Array.isArray(r.data.people) ? r.data.people : [], months: Array.isArray(r.data.months) ? r.data.months : undefined }))
      .catch(() => { cache.delete(ownerUid); return { month: 0, people: [] }; });
    cache.set(ownerUid, p);
  }
  return p;
}
