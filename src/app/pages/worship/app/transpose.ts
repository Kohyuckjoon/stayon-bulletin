// 콘티온 웹(2026-12-16) — 코드(키) 바꾸기. 앱 lib/core/transpose.dart 를 그대로 옮김
const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
export const KEY_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

export const noteIndex = (n: string) => { const i = SHARPS.indexOf(n); return i >= 0 ? i : FLATS.indexOf(n); };
const wrap = (v: number) => ((v % 12) + 12) % 12;
export const keyAfter = (orig: string, semi: number) => KEY_NAMES[wrap(noteIndex(orig) + semi)];
// 두 키 사이 반음 차이(-5 ~ +6)
export const semitoneBetween = (from: string, to: string) => {
  if (noteIndex(from) < 0 || noteIndex(to) < 0) return 0;
  let d = wrap(noteIndex(to) - noteIndex(from));
  if (d > 6) d -= 12;
  return d;
};
export const useFlats = (key: string) => ["Db", "Eb", "F", "Ab", "Bb"].includes(key);
const CHORD_RE = /^([A-G])(#|b)?(.*)$/;
export function transposeChord(chord: string, semi: number, flats: boolean) {
  return chord.split("/").map((part) => {
    const m = CHORD_RE.exec(part);
    if (!m) return part;
    const idx = noteIndex(m[1] + (m[2] || ""));
    if (idx < 0) return part;
    return (flats ? FLATS : SHARPS)[wrap(idx + semi)] + (m[3] || "");
  }).join("/");
}
export const keyDiffText = (orig: string, semi: number) =>
  semi === 0 ? "원래 키 그대로예요" : `원래 키 ${orig}에서 반음 ${Math.abs(semi)}개 ${semi > 0 ? "높게" : "낮게"}`;
export function guessKey(chords: string[]) {
  const roots: number[] = [];
  for (const c of chords) { const m = CHORD_RE.exec(c.split("/")[0]); if (!m) continue; const i = noteIndex(m[1] + (m[2] || "")); if (i >= 0) roots.push(i); }
  if (!roots.length) return "C";
  const major = [0, 2, 4, 5, 7, 9, 11];
  let best = 0, bestScore = -1;
  for (let k = 0; k < 12; k++) {
    const score = roots.filter((r) => major.includes(wrap(r - k))).length;
    if (score > bestScore || (score === bestScore && k === roots[0])) { best = k; bestScore = score; }
  }
  return KEY_NAMES[best];
}
// 키 이름 → 표준 표기(C# → Db 등, 목록에 맞춤)
export const normKey = (k: string) => { const i = noteIndex(k); return i >= 0 ? KEY_NAMES[i] : ""; };
