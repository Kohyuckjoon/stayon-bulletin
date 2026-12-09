import { useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ref as sRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "../../../../firebase";
import { loadPaperJubo, savePaperJubo } from "../../../../utils/paperJubo";
import { PaperSheet, PAPER_FONTS_HREF, PAPER_FONT_FACES, SHEET_W_MM, SHEET_H_MM } from "./PaperSheet";
import { PJ_THEMES, themeIdOf } from "./themes";
import { BLOCK_LABELS, PAGE_NAMES, HAS_OWN_SAMPLE, emptyBlock, emptyJubo, sampleJubo, sampleFor, type PaperJubo, type PjBlock, type PjBlockType, type PjRow } from "./types";

// 홈페이지 편집 화면 > "교회 주보" 탭: 종이 주보(A4 한 장 양면 → 반 접어 4면) 만들기(2026-11-17)
// 왼쪽: 면 고르기 · 칸 편집(순서 위/아래, 다른 면으로 옮기기, 추가·삭제) / 오른쪽: 실제 인쇄 모양 미리보기
// "PDF 내려받기": A4 가로 2쪽(바깥면·안쪽면) PDF 파일 바로 저장 / "바로 인쇄": 새 창에 띄워 브라우저 인쇄

const C = { navy: "#1B3A6B", sky: "#3182F6", border: "#E5E7EB", muted: "#6B7280", text: "#111827", bg: "#F9FAFB" };
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", outline: "none", background: "white" };
const small: React.CSSProperties = { border: `1px solid ${C.border}`, background: "white", borderRadius: 6, padding: "4px 8px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" };

function useFonts() {
  useEffect(() => {
    if (document.getElementById("paper-jubo-fonts")) return;
    const l = document.createElement("link");
    l.id = "paper-jubo-fonts"; l.rel = "stylesheet"; l.href = PAPER_FONTS_HREF;
    document.head.appendChild(l);
  }, []);
}

// storeKey: 저장 열쇠(교회 계정 uid, 계정 없는 사이트면 site_{주소}) · ownerId: 저장하는 교회 계정(예전 저장본 찾기·기록용)
// sample: 저장된 게 없을 때 예시 주보로 채움(준비중 미리보기용)
export function PaperJuboEditor({ storeKey, ownerId, churchName, sample }: { storeKey: string; ownerId: string | null; churchName: string; sample?: boolean }) {
  useFonts();
  const [pj, setPj] = useState<PaperJubo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [side, setSide] = useState<"outside" | "inside">("outside");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    let alive = true;
    setLoaded(false); setDirty(false);
    loadPaperJubo(storeKey, ownerId)
      .then((j) => { if (alive) setPj(j || (sample ? sampleJubo() : null)); })
      .catch((e) => { console.error("종이 주보 불러오기 실패:", e); if (alive) setPj(sample ? sampleJubo() : null); })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [storeKey, ownerId, sample]);

  // 미리보기 배율: 오른쪽 칸 너비에 A4 가로를 맞춤
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = boxRef.current; if (!el) return;
    const fit = () => setScale(el.clientWidth / (SHEET_W_MM * 3.7795));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [pj]);

  const update = (fn: (p: PaperJubo) => PaperJubo) => { setPj((p) => (p ? fn(structuredClone(p)) : p)); setDirty(true); };
  const updateBlock = (id: string, fn: (b: PjBlock) => void) => update((p) => { p.pages.forEach((pg) => pg.blocks.forEach((b) => { if (b.id === id) fn(b); })); return p; });

  const save = async () => {
    if (!pj) return;
    setSaving(true);
    try {
      const next = { ...pj, updatedAt: Date.now() };
      await savePaperJubo(storeKey, ownerId || storeKey, next);
      setPj(next); setDirty(false);
    } catch (e) {
      console.error("종이 주보 저장 실패:", e);
      alert("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally { setSaving(false); }
  };

  // PDF 바로 내려받기(2026-11-17): 숨겨 둔 실제 크기 주보 2장(바깥면·안쪽면)을 고해상도로 찍어 A4 가로 2쪽 PDF로 저장
  const pdfRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  // PDF 만들기 진행 팝업(2026-11-17): 만드는 중(로딩·단계) → 완료(파일 이름) / 실패
  const [pdfPopup, setPdfPopup] = useState<{ state: "working" | "done" | "error"; step: string; file?: string } | null>(null);
  const downloadPdf = async () => {
    if (!pj || !pdfRef.current) return;
    setDownloading(true);
    setPdfPopup({ state: "working", step: "글꼴을 준비하고 있어요" });
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
      // 글꼴이 다 받아진 뒤에 찍어야 글자가 바뀌지 않음
      try {
        await Promise.all(PAPER_FONT_FACES.flatMap(([f, ws]) => ws.map((w) => document.fonts.load(`${w} 12px "${f}"`, "가나다"))));
        await document.fonts.ready;
      } catch { /* 글꼴 확인 실패해도 계속 */ }
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
      const sheets = Array.from(pdfRef.current.querySelectorAll<HTMLElement>("[data-sheet]"));
      for (let i = 0; i < sheets.length; i++) {
        setPdfPopup({ state: "working", step: `${i === 0 ? "바깥면 (4면 · 1면)" : "안쪽면 (2면 · 3면)"} 만드는 중 · ${i + 1}/${sheets.length}` });
        await new Promise((r) => setTimeout(r, 30)); // 팝업 글자가 먼저 바뀌어 보이게
        const canvas = await html2canvas(sheets[i], { scale: 3, useCORS: true, backgroundColor: "#ffffff", logging: false });
        if (i > 0) doc.addPage("a4", "landscape");
        doc.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, SHEET_W_MM, SHEET_H_MM);
      }
      const cover = pj.pages[0].blocks.find((b) => b.type === "cover")?.cover;
      const date = (cover?.date || "").replace(/[^0-9]+/g, ".").replace(/^\.|\.$/g, "");
      const fileName = `${churchName || "교회"}_주보${date ? `_${date}` : ""}.pdf`;
      setPdfPopup({ state: "working", step: "PDF 파일로 저장하는 중" });
      doc.save(fileName);
      setPdfPopup({ state: "done", step: "", file: fileName });
    } catch (e) {
      console.error("주보 PDF 만들기 실패: " + (e instanceof Error ? e.message : String(e)));
      setPdfPopup({ state: "error", step: "" });
    } finally { setDownloading(false); }
  };

  const print = () => {
    if (!pj) return;
    const w = window.open("", "_blank");
    if (!w) { alert("팝업이 막혀 있어요. 브라우저에서 팝업을 허용해 주세요."); return; }
    const sheets = renderToStaticMarkup(<><div className="pg"><PaperSheet jubo={pj} side="outside" guide={false} /></div><div className="pg"><PaperSheet jubo={pj} side="inside" guide={false} /></div></>);
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${churchName || "교회"} 주보</title>
<link rel="stylesheet" href="${PAPER_FONTS_HREF}">
<style>@page{size:A4 landscape;margin:0}html,body{margin:0;padding:0;background:#e5e7eb}.pg{width:${SHEET_W_MM}mm;height:${SHEET_H_MM}mm;margin:0 auto;page-break-after:always;break-after:page;overflow:hidden;background:#fff}
@media screen{.pg{margin:8mm auto;box-shadow:0 2px 12px rgba(0,0,0,.15)}}@media print{html,body{background:#fff}.pg:last-child{page-break-after:auto;break-after:auto}}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${sheets}</body></html>`);
    w.document.close();
    const go = () => { w.focus(); w.print(); };
    const fonts = (w.document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) fonts.ready.then(() => setTimeout(go, 300)); else setTimeout(go, 1200);
  };

  if (!loaded) return <div style={{ padding: 40, textAlign: "center", fontSize: 13, color: C.muted }}>불러오는 중이에요…</div>;
  if (!pj) {
    return (
      <div style={{ background: "white", border: `1px solid ${C.border}`, borderRadius: 16, padding: 40, textAlign: "center" }}>
        <p style={{ fontSize: 18, fontWeight: 800, color: C.navy }}>종이 주보 만들기</p>
        <p style={{ marginTop: 8, fontSize: 13, color: C.muted, lineHeight: 1.7 }}>A4 용지 한 장에 양면으로 인쇄해서 반으로 접는 4면 주보를 만들어요.<br />다 만든 뒤 <b>PDF 내려받기</b>를 누르면 인쇄용 PDF 파일이 바로 저장돼요.</p>
        <div style={{ marginTop: 20, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={() => { setPj(sampleJubo()); setDirty(true); }} style={{ ...small, padding: "12px 18px", fontSize: 14, fontWeight: 700, background: C.navy, color: "white", border: "none", borderRadius: 10 }}>예시 주보로 시작하기</button>
          <button type="button" onClick={() => { setPj(emptyJubo(churchName)); setDirty(true); }} style={{ ...small, padding: "12px 18px", fontSize: 14, fontWeight: 700, borderRadius: 10 }}>빈 주보로 시작하기</button>
        </div>
      </div>
    );
  }

  const page = pj.pages[pageIdx];
  const move = (i: number, d: -1 | 1) => update((p) => { const bs = p.pages[pageIdx].blocks; const j = i + d; if (j < 0 || j >= bs.length) return p; [bs[i], bs[j]] = [bs[j], bs[i]]; return p; });
  const moveTo = (i: number, to: number) => update((p) => { const [b] = p.pages[pageIdx].blocks.splice(i, 1); p.pages[to].blocks.push(b); return p; });
  const remove = (i: number) => { if (!confirm("이 칸을 지울까요?")) return; update((p) => { p.pages[pageIdx].blocks.splice(i, 1); return p; }); };
  const add = (t: PjBlockType) => { const b = emptyBlock(t); update((p) => { p.pages[pageIdx].blocks.push(b); return p; }); setOpenId(b.id); };

  return (
    // bp-paper-grid: 모바일에선 BuilderPage의 모바일 스타일이 한 칸(설정 → 미리보기 순)으로 바꿈
    // 두 칸(2026-12-08): 왼쪽 200px에 디자인 → 면 → 칸 목록(위에서 아래로) / 오른쪽: 미리보기(남는 너비 전부).
    // 칸 글쓰기는 좁은 칸에서 찌그러지지 않게 [고치기]를 누르면 넓은 창(왼쪽에 겹쳐 뜸)으로
    <div className="bp-paper-grid" style={{ display: "grid", gridTemplateColumns: "200px minmax(0,1fr)", gap: 14, alignItems: "start" }}>
      {/* 왼쪽: 디자인 · 면 · 칸 목록 */}
      <div>
        <div style={{ background: "white", border: `1px solid ${C.border}`, borderRadius: 16, padding: 14 }}>
          <p style={{ fontWeight: 800, color: C.navy, fontSize: 15 }}>디자인</p>
          {/* 디자인 7종(2026-11-24, themes.ts): 누르면 그 디자인 기본 색으로 바뀜. 내용은 그대로 */}
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr", gap: 5 }}> {/* 한 줄에 하나씩(2026-12-08) */}
            {PJ_THEMES.map((th) => {
              const on = themeIdOf(pj.template) === th.id;
              return (
                <button key={th.id} type="button" onClick={() => update((p) => ({ ...p, template: th.id, color: th.accent }))}
                  style={{ ...small, display: "flex", alignItems: "center", gap: 6, padding: "7px 8px", textAlign: "left", fontWeight: 700, fontSize: 12.5, borderColor: on ? C.sky : C.border, background: on ? "#EFF6FF" : "white", color: on ? C.sky : C.text }}>
                  <span aria-hidden style={{ flexShrink: 0, width: 14, height: 14, borderRadius: 4, background: th.accent, border: "1px solid rgba(0,0,0,.08)" }} />
                  <span style={{ minWidth: 0 }}><span style={{ fontSize: 10.5, color: C.muted, marginRight: 4 }}>{th.no}</span>{th.name}</span>
                </button>
              );
            })}
          </div>
          {/* 21 표 정리형처럼 따로 만든 예시가 있는 디자인: 그 예시 내용으로 한 번에 채우기(지금 내용은 바뀜 → 확인 후) */}
          {HAS_OWN_SAMPLE.includes(themeIdOf(pj.template)) && (
            <button type="button" onClick={() => { if (!confirm("지금 적힌 내용이 이 디자인의 예시 내용으로 바뀌어요. 저장하기 전까지는 되돌릴 수 있어요(새로고침). 바꿀까요?")) return; setPj({ ...sampleFor(themeIdOf(pj.template)), color: pj.color }); setDirty(true); setPageIdx(0); setOpenId(null); }}
              /* 좁은 디자인 칸에서도 잘 읽히게(2026-12-08): 칸 너비 꽉 채운 버튼 + 두 줄(무엇을 · 주의) */
              style={{ ...small, display: "block", width: "100%", marginTop: 12, padding: "11px 12px", borderRadius: 10, border: `1px solid ${C.navy}`, background: "#EEF2FF", color: C.navy, textAlign: "center", lineHeight: 1.35 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>예시 내용으로 채우기</span>
              <span style={{ display: "block", marginTop: 3, fontSize: 11.5, fontWeight: 600, color: C.muted }}>지금 적힌 내용은 바뀌어요</span>
            </button>
          )}
          <label style={{ marginTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 13, fontWeight: 700, color: C.text }}>
            포인트 색 <input type="color" value={pj.color} onChange={(e) => update((p) => ({ ...p, color: e.target.value }))} style={{ width: 32, height: 28, border: "none", background: "none", padding: 0, cursor: "pointer" }} />
          </label>
        </div>
        {/* 면 고르기(2026-12-08): 디자인 상자 밑으로 옮김, 한 줄에 하나씩 */}
        <div style={{ marginTop: 12, background: "white", border: `1px solid ${C.border}`, borderRadius: 16, padding: 14 }}>
          <p style={{ fontWeight: 800, color: C.navy, fontSize: 15 }}>면</p>
          <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr", gap: 6 }}>
            {PAGE_NAMES.map((n, i) => (
              <button key={n} type="button" onClick={() => { setPageIdx(i); setSide(i === 0 || i === 3 ? "outside" : "inside"); }}
                style={{ ...small, padding: "10px 8px", fontWeight: 700, borderColor: pageIdx === i ? C.navy : C.border, background: pageIdx === i ? C.navy : "white", color: pageIdx === i ? "white" : C.text }}>{n}</button>
            ))}
          </div>
        </div>
      {/* 칸 목록(면 상자 밑) */}
      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 16 }}>

        <div style={{ background: "white", border: `1px solid ${C.border}`, borderRadius: 16, padding: 14 }}>
          {/* 좁은 칸(200px)용(2026-12-08): 면 이름 한 줄 / 칸 개수 · 1단·2단 한 줄, 글자 안 꺾이게 */}
          <p style={{ fontSize: 13.5, fontWeight: 800, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{PAGE_NAMES[pageIdx]}</p>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span style={{ fontSize: 12, color: C.muted, whiteSpace: "nowrap" }}>칸 {page.blocks.length}개</span>
            <span style={{ display: "inline-flex", gap: 4 }}>
              {([1, 2] as const).map((n) => (
                <button key={n} type="button" onClick={() => update((p) => { p.pages[pageIdx].columns = n; return p; })}
                  style={{ ...small, whiteSpace: "nowrap", fontWeight: 700, borderColor: page.columns === n ? C.sky : C.border, color: page.columns === n ? C.sky : C.muted }}>{n}단</button>
              ))}
            </span>
          </div>

          {/* 칸 목록 */}
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {page.blocks.map((b, i) => (
              <div key={b.id} style={{ border: `1px solid ${openId === b.id ? C.sky : C.border}`, borderRadius: 12, overflow: "hidden" }}>
                {/* 칸 한 줄(2026-12-08 가독성): 좁은 왼쪽 칸에서 제목이 세로로 꺾이지 않게 두 줄로 —
                    윗줄: 종류 · 제목(눌러서 열기) / 아랫줄: 단 · 위아래 · 면 이동 · 삭제 */}
                <div style={{ padding: "10px 12px", background: openId === b.id ? "#EFF6FF" : C.bg }}>
                  {/* 좁은 칸(200px)용: 종류(작게) / 제목(크게, 한 줄) / ↑ ↓ · 고치기 · 삭제 */}
                  <button type="button" onClick={() => setOpenId(openId === b.id ? null : b.id)}
                    style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
                    <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted }}>{BLOCK_LABELS[b.type].replace(/\s*\(.*\)$/, "")}</span>
                    <b style={{ display: "block", marginTop: 2, fontSize: 13.5, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.type === "cover" ? (b.cover?.churchName || "표지") : (b.title || "(제목 없음)")}</b>
                  </button>
                  <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 4 }}>
                    <button type="button" title="위로" onClick={() => move(i, -1)} disabled={i === 0} style={{ ...small, padding: "4px 7px", opacity: i === 0 ? 0.4 : 1 }}>↑</button>
                    <button type="button" title="아래로" onClick={() => move(i, 1)} disabled={i === page.blocks.length - 1} style={{ ...small, padding: "4px 7px", opacity: i === page.blocks.length - 1 ? 0.4 : 1 }}>↓</button>
                    <button type="button" onClick={() => setOpenId(openId === b.id ? null : b.id)}
                      style={{ ...small, flex: 1, minWidth: 0, padding: "4px 6px", fontWeight: 800, whiteSpace: "nowrap", color: openId === b.id ? "white" : C.sky, background: openId === b.id ? C.sky : "white", borderColor: C.sky }}>{openId === b.id ? "닫기" : "고치기"}</button>
                    <button type="button" onClick={() => remove(i)} style={{ ...small, padding: "4px 7px", whiteSpace: "nowrap", color: "#DC2626" }}>삭제</button>
                  </div>
                </div>
                {/* 고치기 창(2026-12-08): 넓게(440px) 겹쳐 뜸 — 고치는 면 반대쪽이라 미리보기에서 바로 바뀌는 걸 보면서 씀 */}
                {openId === b.id && (
                  <div role="dialog" aria-label="칸 고치기" style={{ position: "fixed", top: 72, bottom: 16, width: "min(440px, calc(100vw - 32px))",
                    // 고치는 면이 미리보기에서 가려지지 않게 반대쪽에 띄움: 2면·4면(미리보기 왼쪽 쪽)은 오른쪽에, 1면·3면(오른쪽 쪽)은 왼쪽에
                    ...(pageIdx === 1 || pageIdx === 3 ? { right: 16 } : { left: 16 }), zIndex: 70, background: "white", border: `1px solid ${C.border}`, borderRadius: 16, boxShadow: "0 18px 50px rgba(15,23,42,0.22)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 16px", borderBottom: `1px solid ${C.border}` }}>
                      <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 700, color: C.muted, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, padding: "2px 7px" }}>{BLOCK_LABELS[b.type]}</span>
                      <b style={{ flex: 1, minWidth: 0, fontSize: 15, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.type === "cover" ? (b.cover?.churchName || "표지") : (b.title || "(제목 없음)")}</b>
                      <button type="button" onClick={() => setOpenId(null)} style={{ ...small, padding: "7px 14px", fontSize: 13, fontWeight: 800, background: C.navy, color: "white", border: "none", borderRadius: 8 }}>완료</button>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "10px 16px", background: C.bg, borderBottom: `1px solid ${C.border}`, fontSize: 12.5, color: C.muted }}>
                      {page.columns === 2 && (
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>놓을 단
                          <select value={b.col === 2 ? "2" : "1"} onChange={(e) => updateBlock(b.id, (x) => { x.col = e.target.value === "2" ? 2 : 1; })} style={{ ...small, padding: "5px 6px" }}>
                            <option value="1">왼쪽 단</option><option value="2">오른쪽 단</option>
                          </select>
                        </label>
                      )}
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>다른 면으로
                        <select value="" onChange={(e) => { if (e.target.value !== "") { moveTo(i, Number(e.target.value)); setOpenId(null); } }} style={{ ...small, padding: "5px 6px" }}>
                          <option value="">옮기지 않음</option>
                          {PAGE_NAMES.map((n, k) => k !== pageIdx && <option key={k} value={k}>{n}으로</option>)}
                        </select>
                      </label>
                    </div>
                    <div style={{ flex: 1, overflowY: "auto" }}>
                      <BlockEditor b={b} storeKey={storeKey} oneCol={page.columns !== 2} onChange={(fn) => updateBlock(b.id, fn)} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          {/* 칸 추가: 좁은 칸에서도 가지런하게 두 줄 바둑판(2026-12-08) */}
          <p style={{ marginTop: 14, fontSize: 12, fontWeight: 700, color: C.muted }}>칸 추가</p>
          <div style={{ marginTop: 6, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            {(["heading", "list", "order", "kv", "text", "table", "image", "summary", "cover"] as PjBlockType[]).map((t) => (
              <button key={t} type="button" onClick={() => add(t)} style={{ ...small, padding: "7px 4px", borderStyle: "dashed", color: C.navy, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={BLOCK_LABELS[t]}>+ {BLOCK_LABELS[t].replace(/\s*\(.*\)$/, "")}</button>
            ))}
          </div>
        </div>
      </div>
      </div>

      {/* 오른쪽: 미리보기 + 저장·인쇄 */}
      <div style={{ position: "sticky", top: 90, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ display: "inline-flex", background: "#F3F4F6", borderRadius: 10, padding: 3 }}>
            {([["outside", "바깥면 (4면 · 1면)"], ["inside", "안쪽면 (2면 · 3면)"]] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setSide(v)} style={{ border: "none", borderRadius: 8, padding: "7px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", background: side === v ? "white" : "transparent", color: side === v ? C.navy : C.muted, boxShadow: side === v ? "0 1px 2px rgba(0,0,0,.08)" : "none" }}>{l}</button>
            ))}
          </span>
          <span style={{ fontSize: 12, color: dirty ? "#DC2626" : C.muted }}>{dirty ? "저장하지 않은 변경이 있어요" : "저장됨"}</span>
        </div>
        <div ref={boxRef} style={{ width: "100%", height: SHEET_H_MM * 3.7795 * scale, overflow: "hidden", borderRadius: 6, boxShadow: "0 4px 20px rgba(0,0,0,.12)", background: "white" }}>
          <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: `${SHEET_W_MM}mm` }}>
            <PaperSheet jubo={pj} side={side} />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <button type="button" onClick={save} disabled={saving} style={{ padding: "13px", borderRadius: 10, border: `1px solid ${C.navy}`, background: "white", color: C.navy, fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "inherit" }}>{saving ? "저장 중..." : "💾 주보 저장"}</button>
          <button type="button" onClick={downloadPdf} disabled={downloading} style={{ padding: "13px", borderRadius: 10, border: "none", background: C.navy, color: "white", fontWeight: 800, fontSize: 14, cursor: downloading ? "wait" : "pointer", fontFamily: "inherit" }}>{downloading ? "PDF 만드는 중..." : "📥 PDF 내려받기"}</button>
        </div>
        <button type="button" onClick={print} style={{ padding: "11px", borderRadius: 10, border: `1px solid ${C.border}`, background: "white", color: C.text, fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>🖨 바로 인쇄 (인쇄 창 열기)</button>
        {/* 초기화(2026-12-08): 내용을 모두 비우고 빈 주보로(고른 디자인·포인트 색·교회 이름은 그대로). 저장 전까지는 새로고침으로 되돌릴 수 있음 */}
        <button type="button"
          onClick={() => {
            if (!confirm("종이 주보 내용을 모두 지우고 빈 주보로 바꿀까요?\n고른 디자인과 포인트 색은 그대로예요. [주보 저장]을 누르기 전까지는 새로고침하면 되돌릴 수 있어요.")) return;
            setPj({ ...emptyJubo(churchName), template: pj.template, color: pj.color });
            setDirty(true); setPageIdx(0); setOpenId(null);
          }}
          style={{ padding: "11px", borderRadius: 10, border: "1px solid #FECACA", background: "white", color: "#DC2626", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>↺ 초기화 (내용 모두 지우기)</button>
        <p style={{ fontSize: 12, color: C.muted, lineHeight: 1.7 }}>
          <b>PDF 내려받기</b>를 누르면 A4 가로 2쪽(바깥면·안쪽면) PDF 파일이 바로 저장돼요. 인쇄할 때는 <b>용지 A4 · 가로 · 양면 인쇄(짧은 쪽으로 넘기기)</b>로 인쇄한 뒤 반으로 접으면 돼요.
          글이 넘치면 미리보기에서 잘려 보여요 — 글을 줄이거나 칸을 다른 면으로 옮겨 주세요.
        </p>
      </div>
      {pdfPopup && <PdfPopup p={pdfPopup} onClose={() => setPdfPopup(null)} onPrint={() => { setPdfPopup(null); print(); }} />}
      {/* PDF용 실제 크기 주보(화면 밖에 숨김) */}
      <div ref={pdfRef} aria-hidden style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
        <div data-sheet><PaperSheet jubo={pj} side="outside" guide={false} /></div>
        <div data-sheet><PaperSheet jubo={pj} side="inside" guide={false} /></div>
      </div>
    </div>
  );
}

// ── 칸 편집 ──────────────────────────────────────────────
// 그림 올리기(2026-12-03): 긴 변 2400px로 줄여 Storage paperJubo/{저장 열쇠}/ 에 올리고 주소를 넣음. PNG(투명 배경 로고 등)는 PNG 그대로
function ImageField({ title, value, storeKey, onUrl, hint }: { title: string; value: string; storeKey: string; onUrl: (u: string) => void; hint?: string }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file: File) => {
    setBusy(true);
    try {
      const png = file.type === "image/png";
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      const g = cv.getContext("2d")!;
      if (!png) { g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); }
      g.drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, png ? "image/png" : "image/jpeg", 0.9));
      if (!blob) throw new Error("이미지 변환 실패");
      const r = sRef(storage, `paperJubo/${storeKey}/${Date.now()}.${png ? "png" : "jpg"}`);
      await uploadBytes(r, blob, { contentType: blob.type });
      onUrl(await getDownloadURL(r));
    } catch (e) {
      console.error("종이 주보 그림 올리기 실패:", e);
      alert("그림을 올리지 못했어요. 다시 시도해 주세요.");
    } finally { setBusy(false); }
  };
  return (
    <div>
      <span style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>{title}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {value && <img src={value} alt="" style={{ width: 56, height: 56, objectFit: "contain", border: `1px solid ${C.border}`, borderRadius: 8, background: "#fff" }} />}
        <label style={{ ...small, padding: "7px 12px", fontWeight: 700, color: C.navy, opacity: busy ? 0.6 : 1, cursor: busy ? "default" : "pointer" }}>
          {busy ? "올리는 중…" : value ? "다른 그림으로 바꾸기" : "그림 올리기"}
          <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} />
        </label>
        {value && <button type="button" onClick={() => onUrl("")} style={{ ...small, color: "#DC2626" }}>빼기</button>}
      </div>
      {hint && <p style={{ margin: "4px 0 0", fontSize: 11, color: C.muted }}>{hint}</p>}
    </div>
  );
}

function BlockEditor({ b, storeKey, oneCol, onChange }: { b: PjBlock; storeKey: string; oneCol: boolean; onChange: (fn: (b: PjBlock) => void) => void }) {
  const label = (t: string) => <span style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>{t}</span>;
  const wrap: React.CSSProperties = { padding: 14, display: "flex", flexDirection: "column", gap: 10, background: "white" };
  if (b.type === "cover" && b.cover) {
    const c = b.cover;
    const f = (k: keyof typeof c, t: string, ph = "") => (
      <label>{label(t)}<input style={input} value={String(c[k] ?? "")} placeholder={ph} onChange={(e) => onChange((x) => { (x.cover as unknown as Record<string, string>)[k] = e.target.value; })} /></label>
    );
    return (
      <div style={wrap}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>{f("founded", "설립", "설립 2006. 1. 1.")}{f("issue", "호수", "제2026-46")}{f("date", "날짜", "2026. 11. 15.")}</div>
        {f("motto", "표어(큰 글씨)", "교회비전 : “예배로 하나 되는 교회”")}
        {f("slogan", "표어 아래 문구", "“여호와를 기뻐하라!”")}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 8 }}>{f("verse", "말씀")}{f("verseRef", "말씀 출처", "시편37:4")}</div>
        <label>{label("짧은 줄 (한 줄에 하나)")}<textarea style={{ ...input, minHeight: 80 }} value={c.lines.join("\n")} onChange={(e) => onChange((x) => { x.cover!.lines = e.target.value.split("\n"); })} /></label>
        <ImageField title="표지 그림 · 사진 (선택)" value={c.imageUrl} storeKey={storeKey} onUrl={(u) => onChange((x) => { x.cover!.imageUrl = u; })} />
        <ImageField title="교회 로고 (선택, 22 그림 · 설교요약형 표지에서 교회 이름 아래)" value={c.logoUrl || ""} storeKey={storeKey} onUrl={(u) => onChange((x) => { x.cover!.logoUrl = u; })} hint="배경이 투명한 PNG가 가장 깔끔해요. 로고가 없으면 영문 이름이 나와요." />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{f("denomination", "교단")}{f("churchName", "교회 이름")}</div>
        {f("englishName", "영문 이름")}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{f("pastor", "담임목사", "담임목사 : 홍길동")}{f("phone", "전화")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{f("address", "주소")}{f("email", "이메일")}</div>
      </div>
    );
  }
  const rowsEditor = (twoLabel: [string, string]) => (
    <div>
      {label(`${twoLabel[0]} / ${twoLabel[1]}`)}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {(b.rows || []).map((r: PjRow, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6 }}>
            <input style={input} value={r.label} placeholder={twoLabel[0]} onChange={(e) => onChange((x) => { x.rows![i].label = e.target.value; })} />
            <input style={input} value={r.value} placeholder={twoLabel[1]} onChange={(e) => onChange((x) => { x.rows![i].value = e.target.value; })} />
            <button type="button" onClick={() => onChange((x) => { x.rows!.splice(i, 1); })} style={{ ...small, color: "#DC2626" }}>삭제</button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onChange((x) => { x.rows = [...(x.rows || []), { label: "", value: "" }]; })} style={{ ...small, marginTop: 6, color: C.navy, fontWeight: 700 }}>+ 줄 추가</button>
    </div>
  );
  const pairBox = oneCol && (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#374151" }}>
      <input type="checkbox" checked={!!b.pair} onChange={(e) => onChange((x) => { x.pair = e.target.checked; })} /> 바로 아래 칸과 나란히 놓기(이 칸이 왼쪽)
    </label>
  );
  if (b.type === "image") {
    return (
      <div style={wrap}>
        <ImageField title="그림" value={b.imageUrl || ""} storeKey={storeKey} onUrl={(u) => onChange((x) => { x.imageUrl = u; })} hint="성도님이 그린 그림이나 안내 그림을 올려 주세요. 비율은 그대로 두고 칸 안에 맞춰요." />
        <label>{label("높이")}
          <select style={input} value={b.size || "l"} onChange={(e) => onChange((x) => { x.size = e.target.value as PjBlock["size"]; })}>
            <option value="s">작게</option><option value="m">보통</option><option value="l">크게</option><option value="xl">아주 크게(면의 절반 이상)</option>
          </select>
        </label>
        <label>{label("제목 (선택, 비우면 그림만)")}<input style={input} value={b.title} onChange={(e) => onChange((x) => { x.title = e.target.value; })} /></label>
        {pairBox}
      </div>
    );
  }
  if (b.type === "summary") {
    return (
      <div style={wrap}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <label>{label("제목 위 작은 줄")}<input style={input} value={b.subtitle || ""} placeholder="비참함 속에 감추어진" onChange={(e) => onChange((x) => { x.subtitle = e.target.value; })} /></label>
          <label>{label("큰 제목")}<input style={input} value={b.title} placeholder="하나님의 뜻" onChange={(e) => onChange((x) => { x.title = e.target.value; })} /></label>
        </div>
        <label>{label("본문 말씀")}<input style={input} value={b.note || ""} placeholder="다니엘 1:1-9" onChange={(e) => onChange((x) => { x.note = e.target.value; })} /></label>
        <div>
          {label("요점 (번호는 자동)")}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {(b.rows || []).map((r, i) => (
              <div key={i} style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <input style={input} value={r.label} placeholder={`${i + 1}. 소제목`} onChange={(e) => onChange((x) => { x.rows![i].label = e.target.value; })} />
                  <button type="button" onClick={() => onChange((x) => { x.rows!.splice(i, 1); })} style={{ ...small, color: "#DC2626", flexShrink: 0 }}>삭제</button>
                </div>
                <textarea style={{ ...input, minHeight: 56 }} value={r.value} placeholder="내용" onChange={(e) => onChange((x) => { x.rows![i].value = e.target.value; })} />
              </div>
            ))}
          </div>
          <button type="button" onClick={() => onChange((x) => { x.rows = [...(x.rows || []), { label: "", value: "" }]; })} style={{ ...small, marginTop: 6, color: C.navy, fontWeight: 700 }}>+ 요점 추가</button>
        </div>
        <label>{label("질문 상자 제목")}<input style={input} value={b.qTitle || ""} placeholder="오늘, 나에게 주시는 질문" onChange={(e) => onChange((x) => { x.qTitle = e.target.value; })} /></label>
        <label>{label("질문 (비우면 상자를 빼요)")}<textarea style={{ ...input, minHeight: 60 }} value={b.text || ""} onChange={(e) => onChange((x) => { x.text = e.target.value; })} /></label>
      </div>
    );
  }
  return (
    <div style={wrap}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: 8 }}>
        <label>{label("제목")}<input style={input} value={b.title} onChange={(e) => onChange((x) => { x.title = e.target.value; })} /></label>
        <label>{label(b.type === "heading" ? "제목 앞 작은 글씨" : b.type === "table" && b.titleInTable ? "제목 아래 작은 글씨" : "제목 옆 작은 글씨")}<input style={input} value={b.subtitle || ""} placeholder={b.type === "heading" ? "스테이온교회" : "오전 11:00"} onChange={(e) => onChange((x) => { x.subtitle = e.target.value; })} /></label>
      </div>
      {b.type === "list" && (
        <>
          <label>{label("앞 표시")}
            <select style={input} value={b.marker || "number"} onChange={(e) => onChange((x) => { x.marker = e.target.value as PjBlock["marker"]; })}>
              <option value="number">1. 2. 3. 숫자</option><option value="bullet">♠ 기호</option><option value="none">없음</option>
            </select>
          </label>
          <label>{label("내용 (한 줄에 하나)")}<textarea style={{ ...input, minHeight: 140 }} value={(b.items || []).join("\n")} onChange={(e) => onChange((x) => { x.items = e.target.value.split("\n"); })} /></label>
        </>
      )}
      {b.type === "order" && (
        <>
          <label>{label("인도 (제목 아래 오른쪽)")}<input style={input} value={b.note || ""} placeholder="인도 : 홍길동 목사" onChange={(e) => onChange((x) => { x.note = e.target.value; })} /></label>
          {rowsEditor(["순서", "담당"])}
        </>
      )}
      {b.type === "kv" && rowsEditor(["항목", "내용"])}
      {b.type === "table" && <TableEditor b={b} onChange={onChange} />}
      {b.type === "text" && (
        <label>{label("내용")}<textarea style={{ ...input, minHeight: 160 }} value={b.text || ""} onChange={(e) => onChange((x) => { x.text = e.target.value; })} /></label>
      )}
      {b.type === "text" && <ImageField title="글 아래 그림 (선택, 21 · 22 디자인에서 로고 등)" value={b.imageUrl || ""} storeKey={storeKey} onUrl={(u) => onChange((x) => { x.imageUrl = u; })} />}
      {pairBox}
    </div>
  );
}

// ── 표 편집(2026-11-27): 머리 줄 + 줄들, 칸 수는 모든 줄이 같게. 칸 안에서 줄바꿈 가능, <소제목>은 굵게 표시
function TableEditor({ b, onChange }: { b: PjBlock; onChange: (fn: (b: PjBlock) => void) => void }) {
  const head = b.head || [];
  const rows = b.trows || [];
  const n = Math.max(head.length, ...rows.map((r) => r.c.length), 1);
  const cellIn: React.CSSProperties = { ...input, padding: "6px 8px", fontSize: 12, minHeight: 34, resize: "vertical" };
  const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: `repeat(${n}, minmax(70px, 1fr)) 44px`, gap: 4, alignItems: "start" };
  const setCols = (k: number) => onChange((x) => {
    const fit = (a: string[]) => Array.from({ length: k }, (_, i) => a[i] || "");
    if ((x.head || []).length) x.head = fit(x.head!);
    x.trows = (x.trows || []).map((r) => ({ c: fit(r.c) }));
  });
  return (
    <div>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#374151", marginBottom: 8 }}>
        <input type="checkbox" checked={!!b.titleInTable} onChange={(e) => onChange((x) => { x.titleInTable = e.target.checked; })} />제목을 표 맨 윗칸 안에 넣기
      </label>
      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: n * 74 + 48, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>머리 줄 <span style={{ fontWeight: 400, color: C.muted }}>(비워 두면 머리 줄 없이 나와요)</span></span>
          <div style={grid}>
            {Array.from({ length: n }, (_, i) => (
              <textarea key={i} rows={1} style={{ ...cellIn, fontWeight: 700, background: C.bg }} value={head[i] || ""} placeholder={`${i + 1}열 제목`}
                onChange={(e) => onChange((x) => { const h = Array.from({ length: n }, (_, k) => (x.head || [])[k] || ""); h[i] = e.target.value; x.head = h; })} />
            ))}
            <span />
          </div>
          <span style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: "#374151" }}>내용 줄</span>
          {rows.map((r, ri) => (
            <div key={ri} style={grid}>
              {Array.from({ length: n }, (_, i) => (
                <textarea key={i} rows={1} style={cellIn} value={r.c[i] || ""}
                  onChange={(e) => onChange((x) => { const c = Array.from({ length: n }, (_, k) => x.trows![ri].c[k] || ""); c[i] = e.target.value; x.trows![ri] = { c }; })} />
              ))}
              <button type="button" title="이 줄 삭제" onClick={() => onChange((x) => { x.trows!.splice(ri, 1); })} style={{ ...small, color: "#DC2626", padding: "6px 4px" }}>삭제</button>
            </div>
          ))}
        </div>
      </div>
      <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button type="button" onClick={() => onChange((x) => { x.trows = [...(x.trows || []), { c: Array.from({ length: n }, () => "") }]; })} style={{ ...small, color: C.navy, fontWeight: 700 }}>+ 줄 추가</button>
        <button type="button" onClick={() => setCols(n + 1)} disabled={n >= 8} style={{ ...small, color: C.navy, fontWeight: 700, opacity: n >= 8 ? 0.4 : 1 }}>+ 열 추가</button>
        <button type="button" onClick={() => setCols(n - 1)} disabled={n <= 1} style={{ ...small, color: "#DC2626", opacity: n <= 1 ? 0.4 : 1 }}>마지막 열 삭제</button>
      </div>
      <p style={{ marginTop: 6, fontSize: 11.5, color: C.muted, lineHeight: 1.6 }}>칸 안에서 엔터로 줄을 바꿀 수 있어요. &lt;소제목&gt;처럼 꺾쇠로 감싼 줄은 굵게 나와요.</p>
    </div>
  );
}

