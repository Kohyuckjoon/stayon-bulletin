// 성도 화면 ≡ 메뉴 [주보 이미지로 저장](2026-12-11)
// 지금 보이는 주보를 그림으로 저장한다. 두 가지 중 고름:
//  - 긴 이미지 한 장(PNG)
//  - 카드뉴스(2026-12-11): 인스타 피드 4:5(1080×1350) 여러 장(JPG). (2026-12-17) 섹션별로 한 장씩(긴 섹션은 2장 이상). 글자 줄·사진 한가운데는 자르지 않고
//    칸 사이 빈 곳에서 나눔. 한 장보다 긴 덩어리(맨 위 큰 사진 등)는 조금 줄여서 한 장에 담음.
// - Firebase Storage 사진은 브라우저에서 바로 못 읽어서(CORS) imageProxy 서버 기능을 거쳐 받는다.
// - 휴대폰: 공유 창(사진에 저장)을 띄우고, 안 되면 그림을 길게 눌러 저장하도록 안내.
import { useEffect, useMemo, useState } from "react";
import { X, Download, Loader2, ChevronLeft, ChevronRight } from "lucide-react";

const PROXY = "https://asia-northeast3-stayonsbplatform.cloudfunctions.net/imageProxy?url=";
const NEED_PROXY = /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com|i\.ytimg\.com|img\.youtube\.com)\//;

// 카드 크기(인스타 피드 4:5) — 아래 64px 띠에 쪽 번호
const CARD_W = 1080;
const CARD_H = 1350;
const FOOT = 64;
const AREA_H = CARD_H - FOOT;

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = fail;
    r.readAsDataURL(b);
  });

const canvasToBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("no blob"))), type, q));

// 자르면 안 되는 세로 구간(글자 줄 · 사진 · 배경 그림이 있는 칸)을 모음. 단위: 주보 위에서부터 CSS px
function blockedRanges(target: HTMLElement): [number, number][] {
  const top0 = target.getBoundingClientRect().top;
  const out: [number, number][] = [];
  const add = (r: DOMRect) => { if (r.height > 0 && r.width > 0) out.push([r.top - top0, r.bottom - top0]); };
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    Array.from(range.getClientRects()).forEach(add);
  }
  target.querySelectorAll<HTMLElement>("img, svg, video, canvas, iframe").forEach((el) => add(el.getBoundingClientRect()));
  target.querySelectorAll<HTMLElement>("*").forEach((el) => {
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg !== "none" && bg.includes("url(")) add(el.getBoundingClientRect());
  });
  // 겹치는 구간 합치기
  out.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of out) {
    const last = merged[merged.length - 1];
    if (last && a < last[1]) last[1] = Math.max(last[1], b); // 겹칠 때만 합침(맞닿은 줄 사이는 자를 수 있게)
    else merged.push([a, b]);
  }
  return merged;
}

// (2026-12-17) 글자 줄 하나하나의 세로 위치 — 한 장보다 긴 칸을 줄 사이에서 끊거나, 글자가 다 들어가게 잘라 낼 때 씀
function textLines(target: HTMLElement): [number, number][] {
  const top0 = target.getBoundingClientRect().top;
  const out: [number, number][] = [];
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    Array.from(range.getClientRects()).forEach((r) => { if (r.height > 0 && r.width > 0) out.push([r.top - top0, r.bottom - top0]); });
  }
  return out.sort((a, b) => a[0] - b[0]);
}

