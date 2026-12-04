import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { ArrowLeft, BookOpen, Music, Play, X } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../firebase";
import { fetchPublishedBulletin } from "../../../utils/fetchPublishedBulletin";
import { isCustomBulletinTemplate } from "../../../utils/bulletinTemplates";
import { resolveEffectiveTemplateId, isCustomDesignFreePeriod, type CustomDesignConfig } from "../../../utils/customDesignAccess";
import { BulletinMenu } from "./BulletinMenu";

// 이번 주 찬양 화면(2026-12-03) — /view/:id/praise
// 주보 "찬양 영상 미리보기" 카드를 누르면 오는 화면. 맨 위 세로형 찬양 콘티 이미지 + [바로 듣기] + [이번주 주보 보기].
// /view/{교회 계정}/praise 는 늘 가장 최근 발행 주보를 보여 주므로, 찬양팀 톡방에 링크 한 줄만 고정해 두면 매주 그 주 콘티가 나옴.
// 커스텀 디자인(warm-ivory 계열) 주보면 아이보리 화면, 기본 디자인이면 흰 바탕 + 빨간 포인트 화면으로 따로 그림.

type Hymn = { id: string; youtubeId: string; title?: string };

const youtubeHref = (v: string) => (v.startsWith("http") ? v : `https://www.youtube.com/results?search_query=${encodeURIComponent(v)}`);

// Welcome(2026-12-03): 콘티를 아직 안 올렸으면 빈 칸 대신 환영 카드를 보여 줌(4:5 세로). 디자인마다 색만 다름
function WelcomeCard({ bg, ink, accent, line, muted, radius, shadow, hasListen }: { bg: string; ink: string; accent: string; chip?: string; line: string; muted: string; radius: string; shadow?: boolean; hasListen?: boolean }) {
  return (
    <div className={`relative w-full overflow-hidden ${shadow ? "shadow-xl shadow-red-500/10 ring-1 ring-black/5" : "border"}`}
      style={{ aspectRatio: "4 / 5", background: bg, borderColor: line, borderRadius: radius }}>
      <div className="absolute inset-0 flex flex-col px-[10%] pt-[11%] pb-[9%]">
        <div className="flex items-start justify-end">
          {/* 십자가 */}
          <svg width="28" height="40" viewBox="0 0 28 40" aria-hidden="true"><rect x="11" y="0" width="6" height="40" rx="2" fill={accent} /><rect x="0" y="10" width="28" height="6" rx="2" fill={accent} /></svg>
        </div>
        <div className="mt-auto">
          <p className="text-[34px] font-black leading-[1.22] tracking-tight" style={{ color: ink }}>주일 예배에<br />오신 여러분을</p>
          <p className="text-[34px] font-black leading-[1.22] tracking-tight" style={{ color: accent }}>환영합니다</p>
          <div className="mt-5 h-px w-full" style={{ background: line }} />
          <p className="mt-4 text-[12.5px] font-semibold leading-relaxed" style={{ color: muted }}>이번 주 찬양 콘티는 준비되는 대로 이곳에 올라와요.{hasListen && <><br />아래 [바로 듣기]로 찬양을 먼저 들어 보세요.</>}</p>
        </div>
      </div>
    </div>
  );
}

