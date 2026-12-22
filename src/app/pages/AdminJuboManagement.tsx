// // 주석: 기존 기능 유지, 데이터 가독성을 위한 표 디자인 및 레이아웃 개선
// import { useEffect, useState } from "react";
// import { collection, getDocs } from "firebase/firestore";
// import { auth, db } from "../../firebase";
// import { AdminSidebar } from "../components/layout/Sidebar";

// import { onAuthStateChanged } from "firebase/auth";
// (2026-12-13) 운영자 대신 편집은 /admin?actAs= 로 새 탭에서만(utils/actingAccount.ts) — setActingUid 안 씀

// export const AdminJuboManagement = () => {
//   const [users, setUsers] = useState<any[]>([]);
//   const ADMIN_EMAILS = ["akhj123akhjk@gmail.com", "manager@stayon.com"];

//   useEffect(() => {
//   //   const user = auth.currentUser;
//   //   // 운영자 이메일 목록에 포함되지 않으면 강제 퇴장
//   //   if (!user || !ADMIN_EMAILS.includes(user.email || "")) {
//   //     alert("접근 권한이 없습니다.");
//   //     window.location.href = "/login";
//   //   }
//   //   const fetchUsers = async () => {
//   //     const querySnapshot = await getDocs(collection(db, "users"));
//   //     const userData = querySnapshot.docs.map((doc) => ({
//   //       id: doc.id,
//   //       ...doc.data(),
//   //     }));
//   //     setUsers(userData);
//   //   };
//   //   fetchUsers();
//   // }, []);
//     const unsubscribe = onAuthStateChanged(auth, (user) => {
//       // 운영자 이메일 목록에 포함되지 않으면 강제 퇴장
//       if (!user || !ADMIN_EMAILS.includes(user.email || "")) {
//         alert("접근 권한이 없습니다.");
//         window.location.href = "/login";
//         return;
//       }

//       // 권한 확인 성공 시 데이터 불러오기
//       const fetchUsers = async () => {
//         const querySnapshot = await getDocs(collection(db, "users"));
//         const userData = querySnapshot.docs.map((doc) => ({
//           id: doc.id,
//           ...doc.data(),
//         }));
//         setUsers(userData);
//       };
//       fetchUsers();
//     });

//     return () => unsubscribe();
//   }, []);

//   return (
//     <div className="flex min-h-screen bg-[#F9FAFB]">
//       <AdminSidebar />
//       <main className="flex-1 p-12">
//         <div className="max-w-6xl mx-auto">
//           {/* 헤더 섹션 여백 조정 및 타이포그래피 강화 */}
//           <div className="mb-10">
//             <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">운영자 통합 관리</h1>
//             <p className="text-gray-500 mt-2 font-medium">총 {users.length}개의 교회가 스테이온 서비스를 이용 중입니다.</p>
//           </div>

//           {/* 카드 컨테이너 수정 - 경계선 및 그림자 최적화 */}
//           <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 overflow-hidden">
//             <div className="overflow-x-auto">
//               <table className="w-full text-left border-collapse">
//                 <thead className="bg-gray-50/50">
//                   <tr>
//                     <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">교회명</th>
//                     <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-widest">담당자</th>
//                     <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-widest">연락처</th>
//                     <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-widest">상태</th>
//                     <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-widest">만료일</th>
//                   </tr>
//                 </thead>
//                 <tbody className="divide-y divide-gray-100">
//                   {users.map((user) => (
//                     // 호버시 부드러운 배경색 변화 및 시각적 간격 조정
//                     <tr key={user.id} className="hover:bg-blue-50/30 transition-colors cursor-pointer group">
//                       <td className="p-6 font-bold text-gray-900">{user.churchName}</td>
//                       <td className="p-6 text-gray-600">{user.seniorPastorName || '-'}</td>
//                       <td className="p-6 text-gray-600 font-mono text-sm tracking-tight">{user.phone}</td>
//                       <td className="p-6">
//                         {/* 상태 뱃지 스타일을 보다 직관적이고 세련된 톤으로 변경 */}
//                         <span className={`px-4 py-1.5 rounded-full text-[11px] font-bold tracking-wide uppercase ${user.status === 'premium' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
//                           }`}>
//                           {user.status || 'ACTIVE'}
//                         </span>
//                       </td>
//                       <td className="p-6 text-gray-500 font-mono text-sm">
//                         {user.lastPaymentDate ? new Date(user.lastPaymentDate.toDate()).toLocaleDateString() : '미설정'}
//                       </td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             </div>
//           </div>
//         </div>
//       </main>
//     </div>
//   );
// };


