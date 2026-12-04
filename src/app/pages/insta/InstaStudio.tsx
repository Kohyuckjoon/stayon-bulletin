import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSmoothNavigate as useNavigate } from "../../../utils/smoothNavigate";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, getDocs, collection, query, where, orderBy, limit, updateDoc, addDoc, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { ArrowLeft, Download, Send, ClipboardPaste, RotateCcw, Music, CalendarDays, BookOpen, Megaphone, PartyPopper, HeartHandshake, Sparkles, X, Save, FolderOpen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { auth, db, storage } from "../../../firebase";
import { actingUid } from "../../../utils/actingAccount";
import { isOperatorEmail } from "../../../utils/operator";
import { ComingSoonGate } from "../../components/ComingSoonGate";

// 인스타 이미지 만들기(2026-12-02) — /admin/insta
//  "디자인 프로그램을 열 일이 없어졌어요": 용도 고르기 → 글자만 넣기(한꺼번에 붙여 넣기 가능) → PNG 내려받기
//  - 배경 30장(public/insta-bg, WebP 1080×1350, 아이콘 10종 × 크림·초록·베이지) 위에 캔버스로 글자를 그림. 모두 브라우저 안에서 만들어지고 서버에 올리지 않음
//  - 크기: 피드 4:5(1080×1350) · 정사각형 1:1(1080×1080) · 스토리 9:16(1080×1920)
//    바탕이 단색이라 정사각형은 위쪽만 쓰고, 스토리는 같은 색으로 아래를 채움
//  - 만든 내용은 이 컴퓨터(localStorage)에 자동 저장
//  - [저장하기](2026-12-04): "12월 6일 주일 · 찬양 콘티"처럼 이름 붙여 계정에 저장(users/{로그인 uid}/instaSaves) → 왼쪽 "크기" 아래 [저장한 이미지] 버튼: 가운데 미리보기를 줄이고 옆에 목록(팝업 아님) — 다시 열기 · 덮어쓰기 · 삭제
//  - 다른 기능과 코드를 나눠 쓰지 않음(이 파일 하나로 끝)

type SizeKey = "feed" | "square" | "story";
const SIZES: Record<SizeKey, { w: number; h: number; label: string; sub: string }> = {
  feed: { w: 1080, h: 1350, label: "피드 4:5", sub: "인스타 · 쓰레드 · 페이스북" },
  square: { w: 1080, h: 1080, label: "정사각형 1:1", sub: "인스타 · 페이스북" },
  story: { w: 1080, h: 1920, label: "스토리 9:16", sub: "인스타 · 페이스북 스토리" },
};

// 배경 30장(2026-12-02 교체): 아이콘 10종 × 바탕색 3종(크림 · 초록 · 베이지). 단색 바탕 + 오른쪽 위 작은 아이콘
type StyleKey = "note" | "book" | "candle" | "calendar" | "megaphone" | "heart" | "gift" | "tent" | "envelope" | "star";
type ColorKey = "cream" | "green" | "beige";
const STYLE_ORDER: StyleKey[] = ["note", "book", "candle", "calendar", "megaphone", "heart", "gift", "tent", "envelope", "star"];
const COLOR_ORDER: ColorKey[] = ["cream", "green", "beige"];
const BGS = Array.from({ length: 30 }, (_, i) => {
  const style = STYLE_ORDER[i % 10], color = COLOR_ORDER[Math.floor(i / 10)];
  return { id: i + 1, style, color, src: `/insta-bg/bg_${String(i + 1).padStart(2, "0")}_${style}_${color}.webp` };
});
// 배경 아이콘과 같은 초록 · 주황
const GREEN = "#2E5744", ORANGE = "#E8743B";

// 글자 자리(피드 4:5 기준 좌표). head = 머리 문구·날짜, body = 본문. tone = 글자색(밝은 바탕 dark / 어두운 바탕 light)
// 오른쪽 위 아이콘(x 900~1030, y 85~195)을 피해 머리 문구는 폭을 줄임
type Zone = { x: number; y: number; w: number; h: number; tone: "dark" | "light" };
function zonesOf(color: ColorKey, size: SizeKey): { head: Zone; body: Zone } {
  const tone = color === "green" ? "light" : "dark";
  const H = SIZES[size].h;
  const headY = size === "story" ? 230 : 110;
  const headH = size === "square" ? 190 : 230;
  const bodyY = headY + headH + 40;
  const bottom = size === "story" ? 260 : 110;
  return {
    head: { x: 100, y: headY, w: 760, h: headH, tone },
    body: { x: 100, y: bodyY, w: 880, h: H - bodyY - bottom, tone },
  };
}
// 바탕이 단색이라 정사각형은 위쪽 1080만 쓰고, 스토리는 같은 바탕색으로 아래를 채움(아이콘은 늘 오른쪽 위)
function drawBg(ctx: CanvasRenderingContext2D, img: HTMLImageElement, size: SizeKey) {
  const W = 1080, H = SIZES[size].h;
  if (size === "story") {
    ctx.drawImage(img, 0, 1340, 1, 1, 0, 0, W, H); // 맨 아래 한 점의 색으로 전체를 칠한 뒤
    ctx.drawImage(img, 0, 0, W, 1350, 0, 120, W, 1350); // 원본은 조금 내려서(스토리 위쪽 프로필 자리 피함)
    return;
  }
  ctx.drawImage(img, 0, 0, W, H, 0, 0, W, H);
}

// ── 용도(템플릿) ─────────────────────────────────────────
type LayoutKey = "welcome" | "setlist" | "worship" | "verse" | "news" | "event" | "prayer";
type Field = { key: string; label: string; multiline?: boolean; aliases?: string[]; placeholder?: string };
type Values = Record<string, string>;
const CHURCH: Field = { key: "church", label: "교회 이름", aliases: ["교회", "교회명"] };
const LAYOUTS: Record<LayoutKey, { label: string; sub: string; icon: ReactNode; fields: Field[]; sample: Values; bulkOrder: string[]; bulkHint: string }> = {
  // Welcome(2026-12-03): 처음 들어오면 기본으로 보이는 환영 이미지. 큰 환영 문구 + 마지막 줄 강조색 + 교회 이름
  welcome: {
    label: "Welcome", sub: "처음 오신 분 환영 이미지", icon: <Sparkles className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "title", label: "환영 문구", multiline: true, aliases: ["문구", "제목"], placeholder: "한 줄씩 나눠 쓰면 그대로 줄이 바뀌어요" },
      { key: "accent", label: "강조 문구(주황색)", aliases: ["강조"], placeholder: "예: 환영합니다" },
      CHURCH,
    ],
    sample: { label: "", title: "주일 예배에\n오신 여러분을", accent: "환영합니다", church: "" }, // 머리 문구(뱃지)는 기본으로 비움(2026-12-03)
    bulkOrder: [], bulkHint: "환영 문구를 줄마다 나눠 붙여 넣으세요.\n마지막 줄은 주황색 강조 문구로 들어가요.\n\n예)\n주일 예배에\n오신 여러분을\n환영합니다",
  },
  setlist: {
    label: "찬양 콘티", sub: "곡 제목만 붙여 넣으면 끝", icon: <Music className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "date", label: "날짜", aliases: ["일자"] },
      { key: "title", label: "제목" },
      { key: "songs", label: "곡 목록", multiline: true, aliases: ["곡", "찬양", "콘티", "셋리스트"], placeholder: "한 줄에 한 곡씩 붙여 넣으세요" },
      { key: "leader", label: "인도", aliases: ["찬양 인도", "찬양인도", "인도자"] },
      CHURCH,
    ],
    sample: { label: "오늘의 찬양", date: "12월 7일 주일", title: "주일예배 찬양", songs: "주 하나님 지으신 모든 세계\n나의 갈 길 다 가도록\n예수 사랑하심은\n은혜 아니면\n시편 23편", leader: "찬양 인도 · 찬양팀", church: "" },
    bulkOrder: [], bulkHint: "곡 제목을 한 줄에 하나씩 붙여 넣으세요.\n(번호 · 점은 알아서 지워요)\n\n예)\n1. 주 하나님 지으신 모든 세계\n2. 나의 갈 길 다 가도록\n3. 예수 사랑하심은",
  },
  worship: {
    label: "예배 안내", sub: "이번 주 설교 · 시간 · 장소", icon: <CalendarDays className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "date", label: "날짜", aliases: ["일자"] },
      { key: "title", label: "설교 제목", aliases: ["제목", "설교"] },
      { key: "scripture", label: "본문", aliases: ["성경", "말씀"] },
      { key: "preacher", label: "설교자", aliases: ["설교자", "말씀 전하는 분"] },
      { key: "time", label: "시간", aliases: ["예배 시간"] },
      { key: "place", label: "장소", aliases: ["예배 장소"] },
      CHURCH,
    ],
    sample: { label: "주일예배 안내", date: "12월 7일 주일", title: "서로 사랑하라", scripture: "요한복음 13:34-35", preacher: "스테이온 목사", time: "주일 오전 11시", place: "본당", church: "" },
    bulkOrder: ["title", "scripture", "preacher", "time", "place"], bulkHint: "한 줄에 하나씩, 이 순서로 붙여 넣으세요.\n설교 제목 → 본문 → 설교자 → 시간 → 장소\n\n\"설교자: 홍길동 목사\"처럼 이름을 붙여도 돼요.\n\n예)\n서로 사랑하라\n요한복음 13:34-35\n스테이온 목사\n주일 오전 11시\n본당",
  },
  verse: {
    label: "말씀 카드", sub: "한 구절을 크게", icon: <BookOpen className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "verse", label: "말씀", multiline: true, aliases: ["구절", "본문"], placeholder: "말씀 구절을 넣으세요" },
      { key: "reference", label: "출처", aliases: ["장절", "성경"], placeholder: "예: 요한복음 13:34" },
      CHURCH,
    ],
    sample: { label: "오늘의 말씀", verse: "새 계명을 너희에게 주노니 서로 사랑하라 내가 너희를 사랑한 것같이 너희도 서로 사랑하라", reference: "요한복음 13:34", church: "" },
    bulkOrder: [], bulkHint: "말씀과 출처를 붙여 넣으세요.\n\"요한복음 13:34\"처럼 장:절이 있는 줄은 출처로 들어가요.\n\n예)\n새 계명을 너희에게 주노니 서로 사랑하라\n요한복음 13:34",
  },
  news: {
    label: "교회 소식", sub: "이번 주 알림 여러 개", icon: <Megaphone className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "date", label: "날짜", aliases: ["일자"] },
      { key: "title", label: "제목" },
      { key: "items", label: "소식 목록", multiline: true, aliases: ["소식", "목록"], placeholder: "한 줄에 소식 하나씩" },
      CHURCH,
    ],
    sample: { label: "교회 소식", date: "12월 7일 주일", title: "이번 주 교회 소식", items: "성탄 감사 예배가 12월 25일 오전 11시에 있습니다\n송구영신 예배는 12월 31일 밤 10시입니다\n새가족 환영회가 예배 후 친교실에서 있습니다", church: "" },
    bulkOrder: [], bulkHint: "소식을 한 줄에 하나씩 붙여 넣으세요.\n\n예)\n성탄 감사 예배 12월 25일 오전 11시\n송구영신 예배 12월 31일 밤 10시",
  },
  event: {
    label: "행사 안내", sub: "일시 · 장소 · 대상", icon: <PartyPopper className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "title", label: "행사 이름", aliases: ["제목", "행사"] },
      { key: "desc", label: "한 줄 설명", aliases: ["설명", "내용"] },
      { key: "when", label: "일시", aliases: ["날짜", "시간", "일자"] },
      { key: "place", label: "장소" },
      { key: "target", label: "대상", aliases: ["문의"] },
      CHURCH,
    ],
    sample: { label: "행사 안내", title: "성탄 감사 예배", desc: "온 가족이 함께 기쁨을 나누어요", when: "12월 25일(금) 오전 11시", place: "본당", target: "온 성도", church: "" },
    bulkOrder: ["title", "desc", "when", "place", "target"], bulkHint: "한 줄에 하나씩, 이 순서로 붙여 넣으세요.\n행사 이름 → 한 줄 설명 → 일시 → 장소 → 대상\n\n\"장소: 본당\"처럼 이름을 붙여도 돼요.",
  },
  prayer: {
    label: "기도 제목", sub: "함께 기도할 내용", icon: <HeartHandshake className="h-4 w-4" />,
    fields: [
      { key: "label", label: "머리 문구", aliases: ["머리"] },
      { key: "date", label: "날짜", aliases: ["일자"] },
      { key: "title", label: "제목" },
      { key: "items", label: "기도 제목", multiline: true, aliases: ["기도", "목록"], placeholder: "한 줄에 하나씩" },
      CHURCH,
    ],
    sample: { label: "기도 제목", date: "12월 첫째 주", title: "함께 기도해요", items: "나라와 민족을 위해\n다음 세대를 위해\n아픈 성도들의 회복을 위해\n성탄 예배를 위해", church: "" },
    bulkOrder: [], bulkHint: "기도 제목을 한 줄에 하나씩 붙여 넣으세요.",
  },
};
const LAYOUT_ORDER: LayoutKey[] = ["welcome", "setlist", "worship", "verse", "news", "event", "prayer"];

