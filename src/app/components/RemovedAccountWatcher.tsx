import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../../firebase";
import { isRemovedEmail, REMOVED_HELP } from "../../utils/removedAccount";
import { KAKAO_CHANNEL_URL } from "./KakaoChannelButton";

// 운영자 강제 탈퇴(2026-12-15): 로그인해 둔 채로 탈퇴된 사람이 다음에 화면을 열면
// 로그인 계정이 없어진 걸 확인 → 로그아웃하고 안내를 띄움
export function RemovedAccountWatcher() {
  // 개발 서버 전용 미리보기(2026-12-15): 주소 끝에 ?removedPreview 를 붙이면 이 창을 바로 보여 줌(실제 사이트엔 안 들어감)
  const [show, setShow] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).has("removedPreview"));
  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (!user) return;
    try {
      await user.reload(); // 계정이 지워졌으면 여기서 오류
    } catch (e: any) {
      const code = String(e?.code || "");
      if (code !== "auth/user-not-found" && code !== "auth/user-token-expired" && code !== "auth/user-disabled") return;
      const email = user.email || "";
      await signOut(auth).catch(() => {});
      if (await isRemovedEmail(email)) setShow(true);
    }
  }), []);
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
        <p className="text-[15px] font-bold leading-relaxed text-gray-900 break-keep">운영자에 의해 탈퇴되었어요.<br />회원정보가 삭제됩니다.</p>
        <p className="mt-2 text-[13px] font-medium leading-relaxed text-gray-500 break-keep">{REMOVED_HELP}</p>
        <a href={KAKAO_CHANNEL_URL} target="_blank" rel="noopener noreferrer"
          className="mt-5 flex h-11 w-full items-center justify-center rounded-xl bg-[#FEE500] text-[14px] font-bold text-[#191919]">1:1 문의하기</a>
        <button type="button" onClick={() => { setShow(false); window.location.href = "/"; }}
          className="mt-2 h-11 w-full rounded-xl bg-gray-900 text-[14px] font-bold text-white">확인</button>
      </div>
    </div>
  );
}
