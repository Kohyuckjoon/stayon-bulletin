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

// 예배별 탭 · 공개 시간(2026-12-08). 시간 값은 서울 시간 "YYYY-MM-DDTHH:mm"
type PraiseTabDoc = { id?: string; name?: string; conti?: string; youtubeId?: string; from?: string; until?: string };
type TabView = { key: string; name: string; conti: string; listen: string; pendingAt: number };
const kstMs = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00+09:00`).getTime() : 0);
// 주보 날짜 다음 날 0시(서울 시간): 예배별 탭이 저절로 꺼지는 때
const tabsOffAt = (date?: string) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00+09:00`).getTime() + 86400000 : Number.POSITIVE_INFINITY);
const openLabel = (ms: number) => new Date(ms).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" });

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

// 이미지 자리 먼저 잡기(2026-12-15): 콘티가 받아지기 전엔 4:5 칸에 연한 깜빡임 → 다 받아지면 부드럽게 나타남
// (예전엔 받아지기 전 높이가 0이라 빈 화면이다가 툭 튀어나왔음). 탭을 바꾸면 key 로 새로 그림
function FadeImg({ src, alt, ph }: { src: string; alt: string; ph: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="relative w-full" style={ok ? undefined : { aspectRatio: "4 / 5" }}>
      {/* 깜빡임 없이 고정된 연한 칸(2026-12-15) → 이미지는 천천히 스며들듯 나타남 */}
      <div className="absolute inset-0" style={{ background: ph }} />
      <img src={src} alt={alt} onLoad={() => setOk(true)}
        ref={(el) => { if (el && el.complete && el.naturalWidth > 0 && !ok) setOk(true); }}
        className={`block w-full h-auto transition-opacity duration-[1000ms] ease-out ${ok ? "relative opacity-100" : "absolute inset-0 opacity-0"}`} />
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
  const [tabKey, setTabKey] = useState("main");
  // 공개 시간·콘티 기한이 지나면 열어 둔 화면도 저절로 바뀌게 30초마다 시각 갱신
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);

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
  // 콘티 기한(2026-12-08): 인스타에서 적용한 콘티는 그 날짜 다음 날 0시(서울)까지만 → 지나면 Welcome 이미지(없으면 기본 환영 카드)
  const contiUntil = Number(bulletin?.praiseContiUntil) || 0;
  const baseConti: string = typeof bulletin?.praiseConti === "string" && !(contiUntil && now >= contiUntil) ? bulletin.praiseConti : "";
  const baseListen: string = String(bulletin?.youtubeId || "").trim();
  const welcome: string = typeof bulletin?.praiseWelcome === "string" ? bulletin.praiseWelcome : "";
  // 예배별 탭(2026-12-08): 켜져 있고 주보 날짜 다음 날 0시 전이면, "언제까지"가 안 지난 탭만. 탭이 하나도 없으면 예전처럼 한 화면
  const extraTabs: TabView[] = bulletin?.praiseTabsEnabled === true && now < tabsOffAt(bulletin?.date) && Array.isArray(bulletin?.praiseTabs)
    ? (bulletin.praiseTabs as PraiseTabDoc[])
        .filter((t) => (t?.name || t?.conti || t?.youtubeId) && !(kstMs(t.until) && now >= kstMs(t.until)))
        .map((t, i) => ({ key: String(t.id || `t${i}`), name: String(t.name || "").trim() || `예배 ${i + 2}`, conti: String(t.conti || ""), listen: String(t.youtubeId || "").trim(), pendingAt: kstMs(t.from) > now ? kstMs(t.from) : 0 }))
    : [];
  const tabs: TabView[] = extraTabs.length
    ? [{ key: "main", name: String(bulletin?.praiseMainTabName || "").trim() || "주일 예배", conti: baseConti, listen: baseListen, pendingAt: 0 }, ...extraTabs]
    : [];
  const curTab = tabs.find((t) => t.key === tabKey) || tabs[0];
  const conti: string = curTab ? curTab.conti : baseConti;
  const listen: string = curTab ? curTab.listen : baseListen;
  const pendingAt = curTab ? curTab.pendingAt : 0;
  // 찬양팀 연습용 링크(2026-12-16) — 모두에게 보임. 예배별 탭이 있으면 첫 탭(주일 예배)에서만
  const teamRaw: string = bulletin?.praiseTeamEnabled !== true || (curTab && curTab.key !== "main") ? "" : String(bulletin?.praiseTeamLink || "").trim();
  const teamLink: string = teamRaw ? (/^https?:\/\//i.test(teamRaw) ? teamRaw : `https://${teamRaw}`) : "";
  // 탭 줄 · 공개 전 안내 · Welcome 이미지(두 디자인이 색만 다르게 씀)
  const tabBar = (accent: string, line: string, ink: string) => tabs.length > 0 && (
    <div className="flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
      {tabs.map((t) => {
        const on = t.key === (curTab?.key || "main");
        return (
          <button key={t.key} type="button" onClick={() => setTabKey(t.key)}
            className="shrink-0 rounded-full px-4 h-10 text-[14px] font-black border transition-colors"
            style={on ? { background: accent, borderColor: accent, color: "#fff" } : { background: "#fff", borderColor: line, color: ink }}>
            {t.name}{t.pendingAt > 0 && <span className="ml-1 text-[11px] font-bold opacity-80">· 공개 전</span>}
          </button>
        );
      })}
    </div>
  );
  const pendingBox = (accent: string, line: string, ink: string, muted: string, radius: string) => (
    <div className="w-full flex flex-col items-center justify-center text-center border px-6" style={{ aspectRatio: "4 / 5", borderColor: line, borderRadius: radius, background: "#fff" }}>
      <p className="text-[11px] font-black tracking-[0.25em] uppercase" style={{ color: accent }}>Coming Soon</p>
      <p className="mt-3 text-[20px] font-black break-keep" style={{ color: ink }}>{curTab?.name} 콘티는<br />곧 공개돼요</p>
      <p className="mt-3 text-[14px] font-bold" style={{ color: accent }}>{openLabel(pendingAt)}에 공개돼요</p>
      <p className="mt-1 text-[12px]" style={{ color: muted }}>시간이 되면 이 화면에 바로 나와요.</p>
    </div>
  );
  const welcomeImg = (radius: string, line: string) => (
    <div className="w-full overflow-hidden border" style={{ borderRadius: radius, borderColor: line, background: "#fff" }}>
      <FadeImg key={welcome} src={welcome} alt="환영합니다" ph="#F1F5F9" />
    </div>
  );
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

              {tabs.length > 0 && <div className="px-6 pt-5">{tabBar(ACCENT, LINE, INK)}</div>}
              <div className={tabs.length > 0 ? "px-6 pt-3" : "px-6 pt-6"}>
                {pendingAt > 0 ? pendingBox(ACCENT, LINE, INK, MUTED, "0.75rem") : conti ? (
                  <button type="button" onClick={() => setZoom(true)} className="block w-full overflow-hidden rounded-xl border" style={{ borderColor: LINE, background: "#fff" }}>
                    <FadeImg key={conti} src={conti} alt="찬양 콘티" ph="#F3EEE4" />
                  </button>
                ) : (
                  welcome ? welcomeImg("0.75rem", LINE) : <WelcomeCard bg="#F7F3EC" ink={INK} accent="#E8743B" chip="#2E5744" line={LINE} muted={MUTED} radius="0.75rem" hasListen={!!listen} />
                )}
              </div>

              <div className="px-6 pt-5 space-y-2.5">
                {listen && !pendingAt && (
                  <a href={youtubeHref(listen)} target="_blank" rel="noreferrer"
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl text-[15px] font-black text-white shadow-sm active:opacity-80" style={{ backgroundColor: ACCENT }}>
                    <Play className="h-4 w-4 fill-current" /> 바로 듣기
                  </a>
                )}
                {teamLink && (
                  <a href={teamLink} target="_blank" rel="noreferrer"
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl border text-[15px] font-black active:bg-black/5" style={{ borderColor: ACCENT, color: ACCENT }}>
                    <span aria-hidden>🎸</span> 찬양팀 연습용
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

            {tabs.length > 0 && <div className="mt-5">{tabBar("#ef4444", "#F1F5F9", "#111827")}</div>}
            <div className={tabs.length > 0 ? "mt-3" : "mt-5"}>
              {pendingAt > 0 ? pendingBox("#ef4444", "#F1F5F9", "#111827", "#9ca3af", "1.75rem") : conti ? (
                <button type="button" onClick={() => setZoom(true)} className="block w-full overflow-hidden rounded-[1.75rem] bg-white shadow-xl shadow-red-500/10 ring-1 ring-black/5">
                  <FadeImg key={conti} src={conti} alt="찬양 콘티" ph="#F1F5F9" />
                </button>
              ) : (
                welcome ? welcomeImg("1.75rem", "#F1F5F9") : <WelcomeCard bg="#FFFFFF" ink="#111827" accent="#ef4444" chip="#111827" line="#F1F5F9" muted="#9ca3af" radius="1.75rem" shadow hasListen={!!listen} />
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5">
              {listen && !pendingAt && (
                <a href={youtubeHref(listen)} target="_blank" rel="noreferrer"
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 text-[15px] font-black text-white shadow-lg shadow-red-500/25 active:scale-[0.98] transition-transform">
                  <Play className="h-4 w-4 fill-current" /> 바로 듣기
                </a>
              )}
              {teamLink && (
                <a href={teamLink} target="_blank" rel="noreferrer"
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-black text-gray-800 ring-1 ring-gray-200 active:scale-[0.98] transition-transform">
                  <span aria-hidden>🎸</span> 찬양팀 연습용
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
