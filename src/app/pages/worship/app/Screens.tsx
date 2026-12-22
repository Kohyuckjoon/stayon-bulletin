// 콘티온 웹(2026-12-16) — 홈 · 팀 만들기 · 팀 들어가기 · 팀원 초대 · 팀 공지 (흐름도 1~3줄)
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams, Link } from "react-router";
import { Upload, ArrowRight, UserPlus, FileText, ChevronRight, X, Check } from "lucide-react";
import { auth } from "../../../../firebase";
import { Layout } from "./Layout";
import { useSpace } from "./Space";
import { Field, Modal, PrimaryBtn, Spinner, W } from "./ui";
import { createTeam, findInvite, joinTeam, switchTeam, postBoard, PARTS, type Invite, type Part } from "./data";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../../firebase";
import { upcoming, dayKey, mdLabel, koDate, nextSunday } from "./schedule";
import { useWr } from "./authCtx";

// 화면 틀: 왼쪽 메뉴 + 오른쪽 내용
export function Page({ children, tip }: { children: ReactNode; tip?: ReactNode }) {
  const s = useSpace();
  const navigate = useNavigate();
  return (
    <Layout team={s.team ? { name: s.team.name, church: s.team.church, role: s.role } : null} onTeamClick={() => navigate("/app/me")} tip={tip}>
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500 ease-out">{children}</div>
    </Layout>
  );
}

// 아직 안 만든 화면(다음 단계)
export function Soon({ title }: { title: string }) {
  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">{title}</h1>
      <div className="mt-6 rounded-3xl bg-white p-10 text-center text-[15px]" style={{ color: W.muted }}>이 화면은 지금 만드는 중이에요.</div>
    </Page>
  );
}

