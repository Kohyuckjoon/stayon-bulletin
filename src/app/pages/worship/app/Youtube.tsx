// 콘티온 웹(2026-12-26) — 유튜브 링크(앱 lib/core/youtube_link.dart 와 같은 동작)
//  - 콘티 재생목록(playlist) · 곡마다 영상(songs[i].youtube) — 앱과 같은 칸
//  - 빨간 아이콘: 링크 있으면 누르면 유튜브 열기 · 없으면 회색(수정 권한 있으면 링크 넣기 창, 없으면 "추가된 Youtube 링크가 없어요")
//  - 링크 넣기 창: [일괄 추가하기 · 추천] / [곡마다 추가하기] · 붙여넣은 주소의 제목 · 썸네일 미리보기(유튜브 공개 미리보기 oEmbed, 포인트 안 씀)
import { useEffect, useState } from "react";
import { Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { W } from "./ui";
import { useSpace } from "./Space";
import { saveSetlist, type Setlist } from "./data";

export type YtKind = "empty" | "playlist" | "video" | "other" | "bad";
export const ytNormalize = (raw: string) => { const t = raw.trim(); return !t ? "" : /^https?:\/\//.test(t) ? t : `https://${t}`; };
export function ytKind(raw: string): YtKind {
  const t = raw.trim();
  if (!t) return "empty";
  let u: URL;
  try { u = new URL(ytNormalize(t)); } catch { return "bad"; }
  const h = u.hostname.toLowerCase();
  if (!(h === "youtu.be" || h === "youtube.com" || h.endsWith(".youtube.com"))) return "bad";
  if (u.searchParams.get("list")) return "playlist";
  const seg = u.pathname.split("/").filter(Boolean);
  if (h === "youtu.be" && seg.length) return "video";
  if (u.searchParams.get("v")) return "video";
  if (["shorts", "live", "embed"].includes(seg[0] || "") && seg.length > 1) return "video";
  return "other";
}
export const openYoutube = (link: string) => window.open(ytNormalize(link), "_blank", "noopener,noreferrer");

// 유튜브 공식 모양: 빨강 #FF0033 둥근 네모 + 흰 삼각형(링크 없으면 회색)
export function YoutubeIcon({ h = 24, grey }: { h?: number; grey?: boolean }) {
  return (
    <svg width={h * 1.42} height={h} viewBox="0 0 142 100" aria-hidden>
      <rect width="142" height="100" rx="24" fill={grey ? "#C9CED6" : "#FF0033"} />
      <path d="M57 30 L95 50 L57 70 Z" fill="#fff" />
    </svg>
  );
}

export function YoutubeButton({ link, canEdit, onAddLink, h = 26 }: { link: string; canEdit: boolean; onAddLink: () => void; h?: number }) {
  const has = !!link.trim();
  return (
    <span className="inline-flex items-center">
      <button type="button" title={has ? "유튜브에서 열기" : canEdit ? "유튜브 링크 넣기" : "추가된 Youtube 링크가 없어요"}
        onClick={() => (has ? openYoutube(link) : canEdit ? onAddLink() : toast("추가된 Youtube 링크가 없어요"))}
        className="rounded-xl p-2 transition hover:bg-black/5"><YoutubeIcon h={h} grey={!has} /></button>
      {has && canEdit && <button type="button" title="유튜브 링크 바꾸기" onClick={onAddLink} className="rounded-lg p-1.5 hover:bg-black/5"><Pencil className="h-4 w-4" style={{ color: W.muted }} /></button>}
    </span>
  );
}

// 곡 이름 옆 작은 빨간 아이콘(곡마다 넣은 영상)
export function SongYt({ link }: { link?: string }) {
  if (!link?.trim()) return null;
  return <span role="button" tabIndex={0} title="영상 열기" onClick={(e) => { e.stopPropagation(); openYoutube(link); }} className="ml-1.5 inline-flex shrink-0 cursor-pointer align-middle"><YoutubeIcon h={14} /></span>;
}

type Info = { title: string; author: string; thumb: string };
async function fetchInfo(link: string): Promise<Info | null> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(link)}&format=json`);
    if (!r.ok) return null;
    const m = await r.json();
    const t = String(m.title || "").trim();
    return t ? { title: t, author: String(m.author_name || "").trim(), thumb: String(m.thumbnail_url || "").trim() } : null;
  } catch { return null; }
}

function LinkInput({ current, busy, hint, onSave }: { current: string; busy: boolean; hint: string; onSave: (link: string) => void }) {
  const [v, setV] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [loading, setLoading] = useState(false);
  const t = v.trim(); const kind = ytKind(t);
  useEffect(() => {
    setInfo(null);
    if (kind === "empty" || kind === "bad") return;
    let off = false;
    setLoading(true);
    const id = setTimeout(() => { void fetchInfo(ytNormalize(t)).then((x) => { if (!off) { setInfo(x); setLoading(false); } }); }, 350);
    return () => { off = true; clearTimeout(id); };
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const paste = async () => {
    try { const x = (await navigator.clipboard.readText()).trim(); if (!x) return toast("복사한 주소가 없어요"); setV(x); }
    catch { toast("붙여넣기를 못 했어요. 칸에 직접 붙여넣어 주세요"); }
  };
  return (
    <div>
      {current ? (
        <>
          <p className="text-[14px] font-bold" style={{ color: W.muted }}>지금 넣은 링크</p>
          <p className="mt-1.5 truncate rounded-xl px-3 py-2.5 text-[14px]" style={{ background: W.field, color: W.sub }}>{current}</p>
          <p className="mt-3.5 text-[14px] font-bold" style={{ color: W.muted }}>새 링크</p>
        </>
      ) : <p className="text-[14px]" style={{ color: W.sub }}>{hint}</p>}
      <div className="mt-1.5 flex gap-2">
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Youtube 링크를 붙여넣거나 직접 써 주세요" inputMode="url"
          className="h-12 min-w-0 flex-1 rounded-xl px-3.5 text-[15px] outline-none" style={{ background: W.field, boxShadow: kind === "bad" ? "inset 0 0 0 1.5px #F04452" : undefined }} />
        {t ? <button type="button" onClick={() => setV("")} aria-label="지우기" className="rounded-xl px-2" style={{ color: W.muted }}><X className="h-4 w-4" /></button>
          : <button type="button" onClick={() => void paste()} className="h-12 shrink-0 rounded-xl px-4 text-[14px] font-bold" style={{ background: W.bg }}>붙여넣기</button>}
      </div>
      {kind === "bad" && <p className="mt-2 text-[14px] font-semibold leading-relaxed text-[#F04452]">Youtube 링크가 아니에요. Youtube에서 [공유] → [링크 복사]를 눌러 다시 붙여넣어 주세요</p>}
      {kind !== "empty" && kind !== "bad" && (
        <>
          {loading ? <div className="mt-3 flex h-[74px] items-center justify-center rounded-2xl text-[14px]" style={{ background: W.field, color: W.muted }}>제목을 가져오는 중...</div>
            : info ? (
              <div className="mt-3 flex items-center gap-3 rounded-2xl p-2.5" style={{ background: W.field }}>
                {info.thumb && <img src={info.thumb} alt="" className="h-[54px] w-[96px] shrink-0 rounded-lg object-cover" />}
                <span className="min-w-0"><span className="line-clamp-2 block text-[14px] font-bold">{info.title}</span>{info.author && <span className="block truncate text-[12.5px]" style={{ color: W.muted }}>{info.author}</span>}</span>
              </div>
            ) : <p className="mt-3 rounded-xl p-3 text-[14px] leading-relaxed" style={{ background: W.field, color: W.sub }}>제목을 못 가져왔어요. 비공개면 팀원이 못 열어요. Youtube에서 공개나 일부 공개로 바꿔 주세요</p>}
          <button type="button" disabled={busy} onClick={() => onSave(ytNormalize(t))} className="mt-3.5 h-[52px] w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-50" style={{ background: W.ink }}>
            {busy ? "저장하는 중..." : !loading && !info ? "그래도 이 링크 넣기" : "이 링크 넣기"}
          </button>
        </>
      )}
      {current && <button type="button" disabled={busy} onClick={() => onSave("")} className="mx-auto mt-2 block px-3 py-2 text-[14px] font-bold text-[#F04452]">링크 빼기</button>}
    </div>
  );
}

export function YtLinkDialog({ sl, open, onClose, tab0 = 0 }: { sl: Setlist; open: boolean; onClose: () => void; tab0?: 0 | 1 }) {
  const s = useSpace();
  const [tab, setTab] = useState<0 | 1>(tab0);
  const [song, setSong] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setTab(tab0); setSong(null); } }, [open, tab0]);
  if (!open) return null;
  const save = async (patch: Partial<Setlist>, msg: string, close: boolean) => {
    setBusy(true);
    try {
      const n = { ...sl, ...patch };
      await saveSetlist(s.space, { title: n.title, when: n.when, songs: n.songs, who: n.who, playlist: n.playlist }, sl.id);
      toast(msg);
      if (close) onClose(); else setSong(null);
    } catch (e) { console.error("[유튜브 링크] 저장 실패", e); toast("저장하지 못했어요. 다시 해 주세요"); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-[440px] overflow-y-auto rounded-3xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2"><YoutubeIcon h={22} /><h3 className="text-[19px] font-extrabold">Youtube 링크 넣기</h3></div>
        <div className="mt-4 grid grid-cols-2 rounded-2xl p-1" style={{ background: W.field }}>
          {(["일괄 추가하기", "곡마다 추가하기"] as const).map((l, i) => (
            <button key={l} type="button" onClick={() => { setTab(i as 0 | 1); setSong(null); }} className="flex h-11 items-center justify-center gap-1.5 rounded-xl text-[15px] font-bold"
              style={tab === i ? { background: W.ink, color: "#fff" } : { color: W.sub }}>
              {l}{i === 0 && <span className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-white" style={{ background: "#FF0033" }}>추천</span>}
            </button>
          ))}
        </div>
        <div className="mt-5">
          {tab === 0 ? (
            <LinkInput key="pl" current={sl.playlist} busy={busy} hint="Youtube 재생목록의 [공유] → [링크 복사] 뒤 붙여넣어 주세요"
              onSave={(l) => void save({ playlist: l }, l ? "Youtube 링크를 넣었어요. 팀원도 바로 들을 수 있어요" : "Youtube 링크를 뺐어요", true)} />
          ) : song === null ? (
            sl.songs.length === 0 ? <p className="py-5 text-center text-[15px]" style={{ color: W.sub }}>콘티에 곡이 없어요</p> : (
              <>
                <p className="text-[14px]" style={{ color: W.sub }}>곡마다 영상 하나씩 넣어요</p>
                <div className="mt-2">
                  {sl.songs.map((g, i) => (
                    <div key={i} className="flex items-center gap-2 border-b py-2.5 last:border-0" style={{ borderColor: W.line }}>
                      <span className="w-6 text-[15px] font-bold" style={{ color: W.muted }}>{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{g.title}</span>
                      {g.youtube && <button type="button" onClick={() => openYoutube(g.youtube!)} title="영상 열기"><YoutubeIcon h={16} /></button>}
                      <button type="button" onClick={() => setSong(i)} className="h-9 rounded-lg px-3 text-[14px] font-bold" style={{ background: W.bg }}>{g.youtube ? "바꾸기" : "넣기"}</button>
                    </div>
                  ))}
                </div>
              </>
            )
          ) : (
            <>
              <p className="mb-3 text-[16px] font-bold">{song + 1}. {sl.songs[song]?.title} · 영상 링크</p>
              <LinkInput key={`song-${song}`} current={sl.songs[song]?.youtube || ""} busy={busy} hint="Youtube 영상의 [공유] → [링크 복사] 뒤 붙여넣어 주세요"
                onSave={(l) => { const i = song; const title = sl.songs[i]?.title || ""; void save({ songs: sl.songs.map((g, j) => (j === i ? { ...g, youtube: l || undefined } : g)) }, l ? `${title} 영상을 넣었어요` : `${title} 영상을 뺐어요`, false); }} />
              <button type="button" onClick={() => setSong(null)} className="mx-auto mt-1 block px-3 py-2 text-[14px] font-bold" style={{ color: W.sub }}>곡 목록으로</button>
            </>
          )}
        </div>
        <button type="button" onClick={onClose} className="mx-auto mt-2 block px-3 py-2 text-[14px]" style={{ color: W.sub }}>닫기</button>
      </div>
    </div>
  );
}