// 자를 자리 고르기(2026-12-11): 빈 틈 중에서
//  1) 한 장의 50~130% 안의 틈 중 점수가 가장 높은 곳(틈이 클수록·많이 채울수록 +, 넘치면 -). 넘치는 자리는 큰 틈(24px+)만
//  3) 조금 넘쳐도(최대 25%) 다음 틈 → 4) 앞쪽 틈 → 5) 큰 사진 덩어리는 많이 줄여서 한 장
// 돌려주는 값: 각 장의 [시작, 끝]과, 끝을 정한 틈의 범위(배경색 경계에 맞춰 다시 다듬을 때 씀)
type Gap = { y: number; a: number; b: number; size: number };
type Slice = { y0: number; y1: number; gap?: Gap; crop?: [number, number]; fit?: boolean; whole?: boolean; cont?: string }; // (2026-12-19) fit: 길어도 한 장(예배 순서, 세로로 늘릴 수 있음) · whole: 섹션 통째 한 장 · cont: 나뉜 둘째 장부터 위 제목 // (2026-12-17) crop: 이 구간만 카드에 꽉 채움(배경만 잘림)
const ORDER_MAX_SHRINK = 1.35; // (2026-12-19) 한 장에 담는 섹션(예배 순서·교회 소식): 최대 26%까지 줄임(1/1.35)
// (2026-12-19) 한 장에 담는 섹션. 길면 그림 만드는 동안 줄 간격을 좁히고 26%까지 줄여서 한 장에.
//  always(예배 순서): 그래도 넘치면 카드를 세로로 늘려서라도 무조건 한 장
//  아니면(교회 소식): 그래도 넘치면 나누고 둘째 장부터 "교회 소식 (계속)" 제목 — 아주 긴 소식을 한 장에 담으면 글씨가 너무 작아져서
const FIT_SECTIONS: { key: string; label: string; always: boolean }[] = [
  { key: "order", label: "예배 순서", always: true },
  { key: "news", label: "교회 소식", always: false },
];
type Fit = { start: number; end: number; label: string; always: boolean };
const CONT_HEAD = 96; // (2026-12-19) "교회 소식 (계속)" 제목 띠 높이(카드 px)
const TALL_H = 1920; // (2026-12-19) 한 장에 담는 칸이 아주 길면 카드를 세로로 이만큼까지 늘림(9:16). 그래도 넘치면 더 줄임
const MAX_SHRINK = 1.1; // (2026-12-17) 한 장에 담을 때 줄이는 건 9%까지만(그 이상은 글씨가 작아 보임)
const BIG_GAP = 24;
function pickCuts(fullH: number, pageH: number, blocked: [number, number][], lines: [number, number][] = []): Slice[] {
  // 맨 아래 빈 공간은 빼고 계산(마지막 내용 + 32px)
  const total = blocked.length ? Math.min(fullH, blocked[blocked.length - 1][1] + 32) : fullH;
  const gaps: Gap[] = [];
  let prev = 0;
  for (const [a, b] of blocked) { if (a - prev >= 1) gaps.push({ y: (prev + a) / 2, a: prev, b: a, size: a - prev }); prev = Math.max(prev, b); }
  if (total - prev >= 1) gaps.push({ y: (prev + total) / 2, a: prev, b: total, size: total - prev });
  // 제목 바로 아래에서 자르지 않기: 바로 위 내용이 60px도 안 되고(= 칸 제목) 그 위 틈이 이 틈보다 훨씬 크면 후보에서 뺌
  // (목록 줄처럼 틈이 고르게 반복되는 곳은 그대로 자를 수 있음)
  const usable = gaps.filter((g, i) => {
    if (g.a < 60) return false;
    // 위로 70px 안(제목 두세 줄)에 이 틈보다 훨씬 큰 틈이 있으면 = 이 틈 바로 위는 칸 제목
    for (let j = i - 1; j >= 0 && g.a - gaps[j].b < 70; j--) {
      if (gaps[j].size > g.size * 1.5) return false;
    }
    return true;
  });
  const slices: Slice[] = [];
  let y = 0;
  while (total - y > 8) {
    if (total - y <= pageH * MAX_SHRINK) { slices.push({ y0: y, y1: total }); break; }
    const inRange = (lo: number, hi: number) => usable.filter((g) => g.y > y + lo && g.y <= y + hi);
    // 점수: 틈이 클수록(칸 경계) + 한 장을 많이 채울수록 높고, 한 장을 넘치면 크게 깎음
    const score = (x: Gap) => {
      const pos = (x.y - y) / pageH;
      return Math.min(x.size, 60) + 30 * Math.min(pos, 1) - (pos > 1 ? 120 * (pos - 1) : 0);
    };
    // (2026-12-17) 예전엔 한 장의 130%~220%까지 한 장에 줄여 담아서 글씨가 작아졌음 → 106%까지만
    const cands = inRange(pageH * 0.5, pageH * MAX_SHRINK);
    const g =
      (cands.length ? cands.reduce((b, x) => (score(x) > score(b) ? x : b)) : undefined) ??
      inRange(pageH * 0.2, pageH * 0.5).pop();
    if (g) { slices.push({ y0: y, y1: g.y, gap: g }); y = g.y; continue; }
    // 한 장 안에 끊을 틈이 없음 = 한 장보다 긴 칸(표지 사진, 긴 글 등)
    const blk = blocked.find((b) => b[1] > y + 1 && b[0] <= y + pageH);
    const blkEnd = blk ? Math.min(total, blk[1]) : y + pageH;
    const txt = lines.filter((l) => l[0] >= y - 1 && l[1] <= blkEnd + 1);
    const pad = 24;
    if (txt.length) {
      const t0 = Math.min(...txt.map((l) => l[0])), t1 = Math.max(...txt.map((l) => l[1]));
      if (t1 - t0 + pad * 2 <= pageH && blkEnd - y > pageH) {
        // 글자가 한 장에 다 들어감 → 글자 쪽을 기준으로 한 장 높이만큼만 잘라 꽉 채움(남는 배경만 잘림)
        const st = Math.max(y, Math.min(blkEnd - pageH, (t0 + t1) / 2 - pageH / 2));
        slices.push({ y0: y, y1: blkEnd, crop: [st, st + pageH] });
        y = blkEnd; continue;
      }
      // 글이 한 장보다 김 → 글자 줄 사이에서 끊음(한 장의 60~100% 안에서 가장 아래)
      let cut = 0;
      for (const p of txt.map((l) => l[1] + 1)) {
        if (p > y + pageH * 0.6 && p <= y + pageH && !txt.some((l) => l[0] < p && l[1] > p)) cut = Math.max(cut, p);
      }
      if (cut) { slices.push({ y0: y, y1: cut }); y = cut; continue; }
    }
    // 글자 없는 큰 사진: 사진이 한 장보다 조금 길면 줄여서 한 장(사진은 잘리면 안 됨), 아주 길면 그냥 자름
    if (!txt.length && blkEnd - y <= pageH * 1.6) { slices.push({ y0: y, y1: blkEnd }); y = blkEnd; continue; }
    slices.push({ y0: y, y1: y + pageH }); y += pageH;
  }
  // 마지막 장이 너무 짧으면 앞 장에 붙임 — (2026-12-17) 합쳐도 줄이지 않아도 될 때만(예전엔 140%까지 줄여서 붙였음)
  if (slices.length > 1) {
    const last = slices[slices.length - 1], prevS = slices[slices.length - 2];
    if (!prevS.crop && last.y1 - last.y0 < pageH * 0.4 && last.y1 - prevS.y0 <= pageH * MAX_SHRINK) {
      slices.splice(slices.length - 2, 2, { y0: prevS.y0, y1: last.y1, gap: last.gap });
    } else if (!prevS.crop && prevS.gap && last.y1 - last.y0 < pageH * 0.4) {
      // (2026-12-17) 합치면 넘침 → 앞 장과 나누는 자리를 위쪽 칸 경계로 옮겨 마지막 장에 내용을 더 담음(맨 아래 정보만 남지 않게)
      const ok = usable.filter((g) => g.y > prevS.y0 + pageH * 0.3 && g.y < prevS.y1 && last.y1 - g.y <= pageH * MAX_SHRINK);
      if (ok.length) {
        const g = ok.reduce((b, x) => (x.size > b.size + 4 || (Math.abs(x.size - b.size) <= 4 && x.y > b.y) ? x : b));
        prevS.y1 = g.y; prevS.gap = g; last.y0 = g.y;
      }
    }
  }
  return slices;
}

