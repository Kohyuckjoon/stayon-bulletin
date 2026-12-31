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
    if (!n) { toast.error("양식 이름을 적어 주세요."); return; }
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
    ask({ title: "양식을 지울까요?", desc: "지워도 이미 만든 주보는 그대로예요.", rows: [{ label: "양식", value: f.name }], confirmLabel: "지우기", danger: true,
      onConfirm: async () => { const next = (list || []).filter((x) => x.id !== f.id); await save(next); if (next.length) pick(next[0]); else { setSelId(null); setName(""); setRows([]); } toast.success("지웠어요."); } });
  };
  const applyNow = () => {
    const clean = rows.filter((x) => x.label.trim() || x.value.trim());
    if (!clean.length) return;
    ask({ title: "이번 주보에 적용할까요?", desc: "이번 주보의 예배 순서가 이 양식으로 바뀌어요. 주보 편집의 저장하기를 눌러야 반영돼요.",
      rows: [{ label: "양식", value: name || "이름 없음" }, { label: "순서", value: `${clean.length}개` }], confirmLabel: "적용하기",
      onConfirm: () => { onApply(clean.map((x, i) => ({ id: `${Date.now()}${i}`, ...x }))); toast.success("이번 주보 예배 순서에 적용했어요."); } });
  };

  // (2026-12-23) 대표 "너무 AI스럽다 · 토스처럼 · 초등학생도 바로 이해" → 화면만 새로 그림(저장 · 불러오기 · 적용 흐름은 그대로)
  //  보라색 · 그림자 빼고 흰 바탕 + 회색 입력칸 + 파란 버튼. 양식 목록은 위쪽 버튼 줄, 순서는 번호 · 항목 · 담당 한 줄, 저장은 아래 큰 버튼
  const field = "h-12 w-full rounded-xl bg-[#F2F4F6] px-4 text-[16px] text-[#191F28] outline-none transition placeholder:text-[#B0B8C1] focus:bg-white focus:ring-2 focus:ring-[#3182F6]/50 sm:text-[15px]";
  const iconBtn = "flex h-9 w-9 items-center justify-center rounded-lg text-[#8B95A1] transition hover:bg-[#F2F4F6] hover:text-[#4E5968] disabled:opacity-25 disabled:hover:bg-transparent";
  const filled = rows.some((x) => x.label.trim() || x.value.trim());
  return (
    <div className="container mx-auto max-w-3xl px-4 py-6 max-sm:px-0 max-sm:py-0" style={{ wordBreak: "keep-all" }}>
      {node}
      <div className="rounded-3xl bg-white px-6 py-7 max-sm:rounded-none max-sm:px-5 max-sm:py-6">
        {/* 제목 */}
        <h2 className="text-[22px] font-bold tracking-tight text-[#191F28] max-sm:text-[20px]">예배 순서 양식</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-[#6B7684] max-sm:text-[14px]">자주 쓰는 예배 순서를 저장해 두면, 주보 만들 때 <b className="font-semibold text-[#333D4B]">불러오기</b> 한 번으로 채워져요.</p>

        {/* 양식 목록 — 버튼 줄 */}
        <div className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1">
          {list === null ? (
            <p className="py-2 text-[15px] text-[#8B95A1]">불러오는 중…</p>
          ) : (
            <>
              {list.map((f) => {
                const on = selId === f.id;
                return (
                  <button key={f.id} type="button" onClick={() => guard(() => pick(f))}
                    className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold transition ${on ? "bg-[#191F28] text-white" : "bg-[#F2F4F6] text-[#4E5968] hover:bg-[#E5E8EB]"}`}>
                    {f.name}<span className={on ? "text-white/60" : "text-[#8B95A1]"}>{f.items.length}</span>
                  </button>
                );
              })}
              {selId === "new" && <span className="flex h-11 shrink-0 items-center rounded-full bg-[#191F28] px-4 text-[15px] font-semibold text-white">{name || "새 양식"}<span className="ml-1.5 text-white/60">저장 전</span></span>}
              <button type="button" onClick={() => startNew()}
                className="flex h-11 shrink-0 items-center gap-1 rounded-full bg-[#E8F3FF] px-4 text-[15px] font-semibold text-[#1B64DA] transition hover:bg-[#D6E9FF]">
                <Plus className="h-4 w-4" />새 양식
              </button>
            </>
          )}
        </div>
        {list && list.length === 0 && selId !== "new" && toRows(currentSections).length > 0 && (
          <button type="button" onClick={() => startNew(toRows(currentSections))} className="mt-3 text-[14px] font-semibold text-[#3182F6]">이번 주보 순서로 첫 양식 만들기 ›</button>
        )}
      </div>

      {selId === null ? (
        list && list.length === 0 ? (
          <div className="mt-3 rounded-3xl bg-white px-6 py-14 text-center max-sm:mt-2 max-sm:rounded-none">
            <Bookmark className="mx-auto h-7 w-7 text-[#D1D6DB]" />
            <p className="mt-3 text-[16px] font-semibold text-[#333D4B]">아직 만든 양식이 없어요</p>
            <p className="mt-1 text-[14px] text-[#8B95A1]">위의 <b className="text-[#1B64DA]">+ 새 양식</b>을 눌러 시작해 보세요</p>
          </div>
        ) : null
      ) : (
        <div className="mt-3 rounded-3xl bg-white px-6 py-7 max-sm:mt-2 max-sm:rounded-none max-sm:px-5 max-sm:py-6">
          {/* 양식 이름 */}
          <label className="block text-[14px] font-semibold text-[#4E5968]">양식 이름</label>
          <input value={name} onChange={(e) => { setName(e.target.value.slice(0, 20)); setDirty(true); }} placeholder="예: 주일 1부 예배" className={`${field} mt-2 font-semibold`} />

          {/* 순서 */}
          <div className="mt-8 flex items-end justify-between">
            <p className="text-[17px] font-bold text-[#191F28]">예배 순서 <span className="text-[#3182F6]">{rows.length}</span></p>
            {toRows(currentSections).length > 0 && (
              <button type="button" onClick={() => ask({ title: "이번 주보 순서를 가져올까요?", desc: "지금 고치는 양식의 순서가 이번 주보의 예배 순서로 바뀌어요.", confirmLabel: "가져오기",
                onConfirm: () => { setRows(toRows(currentSections)); setDirty(true); } })}
                className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#6B7684] hover:text-[#3182F6]"><Copy className="h-4 w-4" />이번 주보 순서 가져오기</button>
            )}
          </div>
          <div className="mt-1.5 hidden grid-cols-[28px_minmax(0,3fr)_minmax(0,2fr)_116px] gap-3 px-0.5 text-[13px] font-medium text-[#8B95A1] sm:grid">
            <span /><span>무엇을 하나요</span><span>누가 하나요</span><span />
          </div>
          <ol className="mt-1">
            {rows.map((r, i) => (
              <li key={i} className="border-b border-[#F2F4F6] py-3 last:border-b-0">
                <div className="flex items-start gap-3">
                  <span className="mt-3 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F3FF] text-[13px] font-bold text-[#3182F6]">{i + 1}</span>
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <input value={r.label} onChange={(e) => edit(i, { label: e.target.value })} placeholder="예: 찬양" className={`${field} font-semibold`} />
                    <input value={r.value} onChange={(e) => edit(i, { value: e.target.value })} placeholder="예: 다같이" className={`${field} text-[#4E5968]`} />
                  </div>
                  <div className="mt-1.5 flex shrink-0 items-center max-sm:flex-col">
                    <button type="button" aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}><ChevronUp className="h-5 w-5" /></button>
                    <button type="button" aria-label="아래로" disabled={i === rows.length - 1} onClick={() => move(i, 1)} className={iconBtn}><ChevronDown className="h-5 w-5" /></button>
                    <button type="button" aria-label="이 순서 지우기" onClick={() => { setRows((x) => x.filter((_, k) => k !== i)); setDirty(true); }} className={`${iconBtn} hover:!bg-[#FFEEEE] hover:!text-[#F04452]`}><Trash2 className="h-[18px] w-[18px]" /></button>
                  </div>
                </div>
                <button type="button" onClick={() => setOpenRow(openRow === i ? null : i)} className="ml-10 mt-2 text-[13px] font-medium text-[#8B95A1] hover:text-[#4E5968]">
                  {openRow === i ? "문구 닫기" : (r.preview || r.content) ? "문구 · 전문 있음 ›" : "+ 문구 · 전문 넣기"}
                </button>
                {openRow === i && (
                  <div className="ml-10 mt-2 grid gap-2">
                    <textarea value={r.preview || ""} onChange={(e) => edit(i, { preview: e.target.value })} rows={2} placeholder="항목 아래 짧게 보일 문구 (선택) · 예: 찬송가 가사" className="w-full rounded-xl bg-[#F2F4F6] px-4 py-3 text-[15px] outline-none placeholder:text-[#B0B8C1] focus:bg-white focus:ring-2 focus:ring-[#3182F6]/50" />
                    <textarea value={r.content || ""} onChange={(e) => edit(i, { content: e.target.value })} rows={2} placeholder="성도가 눌렀을 때 보일 전문 (선택) · 예: 사도신경" className="w-full rounded-xl bg-[#F2F4F6] px-4 py-3 text-[15px] outline-none placeholder:text-[#B0B8C1] focus:bg-white focus:ring-2 focus:ring-[#3182F6]/50" />
                  </div>
                )}
              </li>
            ))}
          </ol>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setRows((r) => [...r, { label: "", value: "" }]); setDirty(true); }}
              className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#F2F4F6] text-[15px] font-semibold text-[#333D4B] transition hover:bg-[#E5E8EB]"><Plus className="h-4 w-4" />순서 추가</button>
            <button type="button" onClick={() => { if (bulk === null) setBulk(""); else if (!bulkClosing) closeBulk(); }}
              className={`flex h-12 items-center justify-center rounded-xl text-[15px] font-semibold transition ${bulk === null ? "bg-[#F2F4F6] text-[#333D4B] hover:bg-[#E5E8EB]" : "bg-[#E8F3FF] text-[#1B64DA]"}`}>한꺼번에 붙여넣기</button>
          </div>

          {/* 한꺼번에 붙여넣기: 한 줄에 순서 하나 — 점선 · 콜론 · 빗금 · 넓은 띄어쓰기로 항목/담당을 나눔 */}
          {bulk !== null && (() => {
            const parsed = parseWorshipOrder(bulk);
            const apply = (mode: "replace" | "append") => {
              const add = parsed.map((x) => ({ label: x.label, value: x.value }));
              setRows((r) => (mode === "replace" ? add : [...r.filter((x) => x.label.trim() || x.value.trim()), ...add]));
              setDirty(true); closeBulk();
              toast.success(`순서 ${add.length}개를 넣었어요. 저장하기를 눌러 주세요.`);
            };
            return (
              <div className={`mt-3 rounded-2xl bg-[#F9FAFB] p-4 ring-1 ring-[#E5E8EB] ${bulkClosing ? "animate-out fade-out duration-200 fill-mode-forwards" : "animate-in fade-in slide-in-from-top-1 duration-200"}`}>
                <p className="text-[14px] leading-relaxed text-[#4E5968]">주보의 예배 순서를 <b className="text-[#191F28]">한 줄에 하나씩</b> 붙여넣으세요. 무엇을 · 누가는 저절로 나눠요.</p>
                <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={7}
                  placeholder={"예배의 부름 ............ 인도자\n찬송 / 8장 / 다같이\n대표기도 : 홍길동 장로\n축도"}
                  className="mt-3 w-full rounded-xl bg-white px-4 py-3 text-[15px] leading-relaxed outline-none ring-1 ring-[#E5E8EB] placeholder:text-[#B0B8C1] focus:ring-2 focus:ring-[#3182F6]/50" />
                {parsed.length > 0 && (
                  <ol className="mt-3 overflow-hidden rounded-xl bg-white ring-1 ring-[#E5E8EB]">
                    {parsed.map((x, i) => (
                      <li key={i} className="flex items-center gap-3 border-b border-[#F2F4F6] px-4 py-2.5 text-[15px] last:border-b-0">
                        <span className="w-5 shrink-0 text-[13px] font-semibold text-[#8B95A1]">{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold text-[#191F28]">{x.label}</span>
                        <span className="shrink-0 truncate text-[#6B7684]">{x.value || "—"}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="mt-3 flex gap-2">
                  {filled && <button type="button" disabled={!parsed.length} onClick={() => apply("append")} className="h-12 flex-1 rounded-xl bg-white text-[15px] font-semibold text-[#333D4B] ring-1 ring-[#E5E8EB] disabled:opacity-40">뒤에 붙이기</button>}
                  <button type="button" disabled={!parsed.length} onClick={() => apply("replace")} className="h-12 flex-1 rounded-xl bg-[#3182F6] text-[15px] font-semibold text-white disabled:opacity-40">{filled ? `이 ${parsed.length}개로 바꾸기` : `순서 ${parsed.length}개 넣기`}</button>
                </div>
              </div>
            );
          })()}

          {/* 아래 버튼 */}
          <div className="mt-8 flex gap-2">
            <button type="button" onClick={applyNow} disabled={!filled}
              className="h-14 flex-1 rounded-2xl bg-[#E8F3FF] text-[16px] font-semibold text-[#1B64DA] transition hover:bg-[#D6E9FF] disabled:opacity-40">이번 주보에 적용</button>
            <button type="button" onClick={submit} disabled={saving}
              className="h-14 flex-1 rounded-2xl bg-[#3182F6] text-[16px] font-semibold text-white transition hover:bg-[#1B64DA] disabled:opacity-60">
              {saving ? "저장 중…" : dirty ? "저장하기" : "저장됨 ✓"}
            </button>
          </div>
          {selId !== "new" && <button type="button" onClick={removeForm} className="mx-auto mt-4 block text-[14px] font-medium text-[#8B95A1] hover:text-[#F04452]">이 양식 지우기</button>}
        </div>
      )}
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
