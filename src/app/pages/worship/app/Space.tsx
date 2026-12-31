// 콘티온 웹(2026-12-16) — 지금 쓰는 곳(팀 / 개인용)과 그 안의 콘티 · 악보 · 공지를 실시간으로 들고 있는 틀
// 앱 lib/core/cloud.dart 의 load() · 실시간 연결과 같은 규칙
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import {
  pickStartTeam, watchTeam, watchMembers, watchThisWeek, watchSetlists, watchSheets, watchBoard, isLeader, roleLabel, spacePath, nameOf, sheetForSong,
  type Me, type Team, type Member, type Setlist, type Sheet, type BoardPost, type Schedule,
} from "./data";
import { toSchedule } from "./schedule";
import { usePreloadSheets } from "./SheetView";

export interface SpaceCtx {
  user: User; me: Me | null; myName: string;
  ready: boolean; // 팀 정보까지 읽었는지
  teamId: string | null; team: Team | null; members: Member[]; personal: boolean;
  leader: boolean; canPost: boolean; role: string;
  canEditSetlist: boolean; canDeleteSetlist: boolean; canDraw: boolean; // (2026-12-26) 앱과 같은 팀원 권한
  space: [string, string];
  thisWeek: Setlist | null; setlists: Setlist[]; sheets: Sheet[]; board: BoardPost[]; schedule: Schedule;
  setTeamId: (id: string | null) => void;
}
const Ctx = createContext<SpaceCtx | null>(null);
export const SpaceCtxRaw = Ctx; // 개발 확인용 가짜 데이터(demo.tsx)가 씀
export const useSpace = () => useContext(Ctx) as SpaceCtx;

export function SpaceProvider({ user, me, children }: { user: User; me: Me | null; children: ReactNode }) {
  const start = useMemo(() => pickStartTeam(me || {}), [me]);
  const [teamId, setTeamId] = useState<string | null>(start.personal ? null : start.teamId);
  useEffect(() => { setTeamId(start.personal ? null : start.teamId); }, [start.teamId, start.personal]);

  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [teamReady, setTeamReady] = useState(false);
  useEffect(() => {
    setTeam(null); setMembers([]); setTeamReady(!teamId);
    if (!teamId) return;
    let gotTeam = false, gotMembers = false;
    const done = () => { if (gotTeam && gotMembers) setTeamReady(true); };
    // 팀이 지워졌거나 권한이 없으면(내보내짐) 개인용으로
    const lost = () => { setTeamId(null); setTeamReady(true); };
    const u1 = watchTeam(teamId, (t) => { if (!t) return lost(); setTeam(t); gotTeam = true; done(); }, lost);
    const u2 = watchMembers(teamId, (m) => { setMembers(m); gotMembers = true; done(); }, lost);
    return () => { u1(); u2(); };
  }, [teamId]);
  // 팀원 목록에 내가 없으면(내보내짐) 개인용으로 (cloud.dart:176-195)
  useEffect(() => { if (teamReady && team && members.length && !members.some((m) => m.uid === user.uid)) setTeamId(null); }, [teamReady, team, members, user.uid]);

  const activeTeam = teamReady && team ? teamId : null;
  const space = useMemo(() => spacePath(user.uid, activeTeam), [user.uid, activeTeam]);
  const [thisWeek, setThisWeek] = useState<Setlist | null>(null);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [board, setBoard] = useState<BoardPost[]>([]);
  useEffect(() => {
    if (!teamReady) return;
    const us = [watchThisWeek(space, setThisWeek), watchSetlists(space, setSetlists), watchSheets(space, setSheets)];
    if (activeTeam) us.push(watchBoard(activeTeam, setBoard)); else setBoard([]);
    return () => us.forEach((u) => u());
  }, [space[0], space[1], teamReady, activeTeam]); // eslint-disable-line react-hooks/exhaustive-deps

  const leader = activeTeam ? isLeader(team, members, user.uid) : true; // 개인용은 내가 다 함
  // (2026-12-26) 앱 app_state.dart: 인도자 · 개인용 · 인도자가 켜 준 팀원
  const mine = activeTeam ? members.find((m) => m.uid === user.uid) : undefined;
  const perm = (k: "canEditSetlist" | "canDeleteSetlist" | "canDraw") => leader || !!mine?.[k];
  const value: SpaceCtx = {
    user, me, myName: nameOf(user, me), ready: teamReady,
    teamId: activeTeam, team: activeTeam ? team : null, members: activeTeam ? members : [], personal: !activeTeam,
    leader, canPost: !!activeTeam && (leader || !!members.find((m) => m.uid === user.uid)?.canPost),
    role: roleLabel(activeTeam ? team : null, members, user.uid),
    canEditSetlist: perm("canEditSetlist"), canDeleteSetlist: perm("canDeleteSetlist"), canDraw: perm("canDraw"),
    space, thisWeek, setlists, sheets, board, schedule: toSchedule(activeTeam ? team?.schedule : null),
    setTeamId,
  };
  // (2026-12-23) 이번 주 콘티 악보는 앱을 여는 순간부터 미리 받아 둠 → 악보 보기 · 함께 넘기기에서 곡을 넘길 때 바로 뜸
  const thisWeekUrls = useMemo(() => (thisWeek?.songs || []).flatMap((g) => sheetForSong(g, sheets)?.pages.map((p) => p.url) || []), [thisWeek, sheets]);
  usePreloadSheets(thisWeekUrls);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