// ── 그리기 ──────────────────────────────────────────────
const SANS = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const SERIF = '"Nanum Myeongjo", "AppleMyungjo", "Batang", serif';
const FONT_SPECS = ["400", "500", "700", "900"].map((w) => `${w} 40px "Noto Sans KR"`).concat(["700 40px \"Nanum Myeongjo\"", "800 40px \"Nanum Myeongjo\""]);
function ensureFontLink() {
  if (document.getElementById("insta-fonts")) return;
  const l = document.createElement("link");
  l.id = "insta-fonts"; l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Nanum+Myeongjo:wght@700;800&display=swap";
  document.head.appendChild(l);
}
async function loadFonts(text: string) {
  try { await Promise.all(FONT_SPECS.map((f) => document.fonts.load(f, text || "가"))); } catch { /* 기본 글꼴로 */ }
}
const imgCache = new Map<string, Promise<HTMLImageElement>>();
function loadImg(src: string): Promise<HTMLImageElement> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    imgCache.set(src, p);
  }
  return p;
}

type Tone = { main: string; sub: string; accent: string; line: string; chipBg: string; chipFg: string };
function toneOf(zone: Zone): Tone {
  if (zone.tone === "dark") return { main: "#1F2A24", sub: "#6B6B5F", accent: ORANGE, line: "rgba(46,87,68,.16)", chipBg: GREEN, chipFg: "#FFFFFF" };
  return { main: "#FBF6EF", sub: "rgba(251,246,239,.74)", accent: "#F4A273", line: "rgba(251,246,239,.20)", chipBg: ORANGE, chipFg: "#FFFFFF" };
}

