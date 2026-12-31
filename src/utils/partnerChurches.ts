// (2026-12-29) "스테이온과 함께 하고 있는 교회"에 운영자가 직접 넣는 교회(맞춤형으로 만든 홈페이지 등)
// partnerChurches/list 문서 하나에 순서대로 저장. 규칙: 누구나 읽기 · 운영자만 쓰기(firestore.rules)
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

export interface PartnerChurch {
  id: string;
  churchName: string;
  url: string; // https:// 로 시작하는 교회 홈페이지 주소
  denomination: string; // 교단 id(denominations.ts) · 없으면 "none"
}

const ref = () => doc(db, "partnerChurches", "list");

export async function getPartnerChurches(): Promise<PartnerChurch[]> {
  const s = await getDoc(ref());
  const items = s.exists() ? (s.data().items as unknown[]) : [];
  return (Array.isArray(items) ? items : [])
    .map((x) => x as Partial<PartnerChurch>)
    .filter((x) => typeof x.churchName === "string" && x.churchName.trim() && typeof x.url === "string" && /^https?:\/\//i.test(x.url))
    .map((x) => ({ id: String(x.id || x.url), churchName: String(x.churchName).trim(), url: String(x.url).trim(), denomination: String(x.denomination || "none") }));
}

export async function savePartnerChurches(items: PartnerChurch[]) {
  await setDoc(ref(), { items, updatedAt: serverTimestamp() });
}

// 주소 정리: 앞뒤 빈칸 · https:// 없으면 붙임
export function normalizeUrl(v: string): string {
  const t = v.trim();
  if (!t) return "";
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export const hostOf = (u: string) => { try { return new URL(u).host.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
