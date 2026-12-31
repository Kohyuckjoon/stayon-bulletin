// 콘티온 웹(2026-12-16) — 개발 확인용 가짜 데이터(localhost에서 주소 끝에 ?wrdemo 를 붙였을 때만).
// 실제 Firebase에 아무것도 쓰지 않음. 배포본에선 import.meta.env.DEV 가 false라 쓰이지 않음
import type { ReactNode } from "react";
import type { User } from "firebase/auth";
import { SpaceCtxRaw, type SpaceCtx } from "./Space";
import type { Setlist, Sheet, Song } from "./data";

const svgSheet = (title: string, rows: string[][]) => {
  const lines = rows.map((r, i) => {
    const y = 180 + i * 150;
    const chords = r.map((c, j) => `<text x="${60 + j * 200}" y="${y}" font-size="28" font-weight="700" fill="#333">${c}</text>`).join("");
    const staff = [0, 1, 2, 3, 4].map((k) => `<line x1="60" x2="940" y1="${y + 20 + k * 9}" y2="${y + 20 + k * 9}" stroke="#bbb"/>`).join("");
    return chords + staff + `<text x="60" y="${y + 95}" font-size="18" fill="#888">주 하나님 지으신 모든 세계 하늘의 별 울려 퍼지는 뇌성</text>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1400" viewBox="0 0 1000 1400"><rect width="1000" height="1400" fill="#fff"/><text x="500" y="90" font-size="40" font-weight="800" text-anchor="middle">${title}</text>${lines}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};
const rows = [["A", "E", "F#m", "D"], ["D", "A", "E", "A"], ["F#m", "D", "A", "E"], ["A", "D", "E", "A"]];
const chordsOf = (r: string[][]) => r.flatMap((row, i) => row.map((c, j) => ({ name: c, x0: 60 + j * 200, x1: 60 + j * 200 + c.length * 18, y: 180 + i * 150 - 26, h: 30 })));

const sheets: Sheet[] = [
  { id: "s1", title: "주 하나님 지으신 모든 세계", by: "demo", origKey: "A", key: "A", pages: [{ url: svgSheet("주 하나님 지으신 모든 세계", rows), width: 1000, height: 1400, chords: chordsOf(rows), analyzed: true }] },
  { id: "s2", title: "내 주를 가까이 하게 함은", by: "demo", origKey: "D", key: "D", pages: [{ url: svgSheet("내 주를 가까이 하게 함은", rows), width: 1000, height: 1400, chords: chordsOf(rows), analyzed: true }] },
];
const song = (title: string, key: string, sheetId?: string): Song => ({ title, origKey: sheetId ? (sheetId === "s1" ? "A" : "D") : "", key, note: "", isNew: false, hasSheet: !!sheetId, sheetId, form: ["전주", "1절", "2절", "후렴", "후렴", "브릿지", "후렴"] });
const sun = (() => { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((7 - n.getDay()) % 7), 11, 0); return d; })();
const thisWeek: Setlist = { id: "20261220-1100", title: "주일 2부", when: sun, songs: [song("주 하나님 지으신 모든 세계", "A", "s1"), song("내 주를 가까이 하게 함은", "D", "s2"), song("만복의 근원 하나님", "D")], who: {}, playlist: "" };

export function DemoSpace({ children, empty }: { children: ReactNode; empty?: boolean }) {
  const user = { uid: "me", displayName: "김OO", email: "demo@example.com" } as unknown as User;
  const v: SpaceCtx = {
    user, me: {}, myName: "김OO", ready: true,
    teamId: "t1", team: { id: "t1", name: "청년부 찬양팀", church: "스테이온교회", leaderUid: "me", inviteCode: "K7Q2M9", schedule: undefined }, personal: false,
    members: [
      { uid: "me", name: "김OO", part: "인도", leader: true }, { uid: "b", name: "이OO", part: "싱어", leader: false },
      { uid: "c", name: "박OO", part: "싱어", leader: false }, { uid: "d", name: "최OO", part: "건반", leader: false }, { uid: "e", name: "정OO", part: "드럼", leader: false },
    ],
    leader: true, canPost: true, role: "인도자", canEditSetlist: true, canDeleteSetlist: true, canDraw: true, space: ["worship_teams", "t1"],
    thisWeek: empty ? null : thisWeek, setlists: empty ? [] : [thisWeek], sheets,
    board: [{ id: "p1", title: "이번 주 연습은 토요일 저녁 7시예요", body: "본당에서 모여요", pinned: true, authorUid: "me", authorName: "김OO", createdAt: new Date() }],
    schedule: { services: [{ id: "a", name: "주일 2부", repeat: "weekly", weekday: 0, nth: 1, hour: 11, minute: 0, start: "2026-01-04" }], extras: [], offs: [] },
    setTeamId: () => {},
  };
  return <SpaceCtxRaw.Provider value={v}>{children}</SpaceCtxRaw.Provider>;
}