// 주석: 기존 기능 유지, 데이터 가독성을 위한 표 디자인 및 레이아웃 개선
import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, query, orderBy, Timestamp, doc, deleteDoc, updateDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../../firebase";
import { CONGREGATION_SIZES } from "../../utils/congregationSizes";
import { PLAN_TIERS, getExpiryInfo, toDateSafe } from "../../utils/subscriptionTier";
import { getChurchSitesByOwner } from "../../utils/churchSite"; // (2026-12-17) 만료일 수정 시 홈페이지 기간도 맞춤
import { ChevronDown, Pencil, Check, X } from "lucide-react";
import { removeMember } from "../../utils/removedAccount"; // 운영자 강제 탈퇴(2026-12-15)

import { onAuthStateChanged } from "firebase/auth";

// 교회명 직접 수정(운영자). 연필을 누르면 입력칸으로 바뀌고 Enter/✓로 저장, Esc/✕로 취소.
// users/{uid}.churchName만 바꾼다 — 주보·주보 전용 주소·검색봇 화면이 모두 이 값을 읽음
const ChurchNameEditor = ({ name, onSave, size = "md" }: { name: string; onSave: (v: string) => Promise<void>; size?: "sm" | "md" }) => {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name || "");
  const [saving, setSaving] = useState(false);
  const text = size === "sm" ? "text-sm" : "text-sm";

  const save = async () => {
    const next = value.trim();
    if (!next) { alert("교회명을 입력해 주세요."); return; }
    if (next === (name || "")) { setEditing(false); return; }
    if (!window.confirm(`교회명을 "${name || "(없음)"}" → "${next}"(으)로 바꿀까요?\n주보 화면과 검색 결과에도 바뀐 이름이 나와요.`)) return;
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <span className="group inline-flex items-center gap-1.5 min-w-0">
        <span className={`font-bold text-gray-900 truncate ${text}`}>{name || "-"}</span>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setValue(name || ""); setEditing(true); }}
          className="shrink-0 rounded-lg p-1 text-gray-300 hover:bg-blue-50 hover:text-blue-600 transition-colors"
          aria-label="교회명 수정"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
        disabled={saving}
        className={`w-44 rounded-lg border border-blue-400 bg-white px-2 py-1 font-bold text-gray-900 outline-none ring-4 ring-blue-500/10 ${text}`}
      />
      <button type="button" onClick={save} disabled={saving} className="rounded-lg p-1 text-blue-600 hover:bg-blue-50 disabled:opacity-50" aria-label="저장"><Check className="w-4 h-4" /></button>
      <button type="button" onClick={() => setEditing(false)} disabled={saving} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100" aria-label="취소"><X className="w-4 h-4" /></button>
    </span>
  );
};

// 날짜 하나를 "YYYY.MM.DD" 형태로. Timestamp/ISO문자열/Date 아무거나 받는다.
const formatDate = (value: unknown): string => {
  const d = toDateSafe(value);
  if (!d) return "-";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" }).replace(/\. /g, ".").replace(/\.$/, "");
};

// 요금제 공개 사본 맞추기(2026-12-04): planTiers/{uid}.status 를 users.status 와 같게.
// 평소엔 서버 기능(mirrorPlanTier)이 바뀔 때마다 복사하지만, 그 전에 있던 교회·빠진 교회를 운영자가 이 화면을 열 때 채움
async function syncPlanTiers(list: any[]) {
  const snap = await getDocs(collection(db, "planTiers"));
  const have = new Map(snap.docs.map((d) => [d.id, String(d.data()?.status ?? "")]));
  const todo = list.filter((u) => have.get(u.id) !== String(u.status ?? ""));
  for (const u of todo) {
    await setDoc(doc(db, "planTiers", u.id), { status: String(u.status ?? ""), updatedAt: serverTimestamp() });
  }
  if (todo.length) console.info(`[요금제 공개 사본] ${todo.length}개 맞춤`);
}