type Captured = { canvas: HTMLCanvasElement; cssW: number; cssH: number; blocked: [number, number][]; lines: [number, number][]; secTops: number[]; fits: Fit[] };

// (2026-12-17) 섹션별 카드뉴스: 성도 화면 칸마다 붙은 data-pv(예배 시간·예배 순서·교회 소식…) 시작 위치
function sectionTops(target: HTMLElement): number[] {
  const top0 = target.getBoundingClientRect().top;
  const tops = Array.from(target.querySelectorAll<HTMLElement>("[data-pv]"))
    .filter((el) => !el.parentElement?.closest("[data-pv]") && el.getBoundingClientRect().height > 0)
    .map((el) => el.getBoundingClientRect().top - top0);
  return Array.from(new Set(tops.map((t) => Math.round(t)))).sort((a, b) => a - b);
}

// (2026-12-19) 한 장에 담는 섹션(맨 바깥 data-pv="order" · "news")
function fitSection(target: HTMLElement, key: string): HTMLElement | null {
  return Array.from(target.querySelectorAll<HTMLElement>(`[data-pv~="${key}"]`)).find((el) => !el.parentElement?.closest("[data-pv]") && el.offsetHeight > 0) || null;
}
function fitRanges(target: HTMLElement): Fit[] {
  const top0 = target.getBoundingClientRect().top;
  return FIT_SECTIONS.flatMap(({ key, label, always }) => {
    const el = fitSection(target, key);
    if (!el) return [];
    const r = el.getBoundingClientRect();
    return [{ start: Math.round(r.top - top0), end: Math.round(r.bottom - top0), label, always }];
  });
}
// (2026-12-19) 한 장에 담는 섹션이 카드 한 장보다 길면, 그림을 만드는 동안만 줄(항목) 사이 위아래 여백을 줄임(성도 화면은 끝나면 원래대로)
//  줄 목록 = 그 섹션 안에서 자식이 가장 많은 묶음
function compactFits(target: HTMLElement): () => void {
  const pageH = target.offsetWidth * (AREA_H / CARD_W);
  const saved: [HTMLElement, string, string][] = [];
  for (const { key } of FIT_SECTIONS) {
    const sec = fitSection(target, key);
    if (!sec || sec.offsetHeight <= pageH * MAX_SHRINK) continue;
    let list: HTMLElement | null = null, most = 0;
    sec.querySelectorAll<HTMLElement>("*").forEach((el) => { if (el.children.length > most) { most = el.children.length; list = el; } });
    if (!list || most < 2) continue;
    for (const row of Array.from((list as HTMLElement).children) as HTMLElement[]) {
      const cs = getComputedStyle(row);
      const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
      if (pt + pb < 6) continue;
      saved.push([row, row.style.paddingTop, row.style.paddingBottom]);
      row.style.paddingTop = `${Math.max(4, pt * 0.45)}px`;
      row.style.paddingBottom = `${Math.max(4, pb * 0.45)}px`;
    }
  }
  return () => saved.forEach(([el, a, b]) => { el.style.paddingTop = a; el.style.paddingBottom = b; });
}

