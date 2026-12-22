import { useCallback, useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, updateDoc, where } from "firebase/firestore";
import { toast } from "sonner";
import { auth, db } from "../../firebase";
import { ExternalLink, Plus, Check, UsersRound, Monitor } from "lucide-react";
import { planModeOf } from "./CellGroupImages";

// 주보 편집 "반·셀 모임" 탭(2026-11-30) — 소그룹 편성표(/cell-group, cellGroupPlans)를 이 주보에 연결.
// 편성은 /cell-group 화면(새 탭)에서 하고, 여기서는 "어느 편성표를 성도 주보에 보여 줄지"만 고름(주보 저장 시 cellPlanId로 저장).
// 새 탭 링크는 rel="opener": 로그인이 탭 단위(browserSessionPersistence)라 opener가 없으면 새 탭에서 로그아웃 상태로 열림
// 목록: 로그인한 사람이 만들었거나 들어가 본 편성표(보안 규칙상 memberUids 기준만 목록 조회 가능)
type PlanRow = { id: string; title: string; groups: number; people: number; image: boolean; hasMobile: boolean };

const toRow = (id: string, d: Record<string, unknown>): PlanRow => ({
  id,
  title: String(d.title || "") || "이름 없는 편성표",
  groups: Object.keys((d.groups as object) || {}).length,
  people: Object.keys((d.people as object) || {}).length,
  hasMobile: !!d.mobileImage,
  image: planModeOf(d as { mode?: string; people?: object; screenImage?: string; mobileImage?: string }) === "image",
});