type Block =
  | { t: "chip"; text: string; mt?: number }
  | { t: "text"; text: string; size: number; weight: number; color: "main" | "sub" | "accent"; serif?: boolean; lh?: number; mt?: number }
  | { t: "list"; items: string[]; size: number; mark: "num" | "dot"; mt?: number }
  | { t: "rows"; rows: [string, string][]; size: number; mt?: number }
  | { t: "divider"; mt?: number };

const lines = (s: string) => (s || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
function buildBlocks(layout: LayoutKey, v: Values): { head: Block[]; body: Block[]; align: "left" | "center" } {
  const T = (text: string, size: number, weight: number, color: "main" | "sub" | "accent", mt = 0, extra: Partial<Extract<Block, { t: "text" }>> = {}): Block[] =>
    text.trim() ? [{ t: "text", text: text.trim(), size, weight, color, mt, ...extra }] : [];
  const head: Block[] = [
    ...(v.label?.trim() ? [{ t: "chip", text: v.label.trim() } as Block] : []),
    ...T(v.date || "", 32, 700, "sub", 18),
  ];
  const church = T(v.church || "", 28, 700, "sub", 40);
  const rows = (pairs: [string, string][]): Block[] => {
    const r = pairs.filter(([, b]) => b.trim()).map(([a, b]) => [a, b.trim()] as [string, string]);
    return r.length ? [{ t: "divider", mt: 40 }, { t: "rows", rows: r, size: 36, mt: 36 }] : [];
  };
  switch (layout) {
    case "welcome":
      return { head: head.slice(0, 1), align: "left", body: [...T(v.title, 104, 900, "main", 0, { lh: 1.28 }), ...T(v.accent, 104, 900, "accent", 0, { lh: 1.28 }), ...(v.church?.trim() ? [{ t: "divider", mt: 44 } as Block] : []), ...T(v.church || "", 36, 700, "main", 44)] };
    case "setlist":
      return { head, align: "left", body: [...T(v.title, 66, 900, "main"), { t: "list", items: lines(v.songs).map((x) => x.replace(/^(\d+\s*[.)]|[-•·*])\s*/, "")), size: 42, mark: "num", mt: 30 }, ...T(v.leader, 30, 700, "accent", 36), ...church] };
    case "worship":
      return { head, align: "left", body: [...T(v.title, 78, 900, "main"), ...T(v.scripture, 38, 700, "accent", 20), ...rows([["설교", v.preacher || ""], ["시간", v.time || ""], ["장소", v.place || ""]]), ...church] };
    case "verse":
      return { head: head.slice(0, 1), align: "center", body: [{ t: "text", text: "“", size: 140, weight: 800, color: "accent", serif: true, lh: 0.75 }, ...T(v.verse, 56, 700, "main", 10, { serif: true, lh: 1.6 }), ...T(v.reference, 34, 700, "accent", 36), ...church] };
    case "news":
      return { head, align: "left", body: [...T(v.title, 62, 900, "main"), { t: "list", items: lines(v.items), size: 38, mark: "dot", mt: 28 }, ...church] };
    case "event":
      return { head: head.slice(0, 1), align: "left", body: [...T(v.title, 80, 900, "main"), ...T(v.desc, 36, 500, "sub", 18), ...rows([["일시", v.when || ""], ["장소", v.place || ""], ["대상", v.target || ""]]), ...church] };
    case "prayer":
      return { head, align: "left", body: [...T(v.title, 62, 900, "main"), { t: "list", items: lines(v.items), size: 38, mark: "num", mt: 28 }, ...church] };
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let cur = "";
    const pushWord = (w: string) => {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxW) { cur = next; return; }
      if (cur) out.push(cur);
      cur = "";
      if (ctx.measureText(w).width <= maxW) { cur = w; return; }
      for (const ch of w) { // 너무 긴 낱말은 글자 단위로
        if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch;
      }
    };
    para.split(/\s+/).filter(Boolean).forEach(pushWord);
    out.push(cur);
  }
  return out;
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

/** 블록을 차례로 그림(draw=false면 높이만 잼) */
function renderBlocks(ctx: CanvasRenderingContext2D, blocks: Block[], x: number, y: number, w: number, s: number, tone: Tone, align: "left" | "center", draw: boolean): number {
  let cy = y;
  const col = (c: "main" | "sub" | "accent") => (c === "main" ? tone.main : c === "sub" ? tone.sub : tone.accent);
  ctx.textBaseline = "middle";
  blocks.forEach((b, i) => {
    if (i > 0) cy += (b.mt ?? 0) * s;
    if (b.t === "chip") {
      ctx.font = `700 ${30 * s}px ${SANS}`;
      const tw = ctx.measureText(b.text).width, px = 24 * s, h = 56 * s, bw = tw + px * 2;
      const bx = align === "center" ? x + (w - bw) / 2 : x;
      if (draw) {
        ctx.fillStyle = tone.chipBg; rr(ctx, bx, cy, bw, h, h / 2); ctx.fill();
        ctx.fillStyle = tone.chipFg; ctx.textAlign = "left"; ctx.fillText(b.text, bx + px, cy + h / 2 + 1 * s);
      }
      cy += h;
    } else if (b.t === "text") {
      ctx.font = `${b.weight} ${b.size * s}px ${b.serif ? SERIF : SANS}`;
      const lh = b.size * s * (b.lh ?? 1.35);
      for (const ln of wrap(ctx, b.text, w)) {
        if (draw) {
          ctx.fillStyle = col(b.color); ctx.textAlign = align === "center" ? "center" : "left";
          ctx.fillText(ln, align === "center" ? x + w / 2 : x, cy + lh / 2);
        }
        cy += lh;
      }
    } else if (b.t === "list") {
      const fs = b.size * s, lh = fs * 1.4, pad = 16 * s, markW = (b.mark === "num" ? 76 : 44) * s;
      b.items.forEach((it, k) => {
        ctx.font = `500 ${fs}px ${SANS}`;
        const ls = wrap(ctx, it, w - markW);
        const top = cy + pad;
        if (draw) {
          ctx.textAlign = "left";
          if (b.mark === "num") { ctx.font = `900 ${fs * 0.86}px ${SANS}`; ctx.fillStyle = tone.accent; ctx.fillText(String(k + 1).padStart(2, "0"), x, top + lh / 2); }
          else { ctx.fillStyle = tone.accent; ctx.beginPath(); ctx.arc(x + 9 * s, top + lh / 2, 7 * s, 0, Math.PI * 2); ctx.fill(); }
          ctx.font = `500 ${fs}px ${SANS}`; ctx.fillStyle = tone.main;
          ls.forEach((ln, j) => ctx.fillText(ln, x + markW, top + lh * j + lh / 2));
        }
        cy = top + ls.length * lh + pad;
        if (draw && k < b.items.length - 1) { ctx.fillStyle = tone.line; ctx.fillRect(x, cy, w, Math.max(1, 2 * s)); }
      });
    } else if (b.t === "rows") {
      const fs = b.size * s, lh = fs * 1.4, keyW = 132 * s;
      b.rows.forEach(([k, v], idx) => {
        if (idx > 0) cy += 16 * s;
        ctx.font = `500 ${fs}px ${SANS}`;
        const ls = wrap(ctx, v, w - keyW);
        if (draw) {
          ctx.textAlign = "left";
          ctx.font = `700 ${fs}px ${SANS}`; ctx.fillStyle = tone.sub; ctx.fillText(k, x, cy + lh / 2);
          ctx.font = `500 ${fs}px ${SANS}`; ctx.fillStyle = tone.main;
          ls.forEach((ln, j) => ctx.fillText(ln, x + keyW, cy + lh * j + lh / 2));
        }
        cy += ls.length * lh;
      });
    } else if (b.t === "divider") {
      if (draw) { ctx.fillStyle = tone.line; ctx.fillRect(x, cy, align === "center" ? w : w, Math.max(1, 2 * s)); }
      cy += 2 * s;
    }
  });
  return cy - y;
}

