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
  livePeek, liveIsFresh, liveLeaderBeat, liveUpdatePage, saveSetlist,
  type LiveSession, type LiveViewer, type Setlist, type Song, type Sheet,
} from "./data";
import { keyAfter, semitoneBetween } from "./transpose";

const origOf = (song: Song, sheet: Sheet | null) => (sheet?.origKey || song.origKey || "C");

export interface LiveState {
  on: boolean;
  /** 지금 내가 방을 인도하는지(인도자 역할이어도 다른 인도자를 따라가는 중이면 false) */
  leader: boolean;
  session: LiveSession | null; offline: boolean; viewers: LiveViewer[];
  alone: boolean; setAlone: (v: boolean) => void;
  /** 팀원이 팀에 보이는 필기를 쓸 수 있는지(인도자가 정함, 앱 _canShare) */
  canShare: boolean;
  /** 곡을 넘길 때(화면 버튼 · 목록). 따라 보는 팀원이 넘기면 "내가 넘기기"로 바뀜 */
  onGo: (n: number) => void;
  /** 키를 바꿀 때 */
  onKey: (idx: number, key: string) => void;
  /** (2026-12-23) 인도자 둘: 들어올 때 다른 인도자가 넘기는 중이면 그 이름(고르기 전까지 따라가기로 봄) */
  ask: string | null;
  /** (2026-12-23) 내가 인도하다가 다른 인도자가 이어받았으면 그 이름 */
  takenBy: string | null;
  /** (2026-12-23) [내가 이어서 인도하기] · [다시 인도하기] */
  leadAgain: () => void;
  /** (2026-12-23) [따라가기](묻는 줄에서) */
  follow: () => void;
}