// PDF 만들기 팝업(머티리얼 스타일): 만드는 중엔 원형 로딩 + 단계 안내(닫기 없음), 끝나면 완료/실패 안내
function PdfPopup({ p, onClose, onPrint }: { p: { state: "working" | "done" | "error"; step: string; file?: string }; onClose: () => void; onPrint: () => void }) {
  return (
    <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(15,23,42,.45)", backdropFilter: "blur(2px)" }}>
      <style>{`@keyframes pjSpin{to{transform:rotate(360deg)}}@keyframes pjDash{0%{stroke-dasharray:1,150;stroke-dashoffset:0}50%{stroke-dasharray:90,150;stroke-dashoffset:-35}100%{stroke-dasharray:90,150;stroke-dashoffset:-124}}@keyframes pjPop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}`}</style>
      <div style={{ width: "100%", maxWidth: 340, background: "white", borderRadius: 24, padding: "30px 26px 22px", textAlign: "center", boxShadow: "0 24px 60px rgba(0,0,0,.25)", animation: "pjPop .22s ease-out" }}>
        {p.state === "working" ? (
          <>
            <svg viewBox="0 0 50 50" width="52" height="52" style={{ display: "block", margin: "0 auto", animation: "pjSpin 1.4s linear infinite" }} aria-hidden>
              <circle cx="25" cy="25" r="20" fill="none" stroke="#E8F0FE" strokeWidth="5" />
              <circle cx="25" cy="25" r="20" fill="none" stroke={C.sky} strokeWidth="5" strokeLinecap="round" style={{ animation: "pjDash 1.4s ease-in-out infinite" }} />
            </svg>
            <p style={{ marginTop: 16, fontSize: 17, fontWeight: 800, color: C.text }}>PDF를 만들고 있어요</p>
            <p style={{ marginTop: 6, fontSize: 13, color: C.muted, lineHeight: 1.6 }}>잠시만 기다려 주세요.<br />창을 닫거나 다른 화면으로 이동하지 마세요.</p>
            <p style={{ marginTop: 14, display: "inline-block", borderRadius: 999, background: "#F3F4F6", padding: "6px 12px", fontSize: 12, fontWeight: 700, color: C.navy }}>{p.step}</p>
          </>
        ) : p.state === "done" ? (
          <>
            <div style={{ margin: "0 auto", width: 52, height: 52, borderRadius: "50%", background: "#E7F8EE", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#12B76A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </div>
            <p style={{ marginTop: 16, fontSize: 17, fontWeight: 800, color: C.text }}>PDF를 저장했어요</p>
            <p style={{ marginTop: 6, fontSize: 13, color: C.muted, lineHeight: 1.6, wordBreak: "break-all" }}>{p.file}<br />다운로드 폴더에서 확인해 주세요.</p>
            <button type="button" onClick={onClose} style={{ marginTop: 20, width: "100%", padding: "13px", borderRadius: 12, border: "none", background: C.sky, color: "white", fontWeight: 800, fontSize: 15, cursor: "pointer", fontFamily: "inherit" }}>확인</button>
          </>
        ) : (
          <>
            <div style={{ margin: "0 auto", width: 52, height: 52, borderRadius: "50%", background: "#FEECEC", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 900, color: "#F04452" }}>!</div>
            <p style={{ marginTop: 16, fontSize: 17, fontWeight: 800, color: C.text }}>PDF를 만들지 못했어요</p>
            <p style={{ marginTop: 6, fontSize: 13, color: C.muted, lineHeight: 1.6 }}>표지 사진이 있다면 빼고 다시 해 보시거나,<br />바로 인쇄 창에서 "PDF로 저장"을 골라 주세요.</p>
            <div style={{ marginTop: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button type="button" onClick={onClose} style={{ padding: "12px", borderRadius: 12, border: `1px solid ${C.border}`, background: "white", color: C.text, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "inherit" }}>닫기</button>
              <button type="button" onClick={onPrint} style={{ padding: "12px", borderRadius: 12, border: "none", background: C.navy, color: "white", fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "inherit" }}>바로 인쇄</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