/** fitDraw와 같은 계산만(그리지 않음): 글자 배율 s, 높이 h, 그릴 y */
function fitPlan(ctx: CanvasRenderingContext2D, blocks: Block[], zone: Zone, tone: Tone, align: "left" | "center", scale: number): { s: number; h: number; y: number } | null {
  if (!blocks.length) return null;
  let s = scale;
  let h = renderBlocks(ctx, blocks, zone.x, 0, zone.w, s, tone, align, false);
  for (let i = 0; i < 40 && h > zone.h && s > 0.35; i++) { s *= 0.96; h = renderBlocks(ctx, blocks, zone.x, 0, zone.w, s, tone, align, false); }
  return { s, h, y: zone.y + Math.max(0, (zone.h - h) / 2) };
}

// 글자 위치(2026-12-03): 탭마다 위아래 이동(dy, 피드 4:5 기준 px) · 좌우 정렬(auto = 탭 기본)
type Pos = { dy: number; align: "auto" | "left" | "center" };
const POS0: Pos = { dy: 0, align: "auto" };
async function paint(canvas: HTMLCanvasElement, st: { layout: LayoutKey; size: SizeKey; bg: number; values: Values; scale: number; pos?: Pos }) {
  const sz = SIZES[st.size];
  const bg = BGS.find((b) => b.id === st.bg) || BGS[0];
  const img = await loadImg(bg.src);
  canvas.width = sz.w; canvas.height = sz.h;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, sz.w, sz.h);
  drawBg(ctx, img, st.size);
  const { head, body, align } = buildBlocks(st.layout, st.values);
  const z = zonesOf(bg.color, st.size);
  const pos = st.pos || POS0;
  const al: "left" | "center" = pos.align === "auto" ? align : pos.align;
  // 글자 전체(머리 문구 + 본문)를 같이 옮김. 가운데 정렬이면 머리 문구도 본문 폭 기준 가운데
  const hz = { ...z.head, ...(pos.align === "center" ? { x: z.body.x, w: z.body.w } : {}) };
  const bz = z.body;
  const hAl: "left" | "center" = pos.align === "center" ? "center" : "left";
  const hp = fitPlan(ctx, head, hz, toneOf(hz), hAl, st.scale);
  const bp = fitPlan(ctx, body, bz, toneOf(bz), al, st.scale);
  // 찬양 콘티(2026-12-03): 날짜와 제목 사이가 너무 떠 보여서 그 간격을 절반으로(본문을 위로 당김)
  if (st.layout === "setlist" && hp && bp) {
    const gap = bp.y - (hp.y + hp.h);
    if (gap > 0) bp.y -= gap / 2;
  }
  // 머리 문구와 본문 사이 간격은 그대로 두고 통째로 옮김. 글자가 그림 밖으로 나가지 않게 이동 폭을 막음(위아래 40px 여백)
  const top = Math.min(hp ? hp.y : Infinity, bp ? bp.y : Infinity);
  const bottom = Math.max(hp ? hp.y + hp.h : -Infinity, bp ? bp.y + bp.h : -Infinity);
  const dy = isFinite(top) ? Math.max(40 - top, Math.min(sz.h - 40 - bottom, pos.dy)) : 0;
  if (hp) renderBlocks(ctx, head, hz.x, hp.y + dy, hz.w, hp.s, toneOf(hz), hAl, true);
  if (bp) renderBlocks(ctx, body, bz.x, bp.y + dy, bz.w, bp.s, toneOf(bz), al, true);
}

// ── 한꺼번에 넣기 ─────────────────────────────────────────
const norm = (s: string) => s.replace(/\s+/g, "");
function parseBulk(layout: LayoutKey, text: string): Values {
  const L = LAYOUTS[layout];
  const listF = L.fields.find((f) => f.multiline);
  const out: Values = {};
  const rest: string[] = [];
  for (const line of lines(text)) {
    const m = line.match(/^([^:：]{1,12})\s*[:：]\s*(.+)$/);
    const f = m ? L.fields.find((ff) => [ff.label, ...(ff.aliases || [])].some((a) => norm(a) === norm(m[1]))) : undefined;
    if (m && f) { out[f.key] = f.multiline && out[f.key] ? `${out[f.key]}\n${m[2].trim()}` : m[2].trim(); continue; }
    rest.push(line);
  }
  if (!rest.length) return out;
  if (layout === "welcome") {
    if (rest.length > 1 && !out.accent) out.accent = rest.pop() as string;
    if (rest.length) out.title = rest.join("\n");
    return out;
  }
  if (layout === "verse") {
    const refIdx = rest.findIndex((x) => /\d+\s*[:：장]\s*\d+/.test(x) && x.length <= 30);
    if (refIdx >= 0 && !out.reference) { out.reference = rest[refIdx]; rest.splice(refIdx, 1); }
    if (rest.length) out.verse = rest.join(" ");
    return out;
  }
  if (L.bulkOrder.length) {
    const free = L.bulkOrder.filter((k) => !out[k]);
    rest.forEach((x, i) => { if (free[i]) out[free[i]] = x; });
    return out;
  }
  if (listF) {
    const items = rest.map((x) => x.replace(/^(\d+\s*[.)]|[-•·*])\s*/, "")).filter(Boolean);
    out[listF.key] = [out[listF.key], ...items].filter(Boolean).join("\n");
  }
  return out;
}