// (2026-12-17) 섹션별로 나누기
//  - 맨 위(커버·교회명)와 각 섹션을 따로 나누고, 한 장보다 긴 섹션만 그 안에서 기존 방식(글자 줄 사이)으로 2장 이상
//  - 아주 짧은 칸(한 장의 60% 미만)은 다음 칸과 합쳐도 한 장에 들어가면 합침(예: 교회명 + 예배 시간)
function sectionSlices(cssH: number, pageH: number, blocked: [number, number][], lines: [number, number][], secTops: number[], fits: Fit[] = []): Slice[] {
  const total = blocked.length ? Math.min(cssH, blocked[blocked.length - 1][1] + 32) : cssH;
  // (2026-12-19) 한 장에 담는 섹션의 끝도 나누는 자리로(뒤에 붙은 수련회 배너 등이 그 카드에 섞이지 않게)
  const extra = fits.map((f) => f.end);
  const pts = Array.from(new Set([0, ...[...secTops, ...extra].filter((t) => t > 8 && t < total - 8), total])).sort((a, b) => a - b);
  const groups: Slice[][] = [];
  const fitOne: boolean[] = []; // (2026-12-19) 이 묶음이 "한 장에 담은 섹션"인지
  for (let i = 0; i < pts.length - 1; i++) {
    const s0 = pts[i], s1 = pts[i + 1];
    if (s1 - s0 < 4) continue;
    const inR = (r: [number, number]) => r[0] >= s0 - 1 && r[1] <= s1 + 1;
    const shift = (r: [number, number]): [number, number] => [r[0] - s0, r[1] - s0];
    // (2026-12-19) 예배 순서: 무조건 한 장 / 교회 소식: 135%까지 한 장, 넘치면 나누고 "(계속)"
    const fit = fits.find((f) => Math.abs(f.start - s0) <= 2);
    const one = !!fit && (fit.always || s1 - s0 <= pageH * ORDER_MAX_SHRINK);
    const part: Slice[] = one
      ? [{ y0: 0, y1: s1 - s0, fit: fit!.always, whole: true }]
      : pickCuts(s1 - s0, pageH, blocked.filter(inR).map(shift), lines.filter(inR).map(shift));
    if (fit && !one) part.forEach((x, j) => { x.whole = true; if (j > 0) x.cont = `${fit.label} (계속)`; });
    const sl = part.map((x) => ({
      y0: x.y0 + s0, y1: Math.min(s1, x.y1 + s0),
      gap: x.gap ? { y: x.gap.y + s0, a: x.gap.a + s0, b: x.gap.b + s0, size: x.gap.size } : undefined,
      crop: x.crop ? [x.crop[0] + s0, x.crop[1] + s0] as [number, number] : undefined,
      fit: x.fit, whole: x.whole, cont: x.cont,
    }));
    // 섹션 끝은 다음 섹션 시작에 딱 맞춤(배경색 경계 다듬기 안 함)
    if (sl.length) { sl[sl.length - 1].y1 = s1; sl[sl.length - 1].gap = undefined; }
    groups.push(sl);
    fitOne.push(one);
  }
  const out: Slice[] = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const prev = out[out.length - 1];
    const first = g[0];
    // (2026-12-19) 다음이 "한 장에 담은 섹션"이면 앞의 짧은 칸(수련회 배너 등)도 135%까지 같이 담음
    const lim = fitOne[gi] ? ORDER_MAX_SHRINK : MAX_SHRINK;
    // (2026-12-19) 예배 순서·교회 소식 카드끼리는 합치지 않음(섹션마다 따로)
    if (prev && first && !prev.crop && !first.crop && !prev.whole && !first.cont && prev.y1 - prev.y0 < pageH * 0.6 && first.y1 - prev.y0 <= pageH * lim) {
      prev.y1 = first.y1; prev.gap = first.gap; prev.fit = prev.fit || first.fit; prev.whole = first.whole;
      out.push(...g.slice(1));
    } else out.push(...g);
  }
  // (2026-12-19) 짧은 칸(수련회 배너 등)이 혼자 한 장이 됐으면: 바로 앞이 "한 장에 담은 섹션"이고 합쳐서 135% 안이면 앞 장에 붙임
  for (let k = out.length - 1; k > 0; k--) {
    const cur = out[k], prev = out[k - 1];
    if (cur.crop || prev.crop || cur.whole || cur.cont || cur.y1 - cur.y0 >= pageH * 0.6) continue;
    if (!fits.some((f) => Math.abs(f.end - prev.y1) <= 2)) continue;
    // 아주 짧은 자투리(칸 아래 여백 띠 등, 한 장의 15% 미만)는 넘쳐도 앞 장에 붙임 — 빈 카드가 생기지 않게
    if (cur.y1 - cur.y0 >= pageH * 0.15 && cur.y1 - prev.y0 > pageH * ORDER_MAX_SHRINK) continue;
    prev.y1 = cur.y1; prev.gap = cur.gap;
    out.splice(k, 1);
  }
  return out;
}