// ── 홈 ─────────────────────────────────────────────
export function Home() {
  const s = useSpace();
  const navigate = useNavigate();
  const [tipOff, setTipOff] = useState(() => localStorage.getItem("wr:inviteTip") === "off");
  if (!s.ready) return <Spinner />;
  if (!s.team) return <TeamCreate />; // 팀이 없으면 팀 만들기부터

  const tw = s.thisWeek;
  // 다음 예배: 큰 카드(이번 주 콘티 날 · 없으면 다가오는 주일) 다음 예배 (home.dart _next)
  const shown = tw?.when ?? nextSunday();
  const shownKey = dayKey(shown);
  const shown0 = new Date(shown.getFullYear(), shown.getMonth(), shown.getDate());
  const next = upcoming(s.schedule, 8).find((e) => dayKey(e.when) !== shownKey && e.when >= shown0) || null;
  const nextSet = next ? s.setlists.find((x) => dayKey(x.when) === dayKey(next.when) && x.when >= new Date(new Date().setHours(0, 0, 0, 0))) : null;
  const nextLater = !next ? s.setlists.find((x) => tw ? x.when > tw.when && dayKey(x.when) !== dayKey(tw.when) : x.when >= new Date()) : null;
  const pinned = s.board.find((p) => p.pinned) || s.board[0];
  const leaderName = tw?.who?.["인도"] || s.members.find((m) => m.uid === s.team?.leaderUid)?.name || "";
  const onlyMe = s.members.length <= 1;

  const tip = s.leader && onlyMe && !tipOff ? (
    <div className="relative mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-bold text-white" style={{ background: "#3A5A8C" }}>
      <span className="absolute -top-1.5 left-8 h-3 w-3 rotate-45" style={{ background: "#3A5A8C" }} />
      팀원을 초대해 보세요
      <button type="button" aria-label="닫기" onClick={() => { localStorage.setItem("wr:inviteTip", "off"); setTipOff(true); }} className="ml-auto opacity-80 hover:opacity-100"><X className="h-4 w-4" /></button>
    </div>
  ) : undefined;

  const Tile = ({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) => (
    <button type="button" onClick={onClick} className="flex h-[120px] flex-col justify-between rounded-2xl bg-white p-5 text-left transition hover:shadow-md active:scale-[0.99]">
      {icon}<span className="text-[16px] font-bold">{label}</span>
    </button>
  );

  return (
    <Page tip={tip}>
      <div className="flex items-center justify-between">
        <h1 className="text-[30px] font-extrabold tracking-[-0.02em]">{s.team.name}</h1>
        {s.leader && <button type="button" onClick={() => navigate("/app/setlist/new")} className="text-[15px] font-bold" style={{ color: W.blue }}>+ 새 콘티</button>}
      </div>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] gap-5">
        {/* 이번 주 콘티 큰 카드 */}
        {tw ? (
          <button type="button" onClick={() => navigate(`/app/setlist/${tw.id}`)}
            className="flex min-h-[520px] flex-col rounded-3xl p-8 text-left text-white transition hover:brightness-110" style={{ background: W.ink }}>
            <p className="text-[14px] text-white/60">{[mdLabel(tw.when), tw.title, leaderName && `인도 ${leaderName}`].filter(Boolean).join(" · ")}</p>
            <p className="mt-2 text-[30px] font-extrabold">이번 주 콘티</p>
            <ol className="mt-6 space-y-3.5">
              {tw.songs.slice(0, 10).map((g, i) => (
                <li key={i} className="flex gap-4 text-[17px]"><span className="w-4 text-white/40">{i + 1}</span><span className="truncate">{g.title}</span></li>
              ))}
              {tw.songs.length === 0 && <li className="text-[15px] text-white/50">아직 곡이 없어요</li>}
            </ol>
            <span className="mt-auto flex items-center justify-between border-t border-white/10 pt-5 text-[15px] text-white/80">자세히 <ChevronRight className="h-4 w-4" /></span>
          </button>
        ) : (
          <div className="flex min-h-[520px] flex-col rounded-3xl p-8 text-white" style={{ background: W.ink }}>
            <p className="text-[14px] text-white/60">이번 주 · {koDate(nextSunday())}</p>
            <div className="my-auto">
              <p className="text-[30px] font-extrabold leading-snug">{s.leader ? <>현재 생성된<br />콘티가 없어요</> : <>아직 이번 주<br />콘티가 없어요</>}</p>
              <p className="mt-3 text-[15px] text-white/60">{s.leader ? "콘티를 만들면 팀원들에게 바로 보여요" : "인도자가 콘티를 만들면 여기에 바로 보여요"}</p>
            </div>
            {s.leader && <button type="button" onClick={() => navigate("/app/setlist/new")} className="h-14 rounded-2xl bg-white text-[16px] font-bold" style={{ color: W.ink }}>+ 콘티 만들기</button>}
          </div>
        )}
        <div className="space-y-4 self-start">
          <div className="grid grid-cols-2 gap-4">
            <Tile icon={<Upload className="h-6 w-6" />} label="악보 올리기" onClick={() => navigate("/app/chord")} />
            {/* (2026-12-21) 팀이면 함께 넘기기(실시간 · 앱과 같은 연결), 개인용이면 예배 모드 */}
            {s.teamId
              ? <Tile icon={<ArrowRight className="h-6 w-6" />} label="같이 넘기기" onClick={() => navigate("/app/viewer?live=1")} />
              : <Tile icon={<ArrowRight className="h-6 w-6" />} label="예배 모드" onClick={() => navigate("/app/worship")} />}
            <Tile icon={<UserPlus className="h-6 w-6" />} label="팀원 부르기" onClick={() => navigate("/app/invite")} />
            <Tile icon={<FileText className="h-6 w-6" />} label="보관함" onClick={() => navigate("/app/library")} />
          </div>
          <div className="rounded-2xl bg-white px-5">
            <Row chip="공지" text={pinned ? pinned.title : "등록된 공지가 없어요"} faint={!pinned}
              onClick={pinned || s.canPost ? () => navigate("/app/notice") : undefined} />
            <div className="h-px" style={{ background: W.line }} />
            {next ? (
              <Row chip="다음 예배" text={`${mdLabel(next.when)} ${next.name}`}
                trail={<span className="text-[13px] font-bold" style={{ color: nextSet?.songs.length ? W.muted : "#F04452" }}>{nextSet?.songs.length ? `${nextSet.songs.length}곡` : "콘티 없음"}</span>}
                onClick={() => nextSet?.songs.length ? navigate(`/app/setlist/${nextSet.id}`) : navigate(s.leader ? `/app/setlist/new?when=${next.when.getTime()}&title=${encodeURIComponent(next.name)}` : "/app/schedule")} />
            ) : nextLater ? (
              <Row chip="다음 예배" text={`${mdLabel(nextLater.when)} ${nextLater.title}`}
                trail={<span className="text-[13px] font-bold" style={{ color: W.muted }}>{nextLater.songs.length}곡</span>}
                onClick={() => navigate(`/app/setlist/${nextLater.id}`)} />
            ) : (
              <Row chip="다음 예배" text="등록된 예배 일정이 없어요" faint onClick={s.leader ? () => navigate("/app/schedule/rule") : undefined} />
            )}
          </div>
        </div>
      </div>
    </Page>
  );
}

