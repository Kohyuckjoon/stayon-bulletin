// 콘티온 웹 함께 넘기기(2026-12-21) — 앱 lib/screens/worship.dart PracticeScreen · lib/core/live.dart 와 같은 흐름 · 같은 데이터
//  악보 보기(/app/viewer?live=1)에 붙음. 팀 · 이번 주 콘티에서만(앱 currentSongs = 이번 주 콘티)
//  - 인도자: 들어오면 시작(active=true) → 곡 넘김 · 키 바꿈을 session 에 씀 → 나가면 끝(active=false)
//  - 팀원: session 을 보고 따라 넘김(인도자 따라 넘기기) 또는 혼자 봄(내가 넘기기). 5초마다 "나 있어요"(viewers), 나가면 left
//  앱과 웹이 같은 session 을 써서, 앱 인도자 ↔ 웹 팀원(또는 반대)도 같이 넘어감
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { SpaceCtx } from "./Space";
import { W } from "./ui";
import {
  liveBeat, liveEnd, liveStart, liveUpdate, sheetForSong, viewerOnline, watchLive, watchViewers,
  type LiveSession, type LiveViewer, type Setlist, type Song, type Sheet,
} from "./data";
import { keyAfter, semitoneBetween } from "./transpose";

const origOf = (song: Song, sheet: Sheet | null) => (sheet?.origKey || song.origKey || "C");

export interface LiveState {
  on: boolean; leader: boolean;
  session: LiveSession | null; offline: boolean; viewers: LiveViewer[];
  alone: boolean; setAlone: (v: boolean) => void;
  /** 팀원이 팀에 보이는 필기를 쓸 수 있는지(인도자가 정함, 앱 _canShare) */
  canShare: boolean;
  /** 곡을 넘길 때(화면 버튼 · 목록). 따라 보는 팀원이 넘기면 "내가 넘기기"로 바뀜 */
  onGo: (n: number) => void;
  /** 키를 바꿀 때 */
  onKey: (idx: number, key: string) => void;
}

