// 콘티온 웹(2026-12-16) — 코드 바꾸기
// (2026-12-19) 앱 흐름도 "코드 바꾸기 흐름 · 지금 앱(갈림길 포함)"과 같게 바꿈 — AI는 [키 바꾸기]를 고를 때만 부름
//   ① 악보 올리기 → ② 올린 뒤 갈림길: [이대로 저장](AI 안 부름 · 원래 악보 그대로 보관함) / [키 바꾸기]
//   → ③ AI가 코드 찾기(못 찾으면 요령 + [다른 사진 올리기]) → ④ 몇 키로 → ⑤ 다 바꿨어요 → 저장 끝 팝업
//   저장 끝 팝업: [보관함 가기] [이번 주 콘티에 넣기] / [⌂ 홈으로 가기] (앱 chord_flow.dart · showPutInConti 와 같음)
//   기존: ① 악보 올리기·곡 정보(곡 이름 · 넣을 콘티 · 메모) → 바로 AI 코드 찾기
import { useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Upload, Check, ChevronLeft, X, Home, Camera } from "lucide-react";
import { Page } from "./Screens";
import { useSpace } from "./Space";
import { Modal, MSelect, PrimaryBtn, W } from "./ui";
import { saveSetlist, type Chord, type SheetPage, type Setlist } from "./data";
import { loadPicked, readChords, saveSheet, normalizeChord, AiError, NO_CHORDS, type Picked } from "./chord";
import { renderPage, canvasBlob, downloadBlob, safeName } from "./render";
import { SheetPageView, useChordView, ChordModeToggle, useChordSize, ChordSizeStepper } from "./SheetView";
import { KEY_NAMES, keyAfter, noteIndex, semitoneBetween } from "./transpose";
import { mdLabel } from "./schedule";

const SHOW = (k: string) => k.replace("b", "♭");
const STEPS = ["① 악보 올리기", "② 올린 악보 확인", "③ AI가 코드 찾기", "④ 키 고르기", "⑤ 확인 · 저장"];

