import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { ArrowLeft, BookOpen, Instagram, AtSign, Youtube, Share2, ArrowUpRight } from "lucide-react";
import { fetchPublishedBulletin } from "../../../utils/fetchPublishedBulletin";
import { BulletinMenu } from "./BulletinMenu";
import { BandIcon } from "../../components/BandIcon";

// 메뉴 > 교회 SNS · 유튜브. LocationPage.tsx와 동일한 패턴(독립 라우트, 자체 데이터
// 로딩, 템플릿별 테마)으로 만들었다. 각 SNS 링크는 비워두면 그 항목만 안 보이고,
// 전부 비어있으면 안내 문구만 보여준다.

type Theme = { pageBg: string; headerBg: string; line: string; ink: string; muted: string; accent: string; label: string; cardBg: string; flat: boolean };

const THEMES: Record<string, Theme> = {
  default: { pageBg: "#f1f5f9", headerBg: "rgba(241,245,249,0.92)", line: "#e2e8f0", ink: "#0f172a", muted: "#64748b", accent: "#2563eb", label: "#3b82f6", cardBg: "#ffffff", flat: false },
  "warm-ivory": { pageBg: "#FDFAF5", headerBg: "rgba(253,250,245,0.92)", line: "#EEE6D4", ink: "#1F241F", muted: "#8a8272", accent: "#2F5C52", label: "#B5924A", cardBg: "#ffffff", flat: true },
  "warm-ivory-open": { pageBg: "#FDFAF5", headerBg: "rgba(253,250,245,0.92)", line: "#EEE6D4", ink: "#1F241F", muted: "#8a8272", accent: "#2F5C52", label: "#B5924A", cardBg: "#ffffff", flat: true },
};

function normalizeLink(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
}

// 주소에서 보여 줄 계정 이름 꺼내기(2026-12-06): instagram.com/abc → @abc, threads.net/@abc → @abc, youtube.com/@abc → @abc
function handleOf(url: string): string {
  try {
    const u = new URL(url);
    const seg = u.pathname.split("/").filter(Boolean);
    const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
    if (host.includes("instagram.com") && seg[0]) return `@${seg[0]}`;
    if (host.includes("threads.") && seg[0]) return seg[0].startsWith("@") ? seg[0] : `@${seg[0]}`;
    if (host.includes("youtube.com") && seg[0]?.startsWith("@")) return seg[0];
    if (host.includes("blog.naver.com") && seg[0]) return `blog.naver.com/${seg[0]}`;
    if (host.includes("band.us")) return "band.us";
    return host;
  } catch { return ""; }
}

// 채널 카드 모양(2026-12-06): 브랜드 색 아이콘 + 계정 이름 + 한 줄 설명 + 할 일 버튼(팔로우·구독·들어가기)
type Channel = { key: string; label: string; url: string; icon: React.ElementType; bg: string; desc: string; cta: string; tint: string };