function Row({ chip, text, trail, faint, onClick }: { chip: string; text: string; trail?: ReactNode; faint?: boolean; onClick?: () => void }) {
  return (
    <button type="button" disabled={!onClick} onClick={onClick} className="flex w-full items-center gap-3 py-4 text-left disabled:cursor-default">
      <span className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-extrabold" style={{ background: W.blueBg, color: W.blue }}>{chip}</span>
      <span className="min-w-0 flex-1 truncate text-[16px]" style={{ color: faint ? W.muted : W.ink }}>{text}</span>
      {trail ?? (onClick ? <ChevronRight className="h-5 w-5" style={{ color: W.muted }} /> : null)}
    </button>
  );
}

// ── 팀 만들기 ──────────────────────────────────────
export function TeamCreate() {
  const s = useSpace();
  const { reloadMe } = useWr();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [church, setChurch] = useState("");
  const [part, setPart] = useState<Part>("인도");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const submit = async () => {
    setErr("");
    if (!name.trim()) return setErr("팀 이름을 넣어 주세요.");
    if (!church.trim()) return setErr("교회 이름을 넣어 주세요.");
    setBusy(true);
    try {
      const id = await createTeam(s.user, s.me, name.trim(), church.trim(), part);
      await reloadMe(); s.setTeamId(id); navigate("/app", { replace: true });
    } catch (e) { console.error(e); setErr("팀을 만들지 못했어요. 잠시 후 다시 해 주세요."); } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-6" style={{ background: W.bg, color: W.ink, wordBreak: "keep-all" }}>
      <div className="w-full max-w-[460px] rounded-3xl bg-white p-10 animate-in fade-in zoom-in-95 duration-300">
        <h1 className="text-[24px] lg:text-[28px] font-extrabold leading-snug tracking-[-0.02em]">어떤 팀을<br /><span style={{ color: W.blue }}>만들까요?</span></h1>
        <p className="mt-3 text-[14px]" style={{ color: W.sub }}>팀을 만들면 내가 인도자가 되고 팀원을 초대할 수 있어요</p>
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field label="팀 이름" placeholder="예: 청년부 찬양팀" value={name} onChange={(e) => setName(e.target.value)} />
          <Field label="교회 이름" placeholder="예: 스테이온교회" value={church} onChange={(e) => setChurch(e.target.value)} />
          <div>
            <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>내 파트</span>
            <div className="flex flex-wrap gap-2">
              {PARTS.map((p) => (
                <button key={p} type="button" onClick={() => setPart(p)} className="rounded-full px-4 py-2 text-[14px] font-bold transition"
                  style={part === p ? { background: W.ink, color: "#fff" } : { background: W.bg, color: W.sub }}>{p}</button>
              ))}
            </div>
          </div>
          {err && <p className="text-[13px] font-semibold text-[#F04452]">{err}</p>}
          <PrimaryBtn type="submit" disabled={busy}>{busy ? "만드는 중…" : "팀 만들기"}</PrimaryBtn>
        </form>
        {/* 초대받은 사람은 코드로 바로 들어가기 */}
        <div className="mt-6 border-t pt-5" style={{ borderColor: W.line }}>
          <p className="text-[13px] font-bold" style={{ color: W.sub }}>초대 코드가 있어요</p>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) navigate(`/app/join/${code.trim().toUpperCase()}`); }}>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="예) K7Q2MX" maxLength={10}
              className="h-11 min-w-0 flex-1 rounded-xl px-4 text-[15px] font-bold tracking-[0.2em] outline-none" style={{ background: W.field }} />
            <button type="submit" className="h-11 rounded-xl px-4 text-[14px] font-bold" style={{ background: W.bg, color: W.ink }}>들어가기</button>
          </form>
        </div>
        <button type="button" onClick={() => auth.signOut()} className="mt-6 w-full text-center text-[13px]" style={{ color: W.muted }}>로그아웃</button>
      </div>
    </div>
  );
}