// 파일 이름 → 곡 이름 · 키 (앱 uploadTitleKey 처럼 파일 이름 끝의 키 글자를 읽음. 예: "주 하나님_G키.jpg")
function fromFileName(name: string): { title: string; key: string } {
  // (2026-12-19) 웹에서 받은 파일은 이름이 %EC%98%88… 처럼 인코딩돼 올 때가 있음 → 풀어서 씀
  let raw = name;
  try { if (/%[0-9A-Fa-f]{2}/.test(raw)) raw = decodeURIComponent(raw); } catch { /* 못 풀면 그대로 */ }
  let stem = raw.replace(/\.[^.]+$/, "").replace(/[_+]+/g, " ").replace(/\s+/g, " ").trim();
  let key = "";
  const m = stem.match(/(?:^|[\s\-(\[])([A-Ga-g][#b♯♭]?)\s*(?:키|key|KEY|Key)?[\])]?\s*$/);
  if (m) {
    const i = noteIndex(normalizeChord(m[1][0].toUpperCase() + m[1].slice(1)));
    if (i >= 0) { key = KEY_NAMES[i]; stem = stem.slice(0, m.index).replace(/[\s\-(\[]+$/, "").trim(); }
  }
  return { title: stem, key };
}

type Saved = { id: string; changed: boolean; key: string; orig: string };

export function ChordFlow() {
  const s = useSpace();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState(0);
  const [pic, setPic] = useState<Picked | null>(null);
  const [title, setTitle] = useState("");
  const [fileKey, setFileKey] = useState(""); // 파일 이름에서 읽은 키(이대로 저장할 때 씀)
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  const [ai, setAi] = useState(0); // 0 준비 1 악보 읽기 2 코드 찾기 3 키 알아내기
  const [cv, setCv] = useChordView(); // 코드 보는 방법(2026-12-19)
  const [cs, setCs] = useChordSize(); // 코드 글자 크기(2026-12-19)
  const [chords, setChords] = useState<Chord[]>([]);
  const [orig, setOrig] = useState("C");
  const [target, setTarget] = useState("C");
  const [fix, setFix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [putOpen, setPutOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const page: SheetPage | null = pic ? { url: pic.url, width: pic.width, height: pic.height, chords, analyzed: true } : null;
  const semi = semitoneBetween(orig, target);
  const unsure = chords.filter((c) => c.unsure);
  // 넣을 콘티: 콘티 화면에서 들어왔으면(?set=) 그 콘티, 아니면 이번 주 콘티
  const putTarget: Setlist | null = useMemo(() => s.setlists.find((x) => x.id === params.get("set")) || s.thisWeek || null, [s.setlists, s.thisWeek, params]);

  const pick = async (f?: File | null) => {
    setErr("");
    if (!f) return;
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) return setErr("PDF는 곧 지원돼요. 지금은 사진(jpg·png)으로 올려 주세요");
    if (!f.type.startsWith("image/")) return setErr("사진(jpg·png) 파일만 올릴 수 있어요");
    try {
      if (pic) URL.revokeObjectURL(pic.url);
      const p = await loadPicked(f);
      const n = fromFileName(f.name);
      setPic(p); setTitle(n.title); setFileKey(n.key);
      setChords([]); setFix(false);
      setStep(1); // 올리면 바로 ② 갈림길
    } catch (e) { setErr((e as Error).message); }
  };

  const runAi = async () => {
    if (!pic) return;
    setStep(2); setErr(""); setAi(0);
    try {
      const r = await readChords(pic, setAi, s.teamId); // (2026-12-23) 팀 화면이면 팀 포인트
      setChords(r.chords); setOrig(r.key); setTarget(r.key);
      if (!title.trim() && r.title) setTitle(r.title);
      setAi(4);
      setTimeout(() => setStep(3), 600); // 다 찾으면 자동으로 ④
    } catch (e) {
      if (!(e instanceof AiError)) console.error("[코드 찾기] 웹에서 처리하다 오류", e); // (2026-12-19) 원인 확인용
      setErr(e instanceof AiError ? e.message : "코드를 읽지 못했어요. 다시 해 주세요");
    }
  };

  const savePhoto = async () => {
    if (!page) return;
    try { downloadBlob(await canvasBlob(await renderPage(page, orig, semi)), `${safeName(title)}_${target}키.png`); }
    catch (e) { setErr((e as Error).message); }
  };

  // changed=false: [이대로 저장] — AI 없이 원래 악보 그대로(코드 없음, 키는 파일 이름에서 읽은 것 · 모르면 빈 칸 = 키 미정)
  const save = async (changed: boolean) => {
    if (!pic) return;
    setBusy(true); setErr("");
    try {
      const name = title.trim() || "제목 없는 악보";
      const o = changed ? orig : fileKey, k = changed ? target : fileKey;
      const pg = changed && page ? page : { width: pic.width, height: pic.height, chords: [], analyzed: false };
      const id = await saveSheet(s.space, s.user.uid, pic, pg, name, o, k);
      setSaved({ id, changed, key: k, orig: o });
    } catch (e) {
      console.error(e);
      setErr(/demo/.test(String(e)) ? "데모 화면이라 저장하지 않았어요" : "저장하지 못했어요. 잠시 후 다시 해 주세요");
    } finally { setBusy(false); }
  };

  const noChords = err === NO_CHORDS;

  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">코드 바꾸기</h1>
      <div className="mt-5 flex w-full max-w-[480px] gap-2">{STEPS.map((_, i) => <span key={i} className="h-1 flex-1 rounded-full transition-colors duration-300" style={{ background: i <= step ? W.ink : "#E5E8EB" }} />)}</div>
      <p className="mt-2.5 text-[15px] font-bold" style={{ color: W.blue }}>{step + 1} / {STEPS.length} · {STEPS[step]}</p>
      <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />

      {/* ① 악보 올리기 */}
      {step === 0 && (
        <div className="mt-6 rounded-3xl bg-white p-5 lg:p-7 animate-in fade-in">
          <p className="text-[22px] font-extrabold leading-snug">바꿀 악보를<br /><span style={{ color: W.blue }}>올려 주세요</span></p>
          <p className="mt-1.5 text-[14px]" style={{ color: W.muted }}>사진(jpg·png)을 끌어다 놓거나 파일을 골라요</p>
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files?.[0]); }}
            className="mt-5 flex h-[420px] flex-col items-center justify-center rounded-2xl border-2 border-dashed transition lg:h-[520px]"
            style={{ borderColor: drag ? W.blue : "#D1D6DB", background: drag ? W.blueBg : "#fff" }}>
            <Upload className="h-10 w-10" />
            <p className="mt-5 text-[20px] font-extrabold lg:text-[22px]">악보를 여기에 끌어다 놓으세요</p>
            <p className="mt-2 text-[15px]" style={{ color: W.sub }}>사진(jpg·png) · PDF는 곧 지원돼요</p>
            <button type="button" onClick={() => fileRef.current?.click()} className="mt-5 h-14 w-60 rounded-2xl text-[17px] font-bold text-white transition active:scale-[0.97]" style={{ background: W.ink }}>파일 고르기</button>
          </div>
          {err && <p className="mt-3 text-[14px] font-semibold text-[#F04452]">{err}</p>}
        </div>
      )}

      {/* ② 올린 뒤 갈림길 — [이대로 저장](AI 안 부름) / [키 바꾸기](이때만 AI) */}
      {step === 1 && pic && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-5 animate-in fade-in">
          <div className="rounded-3xl bg-white p-5 lg:p-6">
            <div className="flex items-center justify-between">
              <p className="text-[18px] font-extrabold">올린 악보</p>
              <button type="button" onClick={() => fileRef.current?.click()} className="text-[14px] font-bold" style={{ color: W.sub }}>다른 사진 고르기</button>
            </div>
            <div className="mt-4 flex h-[480px] justify-center overflow-hidden rounded-2xl p-3 lg:h-[calc(100vh-300px)] lg:min-h-[520px]" style={{ background: "#E9ECEF" }}>
              <img src={pic.url} alt="" className="h-full object-contain" />
            </div>
          </div>
          <div className="flex flex-col self-start rounded-3xl bg-white p-5 lg:p-7">
            <p className="text-[24px] font-extrabold">악보를 올렸어요</p>
            <p className="mt-1 text-[16px]" style={{ color: W.sub }}>키를 바꿀 건가요?</p>
            <label className="mt-6 block"><span className="mb-1.5 block text-[14px] font-bold" style={{ color: W.sub }}>곡 이름</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 주 하나님 지으신 모든 세계" className="h-14 w-full rounded-xl px-4 text-[16px] outline-none" style={{ background: W.field }} />
              <span className="mt-1.5 block text-[13px]" style={{ color: W.muted }}>파일 이름으로 채워 뒀어요 · 비워 두고 [키 바꾸기]를 누르면 AI가 읽은 제목으로 채워요</span></label>
            {err && <p className="mt-3 text-[14px] font-semibold text-[#F04452]">{err}</p>}
            <div className="mt-8 space-y-2">
              <PrimaryBtn className="!h-14 text-[17px]" disabled={busy} onClick={() => void save(false)}>{busy ? "저장하는 중…" : "이대로 저장"}</PrimaryBtn>
              <button type="button" disabled={busy} onClick={() => void runAi()} className="flex h-16 w-full flex-col items-center justify-center rounded-2xl transition hover:brightness-95 active:scale-[0.98] disabled:opacity-40" style={{ background: W.bg }}>
                <span className="text-[16px] font-bold">키 바꾸기</span>
                <span className="text-[12px]" style={{ color: W.muted }}>AI가 코드를 찾아요 · 10초쯤</span>
              </button>
            </div>
            <p className="mt-3 text-[13px]" style={{ color: W.muted }}>[이대로 저장]은 코드를 찾지 않고 원래 악보 그대로 보관함에 넣어요 (포인트 안 씀)</p>
          </div>
        </div>
      )}

      {/* ③ AI가 코드 찾기 */}
      {step === 2 && pic && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-5 animate-in fade-in">
          <div className="rounded-3xl bg-white p-5 lg:p-6">
            <p className="text-[18px] font-extrabold">올린 악보</p>
            <div className="mt-4 flex h-[480px] justify-center overflow-hidden rounded-2xl p-3 lg:h-[calc(100vh-300px)] lg:min-h-[520px]" style={{ background: "#E9ECEF" }}><img src={pic.url} alt="" className="h-full object-contain" /></div>
          </div>
          <div className="flex flex-col self-start rounded-3xl bg-white p-5 lg:p-7">
            {noChords ? (
              <>
                {/* 코드를 못 찾았을 때(앱 흐름도) — 요령 + [다른 사진 올리기] */}
                <p className="text-[24px] font-extrabold leading-snug">코드를<br /><span style={{ color: W.blue }}>못 찾았어요</span></p>
                <p className="mt-2 text-[15px]" style={{ color: W.sub }}>사진이 흐리거나 코드가 손글씨면 그럴 수 있어요</p>
                <div className="mt-5 rounded-2xl p-5" style={{ background: W.bg }}>
                  <p className="text-[15px] font-bold">이렇게 해 보세요</p>
                  <ul className="mt-2 space-y-1 text-[14px]" style={{ color: W.sub }}>
                    <li>· 밝은 곳에서 악보를 반듯하게 찍기</li>
                    <li>· 악보 한 장씩 따로 올리기</li>
                    <li>· 인쇄된 악보면 더 잘 찾아요</li>
                  </ul>
                </div>
                <button type="button" onClick={() => fileRef.current?.click()} className="mt-6 flex h-16 w-full items-center gap-3 rounded-2xl px-5 text-left transition hover:brightness-95 active:scale-[0.98]" style={{ background: W.bg }}>
                  <Camera className="h-5 w-5" /><span><span className="block text-[16px] font-bold">다른 사진 올리기</span><span className="text-[12px]" style={{ color: W.muted }}>다시 찍거나 다른 파일 고르기</span></span>
                </button>
                <button type="button" onClick={() => { setErr(""); setStep(1); }} className="mt-3 text-[14px] font-bold" style={{ color: W.sub }}>원래 악보 그대로 저장하기 ›</button>
              </>
            ) : (
              <>
                <p className="text-[24px] font-extrabold">{err ? "코드를 찾지 못했어요" : ai >= 4 ? "코드를 다 찾았어요" : "AI가 코드를 찾고 있어요"}</p>
                <p className="mt-2 text-[15px]" style={{ color: W.sub }}>{err || "10초쯤 걸려요 · 이 화면에서 기다려 주세요"}</p>
                {!err && <div className="mt-4 h-2 overflow-hidden rounded-full" style={{ background: "#E5E8EB" }}><div className="h-full rounded-full transition-all duration-700" style={{ width: `${[8, 30, 60, 85, 100][ai]}%`, background: W.blue }} /></div>}
                <ul className="mt-6 space-y-4 text-[18px]">
                  {["악보 읽기", "코드 찾기", "지금 키 알아내기"].map((t, i) => {
                    const doneI = ai > i + 1 || ai >= 4, now = !doneI && ai === i + 1 && !err;
                    return <li key={t} className="flex items-center gap-2.5" style={{ color: doneI || now ? W.ink : "#B0B8C1", fontWeight: now ? 800 : 500 }}>
                      {doneI ? <Check className="h-5 w-5" /> : <span className="h-5 w-5 rounded-full border-2" style={{ borderColor: now ? W.ink : "#D1D6DB" }} />}{t}{now && " …"}</li>;
                  })}
                </ul>
                <div className="min-h-10 flex-1" />
                {err ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => { setErr(""); setStep(1); }} className="h-14 rounded-xl text-[16px] font-bold" style={{ background: W.bg }}>뒤로</button>
                    <PrimaryBtn className="!h-14" onClick={() => void runAi()}>다시 해 보기</PrimaryBtn>
                  </div>
                ) : <p className="text-[14px]" style={{ color: W.muted }}>다 찾으면 자동으로 ④ 키 고르기로 넘어가요</p>}
              </>
            )}
          </div>
        </div>
      )}

      {/* ④ 몇 키로 바꿀까요 */}
      {step === 3 && page && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-5 animate-in fade-in">{/* (2026-12-19) 왼쪽 카드 폭 줄이고 악보를 크게 */}
          <div className="flex flex-col self-start rounded-3xl bg-white p-5 lg:p-7">
            <p className="text-[22px] font-extrabold">몇 키로 바꿀까요?</p>
            <div className="mt-5 flex h-24 items-center justify-center gap-5 rounded-2xl text-[40px] font-extrabold" style={{ background: W.bg }}>
              <span style={{ color: W.muted }}>{SHOW(orig)}</span><span className="text-[28px]" style={{ color: W.muted }}>→</span><span>{SHOW(target)}</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setTarget(keyAfter(target, -1))} className="h-16 rounded-2xl text-[17px] font-bold" style={{ background: W.bg }}>반음 내리기 −</button>
              <button type="button" onClick={() => setTarget(keyAfter(target, 1))} className="h-16 rounded-2xl text-[17px] font-bold" style={{ background: W.bg }}>반음 올리기 +</button>
            </div>
            {/* (2026-12-19) 키 버튼 12개 → Material 셀렉 박스 */}
            <MSelect className="mt-6" label="바꿀 키" value={target} onChange={setTarget}
              options={KEY_NAMES.map((k) => ({ value: k, label: `${SHOW(k)}키`, hint: k === orig ? "원래 키" : undefined }))} />
            <div className="min-h-6 flex-1" />
            <PrimaryBtn className="!h-14 text-[17px]" disabled={target === orig} onClick={() => setStep(4)}>{target === orig ? "바꿀 키를 골라 주세요" : `${SHOW(target)}키로 바꾸기`}</PrimaryBtn>
          </div>
          <div className="rounded-3xl bg-white p-6">
            <div className="flex items-center justify-between">
              <p className="text-[18px] font-extrabold">지금 악보 ({SHOW(orig)}키)</p>
              <select value={orig} onChange={(e) => setOrig(e.target.value)} className="rounded-lg px-2 py-1 text-[13px] outline-none" style={{ background: W.bg, color: W.sub }} title="원래 키가 틀렸으면 고쳐 주세요">
                {KEY_NAMES.map((k) => <option key={k} value={k}>원래 키 {SHOW(k)}</option>)}
              </select>
            </div>
            <div className="mt-4 max-h-[600px] overflow-y-auto rounded-2xl p-3 lg:max-h-[calc(100vh-230px)] lg:min-h-[600px]" style={{ background: "#E9ECEF" }}><SheetPageView page={page} origKey={orig} semi={0} className="mx-auto max-w-[900px]" /></div>
          </div>
        </div>
      )}

      {/* ⑤ 다 바꿨어요 · 저장 */}
      {step === 4 && page && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[0.9fr_1.35fr] gap-5 animate-in fade-in">
          <div className="self-start rounded-3xl bg-white p-5 lg:p-7">
            <p className="text-[18px] font-extrabold">바꾼 내용</p>
            <div className="mt-4 flex h-24 items-center justify-center gap-5 rounded-2xl text-[40px] font-extrabold" style={{ background: W.bg }}>
              <span style={{ color: W.muted }}>{SHOW(orig)}</span><span className="text-[28px]" style={{ color: W.muted }}>→</span><span>{SHOW(target)}</span>
            </div>
            <p className="mt-4 text-[15px]" style={{ color: W.sub }}>곡: {title.trim() || "제목 없는 악보"}</p>
            <button type="button" onClick={() => setStep(3)} className="mt-4 flex items-center text-[15px] font-bold" style={{ color: W.blue }}><ChevronLeft className="h-4 w-4" />다른 키로 다시 고르기</button>
          </div>
          <div className="flex flex-col rounded-3xl bg-white p-5 lg:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[22px] font-extrabold">{SHOW(target)}키로 다 바꿨어요</p>
              <div className="flex items-center gap-2"><ChordModeToggle mode={cv} onChange={setCv} /><ChordSizeStepper value={cs} onChange={setCs} /></div>
            </div>
            {/* (2026-12-19) 스크롤 없이 악보 한 장이 한눈에: PC는 화면 높이에 맞춰 폭을 정함(악보 비율 유지) */}
            <div className="mt-4 flex justify-center rounded-2xl p-3" style={{ background: "#E9ECEF" }}>
              <div className="w-full lg:w-[var(--fitw)]" style={{ ["--fitw" as string]: `min(100%, calc((100vh - 380px) * ${(page.width || 1) / (page.height || 1)}))` }}>
                <SheetPageView page={page} origKey={orig} semi={semi} mode={cv} chordScale={cs} />
              </div>
            </div>
            {unsure.length > 0 && (
              <button type="button" onClick={() => setFix(!fix)} className="mt-4 rounded-xl px-5 py-3.5 text-left text-[15px]" style={{ background: "#FFF4CC" }}>
                <b>헷갈리는 코드 {unsure.length}개</b> · 눌러서 고쳐요 ›
              </button>
            )}
            {fix && (
              <div className="mt-2 space-y-2 rounded-xl border p-4 animate-in fade-in" style={{ borderColor: W.line }}>
                {chords.map((c, i) => !c.unsure ? null : (
                  <div key={i} className="flex flex-wrap items-center gap-2 text-[14px]">
                    <span className="w-24" style={{ color: W.sub }}>{i + 1}번째 코드</span>
                    {[c.name, ...(c.alts || [])].map((a) => (
                      <button key={a} type="button" onClick={() => setChords(chords.map((x, j) => (j === i ? { ...x, name: a } : x)))} className="rounded-full px-3 py-1.5 font-bold"
                        style={a === c.name ? { background: W.ink, color: "#fff" } : { background: W.bg }}>{a}</button>
                    ))}
                    <button type="button" onClick={() => setChords(chords.map((x, j) => (j === i ? { ...x, unsure: false } : x)))} className="ml-auto text-[13px] font-bold" style={{ color: W.blue }}>맞아요</button>
                  </div>
                ))}
              </div>
            )}
            {err && <p className="mt-3 text-[14px] font-semibold text-[#F04452]">{err}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => void savePhoto()} className="h-14 rounded-xl text-[16px] font-bold" style={{ background: W.bg }}>사진으로 저장</button>
              <PrimaryBtn className="!h-14 text-[16px]" disabled={busy} onClick={() => void save(true)}>{busy ? "저장하는 중…" : "보관함에 저장"}</PrimaryBtn>
            </div>
          </div>
        </div>
      )}

      {/* 저장 끝 팝업(앱 흐름도): 원래 악보 그대로 / 키 바꾼 악보 */}
      <Modal open={!!saved && !putOpen} onClose={() => setSaved(null)} className="relative w-full max-w-[400px] rounded-3xl bg-white p-7 text-center">
        <button type="button" aria-label="닫기" onClick={() => setSaved(null)} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[#F2F4F6]"><X className="h-5 w-5" style={{ color: W.muted }} /></button>
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style={{ background: W.ink }}><Check className="h-7 w-7 text-white" /></span>
        <p className="mt-4 text-[20px] font-extrabold leading-snug">{saved?.changed ? <>{SHOW(saved.key)}키로 바꾼 악보를<br />저장했어요</> : <>원래 악보 그대로<br />저장했어요</>}</p>
        <div className="mt-3 flex items-center justify-center gap-2 text-[13px] font-bold">
          {saved?.changed ? (
            <><span className="rounded-lg px-2.5 py-1" style={{ background: W.bg, color: W.sub }}>원래 {SHOW(saved.orig)}키</span><span style={{ color: W.muted }}>→</span><span className="rounded-lg px-2.5 py-1" style={{ background: W.blueBg, color: W.blue }}>바꾼 {SHOW(saved.key)}키</span></>
          ) : <span className="rounded-lg px-2.5 py-1" style={{ background: W.bg, color: W.sub }}>{saved?.key ? `${SHOW(saved.key)}키` : "키 미정"} · 코드 안 바꿈</span>}
        </div>
        <p className="mt-2 text-[14px]" style={{ color: W.sub }}>{saved?.changed ? "바뀐 코드 그대로 " : ""}<b>보관함</b>에 들어갔어요</p>
        <div className={`mt-6 grid gap-2 ${s.leader ? "grid-cols-[2fr_3fr]" : "grid-cols-1"}`}>
          <button type="button" onClick={() => navigate("/app/library")} className="h-12 rounded-xl text-[15px] font-semibold" style={{ background: W.bg }}>보관함 가기</button>
          {s.leader && <PrimaryBtn className="!h-12 text-[15px]" onClick={() => setPutOpen(true)}>{putTarget && putTarget.id !== s.thisWeek?.id ? "콘티에 넣기" : "이번 주 콘티에 넣기"}</PrimaryBtn>}
        </div>
        <button type="button" onClick={() => navigate("/app")} className="mt-2 flex h-12 w-full items-center justify-center gap-1.5 rounded-xl border text-[15px] font-semibold transition hover:bg-[#FAFBFC]" style={{ borderColor: W.line }}><Home className="h-4 w-4" />홈으로 가기</button>
      </Modal>

      {saved && <PutInConti open={putOpen} onClose={() => setPutOpen(false)} setlist={putTarget} sheetId={saved.id} songTitle={title.trim() || "제목 없는 악보"} sheetKey={saved.key} sheetOrig={saved.orig} />}
    </Page>
  );
}