// ── 화면 ────────────────────────────────────────────────
type Saved = { layout: LayoutKey; size: SizeKey; bg: number; scale: number; values: Partial<Record<LayoutKey, Values>>; pos?: Partial<Record<LayoutKey, Pos>> };
const storeKey = (uid: string) => `stayon_insta_v1_${uid}`;
type SaveItem = { id: string; name: string; layout: LayoutKey; size: SizeKey; bg: number; scale: number; values: Values; pos: Pos | null; thumb: string; at: number };
// 저장한 달별로 묶기(2026-12-04): 최근 달부터. 올해는 "12월", 다른 해는 "2025년 12월"
function groupByMonth(list: SaveItem[]): { key: string; label: string; items: SaveItem[] }[] {
  const nowY = new Date().getFullYear();
  const out: { key: string; label: string; items: SaveItem[] }[] = [];
  for (const it of list) {
    const d = it.at ? new Date(it.at) : new Date();
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    let g = out.find((x) => x.key === key);
    if (!g) { g = { key, label: d.getFullYear() === nowY ? `${d.getMonth() + 1}월` : `${d.getFullYear()}년 ${d.getMonth() + 1}월`, items: [] }; out.push(g); }
    g.items.push(it);
  }
  return out;
}
const todayLabel = () => { const d = new Date(); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

export function InstaStudio() {
  const navigate = useNavigate();
  const [uid, setUid] = useState("");
  const [churchName, setChurchName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [layout, setLayout] = useState<LayoutKey>("welcome"); // 처음엔 Welcome(2026-12-03)
  const [size, setSize] = useState<SizeKey>("feed");
  const [bg, setBg] = useState(1);
  const [scale, setScale] = useState(1);
  const [posAll, setPosAll] = useState<Partial<Record<LayoutKey, Pos>>>({});
  const [all, setAll] = useState<Partial<Record<LayoutKey, Values>>>({});
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [busy, setBusy] = useState(false);
  // 온라인 주보에 적용(2026-12-03): 만든 이미지를 고른 주보의 찬양 콘티(praiseConti)로 넣음 → 성도 화면 "이번 주 찬양" 맨 위
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyList, setApplyList] = useState<{ id: string; date: string; title: string; conti: string }[] | null>(null);
  const [applyingId, setApplyingId] = useState("");
  // 저장한 이미지(2026-12-04)
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saves, setSaves] = useState<SaveItem[] | null>(null);
  const [savesShown, setSavesShown] = useState(false); // [저장한 이미지] 버튼: 가운데 미리보기를 줄이고 옆에 목록(팝업 아님)
  const [currentSave, setCurrentSave] = useState<{ id: string; name: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => { ensureFontLink(); }, []);
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    if (!u) { navigate("/login"); return; }
    setUid(u.uid);
    let name = "";
    // 교회 이름: 운영자는 "대신 편집" 중이어도 내 계정 교회 이름(다른 교회 이름이 깔리지 않게). 공유받은 부서 계정만 그 교회 이름
    const nameUid = isOperatorEmail(u.email) ? u.uid : (actingUid() || u.uid);
    try { const sn = await getDoc(doc(db, "users", nameUid)); name = (sn.data()?.churchName as string) || ""; } catch { /* 이름 없이 */ }
    setChurchName(name);
    try {
      const raw = localStorage.getItem(storeKey(u.uid));
      if (raw) {
        const sv = JSON.parse(raw) as Saved;
        if (sv.layout && LAYOUTS[sv.layout]) setLayout(sv.layout);
        if (sv.size && SIZES[sv.size]) setSize(sv.size);
        if (sv.bg >= 1 && sv.bg <= 30) setBg(sv.bg);
        if (typeof sv.scale === "number") setScale(sv.scale);
        if (sv.values) setAll(sv.values);
        if (sv.pos) setPosAll(sv.pos);
      }
    } catch { /* 새로 */ }
    setLoaded(true);
  }), [navigate]);

  const values: Values = useMemo(() => {
    const base = { ...LAYOUTS[layout].sample, church: churchName || "스테이온교회" };
    return { ...base, ...(all[layout] || {}) };
  }, [all, layout, churchName]);

  useEffect(() => {
    if (!uid || !loaded) return;
    try { localStorage.setItem(storeKey(uid), JSON.stringify({ layout, size, bg, scale, values: all, pos: posAll } as Saved)); } catch { /* 저장 못 해도 화면은 그대로 */ }
  }, [uid, loaded, layout, size, bg, scale, all, posAll]);
  const pos: Pos = posAll[layout] || POS0;
  const setPos = (p: Partial<Pos>) => setPosAll((o) => ({ ...o, [layout]: { ...(o[layout] || POS0), ...p } }));

  // 미리보기: 바로 그리고, 글꼴이 다 받아지면 한 번 더
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    let alive = true;
    const st = { layout, size, bg, values, scale, pos };
    paint(cv, st).catch(() => {});
    loadFonts(Object.values(values).join("") + "0123456789“").then(() => { if (alive) paint(cv, st).catch(() => {}); });
    return () => { alive = false; };
  }, [layout, size, bg, values, scale, pos]);

  const setField = (k: string, v: string) => setAll((p) => ({ ...p, [layout]: { ...(p[layout] || {}), [k]: v } }));
  const resetLayout = () => { setAll((p) => { const n = { ...p }; delete n[layout]; return n; }); toast.success("예시 내용으로 되돌렸어요"); };

  const applyBulk = () => {
    const got = parseBulk(layout, bulkText);
    if (!Object.keys(got).length) { toast.error("넣을 내용을 찾지 못했어요"); return; }
    setAll((p) => ({ ...p, [layout]: { ...(p[layout] || {}), ...got } }));
    setBulkOpen(false); setBulkText("");
    toast.success(`${Object.keys(got).length}개 칸에 넣었어요`);
  };

  const download = async (keys: SizeKey[]) => {
    setBusy(true);
    try {
      await loadFonts(Object.values(values).join("") + "0123456789“");
      for (const k of keys) {
        const cv = document.createElement("canvas");
        await paint(cv, { layout, size: k, bg, values, scale, pos });
        const blob: Blob | null = await new Promise((r) => cv.toBlob(r, "image/png"));
        if (!blob) throw new Error("blob");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        const who = (values.church || "stayon").replace(/[\\/:*?"<>|\s]+/g, "");
        a.download = `${who}_${LAYOUTS[layout].label.replace(/\s+/g, "")}_${SIZES[k].w}x${SIZES[k].h}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        if (keys.length > 1) await new Promise((r) => setTimeout(r, 400));
      }
      toast.success(keys.length > 1 ? "세 가지 크기를 모두 내려받았어요" : "이미지를 내려받았어요");
    } catch {
      toast.error("내려받지 못했어요. 다시 시도해 주세요.");
    } finally { setBusy(false); }
  };

  const openApply = async () => {
    setApplyOpen(true); setApplyList(null);
    try {
      // 게시(발행)된 주보만, 최근 것부터. 공유받은 부서·운영자 대신 편집이면 그 교회 주보
      const snap = await getDocs(query(collection(db, "bulletins"), where("authorId", "==", actingUid() || uid),
        where("status", "==", "published"), orderBy("publishedAt", "desc"), limit(8)));
      setApplyList(snap.docs.map((d) => {
        const x = d.data();
        return { id: d.id, date: String(x.date || ""), title: String(x.title || x.subtitle || ""), conti: typeof x.praiseConti === "string" ? x.praiseConti : "" };
      }));
    } catch (e) {
      console.error("주보 목록 불러오기 실패:", e);
      setApplyList([]);
      toast.error("주보 목록을 불러오지 못했어요.");
    }
  };
  const applyTo = async (bid: string) => {
    setApplyingId(bid);
    try {
      await loadFonts(Object.values(values).join("") + "0123456789“");
      const cv = document.createElement("canvas");
      await paint(cv, { layout, size, bg, values, scale, pos });
      const blob: Blob | null = await new Promise((r) => cv.toBlob(r, "image/png"));
      if (!blob) throw new Error("blob");
      const fileRef = storageRef(storage, `praiseConti/${actingUid() || uid}/${Date.now()}-insta.png`);
      await uploadBytes(fileRef, blob, { contentType: "image/png" });
      const url = await getDownloadURL(fileRef);
      await updateDoc(doc(db, "bulletins", bid), { praiseConti: url });
      setApplyList((p) => (p ? p.map((b) => (b.id === bid ? { ...b, conti: url } : b)) : p));
      toast.success("적용되었습니다. 성도 화면 '이번 주 찬양'에 이 이미지가 보여요.", { duration: 6000 });
      setApplyOpen(false);
    } catch (e) {
      console.error("주보 적용 실패:", e);
      toast.error("적용하지 못했어요. 잠시 후 다시 해 주세요.");
    } finally { setApplyingId(""); }
  };

  const savesCol = () => collection(db, "users", uid, "instaSaves");
  const openSave = () => {
    setSaveName(currentSave?.name || `${values.date || todayLabel()} · ${LAYOUTS[layout].label}`);
    setSaveOpen(true);
  };
  const doSave = async (overwrite: boolean) => {
    const name = saveName.trim();
    if (!name || !uid) return;
    setSaving(true);
    try {
      // 목록에 보일 작은 그림(가로 216px JPEG)
      await loadFonts(Object.values(values).join("") + "0123456789“");
      const big = document.createElement("canvas");
      await paint(big, { layout, size, bg, values, scale, pos });
      const sm = document.createElement("canvas");
      sm.width = 216; sm.height = Math.round((216 * big.height) / big.width);
      sm.getContext("2d")!.drawImage(big, 0, 0, sm.width, sm.height);
      const data = {
        name, layout, size, bg, scale, values: all[layout] || {}, pos: posAll[layout] || null,
        thumb: sm.toDataURL("image/jpeg", 0.8), updatedAt: serverTimestamp(),
      };
      if (overwrite && currentSave) {
        await setDoc(doc(savesCol(), currentSave.id), data, { merge: true });
        setCurrentSave({ id: currentSave.id, name });
      } else {
        const r = await addDoc(savesCol(), { ...data, createdAt: serverTimestamp() });
        setCurrentSave({ id: r.id, name });
      }
      loadSaves();
      setSaveOpen(false);
      toast.success(`"${name}"(으)로 저장했어요. 왼쪽 [저장한 이미지]에서 다시 열 수 있어요.`);
    } catch (e) {
      console.error("인스타 이미지 저장 실패:", e);
      toast.error("저장하지 못했어요. 잠시 후 다시 해 주세요.");
    } finally { setSaving(false); }
  };
  // 왼쪽 "크기" 아래 목록(2026-12-04: 팝업 대신 항상 보이게)
  const loadSaves = async () => {
    try {
      const snap = await getDocs(query(savesCol(), orderBy("updatedAt", "desc"), limit(100)));
      setSaves(snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id, name: String(x.name || ""), layout: (LAYOUTS[x.layout as LayoutKey] ? x.layout : "praise") as LayoutKey,
          size: (SIZES[x.size as SizeKey] ? x.size : "feed") as SizeKey, bg: Number(x.bg) || 1, scale: Number(x.scale) || 1,
          values: (x.values || {}) as Values, pos: (x.pos || null) as Pos | null, thumb: String(x.thumb || ""),
          at: x.updatedAt?.toMillis?.() || 0,
        };
      }));
    } catch (e) {
      console.error("저장한 이미지 불러오기 실패:", e);
      setSaves([]);
      toast.error("저장한 이미지를 불러오지 못했어요.");
    }
  };
  useEffect(() => { if (uid) loadSaves(); }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadSave = (it: SaveItem) => {
    setLayout(it.layout); setSize(it.size); setBg(it.bg); setScale(it.scale);
    setAll((p) => ({ ...p, [it.layout]: it.values }));
    setPosAll((p) => { const n = { ...p }; if (it.pos) n[it.layout] = it.pos; else delete n[it.layout]; return n; });
    setCurrentSave({ id: it.id, name: it.name });
    toast.success(`"${it.name}"을(를) 열었어요`);
  };
  const removeSave = async (it: SaveItem) => {
    if (!confirm(`"${it.name}"을(를) 지울까요? 지우면 되돌릴 수 없어요.`)) return;
    try {
      await deleteDoc(doc(savesCol(), it.id));
      setSaves((p) => (p ? p.filter((x) => x.id !== it.id) : p));
      if (currentSave?.id === it.id) setCurrentSave(null);
      toast.success("지웠어요");
    } catch { toast.error("지우지 못했어요."); }
  };

  const L = LAYOUTS[layout];
  const sz = SIZES[size];

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      <header className="sticky top-0 z-30 flex h-[64px] items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
        <button type="button" onClick={() => navigate("/admin")} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-bold text-slate-600 hover:bg-slate-100">
          <ArrowLeft className="h-4 w-4" /> 대시보드
        </button>
        <div className="min-w-0">
          <p className="truncate text-[16px] font-black">인스타 이미지 만들기</p>
          <p className="truncate text-[11.5px] font-semibold text-slate-400">글자만 넣으면 바로 이미지가 나와요 · 디자인 프로그램을 열 일이 없어요</p>
        </div>
      </header>

      {/* 2026-12-03 오픈: 준비중 잠금 해제(locked={false}). 다시 잠그려면 locked로 */}
      <ComingSoonGate locked={false} desc="찬양 콘티 · 예배 안내 이미지를 글자만 넣어 바로 만드는 기능을 준비하고 있어요.">
      <div className="mx-auto grid max-w-[1400px] gap-5 px-3 py-5 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)_380px]">
        {/* 왼쪽: 용도 · 크기 */}
        <aside className="space-y-4 lg:sticky lg:top-[84px] lg:self-start">
          <div>
            <p className="mx-1.5 mb-2 text-[11px] font-extrabold tracking-[0.08em] text-slate-400">무엇을 만들까요</p>
            <div className="grid grid-cols-2 gap-1 rounded-[18px] border border-slate-200 bg-[#EEF1F5] p-1.5 lg:grid-cols-1">
              {LAYOUT_ORDER.map((k) => (
                <button key={k} type="button" onClick={() => setLayout(k)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${layout === k ? "bg-white shadow-sm" : "hover:bg-white/70"}`}>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${layout === k ? "bg-blue-600 text-white" : "bg-white text-slate-500"}`}>{LAYOUTS[k].icon}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-bold text-slate-800">{LAYOUTS[k].label}</span>
                    <span className="block truncate text-[11px] font-semibold text-slate-400">{LAYOUTS[k].sub}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mx-1.5 mb-2 text-[11px] font-extrabold tracking-[0.08em] text-slate-400">크기</p>
            <div className="grid grid-cols-3 gap-1 rounded-[18px] border border-slate-200 bg-[#EEF1F5] p-1.5 lg:grid-cols-1">
              {(Object.keys(SIZES) as SizeKey[]).map((k) => (
                <button key={k} type="button" onClick={() => setSize(k)}
                  className={`rounded-xl px-3 py-2 text-left transition-colors ${size === k ? "bg-white shadow-sm" : "hover:bg-white/70"}`}>
                  <span className={`block text-[13px] font-bold ${size === k ? "text-blue-600" : "text-slate-700"}`}>{SIZES[k].label}</span>
                  <span className="block truncate text-[10.5px] font-semibold text-slate-400">{SIZES[k].sub} · {SIZES[k].w}×{SIZES[k].h}</span>
                </button>
              ))}
            </div>
          </div>
          {/* 저장한 이미지(2026-12-04): 누르면 가운데에 목록이 열림 */}
          <button type="button" onClick={() => setSavesShown((v) => !v)} disabled={!uid}
            className={`flex w-full items-center gap-2.5 rounded-[18px] border px-3 py-3 text-left transition-colors ${savesShown ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-[#EEF1F5] hover:bg-white"}`}>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${savesShown ? "bg-blue-600 text-white" : "bg-white text-slate-500"}`}><FolderOpen className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className={`block text-[13.5px] font-bold ${savesShown ? "text-blue-700" : "text-slate-800"}`}>저장한 이미지{saves && saves.length > 0 ? ` · ${saves.length}` : ""}</span>
              <span className="block truncate text-[11px] font-semibold text-slate-400">{savesShown ? "누르면 목록을 닫아요" : "저장해 둔 이미지 다시 열기"}</span>
            </span>
          </button>
        </aside>

        {/* 가운데: 미리보기 · 내려받기 */}
        <main className="flex flex-col items-center gap-4">
          <div className="w-full rounded-[22px] border border-slate-200 bg-white p-4 sm:p-6">
            {/* 목록 열고 닫기(2026-12-04): 레이아웃은 늘 가로 줄로 두고, 미리보기 너비 · 목록 너비/투명도/위치를 같은 곡선으로 함께 움직여 부드럽게 */}
            <div className="flex flex-col items-center md:flex-row-reverse md:items-start">
            {/* 미리보기는 남은 자리 가운데, 목록은 카드 왼쪽 끝에 붙음 */}
            <div className="flex w-full min-w-0 flex-1 justify-center">
            <div className="w-full transition-[max-width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ maxWidth: savesShown ? (size === "story" ? 300 : size === "square" ? 420 : 390) : (size === "story" ? 360 : size === "square" ? 520 : 460) }}>
              <canvas ref={canvasRef} width={sz.w} height={sz.h} className="block h-auto w-full rounded-xl shadow-[0_8px_30px_rgba(15,23,42,.12)]" />
            </div>
            </div>
            <div aria-hidden={!savesShown}
              className={`w-full shrink-0 overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${savesShown ? "max-h-[640px] opacity-100 md:w-[280px] md:max-h-none" : "pointer-events-none max-h-0 opacity-0 md:w-0 md:max-h-none"}`}>
              <div className={`pt-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:w-[280px] md:pr-5 md:pt-0 ${savesShown ? "translate-x-0" : "md:-translate-x-6"}`}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13.5px] font-black text-slate-800">저장한 이미지{saves && saves.length > 0 ? <span className="ml-1 text-slate-400">{saves.length}</span> : null}</p>
                  <button type="button" onClick={() => setSavesShown(false)} aria-label="목록 닫기" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
                </div>
                <div className="max-h-[480px] space-y-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
                  {saves === null ? (
                    <p className="py-6 text-center text-[12px] font-semibold text-slate-400">불러오는 중…</p>
                  ) : saves.length === 0 ? (
                    <p className="px-2 py-6 text-center text-[12px] font-semibold leading-relaxed text-slate-400">아직 저장한 이미지가 없어요.<br />[저장하기]를 누르면 여기에 쌓여요.</p>
                  ) : groupByMonth(saves).map((g) => (
                    <div key={g.key}>
                      <p className="sticky top-0 z-[1] mb-1 rounded-lg bg-slate-50 px-1.5 pb-1 pt-1.5 text-[11px] font-extrabold tracking-[0.04em] text-slate-500">{g.label} <span className="font-bold text-slate-400">· {g.items.length}</span></p>
                      {g.items.map((it) => (
                    <div key={it.id} className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors ${currentSave?.id === it.id ? "bg-white shadow-sm ring-1 ring-blue-200" : "hover:bg-white"}`}>
                      <button type="button" onClick={() => loadSave(it)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                        {it.thumb ? <img src={it.thumb} alt="" className="h-12 w-10 shrink-0 rounded-md object-cover" /> : <span className="h-12 w-10 shrink-0 rounded-md bg-white" />}
                        <span className="min-w-0">
                          <span className={`block truncate text-[12.5px] font-bold ${currentSave?.id === it.id ? "text-blue-600" : "text-slate-800"}`}>{it.name}</span>
                          <span className="block truncate text-[10.5px] font-semibold text-slate-400">{LAYOUTS[it.layout].label} · {SIZES[it.size].label}{it.at ? ` · ${new Date(it.at).getMonth() + 1}/${new Date(it.at).getDate()}` : ""}</span>
                        </span>
                      </button>
                      <button type="button" onClick={() => removeSave(it)} title="지우기" className="shrink-0 rounded-md p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
            <p className="mt-3 text-center text-[12px] font-semibold text-slate-400">{sz.label} · {sz.w}×{sz.h} PNG로 내려받아요</p>
            {currentSave && <p className="mt-1 text-center text-[12px] font-bold text-blue-600">지금 연 저장본: {currentSave.name}</p>}
          </div>
          <div className="flex w-full flex-wrap justify-center gap-2">
            <button type="button" disabled={busy || saving || !uid} onClick={openSave}
              className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-[14px] font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60">
              <Save className="h-4 w-4" /> 저장하기
            </button>
            <button type="button" disabled={busy} onClick={() => download([size])}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-[14px] font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60">
              <Download className="h-4 w-4" /> {sz.label} 내려받기
            </button>
            <button type="button" disabled={busy} onClick={() => download(["feed", "square", "story"])}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-[14px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
              <Download className="h-4 w-4" /> 세 가지 크기 모두 받기
            </button>
            <button type="button" disabled={busy || !!applyingId} onClick={openApply}
              className="flex items-center gap-2 rounded-xl bg-[#2F5C52] px-5 py-3 text-[14px] font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-60">
              <Send className="h-4 w-4" /> 온라인 주보에 적용하기
            </button>
          </div>
        </main>

        {/* 오른쪽: 글자 · 배경 */}
        <section className="space-y-4">
          <div className="rounded-[22px] border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[14.5px] font-black">글자 넣기 · {L.label}</p>
              <button type="button" onClick={resetLayout} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                <RotateCcw className="h-3.5 w-3.5" /> 예시로
              </button>
            </div>
            <button type="button" onClick={() => { setBulkText(""); setBulkOpen(true); }}
              className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-[13.5px] font-bold text-blue-700 hover:bg-blue-100">
              <ClipboardPaste className="h-4 w-4" /> 텍스트 한꺼번에 넣기
            </button>
            <div className="space-y-3">
              {L.fields.map((f) => (
                <label key={f.key} className="block">
                  <span className="mb-1 block text-[12px] font-bold text-slate-500">{f.label}{f.multiline && <span className="ml-1 font-semibold text-slate-400">· 한 줄에 하나씩</span>}</span>
                  {f.multiline ? (
                    <textarea value={values[f.key] || ""} onChange={(e) => setField(f.key, e.target.value)} rows={f.key === "verse" ? 4 : 6} placeholder={f.placeholder}
                      className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-[14px] leading-relaxed outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                  ) : (
                    <input value={values[f.key] || ""} onChange={(e) => setField(f.key, e.target.value)} placeholder={f.placeholder}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[14px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                  )}
                </label>
              ))}
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[12px] font-bold text-slate-500">글자 크기 <span className="text-slate-400">{Math.round(scale * 100)}%</span></span>
                <input type="range" min={0.7} max={1.3} step={0.05} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-blue-600" />
                <span className="block text-[11px] font-semibold text-slate-400">글이 길면 자리에 맞게 저절로 줄어들어요</span>
              </label>
              {/* 글자 위치(2026-12-03): 탭마다 따로 저장 */}
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[12px] font-bold text-slate-500">글자 위치 <span className="text-slate-400">{pos.dy === 0 ? "처음 자리" : pos.dy < 0 ? `위로 ${-pos.dy}` : `아래로 ${pos.dy}`}</span></span>
                  {(pos.dy !== 0 || pos.align !== "auto") && (
                    <button type="button" onClick={() => setPos(POS0)} className="flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-400 hover:bg-white hover:text-slate-600">
                      <RotateCcw className="h-3 w-3" /> 처음 위치로
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                  <span>위</span>
                  <input type="range" min={-360} max={360} step={10} value={pos.dy} onChange={(e) => setPos({ dy: Number(e.target.value) })} className="flex-1 accent-blue-600" />
                  <span>아래</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {([["auto", "기본"], ["left", "왼쪽 정렬"], ["center", "가운데 정렬"]] as const).map(([k, t]) => (
                    <button key={k} type="button" onClick={() => setPos({ align: k })}
                      className={`rounded-lg py-1.5 text-[12px] font-bold ${pos.align === k ? "bg-blue-600 text-white" : "bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100"}`}>{t}</button>
                  ))}
                </div>
                <span className="mt-1.5 block text-[11px] font-semibold text-slate-400">머리 문구부터 교회 이름까지 글자 전체가 같이 움직여요. 탭마다 따로 기억해요.</span>
              </div>
            </div>
          </div>

          <div className="rounded-[22px] border border-slate-200 bg-white p-4">
            <p className="mb-3 text-[14.5px] font-black">배경 고르기 <span className="text-[12px] font-semibold text-slate-400">30가지</span></p>
            <div className="grid grid-cols-5 gap-1.5">
              {BGS.map((b) => (
                <button key={b.id} type="button" onClick={() => setBg(b.id)} title={`배경 ${b.id}`}
                  className={`overflow-hidden rounded-lg transition ${bg === b.id ? "ring-2 ring-blue-600 ring-offset-2" : "opacity-90 hover:opacity-100"}`}>
                  <img src={b.src} alt="" loading="lazy" className="block aspect-[4/5] w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      </ComingSoonGate>

      {applyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => { if (!applyingId) setApplyOpen(false); }}>
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setApplyOpen(false)} disabled={!!applyingId} aria-label="닫기" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            <h3 className="text-lg font-black text-slate-900">어느 주보에 반영할까요?</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
              지금 만든 이미지({sz.label})가 그 주보의 <b className="text-slate-700">찬양 콘티</b>로 들어가요. 성도 화면에서 "찬양 영상 미리보기"를 누르면 나오는 <b className="text-slate-700">이번 주 찬양</b> 화면 맨 위에 보여요.
            </p>
            <div className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
              {applyList === null ? (
                <p className="py-8 text-center text-[13px] font-semibold text-slate-400">게시된 주보를 불러오는 중…</p>
              ) : applyList.length === 0 ? (
                <p className="rounded-xl bg-slate-50 py-8 text-center text-[13px] font-semibold text-slate-400">게시된 주보가 없어요. 주보를 먼저 발행해 주세요.</p>
              ) : applyList.map((b, i) => (
                <button key={b.id} type="button" disabled={!!applyingId} onClick={() => applyTo(b.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-left hover:border-[#2F5C52] hover:bg-emerald-50/40 disabled:opacity-60">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-black text-slate-800">{b.date || "날짜 없음"}</span>
                      {i === 0 && <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-600">지금 성도 화면</span>}
                      {b.conti && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-600">콘티 있음 · 바뀌어요</span>}
                    </div>
                    {b.title && <p className="mt-0.5 truncate text-[12px] font-semibold text-slate-500">{b.title}</p>}
                  </div>
                  <span className="shrink-0 text-[12px] font-bold text-[#2F5C52]">{applyingId === b.id ? "적용 중…" : "적용"}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-slate-400">※ 그 주보를 주보 편집 화면에 열어 두셨다면, 새로고침한 뒤에 저장해 주세요. 새로고침 없이 저장하면 예전 콘티로 돌아갈 수 있어요.</p>
          </div>
        </div>
      )}

      {saveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => { if (!saving) setSaveOpen(false); }}>
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setSaveOpen(false)} disabled={saving} aria-label="닫기" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            <h3 className="text-lg font-black text-slate-900">이름을 붙여 저장해요</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">글자 · 배경 · 크기 · 글자 위치가 그대로 저장돼요. 왼쪽 <b className="text-slate-700">[저장한 이미지]</b>에서 다시 열어 고칠 수 있어요.</p>
            <input autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !saving) doSave(!!currentSave); }}
              placeholder="예: 12월 6일 주일 · 찬양 콘티" maxLength={60}
              className="mt-4 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[14px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {currentSave && (
                <button type="button" disabled={saving || !saveName.trim()} onClick={() => doSave(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-[13.5px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">새로 저장</button>
              )}
              <button type="button" disabled={saving || !saveName.trim()} onClick={() => doSave(!!currentSave)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-[13.5px] font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? "저장 중…" : currentSave ? "이 저장본에 덮어쓰기" : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => setBulkOpen(false)}>
          <div className="w-full max-w-[520px] rounded-[22px] bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[16px] font-black">텍스트 한꺼번에 넣기 · {L.label}</p>
              <button type="button" onClick={() => setBulkOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-3 whitespace-pre-line rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-500">{L.bulkHint}</p>
            <textarea autoFocus value={bulkText} onChange={(e) => setBulkText(e.target.value)} rows={9} placeholder="여기에 붙여 넣으세요"
              className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-[14px] leading-relaxed outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setBulkOpen(false)} className="rounded-xl px-4 py-2.5 text-[13.5px] font-bold text-slate-500 hover:bg-slate-100">취소</button>
              <button type="button" onClick={applyBulk} disabled={!bulkText.trim()} className="rounded-xl bg-blue-600 px-5 py-2.5 text-[13.5px] font-bold text-white hover:bg-blue-700 disabled:opacity-50">넣기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
