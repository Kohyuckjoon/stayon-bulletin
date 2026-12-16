import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "../firebase";

// 운영자 강제 탈퇴(2026-12-15) — functions/src/removeMember.ts
export const REMOVED_HELP = "추가 문의 사항은 1:1 플러스 친구로 해주세요.";
export const REMOVED_MSG = `운영자에 의해 탈퇴되었어요. 회원정보가 삭제됩니다. ${REMOVED_HELP}`;

const call = <I, O>(name: string) => httpsCallable<I, O>(getFunctions(auth.app, "asia-northeast3"), name);

// 운영자에 의해 탈퇴된 이메일인지(가입·로그인 화면). 확인이 안 되면 false(가입·로그인은 그대로 진행)
export async function isRemovedEmail(email: string): Promise<boolean> {
  const e = email.trim();
  if (!e) return false;
  // 개발 서버 전용 미리보기(2026-12-15): removed-test@ 로 시작하는 이메일은 탈퇴된 것으로 봄(실제 사이트엔 안 들어감)
  if (import.meta.env.DEV && e.toLowerCase().startsWith("removed-test@")) return true;
  try {
    const r = await call<{ email: string }, { removed: boolean }>("checkRemoved")({ email: e });
    return r.data?.removed === true;
  } catch {
    return false;
  }
}

// /super 회원 목록 [회원 탈퇴]: 회원 정보 + 로그인 계정 삭제 + 같은 이메일 재가입 차단
export async function removeMember(uid: string): Promise<void> {
  await call<{ uid: string }, { ok: boolean }>("removeMember")({ uid });
}
