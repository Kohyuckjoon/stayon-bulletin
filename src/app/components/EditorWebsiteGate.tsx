import { useEffect, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { Lock } from "lucide-react";
import { auth, db } from "../../firebase";
import { isOperatorEmail } from "../../utils/operator";
import { fetchSharedWithMe } from "../../utils/actingAccount";
import { getChurchSitesByOwner } from "../../utils/churchSite";

// 편집자 계정(2026-12-02)은 주보 편집만 — 교회 홈페이지(빌더·사이트 만들기)는 아예 못 씀.
// users/{내 uid}.accountType === "editor" 이면 막는 화면. 운영자·일반 교회 계정은 그대로 통과
// 운영자가 /super 회원 목록에서 [홈페이지 허용]을 누른 편집자(websiteAllowed: true)도 통과
// 주보를 공유해 준 계정에 홈페이지가 있는 편집자도 통과 → 빌더에서 그 홈페이지만 편집(새로 만들기는 허용받아야)
export function EditorWebsiteGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "ok" | "blocked">("checking");
  useEffect(() => onAuthStateChanged(auth, (u) => {
    if (!u || isOperatorEmail(u.email)) { setState("ok"); return; } // 로그아웃 상태는 화면 쪽 로그인 처리에 맡김
    getDoc(doc(db, "users", u.uid))
      .then(async (d) => {
        const x = d.data();
        if (x?.accountType !== "editor" || x?.websiteAllowed === true) { setState("ok"); return; }
        const shared = await fetchSharedWithMe().catch(() => []);
        for (const sh of shared) {
          if ((await getChurchSitesByOwner(sh.ownerUid).catch(() => [])).length) { setState("ok"); return; }
        }
        setState("blocked");
      })
      .catch(() => setState("ok"));
  }), []);

  if (state === "checking") return <div className="min-h-screen bg-white" />;
  if (state === "ok") return <>{children}</>;
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-xl ring-1 ring-slate-100">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100"><Lock className="h-6 w-6 text-slate-500" /></div>
        <h2 className="text-lg font-black text-slate-900">편집자 계정은 홈페이지를 쓸 수 없어요</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">이 계정은 공유받은 주보만 편집하는 계정이에요.<br />교회 홈페이지가 필요하시면 1:1 문의로 요청해 주세요.</p>
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={() => { window.location.href = "https://bulletin.stayon-platform.com/admin"; }} className="h-11 flex-1 rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700">주보 편집으로</button>
          <button type="button" onClick={() => { void signOut(auth); }} className="h-11 flex-1 rounded-xl bg-slate-100 text-sm font-bold text-slate-600 hover:bg-slate-200">로그아웃</button>
        </div>
      </div>
    </div>
  );
}