// ── 팀 들어가기 (초대 받은 사람) /app/join/:code ───────────
export function Join() {
  const { code = "" } = useParams();
  const s = useSpace();
  const { reloadMe } = useWr();
  const navigate = useNavigate();
  const [inv, setInv] = useState<Invite | null | undefined>(undefined);
  const [count, setCount] = useState<number | null>(null);
  const [leaderName, setLeaderName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    (async () => {
      const i = await findInvite(code).catch(() => null);
      if (off) return;
      setInv(i);
      if (i) {
        const ms = await getDocs(collection(db, "worship_teams", i.teamId, "members")).catch(() => null);
        if (!off && ms) { setCount(ms.size); setLeaderName(ms.docs.find((d) => d.data().leader)?.data().name || i.inviter); }
      }
    })();
    return () => { off = true; };
  }, [code]);
  const already = !!inv && (s.me?.teamIds || []).includes(inv.teamId);
  const go = async () => {
    if (!inv) return;
    setBusy(true);
    try {
      if (!already) await joinTeam(s.user, s.me, inv);
      else await switchTeam(s.user.uid, inv.teamId);
      await reloadMe(); s.setTeamId(inv.teamId); navigate("/app", { replace: true });
    } catch (e) { console.error(e); setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-6" style={{ background: W.bg, color: W.ink, wordBreak: "keep-all" }}>
      <div className="w-full max-w-[460px] rounded-3xl bg-white p-10 animate-in fade-in zoom-in-95 duration-300">
        {inv === undefined ? <Spinner /> : !inv ? (
          <>
            <h1 className="text-[24px] font-extrabold">초대 코드를 찾지 못했어요</h1>
            <p className="mt-2 text-[14px]" style={{ color: W.sub }}>코드 <b>{code}</b>를 다시 확인해 주세요.</p>
            <PrimaryBtn className="mt-6" onClick={() => navigate("/app")}>돌아가기</PrimaryBtn>
          </>
        ) : (
          <>
            <h1 className="text-[24px] lg:text-[28px] font-extrabold leading-snug tracking-[-0.02em]">{s.myName}님!<br /><span style={{ color: W.blue }}>환영합니다</span></h1>
            <p className="mt-3 text-[14px]" style={{ color: W.sub }}>{inv.inviter}님이 찬양팀에 초대했어요</p>
            <div className="mt-5 rounded-2xl p-5" style={{ background: W.bg }}>
              <p className="text-[19px] font-extrabold">{inv.team}</p>
              <p className="mt-1 text-[14px]" style={{ color: W.sub }}>{[inv.church, leaderName && `인도 ${leaderName}`, count != null && `${count}명`].filter(Boolean).join(" · ")}</p>
            </div>
            <PrimaryBtn className="mt-5" disabled={busy} onClick={() => void go()}>{busy ? "들어가는 중…" : already ? "이 팀으로 가기" : "팀에 들어가기"}</PrimaryBtn>
            <button type="button" onClick={() => auth.signOut().then(() => navigate(`/app/login`, { state: { from: `/app/join/${code}` } }))}
              className="mt-4 w-full text-center text-[14px]" style={{ color: W.sub }}>다른 계정으로 들어갈게요</button>
          </>
        )}
      </div>
    </div>
  );
}