export function useLive(opts: {
  s: SpaceCtx; enabled: boolean; sl: Setlist | null; idx: number;
  go: (n: number) => void; keys: Record<number, string>; setKeys: (k: Record<number, string>) => void;
}): LiveState {
  const { s, sl, idx, go, keys, setKeys } = opts;
  const teamId = s.teamId;
  const on = opts.enabled && !!teamId && !!sl && sl.songs.length > 0 && sl.id === s.thisWeek?.id;
  const leader = s.leader;
  const [session, setSession] = useState<LiveSession | null>(null);
  const [offline, setOffline] = useState(false);
  const [viewers, setViewers] = useState<LiveViewer[]>([]);
  const [alone, setAloneRaw] = useState(false);
  const [, setTick] = useState(0);
  const lastKeyMsg = useRef<number | null>(null);
  const idxRef = useRef(idx); idxRef.current = idx;
  const aloneRef = useRef(alone); aloneRef.current = alone;

  const keyOf = (j: number) => {
    const g = sl!.songs[j]; const o = origOf(g, sheetForSong(g, s.sheets));
    return { orig: o, key: keys[j] || g.key || o };
  };
  const semisNow = () => sl!.songs.map((_, j) => { const k = keyOf(j); return semitoneBetween(k.orig, k.key); });

  // 지켜보기(인도자 · 팀원 모두)
  useEffect(() => {
    if (!on || !teamId) return;
    return watchLive(teamId, (ses, off) => { setSession(ses); setOffline(off); });
  }, [on, teamId]);

  // 인도자: 시작 · 팀원 상태 · 끝
  useEffect(() => {
    if (!on || !teamId || !leader || !sl) return;
    void liveStart(teamId, { now: idxRef.current, semis: semisNow(), leaderUid: s.user.uid, leaderName: s.myName, setlist: sl.id })
      .catch((e) => toast.error(`팀원 화면과 연결하지 못했어요 · ${String((e as { code?: string })?.code || "")}`));
    const un = watchViewers(teamId, setViewers);
    const t = setInterval(() => setTick((n) => n + 1), 5000); // 연결 끊김(15초) 다시 계산
    const bye = () => { void liveEnd(teamId); };
    window.addEventListener("pagehide", bye);
    return () => { un(); clearInterval(t); window.removeEventListener("pagehide", bye); bye(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, teamId, leader, sl?.id]);

  // 인도자: 곡 넘김을 알림
  useEffect(() => { if (on && leader && teamId) void liveUpdate(teamId, { now: idx }); }, [on, leader, teamId, idx]);

  // 팀원: 5초마다 "나 있어요", 나가면 left
  useEffect(() => {
    if (!on || !teamId || leader) return;
    const beat = () => void liveBeat(teamId, s.user.uid, s.myName, aloneRef.current ? "alone" : "following", idxRef.current);
    beat();
    const t = setInterval(beat, 5000);
    const bye = () => void liveBeat(teamId, s.user.uid, s.myName, "left");
    window.addEventListener("pagehide", bye);
    return () => { clearInterval(t); window.removeEventListener("pagehide", bye); bye(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, teamId, leader]);

  // 팀원: 인도자를 따라감(곡 · 키) + 키 바꿈 알림
  useEffect(() => {
    if (!on || leader || !sl || !session) return;
    if (session.active && !alone) {
      const n = Math.max(0, Math.min(sl.songs.length - 1, session.now));
      if (n !== idx) go(n);
      if (session.semis.length === sl.songs.length) {
        const next: Record<number, string> = {};
        sl.songs.forEach((_, j) => { next[j] = keyAfter(keyOf(j).orig, session.semis[j]); });
        if (JSON.stringify(next) !== JSON.stringify(keys)) setKeys(next);
      }
    }
    const m = session.keyMsg; const id = typeof m?.id === "number" ? m.id : null;
    if (id !== null) {
      if (lastKeyMsg.current !== null && id !== lastKeyMsg.current && session.active) toast(`${m!.by}님이 ${m!.song} 키를 ${m!.from} → ${m!.to}로 바꿨어요`);
      lastKeyMsg.current = id;
    } else if (lastKeyMsg.current === null) lastKeyMsg.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, leader, session, alone]);

  const setAlone = (v: boolean) => {
    setAloneRaw(v);
    if (teamId) void liveBeat(teamId, s.user.uid, s.myName, v ? "alone" : "following", idxRef.current);
  };

  return {
    on, leader, session, offline, viewers, alone, setAlone,
    canShare: !on || leader || (session?.drawAll ?? true),
    onGo: (n) => {
      if (on && !leader && !alone && session?.active) setAlone(true); // 따라 보다가 직접 넘기면 내가 넘기기로
      go(n);
    },
    onKey: (j, key) => {
      const before = keyOf(j).key;
      const next = { ...keys, [j]: key };
      setKeys(next);
      if (on && leader && teamId && sl) {
        const semis = sl.songs.map((g, k) => { const o = origOf(g, sheetForSong(g, s.sheets)); return semitoneBetween(o, next[k] || g.key || o); });
        void liveUpdate(teamId, { semis, keyMsg: { by: s.myName, song: sl.songs[j].title, from: before, to: key } });
      }
    },
  };
}

// ── 화면 위 함께 넘기기 줄(앱 PracticeScreen 패널 · 팀원 상단) ──
export function LiveBar({ live, s, sl, onEnd }: { live: LiveState; s: SpaceCtx; sl: Setlist; onEnd: () => void }) {
  if (!live.on) return null;
  const ses = live.session;
  if (live.leader) {
    const others = s.members.filter((m) => m.uid !== s.user.uid);
    const vOf = (uid: string) => live.viewers.find((v) => v.uid === uid);
    const following = others.filter((m) => { const v = vOf(m.uid); return v && viewerOnline(v) && v.mode === "following"; }).length;
    const status = (uid: string) => {
      const v = vOf(uid);
      if (!v) return { t: "아직 안 들어왔어요", c: W.muted };
      if (!viewerOnline(v)) return { t: "연결 끊김", c: "#F04452" };
      return v.mode === "alone" ? { t: "혼자 보는 중", c: "#F59F00" } : { t: "따라오는 중", c: "#1E9E57" };
    };
    const end = () => { if (window.confirm("연습을 끝낼까요?\n팀원들 화면도 함께 넘기기가 끝나요")) { void liveEnd(s.teamId!); onEnd(); } };
    return (
      <div className="mt-3 rounded-2xl bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-[14.5px] font-bold">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E9E57]" />
            팀원 {following}명이 내 화면을 따라오고 있어요
          </span>
          <div className="flex items-center gap-1 rounded-xl p-1 text-[13px]" style={{ background: W.bg }}>
            <span className="px-1.5 font-semibold" style={{ color: W.muted }}>팀에 보이는 필기</span>
            {[["팀원 모두", true], ["인도자만", false]].map(([label, v]) => (
              <button key={String(label)} type="button" onClick={() => void liveUpdate(s.teamId!, { drawAll: v as boolean })}
                className="rounded-lg px-2.5 py-1 font-bold transition" style={(ses?.drawAll ?? true) === v ? { background: "#fff", color: W.ink } : { color: W.sub }}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={end} className="ml-auto h-9 rounded-xl px-3.5 text-[14px] font-bold text-white" style={{ background: "#F04452" }}>연습 끝내기</button>
        </div>
        {others.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {others.map((m) => { const st = status(m.uid); return (
              <span key={m.uid} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px]" style={{ background: W.bg }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.c }} /><b>{m.name}</b><span style={{ color: st.c }}>{st.t}</span>
              </span>
            ); })}
          </div>
        )}
      </div>
    );
  }
  // 팀원
  const waiting = !ses || !ses.active;
  const leaderAt = ses ? Math.max(0, Math.min(sl.songs.length - 1, ses.now)) : 0;
  return (
    <div className="mt-3 rounded-2xl bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex items-center gap-2 text-[14px] font-bold">
          <span className="h-2 w-2 rounded-full" style={{ background: live.offline ? "#F04452" : waiting ? W.muted : "#1E9E57" }} />
          {live.offline ? "연결 끊김" : "연결됨"}
        </span>
        <div className="flex items-center gap-1 rounded-xl p-1 text-[13px]" style={{ background: W.bg }}>
          {[["인도자 따라 넘기기", false], ["내가 넘기기", true]].map(([label, v]) => (
            <button key={String(label)} type="button" onClick={() => live.setAlone(v as boolean)}
              className="rounded-lg px-2.5 py-1 font-bold transition" style={live.alone === v ? { background: "#fff", color: W.ink } : { color: W.sub }}>{label}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-[13.5px]" style={{ color: W.sub }}>
        {live.offline ? "인터넷 연결이 끊겼어요"
          : waiting ? "인도자가 아직 함께 넘기기를 시작하지 않았어요. 시작하면 자동으로 따라가요. 그동안 혼자 넘겨볼 수 있어요"
          : live.alone ? <>인도자는 지금 {leaderAt + 1}번 · {sl.songs[leaderAt]?.title}{" "}
              <button type="button" onClick={() => live.setAlone(false)} className="ml-1 rounded-lg px-2 py-0.5 font-bold text-white" style={{ background: W.ink }}>따라가기</button></>
          : `${ses?.leaderName || "인도자"}님이 넘기면 내 화면도 같이 넘어가요`}
      </p>
    </div>
  );
}
