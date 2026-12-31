import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { hasTierOrAbove } from "./subscriptionTier";

// 요금제별 기능 잠금 — 성도 주보 화면(2026-12-04)
// 교회 등급은 planTiers/{교회 uid}.status 에서 읽음(누구나 읽기, 서버 기능 mirrorPlanTier가 users.status를 복사).
// 등급을 못 알아내면(아직 복사 전 등) 예전처럼 다 보여 줌 — 유료 교회 화면이 비는 것보다 낫기 때문.
//
//  베이직(그 아래):   예배 정보·예배 순서·찬양(1곡)·말씀·교회 소식·지난 주보·헌금·나눔 질문
//  스탠다드부터:      교회 소개(로고·소개·표어·비전·사명)·섬기시는 분·중직자·담임목사 인사말·목회 칼럼
//                     오시는 길·SNS·찬양 더보기·반/셀 모임·수련회 배너
//                     일정표(2026-12-31 프로 → 스탠다드)
// 무료체험(active)·관리형(allinone)은 전부(hasTierOrAbove 기준)

const cache = new Map<string, Promise<string | undefined>>();

/** 교회 등급(status). 모르면 undefined → 전부 허용으로 취급 */
export function fetchPlanTier(uid: string | undefined | null): Promise<string | undefined> {
  if (!uid) return Promise.resolve(undefined);
  const hit = cache.get(uid);
  if (hit) return hit;
  const p = (async () => {
    try {
      const snap = await getDoc(doc(db, "planTiers", uid));
      if (snap.exists()) return String(snap.data()?.status ?? "");
    } catch { /* 규칙 배포 전 등 — 아래로 */ }
    try {
      // 교회 본인·운영자·공유받은 편집자는 회원 정보를 직접 읽을 수 있음
      const u = await getDoc(doc(db, "users", uid));
      if (u.exists()) return String(u.data()?.status ?? "");
    } catch { /* 로그인 안 한 성도는 못 읽음 */ }
    return undefined;
  })();
  cache.set(uid, p);
  return p;
}

export const planAllows = (status: string | undefined, min: "standard" | "pro") =>
  status === undefined ? true : hasTierOrAbove(status, min);

/** 등급에 맞지 않는 칸을 비운 주보(원본은 그대로). _noStd: 스탠다드 미만 표시(메뉴·수련회 배너가 봄) */
export function gateBulletin<T extends Record<string, any> | null>(b: T, status: string | undefined): T {
  if (!b) return b;
  const out: Record<string, any> = { ...b };
  if (!planAllows(status, "standard")) {
    Object.assign(out, {
      _noStd: true,
      // 교회 소개
      churchLogoEnabled: false, churchLogo: "",
      churchIntroEnabled: false, churchIntro: "", churchImage: "",
      churchVisionEnabled: false, churchVision: "",
      churchMissionEnabled: false, churchMission: "",
      mottoEnabled: false, mottoText: "", mottoReference: "",
      // 섬기시는 분 · 중직자 · 인사말 · 칼럼
      seniorPastorEnabled: false, seniorPastor: {},
      ministersEnabled: false, ministers: [],
      officersEnabled: false, officers: [],
      pastorGreetingEnabled: false, pastorGreeting: {},
      pastoralColumnsEnabled: false,
      // 오시는 길 · SNS
      addressEnabled: false, churchAddress: "", churchAddressDetail: "", locationImage: "",
      snsEnabled: false, snsInstagram: "", snsNaverBlog: "", snsThreads: "", snsBand: "",
      youtubeChannelUrl: "", youtubeChannelName: "", youtubeChannelThumbnail: "",
      // 찬양 더보기 · 반/셀 모임
      extraHymnsEnabled: false, extraHymns: [],
      cellPlanId: "",
      // 일정표(2026-12-31 프로 → 스탠다드)
      scheduleImages: [],
    });
  }
  return out as T;
}
