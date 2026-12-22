import { useEffect, useState } from "react";
import { parseWorshipOrder } from "../../utils/worshipOrderParse";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { toast } from "sonner";
import { Plus, Trash2, ChevronUp, ChevronDown, Bookmark, ListChecks, Copy } from "lucide-react";
import { auth, db } from "../../firebase";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { useConfirm } from "./ConfirmDialog";

// 예배 형식(2026-11-25) — 주보 편집의 별도 화면(왼쪽 메뉴 "예배 형식")에서 예배 순서를 형식(템플릿)으로 만들어 두고,
// 주보 내용 > 예배 순서의 "예배 형식 불러오기"로 그 주에 맞는 형식을 골라 씀.
// 예: 1예배 형식 = 경배와 찬양 · 기도회 · 말씀선포 · 축도 / 2예배 형식 = 묵상과 기도로 예배를 시작 · 기도회 · 말씀선포 · 기도회 · 축도
// 담는 것: 항목 · 내용(담당자) · 짧은 문구 · 상세 전문. 저장 위치: 교회 계정 users/{uid}.worshipTemplates
export type OrderItem = { id: string; label: string; value: string; preview?: string; content?: string; hidden?: boolean };
type Row = { label: string; value: string; preview?: string; content?: string };
export type WorshipForm = { id: string; name: string; items: Row[]; updatedAt: number };

// 교회 계정의 예배 형식 목록 읽기/쓰기
export function useWorshipForms() {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid || null);
  const [list, setList] = useState<WorshipForm[] | null>(null);
  useEffect(() => onAuthStateChanged(auth, (u) => setUid(u?.uid || null)), []);
  useEffect(() => {
    if (!uid) return;
    getDoc(doc(db, "users", uid)).then((s) => setList((s.data()?.worshipTemplates as WorshipForm[]) || [])).catch(() => setList([]));
  }, [uid]);
  const save = async (next: WorshipForm[]) => {
    if (!uid) throw new Error("no user");
    await setDoc(doc(db, "users", uid), { worshipTemplates: next }, { merge: true });
    setList(next);
  };
  return { list, save };
}
const toRows = (s: OrderItem[]): Row[] => s.filter((x) => x.label.trim() || x.value.trim())
  .map((x) => ({ label: x.label, value: x.value, ...(x.preview ? { preview: x.preview } : {}), ...(x.content ? { content: x.content } : {}) }));