export const AdminJuboManagement = () => {
  const [users, setUsers] = useState<any[]>([]);
  const ADMIN_EMAILS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];
  const [userBulletins, setUserBulletins] = useState<{ [key: string]: any[] }>({});
  // 편집자 계정은 공유해 준 교회 바로 밑에 보이게(2026-12-04): 주인 users/{uid}.sharedEditors(이메일)로 찾음.
  // 여러 교회가 공유했으면 처음 찾은 교회 밑에 두고, 공유해 준 곳이 없으면 맨 아래에 둠
  const orderedUsers = useMemo(() => {
    const isEditor = (u: any) => u.accountType === "editor";
    const ownerOf = new Map<string, string>(); // 편집자 uid → 주인 uid
    for (const ed of users.filter(isEditor)) {
      const mail = String(ed.email || "").trim().toLowerCase();
      if (!mail) continue;
      const owner = users.find((o) => !isEditor(o) &&
        ((o.sharedEditors as string[] | undefined) || []).some((e) => String(e).trim().toLowerCase() === mail));
      if (owner) ownerOf.set(ed.id, owner.id);
    }
    const out: any[] = [];
    for (const u of users) {
      if (isEditor(u)) continue;
      out.push(u);
      for (const ed of users) if (isEditor(ed) && ownerOf.get(ed.id) === u.id) out.push({ ...ed, _sharedUnder: true });
    }
    for (const ed of users) if (isEditor(ed) && !ownerOf.has(ed.id)) out.push(ed);
    return out;
  }, [users]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      // 운영자 이메일 목록에 포함되지 않으면 강제 퇴장
      if (!user || !ADMIN_EMAILS.includes(user.email || "")) {
        alert("접근 권한이 없습니다.");
        window.location.href = "/login";
        return;
      }

      // 권한 확인 성공 시 데이터 불러오기
      const fetchUsers = async () => {
        const querySnapshot = await getDocs(collection(db, "users"));
        const userData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setUsers(userData);
        syncPlanTiers(userData).catch((e) => console.warn("[요금제 공개 사본] 맞추기 실패", e));
      };
      fetchUsers();
    });

    return () => unsubscribe();
  }, []);

  // 회원 탈퇴 처리 핸들러 함수 구현 (Firestore에서 해당 유저 문서 삭제)
  const handleDeleteUser = async (userId: string, churchName: string, e: React.MouseEvent) => {
    e.stopPropagation(); // 행 클릭 이벤트 전파 방지
    
    if (!window.confirm(`정말 [${churchName || "해당 교회"}] 회원을 탈퇴(삭제) 처리하시겠습니까? 이 작업은 되돌릴 수 없습니다.`)) {
      return;
    }

    try {
      // (2026-12-15) 서버에서 회원 정보 + 로그인 계정까지 지우고, 같은 이메일로 다시 가입하지 못하게 기록
      // (예전엔 회원 정보 문서만 지워 로그인 계정이 남았음)
      await removeMember(userId);

      // 화면 상의 유저 목록 상태(state)에서도 즉시 필터링하여 반영
      setUsers((prevUsers) => prevUsers.filter((user) => user.id !== userId));
      
      alert("성공적으로 회원 탈퇴(삭제) 처리되었습니다.");
    } catch (error) {
      console.error("회원 삭제 중 오류 발생:", error);
      alert("회원 탈퇴 처리에 실패했습니다.");
    }
  };

  // 표에서 직접 수정한 필드(신청자, 성도 수 등)를 Firestore users 문서에 즉시 반영하는 공용 핸들러
  const handleUpdateUserField = async (userId: string, field: string, value: string) => {
    try {
      await updateDoc(doc(db, "users", userId), { [field]: value });
      setUsers((prevUsers) =>
        prevUsers.map((user) => (user.id === userId ? { ...user, [field]: value } : user))
      );
    } catch (error) {
      console.error(`${field} 수정 중 오류 발생:`, error);
      alert("수정에 실패했습니다.");
    }
  };

  // 편집자 계정 홈페이지 허용/해제(2026-12-02): users/{uid}.websiteAllowed
  const toggleEditorWebsite = async (user: any) => {
    const next = user.websiteAllowed !== true;
    if (!window.confirm(next
      ? `${user.userName || user.email} 편집자 계정이 교회 홈페이지를 만들 수 있게 허용할까요?\n(주인 교회 홈페이지와는 별개인, 이 계정의 홈페이지예요)`
      : `${user.userName || user.email} 편집자 계정의 홈페이지 허용을 해제할까요?\n(홈페이지 편집 화면에 다시 못 들어가요)`)) return;
    try {
      await updateDoc(doc(db, "users", user.id), { websiteAllowed: next });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, websiteAllowed: next } : u)));
    } catch (error) {
      console.error("홈페이지 허용 변경 실패:", error);
      alert("변경하지 못했습니다.");
    }
  };

  // 만료일 연장/수정 핸들러 함수 구현 (Firestore lastPaymentDate 업데이트)
  // 운영자가 그 교회 계정으로 주보 플랫폼 열기(2026-11-30) — 편집 공유와 같은 방식(이 브라우저에 "편집 중인 계정"을 기억).
  // 같은 브라우저의 /admin 탭도 모두 그 교회로 바뀌므로, 끝나면 대시보드 위 띠의 [내 계정으로 돌아가기]
  const openAsChurch = (user: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`${user.churchName || "이 교회"} 주보 플랫폼을 그 교회 계정으로 열까요?\n\n저장·발행하면 실제 그 교회 주보에 반영돼요. 끝나면 대시보드 위의 [내 계정으로 돌아가기]를 눌러 주세요.`)) return;
    // (2026-12-13) 새 탭에서만 그 교회로(주소의 actAs → 그 탭에만 기억). 이 브라우저에 계속 남지 않음
    window.open(`/admin?actAs=${encodeURIComponent(user.id)}`, "_blank");
  };

  const handleExtendExpiry = async (user: any, e: React.MouseEvent) => {
    e.stopPropagation(); // 행 클릭 이벤트 전파 방지
    const userId = user.id;
    const churchName = user.churchName;

    // 기존 만료일을 YYYY-MM-DD 형식의 문자열로 변환 (기본값 설정용).
    // 결제 이력(lastPaymentDate)이 없는 무료 체험 회원은 "가입일+1개월" 계산값을 기본값으로 넣어준다
    // (버튼을 눌렀을 때 빈 칸이 아니라 실제 체험 만료일이 미리 채워져 있어야 헷갈리지 않는다).
    let defaultDateStr = "";
    const expiryDate = getExpiryInfo(user).date;
    if (expiryDate) {
      try {
        defaultDateStr = expiryDate.toISOString().split("T")[0];
      } catch (err) {
        // 날짜 변환 실패 시 무시
      }
    }

    const inputDate = prompt(
      `[${churchName || "해당 교회"}]의 새로운 이용 만료일(결제일/연장일)을 입력해주세요.\n(형식: YYYY-MM-DD)`,
      defaultDateStr
    );

    if (!inputDate) return; // 취소한 경우

    // 유효한 날짜 형식인지 확인 및 Timestamp 변환
    const newDate = new Date(inputDate);
    if (isNaN(newDate.getTime())) {
      alert("올바른 날짜 형식이 아닙니다. (예: 2026-12-31)");
      return;
    }

    try {
      const userDocRef = doc(db, "users", userId);
      const timestampValue = Timestamp.fromDate(newDate);

      // Firestore 문서 업데이트
      await updateDoc(userDocRef, {
        lastPaymentDate: timestampValue,
      });

      // 화면 상태(state) 즉시 반영
      setUsers((prevUsers) =>
        prevUsers.map((user) =>
          user.id === userId ? { ...user, lastPaymentDate: timestampValue } : user
        )
      );

      // (2026-12-17) 홈페이지도 쓰는 교회면 홈페이지 이용 기간(churchSites.accessExpiresAt)도 같은 날로 맞춤.
      // 주보만 쓰는 교회(홈페이지 없음)는 아무것도 안 함. 홈페이지 기간이 이미 더 길면 줄이지 않음
      let siteMsg = "";
      try {
        const sites = await getChurchSitesByOwner(userId);
        const synced: string[] = [];
        const kept: string[] = [];
        for (const site of sites) {
          const cur = toDateSafe(site.accessExpiresAt);
          if (cur && cur.getTime() >= newDate.getTime()) { kept.push(site.churchName || site.slug); continue; }
          await setDoc(doc(db, "churchSites", site.slug), { accessExpiresAt: timestampValue }, { merge: true });
          synced.push(site.churchName || site.slug);
        }
        if (synced.length) siteMsg += `\n홈페이지 이용 기간도 같은 날로 맞췄습니다. (${synced.join(", ")})`;
        if (kept.length) siteMsg += `\n홈페이지 기간이 이미 더 길어서 그대로 두었습니다. (${kept.join(", ")})`;
      } catch (siteErr) {
        console.error("홈페이지 기간 맞추기 실패:", siteErr);
        siteMsg = "\n※ 홈페이지 기간은 맞추지 못했습니다. 사이트 발행 관리에서 직접 조정해 주세요.";
      }

      alert(`만료일이 성공적으로 연장(수정)되었습니다.${siteMsg}`);
    } catch (error) {
      console.error("만료일 수정 중 오류 발생:", error);
      alert("만료일 수정에 실패했습니다.");
    }
  };

  // 상태(플랜 티어) 선택 칩. 등급이 올라갈수록 그라데이션이 진해지고 그림자가 강해지도록
  // subscriptionTier.ts의 메타 정보를 그대로 입힌다 — 텍스트 색만 바꾸는 게 아니라
  // 아이콘 + 그라데이션 배경으로 "한눈에 등급이 보이게" 만든 것. select 자체는 투명하게 얹어서
  // 클릭하면 그대로 드롭다운으로 변경 가능.
  // 관리형 라이트/맥스 나누기(2026-12-04): 등급 값은 그대로 allinone(결제 코드·기능 판단 그대로).
  // 구분은 users/{uid}.managedVariant("lite"|"max") — 운영자가 여기서 고른 값.
  // 고를 때 그 순간의 결제 정보(요금제 이름·금액)를 managedVariantBasis로 같이 저장해 두고,
  // 그 뒤 결제 정보가 바뀌었으면(교회가 새로 결제·상위 요금제 변경·1년치 처리) 결제 쪽을 따름
  const paySignature = (user: any) => `${user.billingPlanName || ""}|${user.currentPlan || ""}|${user.billingAmount ?? ""}`;
  const variantFromPayment = (user: any): "lite" | "max" | null => {
    const name = `${user.billingPlanName || ""} ${user.currentPlan || ""}`;
    if (name.includes("맥스")) return "max";
    if (name.includes("라이트")) return "lite";
    if (Number(user.billingAmount) === 19900) return "max";
    if (Number(user.billingAmount) === 14900) return "lite";
    return null;
  };
  const managedVariantOf = (user: any): "lite" | "max" | null => {
    const picked = user.managedVariant === "lite" || user.managedVariant === "max" ? user.managedVariant : null;
    const paid = variantFromPayment(user);
    if (!picked) return paid;
    // 운영자가 고른 뒤 결제 정보가 그대로면 운영자 값, 바뀌었으면 결제 값(결제 정보로 모르면 운영자 값)
    if (user.managedVariantBasis === paySignature(user)) return picked;
    return paid || picked;
  };
  const changeStatus = async (user: any, value: string) => {
    if (!value.startsWith("allinone:")) return handleUpdateUserField(user.id, "status", value);
    const variant = value.split(":")[1];
    const patch = { status: "allinone", managedVariant: variant, managedVariantBasis: paySignature(user) };
    try {
      await updateDoc(doc(db, "users", user.id), patch);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...patch } : u)));
    } catch (error) {
      console.error("관리형 구분 저장 실패:", error);
      alert("저장에 실패했습니다.");
    }
  };

  // 상태 일괄 변경(2026-12-04): 줄 앞 체크박스로 고른 계정들을 한 번에 같은 상태로
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkValue, setBulkValue] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkable = orderedUsers.filter((u) => u.accountType !== "editor"); // 일괄 변경 대상(편집자 제외)
  const toggleSelect = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const applyBulkStatus = async () => {
    // 편집자 계정은 상태를 따로 다룸 — 일괄 변경에 안 들어감(원래 교회 요금제를 따르므로)
    const targets = users.filter((u) => selected.has(u.id) && u.accountType !== "editor");
    if (!bulkValue || !targets.length) return;
    const label = STATUS_STYLE[bulkValue]?.label || bulkValue;
    if (!window.confirm(`선택한 ${targets.length}개 계정의 상태를 "${label}"(으)로 바꿀까요?`)) return;
    setBulkBusy(true);
    let ok = 0;
    const patches = new Map<string, Record<string, unknown>>();
    for (const u of targets) {
      const patch: Record<string, unknown> = bulkValue.startsWith("allinone:")
        ? { status: "allinone", managedVariant: bulkValue.split(":")[1], managedVariantBasis: paySignature(u) }
        : { status: bulkValue };
      try {
        await updateDoc(doc(db, "users", u.id), patch);
        patches.set(u.id, patch);
        ok++;
      } catch (error) {
        console.error("일괄 상태 변경 실패:", u.id, error);
      }
    }
    setUsers((prev) => prev.map((u) => (patches.has(u.id) ? { ...u, ...patches.get(u.id) } : u)));
    setBulkBusy(false);
    setSelected(new Set());
    setBulkValue("");
    alert(ok === targets.length ? `${ok}개 계정의 상태를 바꿨어요.` : `${targets.length}개 중 ${ok}개만 바꿨어요. 나머지는 다시 시도해 주세요.`);
  };

  // 상태 칩(2026-12-04 다시 디자인): 그라데이션·그림자·아이콘을 빼고 연한 배경 + 진한 글자의 납작한 칩.
  // 색으로 등급이 바로 구분되고, 글자는 12px 굵게라 표에서 잘 읽힘. 관리형 맥스만 꽉 찬 색(가장 높은 등급)
  const STATUS_STYLE: Record<string, { label: string; cls: string; dot: string }> = {
    active: { label: "무료체험", cls: "bg-gray-100 text-gray-600", dot: "bg-gray-400" },
    basic: { label: "베이직", cls: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
    standard: { label: "스탠다드", cls: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    pro: { label: "프로", cls: "bg-blue-50 text-[#1B64DA]", dot: "bg-[#3182F6]" },
    allinone: { label: "관리형", cls: "bg-violet-50 text-violet-700", dot: "bg-violet-500" },
    "allinone:lite": { label: "관리형 라이트", cls: "bg-violet-50 text-violet-700", dot: "bg-violet-500" },
    "allinone:max": { label: "관리형 맥스", cls: "bg-violet-600 text-white", dot: "bg-white" },
  };
  const StatusSelect = ({ user, size = "md" }: { user: any; size?: "sm" | "md" }) => {
    const variant = user.status === "allinone" ? managedVariantOf(user) : null;
    const selectValue = user.status === "allinone" ? (variant ? `allinone:${variant}` : "allinone") : (STATUS_STYLE[user.status] ? user.status : "active");
    const st = STATUS_STYLE[selectValue];
    const isSm = size === "sm";
    return (
      <div className={`relative inline-flex items-center rounded-lg transition-colors hover:brightness-95 ${st.cls} ${isSm ? "w-[124px]" : "w-[136px]"}`}>
        <span className={`pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full ${st.dot}`} />
        <select
          value={selectValue}
          onChange={(e) => changeStatus(user, e.target.value)}
          title="눌러서 요금제를 바꿔요"
          className={`w-full min-w-0 truncate appearance-none cursor-pointer rounded-lg border-0 bg-transparent pl-5 pr-6 font-bold tracking-[-0.01em] focus:outline-none focus:ring-2 focus:ring-[#3182F6]/40 ${isSm ? "py-1 text-[11px]" : "py-1.5 text-[12px]"}`}
        >
          {PLAN_TIERS.filter((t) => t.value !== "allinone").map((t) => (
            <option key={t.value} value={t.value} className="bg-white text-gray-900">{STATUS_STYLE[t.value]?.label || t.label}</option>
          ))}
          {/* 관리형: 라이트/맥스 따로. 구분을 모르는 기존 관리형 교회는 "관리형(미지정)"으로 보임 */}
          {selectValue === "allinone" && <option value="allinone" className="bg-white text-gray-900">관리형(미지정)</option>}
          <option value="allinone:lite" className="bg-white text-gray-900">관리형 라이트</option>
          <option value="allinone:max" className="bg-white text-gray-900">관리형 맥스</option>
        </select>
        <ChevronDown className={`pointer-events-none absolute right-1.5 opacity-60 ${isSm ? "h-3 w-3" : "h-3.5 w-3.5"}`} />
      </div>
    );
  };

  // 만료일 + 잔여일 뱃지. 결제 이력이 없으면 가입일+1개월(체험) 기준으로 계산해서 보여준다.
  const ExpiryCell = ({ user }: { user: any }) => {
    const { date, isTrial, daysLeft } = getExpiryInfo(user);
    if (!date) return <span className="text-gray-300 text-sm">-</span>;
    const expired = daysLeft <= 0;
    const soon = !expired && daysLeft <= 7;
    return (
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-gray-700 text-sm">{formatDate(date)}</span>
        <span className={`text-[10px] font-bold ${expired ? "text-red-500" : soon ? "text-orange-500" : "text-emerald-500"}`}>
          {expired ? "만료됨" : `D-${daysLeft}`}{isTrial ? " · 체험 예상" : ""}
        </span>
      </div>
    );
  };

  return (
    // 사이드바 레이아웃 분리에 따라 메인 패딩 영역만 깔끔하게 유지
    // 2026-11-29: 여백을 줄이고 표를 화면 폭 전체로 — 한 화면에 더 많은 교회가 보이게
    <div className="p-3 md:px-5 md:py-4">
      <div>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">운영자 통합 관리</h1>
          <p className="text-gray-500 text-xs font-medium">총 {users.length}개 교회 이용 중</p>
        </div>

        {/* 상태 일괄 변경 막대 — 하나라도 고르면 나타남 */}
        {selected.size > 0 && (
          <div className="sticky top-0 z-20 mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-white shadow-lg">
            <span className="text-[13px] font-bold">{selected.size}개 선택</span>
            <span className="text-white/30">|</span>
            <span className="text-[12px] text-white/70">상태를</span>
            <select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} disabled={bulkBusy}
              className="rounded-lg border-0 bg-white px-2.5 py-1.5 text-[12px] font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3182F6]">
              <option value="">선택하세요</option>
              {["active", "basic", "standard", "pro", "allinone:lite", "allinone:max"].map((v) => (
                <option key={v} value={v}>{STATUS_STYLE[v].label}</option>
              ))}
            </select>
            <span className="text-[12px] text-white/70">(으)로</span>
            <button type="button" onClick={applyBulkStatus} disabled={!bulkValue || bulkBusy}
              className="rounded-lg bg-[#3182F6] px-3.5 py-1.5 text-[12px] font-bold text-white transition-colors hover:bg-[#1B64DA] disabled:opacity-40">
              {bulkBusy ? "바꾸는 중…" : "한 번에 바꾸기"}
            </button>
            <button type="button" onClick={() => setSelected(new Set())} disabled={bulkBusy}
              className="ml-auto rounded-lg px-2.5 py-1.5 text-[12px] font-bold text-white/70 hover:bg-white/10 hover:text-white">선택 해제</button>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {/* 모바일: 카드형 목록 (표의 편집 기능을 그대로 유지) */}
          <div className="md:hidden divide-y divide-gray-100">
            {orderedUsers.map((user) => (
              <div key={user.id} className={`p-4 space-y-3 ${user._sharedUnder ? "bg-violet-50/40 pl-8" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  {user.accountType !== "editor" && (
                    <input type="checkbox" aria-label="선택" className="h-4 w-4 shrink-0 cursor-pointer accent-[#3182F6]"
                      checked={selected.has(user.id)} onChange={() => toggleSelect(user.id)} />
                  )}
                  <div className="min-w-0 flex-1">{/* 편집자 계정(2026-12-02) */}{user.accountType === "editor" ? <EditorCell user={user} onToggle={toggleEditorWebsite} /> : <ChurchNameEditor size="sm" name={user.churchName} onSave={(v) => handleUpdateUserField(user.id, "churchName", v)} />}</div>
                  <StatusSelect user={user} size="sm" />
                </div>
                <div className="text-xs text-gray-500 font-medium">
                  담임목사 {user.seniorPastorName || '-'} · <span className="font-mono">{user.phone || '연락처 미등록'}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-0.5">신청자</label>
                    <input
                      type="text"
                      defaultValue={user.userName || ''}
                      placeholder="-"
                      onBlur={(e) => {
                        const newValue = e.target.value.trim();
                        if (newValue !== (user.userName || '')) {
                          handleUpdateUserField(user.id, 'userName', newValue);
                        }
                      }}
                      className="w-full bg-gray-50 text-gray-700 text-xs rounded-lg px-2.5 py-2 border border-gray-100 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-0.5">성도 수</label>
                    <select
                      value={user.congregationSize || ''}
                      onChange={(e) => handleUpdateUserField(user.id, 'congregationSize', e.target.value)}
                      className="w-full bg-gray-50 text-gray-700 text-xs rounded-lg px-2.5 py-2 border border-gray-100 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 transition-colors"
                    >
                      <option value="">-</option>
                      {CONGREGATION_SIZES.map((size) => (
                        <option key={size.value} value={size.value}>{size.value}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 bg-gray-50 rounded-xl px-2.5 py-2 border border-gray-100">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-0.5">가입일</label>
                    <span className="font-mono text-gray-600 text-xs">{formatDate(user.createdAt)}</span>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-0.5">만료일</label>
                    <ExpiryCell user={user} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => openAsChurch(user, e)}
                    className="flex-1 px-3 py-2 bg-gray-50 text-gray-700 active:bg-gray-800 active:text-white text-xs font-bold rounded-xl transition-all border border-gray-200"
                  >
                    주보 편집
                  </button>
                  <button
                    onClick={(e) => handleExtendExpiry(user, e)}
                    className="flex-1 px-3 py-2 bg-blue-50 text-blue-600 active:bg-blue-600 active:text-white text-xs font-bold rounded-xl transition-all border border-blue-100"
                  >
                    만료일 연장
                  </button>
                  <button
                    onClick={(e) => handleDeleteUser(user.id, user.churchName, e)}
                    className="flex-1 px-3 py-2 bg-red-50 text-red-600 active:bg-red-600 active:text-white text-xs font-bold rounded-xl transition-all border border-red-100"
                  >
                    회원 탈퇴
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 데스크톱: 기존 표 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 border-b border-gray-200 sticky top-0 z-10">
                <tr>
                  <th className="w-8 py-2 pl-3 pr-0">
                    <input type="checkbox" aria-label="전체 선택" className="h-4 w-4 cursor-pointer accent-[#3182F6] align-middle"
                      checked={bulkable.length > 0 && selected.size === bulkable.length}
                      ref={(el) => { if (el) el.indeterminate = selected.size > 0 && selected.size < bulkable.length; }}
                      onChange={(e) => setSelected(e.target.checked ? new Set(bulkable.map((u) => u.id)) : new Set())} />
                  </th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">교회명</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">담임목사</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">신청자</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">성도 수</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">연락처</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">상태</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">가입일</th>
                  <th className="px-2.5 py-2 text-[11px] font-bold text-gray-500 whitespace-nowrap">만료일</th>
                  <th className="px-2.5 py-2 pr-4 text-[11px] font-bold text-gray-500 whitespace-nowrap text-right">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orderedUsers.map((user) => (
                  // 호버시 부드러운 배경색 변화 및 시각적 간격 조정
                  <tr key={user.id} className={`hover:bg-blue-50/30 transition-colors group ${selected.has(user.id) ? "!bg-blue-50/70" : user._sharedUnder ? "bg-violet-50/40" : ""}`}>
                    <td className="w-8 py-1.5 pl-3 pr-0">
                      {user.accountType === "editor" ? (
                        <span className="block h-4 w-4" title="편집자 계정은 일괄 변경에서 빠져요(상태는 따로 바꿔 주세요)" />
                      ) : (
                        <input type="checkbox" aria-label="선택" className="h-4 w-4 cursor-pointer accent-[#3182F6] align-middle"
                          checked={selected.has(user.id)} onChange={() => toggleSelect(user.id)} />
                      )}
                    </td>
                    <td className={`px-2.5 py-1.5 whitespace-nowrap ${user._sharedUnder ? "pl-8" : ""}`}>{user._sharedUnder && <span className="mr-1 text-gray-300" title="위 교회가 편집을 공유해 준 계정">└</span>}{/* 편집자 계정(2026-12-02) */}{user.accountType === "editor" ? <EditorCell user={user} onToggle={toggleEditorWebsite} /> : <ChurchNameEditor name={user.churchName} onSave={(v) => handleUpdateUserField(user.id, "churchName", v)} />}</td>
                    <td className="px-2.5 py-1.5 text-gray-600 whitespace-nowrap text-sm">{user.seniorPastorName || '-'}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <input
                        type="text"
                        defaultValue={user.userName || ''}
                        placeholder="-"
                        onBlur={(e) => {
                          const newValue = e.target.value.trim();
                          if (newValue !== (user.userName || '')) {
                            handleUpdateUserField(user.id, 'userName', newValue);
                          }
                        }}
                        className="w-full min-w-[100px] bg-transparent text-gray-600 text-sm rounded-lg px-2 py-1 -mx-2 hover:bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 transition-colors"
                      />
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <select
                        value={user.congregationSize || ''}
                        onChange={(e) => handleUpdateUserField(user.id, 'congregationSize', e.target.value)}
                        className="min-w-[76px] bg-transparent text-gray-600 text-sm rounded-lg px-2 py-1 -mx-2 hover:bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 transition-colors cursor-pointer"
                      >
                        <option value="">-</option>
                        {CONGREGATION_SIZES.map((size) => (
                          <option key={size.value} value={size.value}>{size.value}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2.5 py-1.5 text-gray-600 font-mono text-sm tracking-tight whitespace-nowrap">{user.phone}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <StatusSelect user={user} />
                    </td>
                    <td className="px-2.5 py-1.5 text-gray-500 font-mono text-sm whitespace-nowrap">{formatDate(user.createdAt)}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap"><ExpiryCell user={user} /></td>
                    <td className="px-2.5 py-1.5 pr-4 text-right whitespace-nowrap">
                      {/* 만료일 연장 버튼과 회원 탈퇴 버튼을 함께 배치 */}
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={(e) => openAsChurch(user, e)}
                          className="px-2 py-1 bg-gray-50 text-gray-700 hover:bg-gray-800 hover:text-white text-[11px] font-bold rounded-lg transition-all border border-gray-200"
                        >
                          주보 편집
                        </button>
                        <button
                          onClick={(e) => handleExtendExpiry(user, e)}
                          className="px-2 py-1 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white text-[11px] font-bold rounded-lg transition-all border border-blue-100"
                        >
                          만료일 연장
                        </button>
                        <button
                          onClick={(e) => handleDeleteUser(user.id, user.churchName, e)}
                          className="px-2 py-1 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white text-[11px] font-bold rounded-lg transition-all border border-red-100"
                        >
                          회원 탈퇴
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

// 편집자 계정 표시(2026-12-02): 교회 이름 대신 "편집자 · 이름" + [홈페이지 허용] 버튼
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function EditorCell({ user, onToggle }: { user: any; onToggle: (u: any) => void }) {
  const on = user.websiteAllowed === true;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-gray-800" title="교회·부서 없이 공유받은 주보만 편집하는 계정(편집 공유 현황 참고)">
      <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-black text-violet-600">편집자</span>
      {user.userName || user.email}
      {/* 편집자는 교회 이름이 없어서 이메일로 찾을 수 있게 같이 보여 줌(2026-12-03) */}
      {user.userName && user.email && <span className="text-[11px] font-medium text-gray-400">{user.email}</span>}
      <button type="button" onClick={() => onToggle(user)}
        className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ring-1 transition-colors ${on ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100" : "bg-white text-gray-500 ring-gray-200 hover:bg-gray-50"}`}
        title={on ? "누르면 홈페이지 허용을 해제해요" : "누르면 이 계정이 홈페이지를 만들 수 있어요"}>
        {on ? "홈페이지 허용됨" : "홈페이지 허용"}
      </button>
    </span>
  );
}