async function capture(target: HTMLElement): Promise<Captured> {
  const { domToCanvas } = await import("modern-screenshot");
  // 바깥 배경(주보 화면 배경색·그라데이션)을 그림에도 깔아 줌
  const outer = target.parentElement ? getComputedStyle(target.parentElement) : null;
  const w = target.offsetWidth;
  const h = target.scrollHeight;
  const blocked = blockedRanges(target);
  const lines = textLines(target); // (2026-12-17)
  const secTops = sectionTops(target); // (2026-12-17) 섹션별 카드뉴스
  const fits = fitRanges(target); // (2026-12-19)
  // 카드 폭 1080에 맞추되, 휴대폰 브라우저 그림 크기 한도(약 1600만 칸, 한 변 3만 2천 칸) 안에서
  const scale = Math.max(1, Math.min(CARD_W / w, Math.sqrt(16_000_000 / (w * h)), 32_000 / h));
  const canvas = await domToCanvas(target, {
    scale,
    backgroundColor: outer?.backgroundColor && outer.backgroundColor !== "rgba(0, 0, 0, 0)" ? outer.backgroundColor : "#ffffff",
    style: outer?.backgroundImage && outer.backgroundImage !== "none" ? { backgroundImage: outer.backgroundImage } : undefined,
    filter: (el) => !(el instanceof HTMLElement && (el.tagName === "IFRAME" || el.dataset.noCapture != null)),
    timeout: 20000,
    fetchFn: async (url) => {
      if (!NEED_PROXY.test(url)) return false; // 나머지는 기본 방식으로
      try {
        const r = await fetch(PROXY + encodeURIComponent(url));
        if (!r.ok) return false;
        return await blobToDataUrl(await r.blob());
      } catch {
        return false;
      }
    },
  });
  return { canvas, cssW: w, cssH: h, blocked, lines, secTops, fits };
}