export function PraisePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bulletin, setBulletin] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(false);
  const [config, setConfig] = useState<CustomDesignConfig | null>(null);
  const [author, setAuthor] = useState<any>(null);

  // 디자인 판정은 성도 주보 화면(BulletinView)과 같은 규칙: 무료 기간이면 고른 디자인, 이후엔 요금제 확인
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const b = id ? await fetchPublishedBulletin(id) : null;
      let cfg: CustomDesignConfig = {};
      let u: any = null;
      if (b && isCustomBulletinTemplate(b.bulletinTemplate)) {
        try { const s = await getDoc(doc(db, "settings", "customDesign")); if (s.exists()) cfg = s.data() as CustomDesignConfig; } catch { /* 기본값 */ }
        if (!isCustomDesignFreePeriod(cfg) && b.authorId) {
          try { const us = await getDoc(doc(db, "users", String(b.authorId))); if (us.exists()) u = us.data(); } catch { /* 권한 없음 → 기본 디자인 */ }
        }
      }
      if (!cancelled) { setBulletin(b); setConfig(cfg); setAuthor(u); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => { document.title = "이번 주 찬양"; }, []);

  const custom = isCustomBulletinTemplate(resolveEffectiveTemplateId({ templateId: bulletin?.bulletinTemplate, config, userData: author }));
  const conti: string = typeof bulletin?.praiseConti === "string" ? bulletin.praiseConti : "";
  const listen: string = String(bulletin?.youtubeId || "").trim();
  const hymns: Hymn[] = bulletin?.extraHymnsEnabled && Array.isArray(bulletin?.extraHymns)
    ? bulletin.extraHymns.filter((h: Hymn) => h && h.youtubeId) : [];
  const goBulletin = () => navigate(id ? `/view/${id}` : "/");
  const menu = id ? (
    <BulletinMenu bulletinId={id} churchLogo={bulletin?.churchLogo} variant="solid" accent={custom ? "#2F5C52" : "#ef4444"}
      pastoralColumnsEnabled={bulletin?.pastoralColumnsEnabled === true} officersEnabled={bulletin?.officersEnabled !== false} snsEnabled={bulletin?.snsEnabled !== false} />
  ) : null;

  const zoomView = zoom && conti && (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/90" onClick={() => setZoom(false)}>
      <button type="button" aria-label="닫기" className="fixed right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white"><X className="h-5 w-5" /></button>
      <img src={conti} alt="찬양 콘티" className="mx-auto block w-full max-w-2xl h-auto" />
    </div>
  );

  // ── 커스텀 디자인(아이보리) ─────────────────────────────
  if (custom) {
    const ACCENT = "#2F5C52", BG = "#FDFAF5", LINE = "#EEE6D4", INK = "#1F241F", MUTED = "#8a8272";
    return (
      <div className="min-h-screen flex flex-col items-center font-sans animate-in fade-in duration-700" style={{ backgroundColor: BG }}>
        <div className="w-full max-w-md min-h-screen pb-16" style={{ backgroundColor: BG }}>
          <div className="sticky top-0 z-40 backdrop-blur-md border-b" style={{ backgroundColor: "rgba(253,250,245,0.92)", borderColor: LINE }}>
            <div className="flex items-center gap-2 px-3 h-14" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
              <button type="button" onClick={goBulletin} aria-label="주보로" className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0" style={{ color: INK }}>
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="font-extrabold text-[15px] flex-1 truncate" style={{ color: INK }}>이번 주 찬양</h1>
            </div>
          </div>
          {menu}

          {loading ? (
            <div className="p-12 text-center font-bold text-sm" style={{ color: MUTED }}>불러오는 중…</div>
          ) : !bulletin ? (
            <div className="p-12 text-center font-bold text-sm" style={{ color: MUTED }}>주보를 찾을 수 없어요.</div>
          ) : (
            <>
              <div className="px-6 pt-7 pb-5 text-center border-b-2" style={{ borderColor: LINE }}>
                <p className="text-[10px] font-black tracking-[0.3em] uppercase" style={{ color: ACCENT }}>Weekly Worship</p>
                <h2 className="mt-2 text-[22px] font-black" style={{ color: INK }}>이번 주 찬양</h2>
                {bulletin.date && <p className="mt-1 text-[12px] font-semibold" style={{ color: MUTED }}>{bulletin.date}</p>}
              </div>

              <div className="px-6 pt-6">
                {conti ? (
                  <button type="button" onClick={() => setZoom(true)} className="block w-full overflow-hidden rounded-xl border" style={{ borderColor: LINE, background: "#fff" }}>
                    <img src={conti} alt="찬양 콘티" className="block w-full h-auto" />
                  </button>
                ) : (
                  <WelcomeCard bg="#F7F3EC" ink={INK} accent="#E8743B" chip="#2E5744" line={LINE} muted={MUTED} radius="0.75rem" hasListen={!!listen} />
                )}
              </div>

              <div className="px-6 pt-5 space-y-2.5">
                {listen && (
                  <a href={youtubeHref(listen)} target="_blank" rel="noreferrer"
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl text-[15px] font-black text-white shadow-sm active:opacity-80" style={{ backgroundColor: ACCENT }}>
                    <Play className="h-4 w-4 fill-current" /> 바로 듣기
                  </a>
                )}
                <button type="button" onClick={goBulletin}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl border text-[15px] font-black active:bg-black/5" style={{ borderColor: ACCENT, color: ACCENT }}>
                  <BookOpen className="h-4 w-4" /> 이번주 주보 보기
                </button>
              </div>

              {hymns.length > 0 && (
                <div className="mx-6 mt-8 border-t-2 pt-6" style={{ borderColor: LINE }}>
                  <p className="text-[10px] font-black tracking-[0.25em] uppercase mb-1" style={{ color: ACCENT }}>More</p>
                  <h3 className="text-lg font-black mb-3" style={{ color: INK }}>찬양 더보기</h3>
                  {hymns.map((h) => (
                    <a key={h.id} href={`https://www.youtube.com/watch?v=${h.youtubeId}`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-3 border-b py-3" style={{ borderColor: "#F0EDE9" }}>
                      <img src={`https://img.youtube.com/vi/${h.youtubeId}/mqdefault.jpg`} alt="" className="h-12 w-[85px] shrink-0 rounded-lg object-cover" />
                      <span className="flex-1 min-w-0 text-[13px] font-bold line-clamp-2" style={{ color: INK }}>{h.title || "찬양 영상"}</span>
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        {zoomView}
      </div>
    );
  }

  // ── 기본 디자인(흰 바탕 + 빨간 포인트) ─────────────────────
  return (
    <div className="min-h-screen flex flex-col items-center font-sans animate-in fade-in duration-700 bg-slate-100">
      <div className="w-full max-w-md min-h-screen pb-16 bg-gradient-to-b from-rose-50 via-white to-white">
        <div className="sticky top-0 z-40 backdrop-blur-md border-b border-rose-100/70 bg-white/85">
          <div className="flex items-center gap-2 px-3 h-14" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
            <button type="button" onClick={goBulletin} aria-label="주보로" className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0 text-gray-800">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-extrabold text-[15px] flex-1 truncate text-gray-900">이번 주 찬양</h1>
          </div>
        </div>
        {menu}

        {loading ? (
          <div className="p-12 text-center font-bold text-sm text-gray-400">불러오는 중…</div>
        ) : !bulletin ? (
          <div className="p-12 text-center font-bold text-sm text-gray-400">주보를 찾을 수 없어요.</div>
        ) : (
          <div className="px-4 pt-6">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[10px] font-black tracking-[0.2em] text-red-500 uppercase">
                <Music className="h-3 w-3" /> Weekly Worship
              </span>
              <h2 className="mt-2.5 text-[22px] font-black text-gray-900">이번 주 찬양</h2>
              {bulletin.date && <p className="mt-0.5 text-[12px] font-semibold text-gray-400">{bulletin.date}</p>}
            </div>

            <div className="mt-5">
              {conti ? (
                <button type="button" onClick={() => setZoom(true)} className="block w-full overflow-hidden rounded-[1.75rem] bg-white shadow-xl shadow-red-500/10 ring-1 ring-black/5">
                  <img src={conti} alt="찬양 콘티" className="block w-full h-auto" />
                </button>
              ) : (
                <WelcomeCard bg="#FFFFFF" ink="#111827" accent="#ef4444" chip="#111827" line="#F1F5F9" muted="#9ca3af" radius="1.75rem" shadow hasListen={!!listen} />
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5">
              {listen && (
                <a href={youtubeHref(listen)} target="_blank" rel="noreferrer"
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 text-[15px] font-black text-white shadow-lg shadow-red-500/25 active:scale-[0.98] transition-transform">
                  <Play className="h-4 w-4 fill-current" /> 바로 듣기
                </a>
              )}
              <button type="button" onClick={goBulletin}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-black text-gray-800 ring-1 ring-gray-200 active:scale-[0.98] transition-transform">
                <BookOpen className="h-4 w-4 text-red-500" /> 이번주 주보 보기
              </button>
            </div>

            {hymns.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-3 px-1 text-[13px] font-black text-gray-500">찬양 더보기 {hymns.length}곡</h3>
                <div className="space-y-2">
                  {hymns.map((h) => (
                    <a key={h.id} href={`https://www.youtube.com/watch?v=${h.youtubeId}`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-black/5 active:scale-[0.99] transition-transform">
                      <img src={`https://img.youtube.com/vi/${h.youtubeId}/mqdefault.jpg`} alt="" className="h-12 w-[85px] shrink-0 rounded-xl object-cover" />
                      <span className="flex-1 min-w-0 text-[13px] font-bold text-gray-800 line-clamp-2">{h.title || "찬양 영상"}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {zoomView}
    </div>
  );
}