// ── 이번 주 콘티에 넣기(2026-12-19) — 앱 showPutInConti(chord_flow.dart)와 같음
//   '어느 곡 자리에 넣을까요?' · 같은 제목이면 미리 고름 · '+ 새 곡으로 맨 뒤에 넣기' · 이미 악보가 있는 곡이면 한 번 물어봄
//   넣으면 바로 저장 → 콘티 화면으로. 이번 주 콘티가 없으면 [콘티 만들기]
function PutInConti({ open, onClose, setlist, sheetId, songTitle, sheetKey, sheetOrig }: {
  open: boolean; onClose: () => void; setlist: Setlist | null; sheetId: string; songTitle: string; sheetKey: string; sheetOrig: string;
}) {
  const s = useSpace();
  const navigate = useNavigate();
  const norm = (t: string) => t.replace(/\s+/g, "");
  const guess = setlist ? setlist.songs.findIndex((x) => norm(x.title) === norm(songTitle)) : -1;
  const [sel, setSel] = useState<number>(guess); // -1 = 새 곡으로 맨 뒤에
  const [ask, setAsk] = useState(false); // 이미 악보가 있는 곡 → 한 번 더 누르면 바꿈
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const put = async () => {
    if (!setlist) return;
    const cur = sel >= 0 ? setlist.songs[sel] : null;
    if (cur && (cur.sheetId || cur.hasSheet) && cur.sheetId !== sheetId && !ask) { setAsk(true); return; }
    setBusy(true); setErr("");
    try {
      const songs = setlist.songs.map((x) => ({ ...x }));
      if (cur) songs[sel] = { ...cur, sheetId, hasSheet: true, origKey: cur.origKey || sheetOrig, key: cur.key || sheetKey };
      else songs.push({ title: songTitle, origKey: sheetOrig, key: sheetKey, note: "", isNew: false, hasSheet: true, sheetId, form: [] });
      const newId = await saveSetlist(s.space, { title: setlist.title, when: setlist.when, songs, who: setlist.who, playlist: setlist.playlist }, setlist.id);
      navigate(`/app/setlist/${newId || setlist.id}`);
    } catch (e) {
      console.error(e);
      setErr(/demo/.test(String(e)) ? "데모 화면이라 저장하지 않았어요" : "콘티에 넣지 못했어요. 잠시 후 다시 해 주세요");
    } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} className="relative w-full max-w-[440px] rounded-3xl bg-white p-6 lg:p-7">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[#F2F4F6]"><X className="h-5 w-5" style={{ color: W.muted }} /></button>
      {!setlist ? (
        <div className="py-4 text-center">
          <p className="text-[20px] font-extrabold">이번 주 콘티가 없어요</p>
          <p className="mt-1.5 text-[14px]" style={{ color: W.sub }}>콘티를 먼저 만들면 이 악보를 넣을 수 있어요</p>
          <PrimaryBtn className="mt-6 !h-12" onClick={() => navigate("/app/setlist/new")}>콘티 만들기</PrimaryBtn>
        </div>
      ) : (
        <>
          <p className="text-[20px] font-extrabold">어느 곡 자리에 넣을까요?</p>
          <p className="mt-1 text-[14px]" style={{ color: W.muted }}>{mdLabel(setlist.when)} {setlist.title}</p>
          <ul className="mt-5 max-h-[320px] space-y-1.5 overflow-y-auto">
            {setlist.songs.map((g, i) => (
              <li key={i}>
                <button type="button" onClick={() => { setSel(i); setAsk(false); }} className="flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition"
                  style={{ borderColor: sel === i ? W.ink : W.line, borderWidth: sel === i ? 1.5 : 1 }}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white" style={{ background: W.ink }}>{i + 1}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{g.title}</span>
                    <span className="text-[12px]" style={{ color: W.muted }}>{g.sheetId || g.hasSheet ? "악보 있음" : "악보 없음"}{g.key ? ` · ${SHOW(g.key)}키` : ""}</span></span>
                  {sel === i && <Check className="h-5 w-5 shrink-0" />}
                </button>
              </li>
            ))}
            <li>
              {/* (2026-12-19) 고른 표시를 곡 줄과 같게(굵은 테두리 + ✓) — 기존엔 점선 색만 바뀌어 눌러도 반응 없어 보였음 */}
              <button type="button" onClick={() => { setSel(-1); setAsk(false); }} className="flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition"
                style={{ borderColor: sel === -1 ? W.ink : "#D1D6DB", borderWidth: sel === -1 ? 1.5 : 1, borderStyle: sel === -1 ? "solid" : "dashed", background: sel === -1 ? "#FAFBFC" : undefined }}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[16px] font-bold" style={{ background: sel === -1 ? W.ink : W.bg, color: sel === -1 ? "#fff" : W.sub }}>+</span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">새 곡으로 맨 뒤에 넣기</span>
                  <span className="block truncate text-[12px]" style={{ color: W.muted }}>{setlist.songs.length + 1}번 곡 · {songTitle}</span></span>
                {sel === -1 && <Check className="h-5 w-5 shrink-0" />}
              </button>
            </li>
          </ul>
          {ask && <p className="mt-3 rounded-xl px-4 py-2.5 text-[13px] font-semibold animate-in fade-in" style={{ background: "#FFF4CC" }}>이 곡에는 이미 악보가 있어요. 한 번 더 누르면 이 악보로 바꿔요</p>}
          {err && <p className="mt-3 text-[14px] font-semibold text-[#F04452]">{err}</p>}
          <PrimaryBtn className="mt-5 !h-14 text-[16px]" disabled={busy} onClick={() => void put()}>
            {busy ? "넣는 중…" : sel >= 0 ? (ask ? `${sel + 1}번 곡 악보 바꾸기` : `${sel + 1}번 곡에 넣기`) : `${setlist.songs.length + 1}번 곡으로 맨 뒤에 넣기`}
          </PrimaryBtn>
        </>
      )}
    </Modal>
  );
}