async function makeCards(cap: Captured): Promise<Blob[]> {
  const { canvas, cssW, cssH, blocked, lines, secTops, fits } = cap;
  const k = canvas.width / cssW; // CSS px → 큰 그림 px
  const pageH = cssW * (AREA_H / CARD_W);
  // (2026-12-17) 섹션 표시가 있으면 섹션별, 없으면 예전처럼 길이대로
  const slices = secTops.length ? sectionSlices(cssH, pageH, blocked, lines, secTops, fits) : pickCuts(cssH, pageH, blocked, lines);
  const src = canvas.getContext("2d", { willReadFrequently: true })!;
  const colorAt = (y: number) => { const d = src.getImageData(2, Math.max(0, Math.min(canvas.height - 1, Math.round(y))), 1, 1).data; return [d[0], d[1], d[2]]; };
  const diff = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
  // 자른 자리를 틈 안의 배경색 경계(예: 어두운 칸 → 밝은 칸)로 옮김 — 한쪽에 다른 색 띠가 남지 않게
  const cuts = slices.map((sl) => {
    if (!sl.gap) return Math.round(sl.y1 * k);
    const a = Math.round(sl.gap.a * k), b = Math.round(sl.gap.b * k);
    const c0 = colorAt(a);
    for (let yy = a + 1; yy < b; yy++) if (diff(colorAt(yy), c0) > 40) return yy;
    return Math.round(sl.y1 * k);
  });
  const out: Blob[] = [];
  for (let i = 0; i < slices.length; i++) {
    const cr = slices[i].crop; // (2026-12-17) 긴 칸은 글자 쪽 한 장 높이만 잘라서
    const sy = cr ? Math.round(cr[0] * k) : i === 0 ? 0 : cuts[i - 1];
    const ey = cr ? Math.min(canvas.height, Math.round(cr[1] * k)) : i === slices.length - 1 ? Math.min(canvas.height, Math.round(slices[i].y1 * k)) : cuts[i];
    const sh = Math.max(1, ey - sy);
    const c = document.createElement("canvas");
    // (2026-12-19) 한 장에 담는 칸: 26%까지 줄여도 넘치면 카드를 세로로 늘림(최대 9:16), 그래도 넘치면 더 줄임
    const natural = sh * (CARD_W / canvas.width);
    const cardH = slices[i].fit ? Math.min(TALL_H, Math.max(CARD_H, Math.ceil(natural / ORDER_MAX_SHRINK) + FOOT)) : CARD_H;
    const areaH = cardH - FOOT;
    c.width = CARD_W;
    c.height = cardH;
    const ctx = c.getContext("2d")!;
    // 바탕: 잘라 낸 부분 맨 아래 왼쪽 색(남는 아래 공간·쪽 번호 띠가 이어져 보이게)
    // (2026-12-17) 맨 아래 구분선(2px)이 아니라 그 위 바탕색을 씀
    const px = colorAt(Math.max(sy, ey - Math.round(10 * k)));
    ctx.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
    ctx.fillRect(0, 0, CARD_W, cardH);
    // 폭을 1080에 맞추고, 길면 줄여서 가운데
    // (2026-12-19) "교회 소식 (계속)" 카드는 위에 제목 띠 자리를 비움
    const head = slices[i].cont ? CONT_HEAD : 0;
    const s = Math.min(CARD_W / canvas.width, (areaH - head) / sh);
    const dw = canvas.width * s;
    const dh = sh * s;
    // (2026-12-17) 짧은 칸은 세로 가운데(위 빈 곳은 잘라 낸 부분 맨 위 색으로)
    const dy = head ? head : Math.max(0, (areaH - dh) / 2); // "(계속)" 카드는 제목 바로 밑부터
    if (dy > 0) { const tp = colorAt(Math.min(ey - 1, sy + Math.round(10 * k))); ctx.fillStyle = `rgb(${tp[0]},${tp[1]},${tp[2]})`; ctx.fillRect(0, 0, CARD_W, Math.ceil(dy)); }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, sy, canvas.width, sh, (CARD_W - dw) / 2, dy, dw, dh);
    if (slices[i].cont) {
      // (2026-12-19) 나뉜 교회 소식 둘째 장부터: 위에 "교회 소식 (계속)"
      const tp = colorAt(Math.min(ey - 1, sy + Math.round(10 * k)));
      const tl = 0.299 * tp[0] + 0.587 * tp[1] + 0.114 * tp[2];
      ctx.fillStyle = tl < 120 ? "rgba(255,255,255,0.85)" : "rgba(25,31,40,0.78)";
      ctx.font = `800 34px -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(slices[i].cont!, 64, CONT_HEAD / 2 + 14);
    }
    // 아래 띠 쪽 번호(바탕이 어두우면 밝은 글씨)
    const lum = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2];
    ctx.fillStyle = lum < 120 ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.42)";
    ctx.font = `600 26px -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${i + 1} / ${slices.length}`, CARD_W / 2, cardH - FOOT / 2);
    out.push(await canvasToBlob(c, "image/jpeg", 0.92));
  }
  return out;
}

const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

const downloadBlob = (b: Blob, name: string) => {
  const u = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
};

// 휴대폰은 공유 창(여러 장 한 번에), 안 되면 하나씩 내려받기
async function saveFiles(files: File[]) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (isMobile() && nav.canShare?.({ files })) {
    try { await nav.share({ files }); return; } catch (e) { if ((e as Error)?.name === "AbortError") return; }
  }
  for (let i = 0; i < files.length; i++) {
    downloadBlob(files[i], files[i].name);
    if (i < files.length - 1) await new Promise((r) => setTimeout(r, 350));
  }
}

export function SaveBulletinImageSheet({ target, fileName, onClose }: { target: HTMLElement | null; fileName: string; onClose: () => void }) {
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [mode, setMode] = useState<"cards" | "long">("cards");
  const [longBlob, setLongBlob] = useState<Blob | null>(null);
  const [cards, setCards] = useState<Blob[]>([]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    let dead = false;
    if (!target) { setState("error"); return; }
    // 시트가 먼저 그려진 뒤 무거운 작업을 시작
    const t = setTimeout(async () => {
      try {
        // (2026-12-19) 예배 순서·교회 소식이 길면 그림 만드는 동안만 줄 간격을 좁힘 → 끝나면 바로 원래대로
        const restore = compactFits(target);
        let cap: Captured;
        try { cap = await capture(target); } finally { restore(); }
        const [lb, cs] = await Promise.all([canvasToBlob(cap.canvas, "image/png"), makeCards(cap)]);
        if (dead) return;
        setLongBlob(lb); setCards(cs); setState("done");
      } catch (e) {
        console.error("주보 이미지 저장 실패:", e);
        if (!dead) setState("error");
      }
    }, 80);
    return () => { dead = true; clearTimeout(t); };
  }, [target]);

  const longUrl = useMemo(() => (longBlob ? URL.createObjectURL(longBlob) : ""), [longBlob]);
  const cardUrls = useMemo(() => cards.map((b) => URL.createObjectURL(b)), [cards]);
  useEffect(() => () => { if (longUrl) URL.revokeObjectURL(longUrl); }, [longUrl]);
  useEffect(() => () => cardUrls.forEach((u) => URL.revokeObjectURL(u)), [cardUrls]);

  // 떠 있는 동안 뒤 화면 스크롤 잠금
  useEffect(() => {
    const b = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = b; };
  }, []);

  const base = fileName.replace(/\.png$/i, "");
  const save = async () => {
    if (mode === "long") {
      if (longBlob) await saveFiles([new File([longBlob], `${base}.png`, { type: "image/png" })]);
      return;
    }
    await saveFiles(cards.map((b, i) => new File([b], `${base}_${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" })));
  };

  const go = (d: number) => setIdx((i) => Math.max(0, Math.min(cards.length - 1, i + d)));

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <p className="text-base font-extrabold text-slate-900">주보 이미지로 저장</p>
          <button type="button" onClick={onClose} aria-label="닫기" className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {state === "done" && (
          <div className="px-5 pb-3">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-[13.5px] font-bold">
              {([["cards", `카드뉴스 (${cards.length}장)`], ["long", "긴 이미지 한 장"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setMode(k)}
                  className={`rounded-lg py-2 transition-colors ${mode === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{l}</button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-5">
          {state === "working" && (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <p className="mt-4 text-sm font-bold">주보를 그림으로 만들고 있어요…</p>
              <p className="mt-1 text-xs text-slate-400">사진이 많으면 10초쯤 걸려요</p>
            </div>
          )}
          {state === "error" && (
            <div className="py-14 text-center">
              <p className="text-sm font-bold text-slate-700">그림을 만들지 못했어요</p>
              <p className="mt-1 text-xs text-slate-400">잠시 후 다시 시도해 주세요. 계속 안 되면 화면 캡처를 이용해 주세요.</p>
            </div>
          )}
          {state === "done" && mode === "long" && longUrl && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
              <img src={longUrl} alt="주보 이미지" className="w-full h-auto rounded-xl" />
            </div>
          )}
          {state === "done" && mode === "cards" && cardUrls.length > 0 && (
            <div>
              <div className="relative">
                <img src={cardUrls[idx]} alt={`주보 카드 ${idx + 1}`} className="w-full h-auto rounded-xl border border-slate-200 shadow-sm" />
                {idx > 0 && (
                  <button type="button" onClick={() => go(-1)} aria-label="이전 장" className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/45 text-white flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></button>
                )}
                {idx < cardUrls.length - 1 && (
                  <button type="button" onClick={() => go(1)} aria-label="다음 장" className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/45 text-white flex items-center justify-center"><ChevronRight className="w-5 h-5" /></button>
                )}
              </div>
              {/* 작은 미리보기 줄 */}
              <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
                {cardUrls.map((u, i) => (
                  <button key={u} type="button" onClick={() => setIdx(i)} className={`shrink-0 w-12 rounded-md overflow-hidden ring-2 ${i === idx ? "ring-blue-500" : "ring-transparent opacity-70"}`}>
                    <img src={u} alt="" className="w-full h-auto" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 pt-3 pb-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}>
          {state === "done" && (
            <>
              <button type="button" onClick={save} className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
                <Download className="w-5 h-5" /> {mode === "cards" ? `카드 ${cards.length}장 모두 저장` : "저장하기"}
              </button>
              <p className="mt-2.5 text-center text-[11px] leading-relaxed text-slate-400">
                저장이 안 되면 위 그림을 <b className="text-slate-500">길게 눌러</b> "사진에 저장" 또는 "이미지 저장"을 눌러 주세요.
              </p>
            </>
          )}
          {state === "error" && (
            <button type="button" onClick={onClose} className="w-full py-3.5 rounded-2xl bg-slate-900 text-white text-[15px] font-bold">닫기</button>
          )}
        </div>
      </div>
    </div>
  );
}