// ── 팀원 초대 ───────────────────────────────────────
export const inviteUrl = (code: string) => `https://worship.stayon-platform.com/team-invite/${code}`;
export function InvitePage() {
  const s = useSpace();
  const [popup, setPopup] = useState("");
  const [toast, setToast] = useState("");
  if (!s.ready) return <Spinner />;
  if (!s.team) return <TeamCreate />;
  const code = s.team.inviteCode;
  // 앱과 같은 초대 문구(team.dart:122-148)
  const text = `[콘티온] ${s.team.name} 팀 초대\n${s.myName}님이 찬양팀에 초대했어요.\n\n아래 링크를 누르면 바로 팀에 들어갈 수 있어요.\n${inviteUrl(code)}\n\n초대 코드: ${code}`;
  const copy = async (v: string, msg: string, pop = false) => {
    try { await navigator.clipboard.writeText(v); } catch { window.prompt("아래 내용을 복사해 주세요.", v); return; }
    if (pop) setPopup(v); else { setToast(msg); setTimeout(() => setToast(""), 1800); }
  };
  const order = [...s.members].sort((a, b) => Number(b.uid === s.team?.leaderUid) - Number(a.uid === s.team?.leaderUid) || Number(b.leader) - Number(a.leader));
  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">{s.team.name}에 팀원을 초대해요</h1>
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5">
        <div className="rounded-3xl bg-white p-5 lg:p-7">
          <button type="button" onClick={() => void copy(text, "", true)} className="h-14 w-full rounded-2xl text-[16px] font-bold transition hover:brightness-95" style={{ background: "#FEE500", color: "#191919" }}>카카오톡으로 초대하기</button>
          <p className="mt-2 text-[13px]" style={{ color: W.muted }}>PC에서는 초대 문구가 복사돼요. 카카오톡 대화방에 붙여넣으면 끝!</p>
          <div className="my-5 h-px" style={{ background: W.line }} />
          <p className="text-[14px]" style={{ color: W.sub }}>초대 코드</p>
          <p className="mt-2 text-[56px] font-black tracking-[0.12em]">{code}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void copy(code, "초대 코드를 복사했어요")} className="h-12 rounded-xl text-[15px] font-bold" style={{ background: W.bg }}>코드 복사</button>
            <button type="button" onClick={() => void copy(inviteUrl(code), "초대 링크를 복사했어요")} className="h-12 rounded-xl text-[15px] font-bold" style={{ background: W.bg }}>링크 복사</button>
          </div>
          <p className="mt-3 text-[13px]" style={{ color: W.muted }}>카톡으로 보내면 받은 사람은 [팀 들어가기]만 누르면 바로 들어와요</p>
        </div>
        <div className="self-start rounded-3xl bg-white p-5 lg:p-7">
          <p className="text-[17px] font-extrabold">우리 팀 {s.members.length}명</p>
          <ul className="mt-2">
            {order.map((m) => (
              <li key={m.uid} className="flex items-center justify-between border-b py-4 text-[16px] last:border-0" style={{ borderColor: W.line }}>
                <span>{m.name}{m.uid === s.user.uid && <span className="ml-1.5 text-[12px]" style={{ color: W.muted }}>(나)</span>}</span>
                <span className="text-[14px]" style={{ color: W.sub }}>{m.part}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {toast && <div className="fixed bottom-8 left-1/2 -translate-x-1/2 rounded-full px-5 py-3 text-[14px] font-bold text-white animate-in fade-in slide-in-from-bottom-2" style={{ background: W.ink }}>{toast}</div>}
      <Modal open={!!popup} onClose={() => setPopup("")} className="w-full max-w-[440px] rounded-3xl bg-white p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style={{ background: "#FEE500" }}><Check className="h-6 w-6" /></div>
            <p className="mt-4 text-[22px] font-extrabold">초대 문구를 복사했어요</p>
            <p className="mt-2 text-[15px] leading-relaxed" style={{ color: W.sub }}>PC 카카오톡을 열고 팀원에게 보낼<br />대화방에 <b style={{ color: W.ink }}>붙여넣기(Ctrl+V / ⌘V)</b> 해 보세요</p>
            <pre className="mt-4 whitespace-pre-wrap rounded-2xl p-4 text-left font-sans text-[13px] leading-relaxed" style={{ background: W.bg, color: W.sub }}>{popup}</pre>
            <PrimaryBtn className="mt-5" onClick={() => setPopup("")}>확인</PrimaryBtn>
      </Modal>
    </Page>
  );
}

// ── 팀 공지 보기 · 쓰기 ─────────────────────────────
export function NoticePage() {
  const s = useSpace();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pin, setPin] = useState(false);
  const [push, setPush] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (!s.ready) return <Spinner />;
  if (!s.team) return <TeamCreate />;
  const submit = async () => {
    if (!title.trim() || !s.teamId) return;
    setBusy(true);
    try { await postBoard(s.teamId, s.user, s.me, title.trim(), body.trim(), pin, push, s.board); setTitle(""); setBody(""); setPin(false); setPush(false); }
    catch (e) { console.error(e); } finally { setBusy(false); }
  };
  const Toggle = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
    <label className="flex cursor-pointer items-center gap-2 text-[14px]" style={{ color: W.sub }}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-[#191F28]" />{label}
    </label>
  );
  return (
    <Page>
      <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">팀 공지</h1>
      <div className={`mt-6 grid gap-5 ${s.canPost ? "grid-cols-1 lg:grid-cols-[1.15fr_1fr]" : "grid-cols-1"}`}>
        <div className="space-y-3 self-start">
          {s.board.length === 0 && <div className="rounded-2xl bg-white p-8 text-center text-[15px]" style={{ color: W.muted }}>등록된 공지가 없어요</div>}
          {s.board.map((p) => (
            <button key={p.id} type="button" onClick={() => setOpen(open === p.id ? null : p.id)}
              className="block w-full rounded-2xl bg-white p-5 text-left transition" style={{ boxShadow: p.pinned ? `inset 0 0 0 1.5px ${W.ink}` : undefined }}>
              <p className="flex items-center gap-2 text-[17px] font-bold">
                {p.pinned && <span className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-white" style={{ background: W.ink }}>고정</span>}{p.title}
              </p>
              <p className="mt-1 text-[13px]" style={{ color: W.muted }}>{p.createdAt ? mdLabel(p.createdAt) : ""} · {p.authorName}</p>
              {open === p.id && p.body && <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed animate-in fade-in" style={{ color: W.sub }}>{p.body}</p>}
            </button>
          ))}
        </div>
        {s.canPost && (
          <div className="self-start rounded-3xl bg-white p-5 lg:p-7">
            <p className="text-[18px] font-extrabold">공지 쓰기</p>
            <div className="mt-4 space-y-4">
              <Field label="제목" placeholder="예: 이번 주 연습 시간" value={title} onChange={(e) => setTitle(e.target.value)} />
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-bold" style={{ color: W.sub }}>내용</span>
                <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="팀원에게 알릴 내용을 적어주세요" rows={6}
                  className="w-full resize-none rounded-xl p-4 text-[15px] outline-none" style={{ background: W.field }} />
              </label>
              <div className="space-y-2">
                <Toggle on={pin} set={setPin} label="맨 위에 고정하기" />
                <Toggle on={push} set={setPush} label="팀원 폰에 알림 보내기" />
              </div>
              <PrimaryBtn disabled={busy || !title.trim()} onClick={() => void submit()}>{busy ? "올리는 중…" : "올리기"}</PrimaryBtn>
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}

export { Link };