export type CellView = "" | "image" | "names";
export function CellGroupLink({ value, onChange, view, onViewChange, bulletinId }: {
  value: string; onChange: (id: string) => void; view: CellView; onViewChange: (v: CellView) => void; bulletinId?: string;
}) {
  const [rows, setRows] = useState<PlanRow[] | null>(null);
  // 연결·해제는 이미 있는 주보면 그 주보 문서에 바로 저장(2026-12-01) — 발행을 다시 안 해도 성도 화면에 바로 나옴
  // 성도 화면에 무엇으로 보여 줄지(2026-12-01): 이미지(휴대폰용 세로) / 반 편성(이름). 이것도 바로 저장
  const pickView = async (v: CellView) => {
    onViewChange(v);
    if (!bulletinId) return;
    try {
      await updateDoc(doc(db, "bulletins", bulletinId), { cellView: v });
      toast.success(v === "image" ? "성도 화면에 이미지로 보여 줘요" : "성도 화면에 반 편성으로 보여 줘요");
    } catch (e) {
      console.error("[반·셀 모임] 보기 방식 저장 실패", e);
      toast.error("저장하지 못했어요. 다시 눌러 주세요.");
    }
  };
  const pick = async (id: string) => {
    onChange(id);
    if (!bulletinId) { toast("주보를 저장하면 연결돼요"); return; }
    try {
      await updateDoc(doc(db, "bulletins", bulletinId), { cellPlanId: id });
      toast.success(id ? "성도 주보 화면에 바로 연결했어요" : "연결을 해제했어요");
    } catch (e) {
      console.error("[반·셀 모임] 주보 연결 저장 실패", e);
      toast.error("연결을 저장하지 못했어요. 다시 눌러 주세요.");
    }
  };

  const load = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) { setRows([]); return; }
    try {
      const snap = await getDocs(query(collection(db, "cellGroupPlans"), where("memberUids", "array-contains", uid)));
      const list = snap.docs.map((d) => toRow(d.id, d.data()));
      // 연결된 편성표가 내 목록에 없으면(다른 계정이 만든 것 등) 따로 읽어서 맨 위에
      if (value && !list.some((r) => r.id === value)) {
        const one = await getDoc(doc(db, "cellGroupPlans", value)).catch(() => null);
        if (one?.exists()) list.unshift(toRow(one.id, one.data()));
      }
      setRows(list);
    } catch (e) {
      console.warn("[반·셀 모임] 편성표 목록을 못 불러옴", e);
      setRows([]);
    }
  }, [value]);

  useEffect(() => {
    void load();
    // 새 탭에서 편성표를 만들고 돌아오면 목록 다시 읽기
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl space-y-5 max-sm:px-0 max-sm:py-2">
      <div className="rounded-[1.75rem] bg-white p-6 shadow-sm border border-slate-100 max-sm:rounded-none max-sm:shadow-none max-sm:border-x-0 max-sm:border-gray-200 max-sm:p-4">
        <div className="flex items-start justify-between gap-3 max-sm:flex-col max-sm:items-stretch">
          <div>
            <h2 className="text-lg font-black text-slate-900 max-sm:text-base max-sm:font-bold max-sm:flex max-sm:items-center max-sm:gap-3"><span className="sm:hidden w-1.5 h-5 bg-[#1B3A6B] rounded-full" />반 · 셀 모임</h2>
            <p className="mt-1 text-[13px] text-slate-500 break-keep max-sm:text-xs max-sm:mt-1.5">
              <span className="hidden sm:inline">교육부서 반 모임, 청년부 셀 모임 편성표를 주보에 연결해요. 사람을 반에 넣는 건 <b>편성표 화면</b>에서 하고,
              여기서는 <b>어느 편성표를 성도 주보에 보여 줄지</b>만 골라요. 누르면 바로 반영돼요.</span><span className="sm:hidden">성도 주보에 보여 줄 편성표를 골라요. 바로 반영돼요.</span>
            </p>
            {/* 모바일 전용: PC 작업 권장 안내 (2026-12-17) */}
            <p className="sm:hidden mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#E8F3FF] px-3 py-2 text-[12.5px] font-medium text-[#1B64DA] break-keep">
              <Monitor className="h-3.5 w-3.5 shrink-0" />편성표 만들기·편집은 PC에서 하시는 걸 권장해요.
            </p>
          </div>
          <a href={`/cell-group?from=${encodeURIComponent(location.pathname)}`} target="_blank" rel="opener"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600 px-4 py-2 text-[13px] font-bold text-white hover:bg-blue-700 max-sm:justify-center max-sm:h-11 max-sm:rounded-xl max-sm:!bg-[#1B3A6B] max-sm:text-[14px]">
            <Plus className="h-4 w-4" /> 새 편성표 만들기
          </a>
        </div>

        <div className="mt-5 space-y-2.5 max-sm:mt-4">
          {rows === null ? (
            <p className="py-8 text-center text-sm text-slate-400">편성표를 불러오는 중…</p>
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 py-10 text-center">
              <UsersRound className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-600">아직 만든 편성표가 없어요</p>
              <p className="mt-1 text-xs text-slate-400"><span className="hidden sm:inline">위의 [새 편성표 만들기]를 누르면 새 탭에서 반을 짤 수 있어요.</span><span className="sm:hidden">[새 편성표 만들기]로 시작해요.</span></p>
            </div>
          ) : rows.map((r) => {
            const on = r.id === value;
            return (
              <div key={r.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 max-sm:rounded-xl max-sm:gap-2.5 max-sm:p-3.5 ${on ? "border-blue-500 bg-blue-50/60" : "border-slate-200 bg-white"}`}>
                <div className="min-w-0 flex-1 max-sm:basis-full">
                  <p className="truncate text-[15px] font-extrabold text-slate-800">
                    {r.title}
                    {on && <span className="ml-2 rounded-full bg-blue-600 px-2 py-0.5 align-middle text-[10px] font-black text-white">주보에 연결됨</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{r.image ? "이미지 편성표" : `반 ${r.groups}개 · ${r.people}명`}</p>
                </div>
                <a href={`/cell-group/${r.id}?from=${encodeURIComponent(location.pathname)}`} target="_blank" rel="opener"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-bold text-slate-700 hover:bg-slate-50 max-sm:flex-1 max-sm:justify-center max-sm:h-10 max-sm:rounded-lg max-sm:border-0 max-sm:bg-gray-100 max-sm:text-[13px] max-sm:text-gray-800">
                  편성표 열기 <ExternalLink className="h-3.5 w-3.5" />
                </a>
                {on ? (
                  <button type="button" onClick={() => void pick("")}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-bold text-slate-500 hover:text-red-500 max-sm:flex-1 max-sm:h-10 max-sm:rounded-lg max-sm:text-[13px]">
                    연결 해제
                  </button>
                ) : (
                  <button type="button" onClick={() => void pick(r.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-[12.5px] font-bold text-white hover:bg-slate-700 max-sm:flex-1 max-sm:justify-center max-sm:h-10 max-sm:rounded-lg max-sm:!bg-[#1B3A6B] max-sm:text-[13px]">
                    <Check className="h-3.5 w-3.5" /> <span className="hidden sm:inline">이 주보에 </span>보여 주기
                  </button>
                )}
                {/* 연결된 편성표: 성도 화면에 이미지로 / 반 편성으로 */}
                {on && (() => {
                  const cur: CellView = view || (r.hasMobile ? "image" : "names"); // 고르지 않았으면 성도 화면과 같은 기본값
                  return (
                    <div className="basis-full flex flex-wrap items-center gap-2 border-t border-blue-100 pt-3">
                      <span className="text-[12.5px] font-bold text-slate-600 max-sm:basis-full">성도 화면에</span>
                      {([["image", "이미지로 보여 주기"], ["names", "반 편성으로 보여 주기"]] as const).map(([k, label]) => {
                        const disabled = k === "image" ? !r.hasMobile : r.people === 0;
                        return (
                          <button key={k} type="button" disabled={disabled} onClick={() => void pickView(k)}
                            className={`rounded-full px-3 py-1.5 text-[12.5px] font-bold disabled:cursor-not-allowed disabled:opacity-40 max-sm:flex-1 max-sm:h-10 max-sm:rounded-lg max-sm:text-[13px] ${cur === k ? "bg-blue-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
                            <span className="hidden sm:inline">{label}</span><span className="sm:hidden">{label.replace(" 보여 주기", "")}</span>
                          </button>
                        );
                      })}
                      <span className="text-[11.5px] text-slate-400 break-keep max-sm:basis-full">
                        <span className="hidden sm:inline">{!r.hasMobile ? "휴대폰용(세로) 이미지를 올리면 이미지로도 보여 줄 수 있어요" : r.people === 0 ? "편성표에 이름을 넣으면 반 편성으로도 보여 줄 수 있어요" : "누르면 바로 바뀌어요"}</span><span className="sm:hidden">{!r.hasMobile ? "세로 이미지를 올리면 이미지로도 보여 줘요" : r.people === 0 ? "이름을 넣으면 반 편성으로도 보여 줘요" : "누르면 바로 바뀌어요"}</span>
                      </span>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[11.5px] text-slate-400 break-keep">
          <span className="hidden sm:inline">※ 연결하면 성도 주보 화면 오른쪽 위 ≡ 메뉴에 "반 · 셀 모임"이 바로 생겨요.</span><span className="sm:hidden">※ 연결하면 성도 화면 ≡ 메뉴에 바로 생겨요.</span>
        </p>
      </div>
    </div>
  );
}
