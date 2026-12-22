// 콘티온 웹 알림(2026-12-21) — 앱 lib/screens/notify.dart · setlist.dart NotifySendSheet 와 같은 화면 · 같은 데이터
//  - 알림함(/app/notify): 팀 notices 최근 30개 + 최근 60일에 들어온 팀원(cloud.dart loadInbox)
//  - 알림 설정(/app/notify/settings): 앱과 같은 칸. 앱도 저장하지 않는 화면이라 웹도 이 화면 안에서만 바뀜
//  - 팀원에게 알리기(콘티 저장 뒤 창): notices 에 글 → 서버 기능 worshipNoticePush(앱 쪽)가 팀원 폰으로 보냄
//  웹 브라우저로 알림 받기(웹 푸시)는 앱처럼 아직 없음 — 폰 앱으로 받음
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Bell, ChevronLeft, Music, Settings, UserPlus, X } from "lucide-react";
import { Page } from "./Screens";
import { useSpace } from "./Space";
import { PrimaryBtn, Spinner, W } from "./ui";
import { loadInbox, sendNotice, type InboxItem, type Setlist } from "./data";

const ago = (d: Date) => {
  const m = Math.floor((Date.now() - d.getTime()) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  if (m < 24 * 60) return `${Math.floor(m / 60)}시간 전`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

// ── 알림함 ──
export function InboxPage() {
  const s = useSpace();
  const navigate = useNavigate();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  useEffect(() => {
    if (!s.ready) return;
    if (!s.teamId) { setItems([]); return; }
    let alive = true;
    void loadInbox(s.teamId, s.user.uid).then((l) => { if (alive) setItems(l); });
    return () => { alive = false; };
  }, [s.ready, s.teamId, s.user.uid]);
  if (!s.ready || items === null) return <Spinner />;
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const week = day.getTime() - 6 * 864e5;
  const groups: [string, InboxItem[]][] = [
    ["오늘", items.filter((i) => i.at.getTime() >= day.getTime())],
    ["이번 주", items.filter((i) => i.at.getTime() < day.getTime() && i.at.getTime() >= week)],
    ["그 전", items.filter((i) => i.at.getTime() < week)],
  ];
  const open = (i: InboxItem) => navigate(i.type === "members" ? "/app/members" : "/app");
  return (
    <Page>
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">알림</h1>
        <button type="button" onClick={() => navigate("/app/notify/settings")} title="알림 설정" className="rounded-full p-2 transition hover:bg-white" style={{ color: W.sub }}>
          <Settings className="h-5 w-5" />
        </button>
      </div>
      {items.length === 0 ? (
        <div className="mt-6 rounded-3xl bg-white px-6 py-16 text-center">
          <Bell className="mx-auto h-8 w-8" style={{ color: W.muted }} />
          <p className="mt-3 text-[17px] font-bold">아직 받은 알림이 없어요</p>
          <p className="mt-1 text-[14px]" style={{ color: W.sub }}>새 콘티나 팀 소식이 생기면 여기에 모여요</p>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {groups.filter(([, l]) => l.length).map(([label, l]) => (
            <div key={label}>
              <p className="mb-2 px-1 text-[14px] font-bold" style={{ color: W.muted }}>{label}</p>
              <div className="divide-y rounded-3xl bg-white" style={{ borderColor: W.line }}>
                {l.map((i, k) => (
                  <button key={k} type="button" onClick={() => open(i)} className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-[#FAFBFC] first:rounded-t-3xl last:rounded-b-3xl">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                      style={i.type === "members" ? { background: "#E8F8EE", color: "#1E9E57" } : { background: "#E8F3FF", color: "#3182F6" }}>
                      {i.type === "members" ? <UserPlus className="h-5 w-5" /> : <Music className="h-5 w-5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-bold">{i.title}</span>
                      {i.body && <span className="mt-0.5 block whitespace-pre-line text-[14px]" style={{ color: W.sub }}>{i.body}</span>}
                    </span>
                    <span className="shrink-0 text-[12.5px]" style={{ color: W.muted }}>{ago(i.at)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}

// ── 알림 설정(앱 notify.dart:237-317과 같은 칸 · 앱처럼 저장은 안 함) ──
export function NotifySettingsPage() {
  const navigate = useNavigate();
  const [on, setOn] = useState({ setlist: true, changed: true, memo: false, members: true, eve: true });
  const [time, setTime] = useState("토요일 저녁 8시");
  const Row = ({ k, title, sub }: { k: keyof typeof on; title: string; sub: string }) => (
    <label className="flex cursor-pointer items-center justify-between gap-4 border-b py-4 last:border-0" style={{ borderColor: W.line }}>
      <span><span className="block text-[16px] font-semibold">{title}</span><span className="block text-[13.5px]" style={{ color: W.muted }}>{sub}</span></span>
      <input type="checkbox" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} className="h-5 w-5 accent-[#3182F6]" />
    </label>
  );
  return (
    <Page>
      <button type="button" onClick={() => navigate(-1)} className="flex items-center text-[15px]" style={{ color: W.sub }}><ChevronLeft className="h-4 w-4" />돌아가기</button>
      <h1 className="mt-3 text-[24px] lg:text-[28px] font-extrabold tracking-[-0.02em]">알림 설정</h1>
      <div className="mt-6 grid max-w-3xl grid-cols-1 gap-4">
        <div className="rounded-3xl bg-white px-6 py-3">
          <p className="pt-2 text-[14px] font-bold" style={{ color: W.muted }}>이럴 때 알려드려요</p>
          <Row k="setlist" title="새 콘티가 올라왔을 때" sub="인도자가 콘티를 올리면" />
          <Row k="changed" title="콘티가 바뀌었을 때" sub="곡 순서나 키가 바뀌면" />
          <Row k="memo" title="악보에 메모가 생겼을 때" sub="팀원 모두에게 보이는 필기만" />
          <Row k="members" title="새 팀원이 들어왔을 때" sub="인도자에게만 와요" />
        </div>
        <div className="rounded-3xl bg-white px-6 py-3">
          <Row k="eve" title="예배 전날 미리 알림" sub="콘티를 한 번 들어보라고 알려줘요" />
          <div className="flex items-center justify-between py-4">
            <span className="text-[16px] font-semibold">알림 받을 시간</span>
            <select value={time} onChange={(e) => setTime(e.target.value)} disabled={!on.eve} className="h-10 rounded-xl border px-3 text-[14px] disabled:opacity-50" style={{ borderColor: W.line }}>
              {["토요일 오후 6시", "토요일 저녁 8시", "토요일 밤 10시"].map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <p className="px-1 text-[13px] leading-relaxed" style={{ color: W.muted }}>
          알림은 폰의 콘티온 앱으로 받아요. 폰에서 알림이 꺼져 있으면 여기를 켜도 알림이 오지 않아요. 폰 설정 › 알림에서 콘티온을 켜 주세요.
        </p>
      </div>
    </Page>
  );
}

// ── 콘티 저장 뒤: 팀원에게 알릴까요?(앱 NotifySendSheet) ──
export function NotifySendSheet({ setlist, onDone }: { setlist: Pick<Setlist, "title" | "when" | "songs">; onDone: (sent: boolean) => void }) {
  const s = useSpace();
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const others = s.members.filter((m) => m.uid !== s.user.uid).length;
  const teamName = s.team?.name || "";
  const title = teamName ? `${teamName} 새 콘티가 올라왔어요` : "새 콘티가 올라왔어요";
  const sub = [`${setlist.when.getMonth() + 1}월 ${setlist.when.getDate()}일 ${setlist.title}`, `${setlist.songs.length}곡`].join(" · ");
  const send = async () => {
    if (others === 0) { onDone(false); return; }
    if (sending || !s.teamId) return;
    setSending(true); setErr("");
    try {
      const m = msg.trim();
      await sendNotice(s.teamId, s.user, s.me, title, m ? `${m}\n${sub}` : sub);
      onDone(true);
    } catch (e) { console.error("[알림 보내기]", e); setErr("알림을 보내지 못했어요. 인터넷을 확인해 주세요"); setSending(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => { if (!sending) onDone(false); }}>
      <div className="w-full max-w-[560px] rounded-t-3xl bg-white p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h2 className="whitespace-pre-line text-[21px] font-extrabold leading-snug tracking-[-0.02em]">{"콘티를 저장했어요!\n팀원들에게 알려줄까요?"}</h2>
          <button type="button" onClick={() => onDone(false)} disabled={sending} className="rounded-full p-1" style={{ color: W.muted }}><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-1.5 text-[14.5px]" style={{ color: W.sub }}>{others > 0 ? `앱을 설치한 팀원 ${others}명의 폰으로 알림이 가요` : "아직 팀원이 없어요. 팀원을 초대하면 알림을 받을 수 있어요"}</p>
        <div className="mt-4 flex items-start gap-3 rounded-2xl p-4" style={{ background: W.bg }}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white" style={{ background: "#3182F6" }}><Music className="h-5 w-5" /></span>
          <span className="min-w-0">
            <span className="block text-[12.5px]" style={{ color: W.muted }}>콘티온 · 미리보기</span>
            <span className="block text-[15.5px] font-bold">{title}</span>
            <span className="block text-[13px]" style={{ color: W.sub }}>{sub}</span>
          </span>
        </div>
        <p className="mt-4 text-[15px]"><b>한마디 남기기</b> <span style={{ color: W.muted }}>(없어도 괜찮아요)</span></p>
        <input value={msg} onChange={(e) => setMsg(e.target.value)} className="mt-2 h-14 w-full rounded-2xl px-4 text-[16px] outline-none" style={{ background: W.bg }} />
        {err && <p className="mt-2 text-[13px] font-semibold text-[#F04452]">{err}</p>}
        <PrimaryBtn type="button" onClick={() => void send()} disabled={sending} className="mt-5 !h-14 !text-[16px]">
          {others === 0 ? "저장만 하고 닫기" : sending ? "보내는 중…" : `팀원 ${others}명에게 알리기`}
        </PrimaryBtn>
        <button type="button" onClick={() => onDone(false)} disabled={sending} className="mt-2 w-full py-3 text-[15px] font-semibold" style={{ color: W.sub }}>나중에 알릴게요</button>
      </div>
    </div>
  );
}