export function useLive(opts: {
  s: SpaceCtx; enabled: boolean; sl: Setlist | null; idx: number;
  go: (n: number) => void; keys: Record<number, string>; setKeys: (k: Record<number, string>) => void;
  /** (2026-12-23) 지금 보는 장(0부터) · 그 장으로 옮기기 — 여러 장 악보 같이 넘기기(앱 updatePage) */
  page: number; showPage: (p: number) => void;
  /** (2026-12-23) 홈의 "따라가기" 띠로 들어오면 인도자도 묻지 않고 따라가기(앱 R.practiceMember) */
  followOnly?: boolean;
}): LiveState {
  const { s, sl, idx, go, keys, setKeys, page, showPage } = opts;
  const teamId = s.teamId;
  const me = s.user.uid;
  const on = opts.enabled && !!teamId && !!sl && sl.songs.length > 0 && sl.id === s.thisWeek?.id;
  // (2026-12-23) 앱 worship.dart 와 같게: 인도자 역할이어도 처음엔 정하는 중(null) → 다른 인도자가 넘기는 중이면 묻고, 아니면 바로 인도
  const [lead, setLead] = useState<boolean | null>(s.leader && !opts.followOnly ? null : false);
  const [ask, setAsk] = useState<string | null>(null);
  const [takenBy, setTakenBy] = useState<string | null>(null);
  const [session, setSession] = useState<LiveSession | null>(null);
  const [offline, setOffline] = useState(false);
  const [viewers, setViewers] = useState<LiveViewer[]>([]);
  const [alone, setAloneRaw] = useState(false);
  const [, setTick] = useState(0);
  const lastKeyMsg = useRef<number | null>(null);
  const idxRef = useRef(idx); idxRef.current = idx;
  const pageRef = useRef(page); pageRef.current = page;
  const aloneRef = useRef(alone); aloneRef.current = alone;
  const mineSeen = useRef(false); // 서버 방에 내가 인도자로 적힌 걸 한 번 봤는지(그 전 옛 값으로 '이어받음'을 잘못 알지 않게)
  const leaderPage = useRef<number | null>(null);
  const firstPage = useRef(true);
  // (2026-12-23) 앱과 같게: 따라가는 팀원 키는 늘 인도자 키(앱 _semis = s.semis). 예전 웹은 팀원이 바꾼 키를 지켰음(myKeys)
  // (2026-12-23) 인도자가 바꾼 키는 콘티에도 저장(앱 _saveKeyToSetlist · 연달아 누르면 0.8초 뒤 한 번만)
  const keySave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyQueue = useRef<Record<number, { title: string; key: string; orig: string }>>({});
  const slRef = useRef(sl); slRef.current = sl;
  const leading = lead === true;
  // 지금 방 인도자가 나인지(서버 값이 아직 없으면 나로 봄, 앱 _iLead)
  const iLead = leading && (!session || !session.leaderUid || session.leaderUid === me);
  const iLeadRef = useRef(iLead); iLeadRef.current = iLead;

  const keyOf = (j: number) => {
    const g = sl!.songs[j]; const o = origOf(g, sheetForSong(g, s.sheets));
    return { orig: o, key: keys[j] || g.key || o };
  };
  const semisNow = () => sl!.songs.map((_, j) => { const k = keyOf(j); return semitoneBetween(k.orig, k.key); });

  // (2026-12-23) 인도자: 들어오면 방을 한 번 봄 → 다른 인도자가 넘기는 중(신호 살아 있음)이면 묻기, 아니면 바로 인도(앱 openLive)
  useEffect(() => {
    if (!on || !teamId || lead !== null) return;
    let alive = true;
    void livePeek(teamId).then((ps) => {
      if (!alive) return;
      const other = !!ps && ps.active && !!ps.leaderUid && ps.leaderUid !== me && liveIsFresh(ps);
      if (other) { setAsk(ps!.leaderName); setLead(false); } else setLead(true);
    });
    return () => { alive = false; };
  }, [on, teamId, lead, me]);

  // 지켜보기(인도자 · 팀원 모두)
  useEffect(() => {
    if (!on || !teamId) return;
    return watchLive(teamId, (ses, off) => { setSession(ses); setOffline(off); });
  }, [on, teamId]);

  // (2026-12-23) 인도자 둘: 내가 인도하는 중에 서버 방 인도자가 다른 사람으로 바뀌면 → 따라가기로(앱 _becomeFollower)
  useEffect(() => {
    if (!leading || !session || !session.active) return;
    if (session.leaderUid === me) mineSeen.current = true;
    if (mineSeen.current && session.leaderUid && session.leaderUid !== me) {
      mineSeen.current = false;
      setTakenBy(session.leaderName || "");
      setAloneRaw(false);
      firstPage.current = true;
      setLead(false);
      toast(`${session.leaderName ? `${session.leaderName}님` : "다른 인도자"}이 이어서 인도해요 · 이제 내 화면이 따라가요`);
    }
  }, [leading, session, me]);

  // 인도자: 시작 · 팀원 상태 · 30초마다 신호 · 끝
  useEffect(() => {
    if (!on || !teamId || !leading || !sl) return;
    void liveStart(teamId, { now: idxRef.current, semis: semisNow(), leaderUid: me, leaderName: s.myName, setlist: sl.id })
      .then(() => liveUpdatePage(teamId, idxRef.current, pageRef.current)) // 지난번 방의 장 값 덮기(앱과 같음)
      .catch((e) => toast.error(`팀원 화면과 연결하지 못했어요 · ${String((e as { code?: string })?.code || "")}`));
    const un = watchViewers(teamId, setViewers);
    let ticks = 0;
    const t = setInterval(() => {
      setTick((n) => n + 1); // 연결 끊김(15초) 다시 계산
      if (++ticks % 6 === 0 && iLeadRef.current) void liveLeaderBeat(teamId); // 30초마다 인도자 신호(방 인도자가 나일 때만)
    }, 5000);
    const bye = () => { void liveEnd(teamId, me); };
    window.addEventListener("pagehide", bye);
    return () => { un(); clearInterval(t); window.removeEventListener("pagehide", bye); bye(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, teamId, leading, sl?.id]);

  // 인도자: 곡 넘김을 알림 — 곡이 바뀌면 그 곡 1장부터(앱 _setNow)
  const sentIdx = useRef<number | null>(null);
  useEffect(() => {
    if (!on || !iLead || !teamId) return;
    void liveUpdate(teamId, { now: idx });
    if (sentIdx.current !== null && sentIdx.current !== idx) void liveUpdatePage(teamId, idx, 0);
    sentIdx.current = idx;
  }, [on, iLead, teamId, idx]);
  // (2026-12-23) 인도자: 같은 곡 안에서 장을 넘기면 방에 저장(앱 _pageSeen)
  useEffect(() => {
    if (!on || !iLead || !teamId || sentIdx.current !== idx) return;
    void liveUpdatePage(teamId, idx, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // 팀원(따라가는 인도자 포함): 5초마다 "나 있어요", 나가면 left
  useEffect(() => {
    if (!on || !teamId || lead !== false) return;
    const beat = () => void liveBeat(teamId, me, s.myName, aloneRef.current ? "alone" : "following", idxRef.current);
    beat();
    const t = setInterval(beat, 5000);
    const bye = () => void liveBeat(teamId, me, s.myName, "left");
    window.addEventListener("pagehide", bye);
    return () => { clearInterval(t); window.removeEventListener("pagehide", bye); bye(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, teamId, lead]);

  // 팀원: 인도자를 따라감(곡 · 키 · 장) + 키 바꿈 알림
  useEffect(() => {
    if (!on || lead !== false || !sl || !session) return;
    if (session.active && !alone) {
      const n = Math.max(0, Math.min(sl.songs.length - 1, session.now));
      const songMoved = n !== idx;
      if (songMoved) go(n);
      if (session.semis.length === sl.songs.length) {
        const next: Record<number, string> = {};
        sl.songs.forEach((_, j) => { next[j] = keyAfter(keyOf(j).orig, session.semis[j]); });
        if (JSON.stringify(next) !== JSON.stringify(keys)) setKeys(next);
      }
      // (2026-12-23) 인도자가 보는 장(옛 앱 인도자 · 다른 곡의 장 값이면 1장). 인도자가 장을 넘겼을 때만 맞춤(앱과 같음)
      const lp = session.page !== undefined && session.pageSong === session.now ? Math.max(0, session.page) : 0;
      const moved = lp !== leaderPage.current;
      leaderPage.current = lp;
      if (songMoved || moved || firstPage.current) { firstPage.current = false; showPage(lp); }
    }
    const m = session.keyMsg; const id = typeof m?.id === "number" ? m.id : null;
    if (id !== null) {
      if (lastKeyMsg.current !== null && id !== lastKeyMsg.current && session.active) toast(`${m!.by}님이 ${m!.song} 키를 ${m!.from} → ${m!.to}로 바꿨어요`);
      lastKeyMsg.current = id;
    } else if (lastKeyMsg.current === null) lastKeyMsg.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, lead, session, alone]);

  const setAlone = (v: boolean) => {
    setAloneRaw(v);
    if (!v) firstPage.current = true; // 다시 따라가면 인도자 장으로
    if (teamId) void liveBeat(teamId, me, s.myName, v ? "alone" : "following", idxRef.current);
  };
  const leadAgain = () => { setAsk(null); setTakenBy(null); mineSeen.current = false; sentIdx.current = null; setLead(true); };
  const follow = () => { setAsk(null); };

  return {
    on, leader: leading, session, offline, viewers, alone, setAlone, ask, takenBy, leadAgain, follow,
    canShare: !on || leading || (session?.drawAll ?? true),
    onGo: (n) => {
      if (on && !leading && !alone && session?.active) setAlone(true); // 따라 보다가 직접 넘기면 내가 넘기기로
      go(n);
    },
    onKey: (j, key) => {
      const before = keyOf(j).key;
      const next = { ...keys, [j]: key };
      setKeys(next);
      if (on && iLead && teamId && sl) {
        const semis = sl.songs.map((g, k) => { const o = origOf(g, sheetForSong(g, s.sheets)); return semitoneBetween(o, next[k] || g.key || o); });
        void liveUpdate(teamId, { semis, keyMsg: { by: s.myName, song: sl.songs[j].title, from: before, to: key } });
        keyQueue.current[j] = { title: sl.songs[j].title, key, orig: keyOf(j).orig };
        if (keySave.current) clearTimeout(keySave.current);
        keySave.current = setTimeout(() => {
          const cur = slRef.current; const q = keyQueue.current; keyQueue.current = {};
          if (!cur) return;
          const songs = cur.songs.map((g, k) => (q[k] && g.title === q[k].title ? { ...g, key: q[k].key, origKey: g.origKey || q[k].orig } : g)); // 순서가 달라졌으면 안 건드림
          saveSetlist(s.space, { title: cur.title, when: cur.when, songs, who: cur.who, playlist: cur.playlist }, cur.id)
            .catch((e) => toast.error(`바꾼 키를 콘티에 저장하지 못했어요 · ${(e as Error).message || ""}`));
        }, 800);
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
    const end = () => { if (window.confirm("연습을 끝낼까요?\n팀원들 화면도 함께 넘기기가 끝나요")) { void liveEnd(s.teamId!, s.user.uid); onEnd(); } };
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
  // (2026-12-23) 인도자 둘: 들어왔더니 다른 인도자가 넘기는 중 → 고르기(앱 live_ask 창과 같은 내용, 화면 위 줄로)
  if (live.ask !== null) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-4 py-3.5" style={{ background: "#E8F7EE" }}>
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-bold" style={{ color: "#1E9E57" }}>● {live.ask ? `${live.ask}님이` : "다른 인도자가"} 먼저 넘기고 있어요</p>
          <p className="mt-0.5 text-[13.5px]" style={{ color: W.sub }}>내가 이어서 인도하면 모두의 화면이 내 곡으로 바뀌어요</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={live.follow} className="h-10 rounded-xl px-4 text-[14px] font-bold text-white" style={{ background: W.ink }}>따라가기</button>
          <button type="button" onClick={live.leadAgain} className="h-10 rounded-xl bg-white px-4 text-[14px] font-bold" style={{ color: W.ink }}>내가 이어서 인도하기</button>
        </div>
      </div>
    );
  }
  // 팀원
  const waiting = !ses || !ses.active;
  const leaderAt = ses ? Math.max(0, Math.min(sl.songs.length - 1, ses.now)) : 0;
  return (
    <div className="mt-3 rounded-2xl bg-white px-4 py-3">
      {/* (2026-12-23) 내가 인도하다가 다른 인도자가 이어받음 → 안내 + [다시 인도하기](앱 _takenBar) */}
      {live.takenBy !== null && (
        <div className="-mx-4 -mt-3 mb-3 flex items-center gap-3 rounded-t-2xl px-4 py-3" style={{ background: "#E8F7EE" }}>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold" style={{ color: "#1E9E57" }}>{(ses?.leaderName || live.takenBy) ? `${ses?.leaderName || live.takenBy}님이` : "다른 인도자가"} 이어서 인도해요</p>
            <p className="text-[13.5px]" style={{ color: W.sub }}>이제 내 화면이 따라가요</p>
          </div>
          <button type="button" onClick={live.leadAgain} className="h-10 shrink-0 rounded-xl bg-white px-4 text-[14px] font-bold" style={{ color: W.ink }}>다시 인도하기</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex items-center gap-2 text-[14px] font-bold">
          <span className="h-2 w-2 rounded-full" style={{ background: live.offline ? "#F04452" : waiting ? W.muted : "#1E9E57" }} />
          {live.offline ? "연결 끊김" : "연결됨"}
        </span>
        {/* (2026-12-23) 고른 쪽은 검은 바탕 · 바꾸면 검은 바탕이 옆으로 스르륵 */}
        <div className="relative grid grid-cols-2 rounded-xl p-1 text-[13px]" style={{ background: W.bg }}>
          <span aria-hidden className="absolute bottom-1 left-1 top-1 rounded-lg transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: "calc(50% - 4px)", background: W.ink, transform: live.alone ? "translateX(100%)" : "translateX(0)" }} />
          {[["인도자 따라 넘기기", false], ["내가 넘기기", true]].map(([label, v]) => (
            <button key={String(label)} type="button" onClick={() => live.setAlone(v as boolean)}
              className="relative z-10 whitespace-nowrap rounded-lg px-3 py-1.5 font-bold transition-colors duration-300" style={{ color: live.alone === v ? "#fff" : W.sub }}>{label}</button>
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
