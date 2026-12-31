// (2026-12-23) 콘티온 친구 — 코드 찾는 동안 음표를 그리는 캐릭터. 앱 lib/widgets/conti_buddy.dart(drawing: true)를 그대로 옮김
//  그림 한 장(/kontion-buddy.webp = 앱 assets/images/buddy.png)을 조각내서 그림. 1초에 30번만 그림
//  '동작 줄이기'가 켜져 있거나 그림을 못 읽으면 원래 도는 원(fallback)
import { useEffect, useRef, useState, type ReactNode } from "react";

/** 그림 속 위치 [그림 x, y, 너비, 높이, 놓을 자리 x, y, 너비, 높이] (놓을 자리는 770 x 910 기준) */
const PARTS: Record<string, number[]> = {
  donut: [464, 0, 420, 426, 31, 15, 700, 710],
  pen: [0, 551, 149, 214, 67, 368, 249, 356],
  front: [151, 551, 439, 195, 20, 568, 732, 325],
  hand: [592, 551, 110, 90, 499, 555, 183, 150],
  note: [704, 551, 59, 76, 293, 669, 99, 127],
  nstem: [765, 551, 55, 59, 312, 659, 91, 99],
  eye1: [822, 551, 55, 56, 218, 174, 91, 93],
  eye2: [0, 767, 55, 56, 452, 174, 91, 93],
  nhead: [57, 767, 59, 44, 282, 734, 98, 73],
  mouth: [118, 767, 61, 31, 329, 232, 102, 51],
};
const PEN = [[0, 0, 0], [.5, -2, 46], [.7, 22, 30], [.9, 50, 42], [1.1, 28, 66], [1.3, 4, 54], [1.5, 34, 44], [1.7, 56, 46], [1.9, 58, 38], [2.7, 80, -41], [3.4, 0, 0], [9, 0, 0]];
const EYE = [[0, 0, 0], [.4, -5, 8], [1.8, -3, 9], [2.7, 1, 6], [3.5, 0, 0], [5.2, 0, 0], [5.5, 8, -1], [6.3, 8, -1], [6.6, 0, 0], [8, 0, 0], [8.3, 3, -6], [8.8, 2, -6], [9, 0, 0]];
const cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number) => { const x = cl(v); return x * x * (3 - 2 * x); };
const at = (k: number[][], t: number) => {
  let i = 1;
  while (i < k.length - 1 && k[i][0] < t) i++;
  const a = k[i - 1], b = k[i];
  const p = ease((t - a[0]) / (b[0] - a[0]));
  return [a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
};
const blink = (t: number, s: number) => { const d = Math.abs(t - s) / .1; return d < 1 ? .13 + .87 * d : 1; };

let IMG: HTMLImageElement | null = null; // 한 번만 읽고 같이 씀
let LOADING: Promise<HTMLImageElement> | null = null;
const loadImg = () => (LOADING ??= new Promise<HTMLImageElement>((ok, no) => {
  const im = new Image();
  im.onload = () => { IMG = im; ok(im); };
  im.onerror = () => { LOADING = null; no(new Error("그림 못 읽음")); };
  im.src = "/kontion-buddy.webp";
}));

function paint(c: CanvasRenderingContext2D, img: HTMLImageElement, t: number, w: number) {
  const part = (n: string, x = 0, y = 0) => { const r = PARTS[n]; c.drawImage(img, r[0], r[1], r[2], r[3], r[4] + x, r[5] + y, r[6], r[7]); };
  const clip = (x: number, y: number, cw: number, ch: number, n: string) => { c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); part(n); c.restore(); };
  c.save();
  c.scale(w / 770, w / 770);
  // 그리는 중: 0~3.4초 음표 그리기 → 3.4~4.4초 다 쓴 음표가 떠오름 → 다시 (앱 drawing: true)
  const dl = t % 4.4;
  const l = dl < 3.4 ? dl : 8 + (dl - 3.4);
  const br = Math.sin(t * 2 * Math.PI / 3.6); // 숨쉬기
  const sw = Math.sin(t * 2 * Math.PI / 5.4); // 좌우로 살짝
  // 몸통 + 얼굴
  c.save();
  c.translate(381, 730); c.rotate(sw * .014); c.scale(1 - br * .004, 1 + br * .008); c.translate(-381, -730);
  part("donut");
  const g = at(EYE, l);
  const bl = Math.min(blink(l, 2.95), blink(l, 5.35), blink(l, 7.2), blink(l, 7.5));
  for (const n of ["eye1", "eye2"]) {
    const r = PARTS[n]; const y = r[5] + r[7] / 2 + g[1];
    c.save(); c.translate(0, y); c.scale(1, bl); c.translate(0, -y); part(n, g[0], g[1]); c.restore();
  }
  part("mouth", g[0] * .4, g[1] * .4);
  c.restore();
  // 팔 + 악보 + 음표
  part("front");
  if (l < 8) {
    const a = cl((l - .5) / 1.2), s = cl((l - 1.9) / .8);
    const hd = PARTS.nhead, st = PARTS.nstem;
    if (a > 0) clip(hd[4], hd[5], hd[6] * a, hd[7], "nhead");
    if (s > 0) clip(st[4], st[5] + st[7] * (1 - s), st[6], st[7] * s, "nstem");
  } else {
    const q = l - 8; // 다 쓴 음표가 떠오르며 사라짐
    c.globalAlpha = 1 - ease((q - .35) / .6);
    part("note", Math.sin(q * 5) * 14, -170 * ease(q));
    c.globalAlpha = 1;
  }
  // 펜 든 손
  const p = at(PEN, l);
  part("pen", p[0], p[1] + (l < 3.4 ? 0 : br * 1.5));
  part("hand");
  c.restore();
}

export function ContiBuddy({ width = 96, fallback }: { width?: number; fallback?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(IMG);
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => { if (!img && !still) loadImg().then(setImg, () => {}); }, [img, still]);
  useEffect(() => {
    const cv = ref.current; if (!cv || !img) return;
    const dpr = window.devicePixelRatio || 1; const h = width * 910 / 770;
    cv.width = Math.round(width * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext("2d"); if (!c) return;
    c.imageSmoothingQuality = "medium";
    const t0 = performance.now(); let last = -1; let raf = 0;
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      if (t - last >= 0.03) { // 1초에 30번만
        last = t;
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, width, h);
        paint(c, img, t, width);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [img, width]);
  if (still || !img) return <>{fallback}</>;
  return <canvas ref={ref} aria-hidden style={{ width, height: width * 910 / 770 }} />;
}