// ── 별도 화면: 예배 형식 만들기·고치기 ─────────────────────────────────────────
export function WorshipFormsManager({ currentSections, onApply }: { currentSections: OrderItem[]; onApply: (items: OrderItem[]) => void }) {
  const { list, save } = useWorshipForms();
  const { ask, node } = useConfirm();
  const [selId, setSelId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [bulk, setBulk] = useState<string | null>(null); // 텍스트로 한꺼번에 입력(2026-11-30). null이면 닫힘
  // (2026-12-17) 모바일: 닫을 때도 위로 접히며 사라지도록 잠깐 남겨 둔 뒤 닫음
  const [bulkClosing, setBulkClosing] = useState(false);
  const closeBulk = () => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setBulkClosing(true);
      setTimeout(() => { setBulk(null); setBulkClosing(false); }, 220);
    } else setBulk(null);
  };

  // 처음 열 때 첫 형식을 고름
  useEffect(() => {
    if (list && selId === null && list.length) pick(list[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);

  function pick(f: WorshipForm) { setSelId(f.id); setName(f.name); setRows(f.items.map((x) => ({ ...x }))); setDirty(false); setOpenRow(null); }
  const guard = (go: () => void) => {
    if (!dirty) { go(); return; }
    ask({ title: "저장하지 않은 내용이 있어요", desc: "저장하지 않고 넘어가면 고친 내용이 사라져요.", confirmLabel: "저장 안 하고 넘어가기", danger: true, onConfirm: go });
  };
  const startNew = (from?: Row[]) => guard(() => {
    setSelId("new"); setName(""); setRows(from && from.length ? from : [{ label: "", value: "" }]); setDirty(true); setOpenRow(null);
  });
  const edit = (i: number, p: Partial<Row>) => { setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => { setRows((r) => { const n = [...r]; const j = i + d; if (j < 0 || j >= n.length) return r; [n[i], n[j]] = [n[j], n[i]]; return n; }); setDirty(true); };

  const submit = async () => {
    const n = name.trim();
    const clean = rows.filter((x) => x.label.trim() || x.value.trim());
    if (!n) { toast.error("형식 이름을 적어 주세요."); return; }
    if (!clean.length) { toast.error("순서를 하나 이상 적어 주세요."); return; }
    setSaving(true);
    try {
      const cur = list || [];
      if (selId === "new" || !selId) {
        const f: WorshipForm = { id: `w${Date.now().toString(36)}`, name: n, items: clean, updatedAt: Date.now() };
        await save([...cur, f]);
        setSelId(f.id);
      } else {
        await save(cur.map((f) => (f.id === selId ? { ...f, name: n, items: clean, updatedAt: Date.now() } : f)));
      }
      setRows(clean); setDirty(false);
      toast.success(`"${n}" 저장했어요.`);
    } catch {
      toast.error("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };
  const removeForm = () => {
    const f = (list || []).find((x) => x.id === selId);
    if (!f) return;
    ask({ title: "형식을 지울까요?", desc: "지워도 이미 만든 주보는 그대로예요.", rows: [{ label: "형식", value: f.name }], confirmLabel: "지우기", danger: true,
      onConfirm: async () => { const next = (list || []).filter((x) => x.id !== f.id); await save(next); if (next.length) pick(next[0]); else { setSelId(null); setName(""); setRows([]); } toast.success("지웠어요."); } });
  };
  const applyNow = () => {
    const clean = rows.filter((x) => x.label.trim() || x.value.trim());
    if (!clean.length) return;
    ask({ title: "이번 주보에 적용할까요?", desc: "이번 주보의 예배 순서가 이 형식으로 바뀌어요. 주보 편집의 저장하기를 눌러야 반영돼요.",
      rows: [{ label: "형식", value: name || "이름 없음" }, { label: "순서", value: `${clean.length}개` }], confirmLabel: "적용하기",
      onConfirm: () => { onApply(clean.map((x, i) => ({ id: `${Date.now()}${i}`, ...x }))); toast.success("이번 주보 예배 순서에 적용했어요."); } });
  };

  const inputCls = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[15px] outline-none focus:border-purple-400 max-sm:focus:border-[#3182F6] max-sm:border-gray-200 max-sm:placeholder:text-gray-400";
  return (
    <div className="container mx-auto px-4 py-6 max-w-5xl max-sm:px-0 max-sm:py-2">
      {node}
      <div className="mb-5 max-sm:mb-2 max-sm:bg-white max-sm:border-y max-sm:border-gray-200 max-sm:px-4 max-sm:py-4">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-2 max-sm:text-base max-sm:font-bold max-sm:gap-3"><ListChecks className="w-6 h-6 text-purple-500 max-sm:hidden" /><span className="sm:hidden w-1.5 h-5 bg-[#1B3A6B] rounded-full" /> 예배 순서 양식</h2>
        <p className="mt-1 text-[13.5px] text-slate-500 break-keep max-sm:text-xs max-sm:mt-1.5"><span className="hidden sm:inline">주일예배·수요예배처럼 자주 쓰는 예배 순서를 양식으로 여러 개 만들어 두고, 주보 내용 › 예배 순서에서 <b>예배 순서 양식 불러오기</b>로 골라 쓰세요.</span><span className="sm:hidden">자주 쓰는 순서를 저장해 두고 <b>양식 불러오기</b>로 써요.</span></p>
      </div>

      <div className="grid gap-4 max-sm:gap-2 md:grid-cols-[240px_minmax(0,1fr)] items-start">
        {/* 왼쪽: 형식 목록 */}
        <div className="rounded-[1.5rem] bg-white p-3 shadow-xl shadow-purple-500/5 max-sm:rounded-none max-sm:shadow-none max-sm:border-y max-sm:border-gray-200 max-sm:p-4">
          <button type="button" onClick={() => startNew()} className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-2.5 max-sm:h-11 max-sm:py-0 max-sm:mb-3 max-sm:!bg-[#1B3A6B] max-sm:active:!bg-[#152E56] text-[14px] font-bold text-white hover:bg-purple-700">
            <Plus className="w-4 h-4" /> 새 형식 만들기
          </button>
          {list === null ? (
            <p className="py-6 text-center text-sm text-slate-400">불러오는 중이에요…</p>
          ) : list.length === 0 && selId !== "new" ? (
            <div className="py-6 text-center">
              <Bookmark className="mx-auto h-5 w-5 text-slate-300" />
              <p className="mt-1.5 text-[13px] text-slate-400 break-keep">아직 만든 형식이 없어요</p>
              {toRows(currentSections).length > 0 && (
                <button type="button" onClick={() => startNew(toRows(currentSections))} className="mt-2 text-[12.5px] font-bold text-purple-600 hover:underline">이번 주보 순서로 시작하기</button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {selId === "new" && <div className="rounded-xl bg-purple-50 px-3 py-2.5 text-[14px] font-bold text-purple-700 max-sm:!bg-[#E8F3FF] max-sm:!text-[#1B64DA]">{name || "새 형식"} <span className="text-[11px] font-medium text-purple-400 max-sm:!text-[#3182F6]/60">(저장 전)</span></div>}
              {list.map((f) => (
                <button key={f.id} type="button" onClick={() => guard(() => pick(f))}
                  className={`rounded-xl px-3 py-2.5 text-left transition-colors ${selId === f.id ? "bg-purple-50 text-purple-700 max-sm:!bg-[#E8F3FF] max-sm:!text-[#1B64DA]" : "text-slate-700 hover:bg-slate-50"}`}>
                  <span className="block truncate text-[14px] font-bold">{f.name}</span>
                  <span className="block truncate text-[11.5px] text-slate-400">{f.items.length}개 순서</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 오른쪽: 형식 편집 */}
        <div className="rounded-[1.5rem] bg-white p-5 shadow-xl shadow-purple-500/5 max-sm:rounded-none max-sm:shadow-none max-sm:border-y max-sm:border-gray-200 max-sm:p-4">
          {selId === null ? (
            <div className="py-16 max-sm:py-8 text-center text-[14px] text-slate-400 break-keep"><span className="sm:hidden">위에서 형식을 고르거나 <b className="text-[#1B3A6B]">새 형식 만들기</b>를 눌러 주세요.</span><span className="hidden sm:inline">왼쪽에서 형식을 고르거나 <b className="text-purple-600">새 형식 만들기</b>를 눌러 주세요.</span></div>
          ) : (
            <>
              <label className="block text-[13px] font-bold text-slate-600">형식 이름</label>
              <input value={name} onChange={(e) => { setName(e.target.value.slice(0, 20)); setDirty(true); }} placeholder="예: 주일 1부 예배, 기도회 예배" className={`${inputCls} mt-1.5 max-sm:font-semibold max-sm:text-gray-900`} />

              <div className="mt-5 max-sm:mt-6 flex items-center justify-between">
                <p className="text-[13px] font-bold text-slate-600">예배 순서 <span className="font-medium text-slate-400">{rows.length}개</span></p>
                {toRows(currentSections).length > 0 && (
                  <button type="button" onClick={() => ask({ title: "이번 주보 순서를 가져올까요?", desc: "지금 편집 중인 형식의 순서가 이번 주보의 예배 순서로 바뀌어요.", confirmLabel: "가져오기",
                    onConfirm: () => { setRows(toRows(currentSections)); setDirty(true); } })}
                    className="inline-flex items-center gap-1 text-[12.5px] font-bold text-slate-500 hover:text-purple-600"><Copy className="w-3.5 h-3.5" /> <span className="hidden sm:inline">이번 주보 순서 </span>가져오기</button>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-2 max-sm:gap-0">
                {rows.map((r, i) => (
                  <div key={i} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3 max-sm:rounded-none max-sm:bg-transparent max-sm:border-0 max-sm:border-t max-sm:px-0 max-sm:py-3">
                    <div className="flex items-center gap-2 max-sm:flex-wrap">
                      <span className="max-sm:hidden w-6 shrink-0 text-center text-[13px] font-bold text-slate-400">{i + 1}</span>
                      <input value={r.label} onChange={(e) => edit(i, { label: e.target.value })} placeholder="항목 (예: 경배와 찬양)" className={`${inputCls} flex-[3] max-sm:font-semibold max-sm:text-gray-900 max-sm:tracking-[-0.01em]`} />
                      <input value={r.value} onChange={(e) => edit(i, { value: e.target.value })} placeholder="담당 (예: 다같이)" className={`${inputCls} flex-[2] max-sm:text-[14px] max-sm:text-gray-600 max-sm:h-10 max-sm:order-last max-sm:basis-full`} />
                      <div className="flex shrink-0 flex-col max-sm:flex-row max-sm:gap-1.5">
                        <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 max-sm:h-9 max-sm:w-9 max-sm:rounded-lg max-sm:border max-sm:border-gray-200 max-sm:bg-white max-sm:text-gray-600 max-sm:active:bg-gray-50 max-sm:flex max-sm:items-center max-sm:justify-center"><ChevronUp className="w-4 h-4" /></button>
                        <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="rounded p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 max-sm:h-9 max-sm:w-9 max-sm:rounded-lg max-sm:border max-sm:border-gray-200 max-sm:bg-white max-sm:text-gray-600 max-sm:active:bg-gray-50 max-sm:flex max-sm:items-center max-sm:justify-center"><ChevronDown className="w-4 h-4" /></button>
                      </div>
                      <button type="button" onClick={() => { setRows((x) => x.filter((_, k) => k !== i)); setDirty(true); }} className="shrink-0 rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-500 max-sm:h-10 max-sm:w-9 max-sm:p-0 max-sm:flex max-sm:items-center max-sm:justify-center max-sm:text-red-500 max-sm:active:text-red-600" aria-label="이 순서 지우기"><Trash2 className="w-4 h-4 max-sm:w-[18px] max-sm:h-[18px]" /></button>
                    </div>
                    <button type="button" onClick={() => setOpenRow(openRow === i ? null : i)} className="ml-8 max-sm:ml-0 mt-1.5 max-sm:mt-2 text-[12px] font-medium text-slate-400 hover:text-slate-600">
                      {openRow === i ? "문구 접기 ▴" : (r.preview || r.content) ? "문구 · 전문 있음 ▾" : "+ 문구 · 전문 추가 ▾"}
                    </button>
                    {openRow === i && (
                      <div className="ml-8 max-sm:ml-0 mt-2 grid gap-2">
                        <textarea value={r.preview || ""} onChange={(e) => edit(i, { preview: e.target.value })} rows={2} placeholder="[선택] 항목 아래 짧게 보일 문구 (예: 찬송가 가사)" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-purple-400 max-sm:focus:border-[#3182F6]" />
                        <textarea value={r.content || ""} onChange={(e) => edit(i, { content: e.target.value })} rows={2} placeholder="[선택] 성도가 눌렀을 때 보일 전문 (사도신경, 주기도문 등)" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-purple-400 max-sm:focus:border-[#3182F6]" />
                      </div>
                    )}
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2 max-sm:mt-2">
                  <button type="button" onClick={() => { setRows((r) => [...r, { label: "", value: "" }]); setDirty(true); }}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-purple-100 py-3 text-[14px] font-bold text-purple-600 hover:bg-purple-50 max-sm:h-11 max-sm:py-0 max-sm:rounded-xl max-sm:border-0 max-sm:bg-gray-100 max-sm:text-gray-800 max-sm:font-semibold max-sm:[&_svg]:text-gray-500">
                    <Plus className="w-4 h-4" /> 순서 추가
                  </button>
                  <button type="button" onClick={() => { if (bulk === null) setBulk(""); else if (!bulkClosing) closeBulk(); }}
                    className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 py-3 text-[14px] font-bold max-sm:h-11 max-sm:py-0 max-sm:rounded-xl max-sm:border-0 max-sm:font-semibold ${bulk === null ? "max-sm:bg-gray-100 max-sm:text-gray-800" : "max-sm:bg-[#E8F3FF] max-sm:text-[#1B64DA]"} ${bulk === null ? "border-dashed border-purple-100 text-purple-600 hover:bg-purple-50" : "border-purple-300 bg-purple-50 text-purple-700"}`}>
                    ≡ <span className="hidden sm:inline">텍스트로 </span>한꺼번에 입력
                  </button>
                </div>
                {/* 텍스트로 한꺼번에 입력: 한 줄에 순서 하나, 점선·콜론·빗금·넓은 띄어쓰기로 항목/담당을 자동으로 나눔 */}
                {bulk !== null && (() => {
                  const parsed = parseWorshipOrder(bulk);
                  const hasRows = rows.some((x) => x.label.trim() || x.value.trim());
                  const apply = (mode: "replace" | "append") => {
                    const add = parsed.map((x) => ({ label: x.label, value: x.value }));
                    setRows((r) => (mode === "replace" ? add : [...r.filter((x) => x.label.trim() || x.value.trim()), ...add]));
                    setDirty(true); closeBulk();
                    toast.success(`순서 ${add.length}개를 넣었어요. 형식 저장을 눌러 주세요.`);
                  };
                  return (
                    <div className={`rounded-2xl border border-purple-200 bg-purple-50/40 p-3 max-sm:mt-4 max-sm:-mx-4 max-sm:px-4 max-sm:py-4 max-sm:rounded-none max-sm:border-0 max-sm:bg-[#F2F4F6] max-sm:duration-300 max-sm:ease-out ${bulkClosing ? "max-sm:animate-out max-sm:fade-out max-sm:slide-out-to-top-2 max-sm:!duration-200 max-sm:fill-mode-forwards" : "max-sm:animate-in max-sm:fade-in max-sm:slide-in-from-top-2"}`}>
                      <p className="text-[12.5px] leading-relaxed text-slate-600 break-keep"><span className="hidden sm:inline">주보의 예배 순서를 그대로 붙여넣으세요. <b>한 줄에 순서 하나</b>이고, 점선(……) · 콜론(:) · 빗금(/) · 넓은 띄어쓰기로 <b>항목</b>과 <b>담당</b>을 자동으로 나눠요. 앞의 번호는 지워요.</span><span className="sm:hidden">순서를 <b>한 줄에 하나씩</b> 붙여넣으세요. 항목과 담당은 자동으로 나눠요.</span></p>
                      <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={7}
                        placeholder={"예배의 부름 ............ 인도자\n찬송 / 8장 / 다같이\n대표기도 : 홍길동 장로\n성경봉독  요한복음 3:16  인도자\n축도"}
                        className="mt-2 max-sm:mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[14px] outline-none focus:border-purple-400 max-sm:border-gray-200 max-sm:px-3.5 max-sm:py-3 max-sm:leading-[1.65] max-sm:placeholder:text-gray-400 max-sm:focus:border-[#3182F6]" />
                      {parsed.length > 0 && (
                        <div className="mt-2 max-sm:mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white max-sm:border-gray-300 max-sm:border-x-0 max-sm:rounded-none">
                          <div className="grid grid-cols-[28px_minmax(0,3fr)_minmax(0,2fr)] max-sm:grid-cols-[22px_minmax(0,3fr)_minmax(0,1fr)] gap-2 border-b border-slate-100 max-sm:border-gray-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-500"><span>#</span><span>항목</span><span>담당</span></div>
                          {parsed.map((x, i) => (
                            <div key={i} className="grid grid-cols-[28px_minmax(0,3fr)_minmax(0,2fr)] max-sm:grid-cols-[22px_minmax(0,3fr)_minmax(0,1fr)] gap-2 border-b border-slate-50 max-sm:border-gray-100 px-3 py-1.5 text-[13px] last:border-b-0">
                              <span className="text-slate-400">{i + 1}</span><span className="truncate font-semibold text-slate-800">{x.label}</span><span className="truncate text-slate-600">{x.value || <span className="text-slate-300">—</span>}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="mt-2 max-sm:mt-3 flex flex-wrap justify-end gap-2">
                        {hasRows && <button type="button" disabled={!parsed.length} onClick={() => apply("append")} className="rounded-xl border border-purple-200 bg-white px-3 py-2 text-[13px] font-bold text-purple-700 disabled:opacity-40 max-sm:flex-1 max-sm:h-11 max-sm:!border-gray-200 max-sm:!text-gray-800"><span className="hidden sm:inline">지금 순서 </span>뒤에 붙이기</button>}
                        <button type="button" disabled={!parsed.length} onClick={() => apply("replace")} className="rounded-xl bg-purple-600 px-3 py-2 text-[13px] font-bold text-white disabled:opacity-40 max-sm:flex-1 max-sm:h-11 max-sm:!bg-[#1B3A6B]">{hasRows ? `이 ${parsed.length}개로 바꾸기` : `순서 ${parsed.length}개 넣기`}</button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 max-sm:flex-col-reverse max-sm:items-stretch">
                {selId !== "new" && <button type="button" onClick={removeForm} className="rounded-xl px-3 py-2.5 text-[13px] font-bold text-red-500 hover:bg-red-50">형식 지우기</button>}
                <div className="ml-auto flex gap-2 max-sm:ml-0 max-sm:[&>button]:flex-1 max-sm:[&>button]:h-12">
                  <button type="button" onClick={applyNow} disabled={!rows.some((x) => x.label.trim() || x.value.trim())} className="rounded-xl border border-purple-200 bg-white px-4 py-2.5 text-[14px] font-bold text-purple-700 hover:bg-purple-50 disabled:opacity-40 max-sm:!border-0 max-sm:!bg-gray-100 max-sm:!text-gray-800 max-sm:font-semibold">이번 주보에 적용</button>
                  <button type="button" onClick={submit} disabled={saving} className="rounded-xl bg-purple-600 px-5 py-2.5 text-[14px] font-bold text-white shadow-[0_6px_16px_rgba(147,51,234,0.25)] hover:bg-purple-700 disabled:opacity-50 max-sm:!bg-[#1B3A6B] max-sm:!shadow-none">
                    {saving ? "저장 중…" : dirty ? "형식 저장" : "저장됨 ✓"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── 예배 순서 칸의 "예배 형식 불러오기" ─────────────────────────────────────────
export function WorshipFormPicker({ currentSections, onApply, onManage }: { currentSections: OrderItem[]; onApply: (items: OrderItem[]) => void; onManage: () => void }) {
  const { list } = useWorshipForms();
  const [open, setOpen] = useState(false);
  const { ask, node } = useConfirm();
  const apply = (f: WorshipForm) => {
    const doIt = () => { onApply(f.items.map((x, i) => ({ id: `${Date.now()}${i}`, ...x }))); setOpen(false); toast.success(`"${f.name}"을 불러왔어요. 저장하기를 눌러야 주보에 반영돼요.`); };
    if (!toRows(currentSections).length) { doIt(); return; }
    setOpen(false);
    ask({ title: "이 형식으로 바꿀까요?", desc: "지금 적혀 있는 예배 순서가 이 형식으로 바뀌어요.", rows: [{ label: "형식", value: f.name }, { label: "순서", value: `${f.items.length}개` }], confirmLabel: "불러오기", onConfirm: doIt });
  };
  return (
    <>
      {node}
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-4 max-sm:px-3 h-10 max-sm:h-11 max-sm:rounded-xl max-sm:border-0 max-sm:bg-gray-100 max-sm:text-gray-800 max-sm:font-semibold max-sm:[&_svg]:text-gray-500 text-[13px] font-bold text-purple-700 hover:bg-purple-100 whitespace-nowrap">
        <ListChecks className="w-4 h-4" /> {/* (2026-12-17) 모바일은 짧게 */}<span className="hidden sm:inline">예배 순서 양식 불러오기</span><span className="sm:hidden">양식 불러오기</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md max-h-[85svh] overflow-y-auto rounded-[1.75rem] border-0 bg-white p-6">
          <DialogTitle className="text-[19px] font-black text-slate-900">예배 순서 양식 불러오기</DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-slate-500 break-keep">이번 주에 맞는 형식을 고르면 예배 순서가 그대로 채워져요.</DialogDescription>
          <div className="mt-4 flex flex-col gap-2">
            {list === null ? <p className="py-6 text-center text-sm text-slate-400">불러오는 중이에요…</p>
              : list.length === 0 ? <p className="rounded-2xl bg-slate-50 py-8 text-center text-[13.5px] text-slate-500">아직 만든 예배 순서 양식이 없어요.</p>
              : list.map((f) => (
                <button key={f.id} type="button" onClick={() => apply(f)} className="rounded-2xl border border-slate-200 px-4 py-3 text-left transition-all hover:border-purple-300 hover:bg-purple-50/40">
                  <span className="block text-[15px] font-bold text-slate-900">{f.name}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-slate-500 break-keep">{f.items.map((x) => x.label).filter(Boolean).join(" → ")}</span>
                </button>
              ))}
          </div>
          <button type="button" onClick={() => { setOpen(false); onManage(); }} className="mt-4 w-full rounded-xl bg-slate-100 py-3 text-[14px] font-bold text-slate-600 hover:bg-slate-200">예배 순서 양식 만들기 · 고치기 →</button>
        </DialogContent>
      </Dialog>
    </>
  );
}