export function SnsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bulletin, setBulletin] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = id ? await fetchPublishedBulletin(id) : null;
      if (!cancelled) {
        setBulletin(data);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const t = THEMES[bulletin?.bulletinTemplate as string] || THEMES.default;

  const show = bulletin?.snsEnabled !== false;
  const links: Channel[] = ([
    { key: "instagram", label: "인스타그램", url: normalizeLink(bulletin?.snsInstagram || ""), icon: Instagram,
      bg: "linear-gradient(135deg,#FEDA75 0%,#FA7E1E 25%,#D62976 55%,#962FBF 80%,#4F5BD5 100%)", tint: "#D62976", desc: "예배와 모임 사진, 소식을 올려요", cta: "팔로우하기" },
    { key: "naverBlog", label: "네이버 블로그", url: normalizeLink(bulletin?.snsNaverBlog || ""), icon: BookOpen,
      bg: "linear-gradient(135deg,#19CE60,#03A94D)", tint: "#03A94D", desc: "설교 요약과 교회 이야기를 글로 남겨요", cta: "이웃 추가하기" },
    { key: "band", label: "네이버 밴드", url: normalizeLink(bulletin?.snsBand || ""), icon: BandIcon,
      bg: "linear-gradient(135deg,#2BDB6B,#06B350)", tint: "#06B350", desc: "공지와 일정을 함께 나눠요", cta: "밴드 가입하기" },
    { key: "threads", label: "쓰레드", url: normalizeLink(bulletin?.snsThreads || ""), icon: AtSign,
      bg: "linear-gradient(135deg,#3a3a3a,#000)", tint: "#111111", desc: "짧은 묵상과 소식을 나눠요", cta: "팔로우하기" },
  ] as Channel[]).filter((l) => l.url);
  const youtubeUrl = normalizeLink(bulletin?.youtubeChannelUrl || "");
  const hasAny = links.length > 0 || !!youtubeUrl;

  return (
    <div className="min-h-screen flex flex-col items-center font-sans animate-in fade-in duration-700" style={{ backgroundColor: t.pageBg }}>
      <div className="w-full max-w-md min-h-screen pb-16" style={{ backgroundColor: t.pageBg }}>
        <div className="sticky top-0 z-40 backdrop-blur-md border-b" style={{ backgroundColor: t.headerBg, borderColor: t.line }}>
          <div className="flex items-center gap-2 px-3 h-14" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
            <button
              type="button"
              onClick={() => navigate(id ? `/view/${id}` : "/")}
              aria-label="홈으로"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 transition-colors shrink-0"
              style={{ color: t.ink }}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-extrabold text-[15px] flex-1 truncate" style={{ color: t.ink }}>교회 SNS · 유튜브</h1>
          </div>
        </div>

        {id && <BulletinMenu bulletinId={id} churchLogo={bulletin?.churchLogo} variant="solid" accent={t.accent} pastoralColumnsEnabled={bulletin?.pastoralColumnsEnabled === true} officersEnabled={bulletin?.officersEnabled !== false} snsEnabled={bulletin?.snsEnabled !== false} />}

        {loading ? (
          <div className="p-12 text-center font-bold text-sm" style={{ color: t.muted }}>불러오는 중…</div>
        ) : !bulletin ? (
          <div className="p-12 text-center font-bold text-sm" style={{ color: t.muted }}>주보를 찾을 수 없습니다.</div>
        ) : !show || !hasAny ? (
          <div className="p-12 text-center font-bold text-sm" style={{ color: t.muted }}>
            <Share2 className="w-8 h-8 mx-auto mb-3 opacity-40" />
            등록된 SNS·유튜브 채널이 없습니다.
          </div>
        ) : (
          <div className={`animate-in fade-in duration-500 ${t.flat ? "px-5 py-7" : "p-4"}`}>
            <div className="mb-5 px-1">
              <p className="text-[10px] font-black tracking-[0.22em] uppercase" style={{ color: t.label }}>Channels</p>
              <h2 className="text-[20px] font-black mt-0.5" style={{ color: t.ink }}>교회 SNS · 유튜브</h2>
              <p className="mt-1 text-[13px]" style={{ color: t.muted }}>주중에도 교회 소식을 만나 보세요</p>
            </div>

            {/* 채널 목록(2026-12-06 다시 꾸밈): 테두리 없는 흰 카드 + 은은한 그림자, 왼쪽 브랜드 아이콘, 오른쪽 동그란 화살표 */}
            <div className="space-y-2.5">
              {[
                ...(youtubeUrl ? [{
                  key: "youtube", label: bulletin.youtubeChannelName || "유튜브", sub: handleOf(youtubeUrl).startsWith("@") ? `YouTube · ${handleOf(youtubeUrl)}` : "YouTube · 설교와 예배 다시 보기",
                  url: youtubeUrl, thumb: bulletin.youtubeChannelThumbnail as string | undefined, icon: Youtube as React.ElementType, bg: "#FF0000",
                }] : []),
                ...links.map((l) => ({ key: l.key, label: l.label, sub: handleOf(l.url) || l.desc, url: l.url, thumb: undefined as string | undefined, icon: l.icon, bg: l.bg })),
              ].map((c) => {
                const Icon = c.icon;
                return (
                  <a key={c.key} href={c.url} target="_blank" rel="noopener noreferrer"
                    className="group flex items-center gap-3.5 rounded-[22px] p-3 pr-3.5 transition-all active:scale-[0.98] hover:-translate-y-0.5"
                    style={{ backgroundColor: t.cardBg, boxShadow: "0 1px 2px rgba(15,23,42,0.04), 0 6px 20px rgba(15,23,42,0.06)" }}>
                    {c.thumb ? (
                      <img src={c.thumb} alt="" className="h-12 w-12 rounded-[14px] object-cover shrink-0" />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px]" style={{ background: c.bg }}>
                        <Icon className="h-[22px] w-[22px] text-white" style={{ color: "#fff" }} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-extrabold tracking-[-0.01em]" style={{ color: t.ink }}>{c.label}</span>
                      <span className="mt-0.5 block truncate text-[12.5px]" style={{ color: t.muted }}>{c.sub}</span>
                    </span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors" style={{ backgroundColor: t.pageBg, color: t.ink }}>
                      <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
