import { useState, useEffect, useRef } from "react";
import { useSmoothNavigate as useNavigate, preloadAdminPages } from "../../utils/smoothNavigate"; // 관리자 화면 사이 부드러운 이동(2026-11-25)
import { PromoPopup } from "../components/PromoPopup";
import { auth, db } from "../../firebase";
import { KakaoChannelButton } from "../components/KakaoChannelButton";
import { AnimatePresence, motion } from "framer-motion";
import {
  doc, getDoc, updateDoc, serverTimestamp, collection, query,
  where, orderBy, getDocs, limit, writeBatch, addDoc, setDoc
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { QuickMenu } from "../components/QuickMenu";
import { isOperatorEmail } from "../../utils/operator"; // 운영자 대신 편집(2026-11-30)
import { actingUid, isActingShared, setActingUid, fetchSharedWithMe, type SharedAccount } from "../../utils/actingAccount"; // 편집 공유(2026-11-29)
import { ShareEditorsDialog } from "../components/ShareEditorsDialog";
import { getChurchSitesByOwner } from "../../utils/churchSite"; // 편집자: 공유해 준 계정의 홈페이지 여부(2026-12-02)
import { SidebarItem } from "../components/EditorSidebar"; // 교회 이름에 마우스 올리면 로그아웃 메뉴
import {
  Plus, FileText, History as HistoryIcon, LogOut, Calendar, Eye, Pencil, Smartphone, Download, Send,
  CheckCircle2, Check, BookOpen, Globe, Copy, Zap, ChevronRight, ShieldCheck, Lock, Megaphone,
  X, Sparkles, Youtube, ExternalLink, ChevronLeft, Briefcase, ChevronDown, MapPin, Music2,
  Clapperboard, Users, ImagePlus, HeartHandshake, Settings, MoreHorizontal,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "../components/ui/dialog";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "../components/ui/dropdown-menu";
import { QRCodeSVG } from "qrcode.react";
import { QrPosterDialog } from "../components/QrPosterDialog"; // QR 포스터 저장(2026-12-11)
import { toast } from "sonner";
import { useJobBoardEnabled } from "../../hooks/useJobBoardEnabled";
import { useFeatureUpdateNotice } from "../../hooks/useFeatureUpdateNotice";
import { calculateDaysLeft, getPlanTierMeta, hasTierOrAbove } from "../../utils/subscriptionTier";

export function AdminDashboard() {
  const navigate = useNavigate();
  // 교회 홈페이지 편집 화면은 새 탭으로(2026-11-25). opener를 남겨 열어야 이 탭의 로그인이 새 탭에 이어짐(noopener 금지).
  // 팝업이 막히면 이 탭에서 엶
  const openBuilder = (path: string) => { if (!window.open(path, "_blank")) navigate(path); };
  useEffect(() => { preloadAdminPages(); }, []);
  const { enabled: jobBoardEnabled } = useJobBoardEnabled();
  const { message: featureUpdateMessage, show: showFeatureUpdate } = useFeatureUpdateNotice();
  const [noticeMarqueeNeeded, setNoticeMarqueeNeeded] = useState(true);
  const [noticeSweepDuration, setNoticeSweepDuration] = useState(10);
  const noticeContainerRef = useRef<HTMLDivElement>(null);
  const noticeTextRef = useRef<HTMLSpanElement>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [showWelcomeDialog, setShowWelcomeDialog] = useState(false); // 팝업 이름 변경 (신규 유저 환영)
  const [showTrialDialog, setShowTrialDialog] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [daysLeft, setDaysLeft] = useState<number | null>(null);
  const [recentBulletins, setRecentBulletins] = useState<any[]>([]);
  const [publishedBulletin, setPublishedBulletin] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showNoticeBanner, setShowNoticeBanner] = useState(true);
  
  const [bannerNotices, setBannerNotices] = useState<any[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  // 왼쪽 공지사항 카드 슬라이드를 위한 전용 인덱스 상태 추가
  const [noticeCardIndex, setNoticeCardIndex] = useState(0);

  // 우측 카드에 표시할 최대 3개의 공지사항 목록을 관리할 상태 추가
  const [cardNotices, setCardNotices] = useState<any[]>([]);

  // 좌측 배너 타이머를 제어하기 위한 타이머 레퍼런스(ref) 추가
  const bannerTimerRef = useRef<NodeJS.Timeout | null>(null);

  const isExpired = daysLeft !== null && daysLeft <= 0;
  // 왼쪽 사이드바가 맨 아래 푸터와 겹치지 않게(2026-11-29): 푸터가 화면에 올라오면 사이드바 높이를 푸터 위까지로 줄임(안은 스크롤)
  // (2026-12-22) 예전엔 footer가 올라오면 메뉴 높이를 줄여서 아래가 잘렸음 →
  // 이제 높이는 그대로 두고, footer가 올라오는 만큼 메뉴를 같이 위로 밀어 올림(잘리는 곳 없음)
  const sideRef = useRef<HTMLElement>(null);
  const [sideTop, setSideTop] = useState(84);
  useEffect(() => {
    const calc = () => {
      const f = document.querySelector("footer");
      const fTop = f ? f.getBoundingClientRect().top : Infinity;
      const h = Math.min(sideRef.current?.scrollHeight ?? 0, window.innerHeight - 100);
      setSideTop(Math.min(84, fTop - 16 - h));
    };
    calc();
    window.addEventListener("scroll", calc, { passive: true });
    window.addEventListener("resize", calc);
    // 주보 목록이 늦게 불러와져 페이지 길이가 바뀌어도 다시 계산
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(calc) : null;
    ro?.observe(document.body);
    return () => { window.removeEventListener("scroll", calc); window.removeEventListener("resize", calc); ro?.disconnect(); };
  }, []);
  // 주보 편집 공유(2026-11-29): 나에게 공유된 부서 목록 · 공유 설정 창
  const [sharedWithMe, setSharedWithMe] = useState<SharedAccount[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  // 구 버전 / 새 버전 화면 고르기(2026-12-08): 오른쪽 위 버튼으로 바꾸고, 이 브라우저에 기억.
  // "old" = 오늘 배치를 바꾸기 전 카드 화면(숫자 카드 · 버튼 카드 · 게시 중 주보 · QR 순서), "new" = A안(이번 주 주보 중심) + 휴대폰 압축 화면
  // 2026-12-08 수정: 화면 버전은 "지금 들어가 있는 주보 계정"별로 따로 기억(내 계정 / 공유받은 부서 각각).
  // 공유받은 계정 문서(users/{그 교회 uid})는 규칙상 쓸 수 없어서, 내 문서 users/{내 uid}.dashUiByAccount.{주보 계정 uid} 에 저장.
  // 브라우저 기억 칸도 adminDashUi:{내 uid}:{주보 계정 uid}. 한 번도 고르지 않은 계정은 구 버전(지금까지 쓰던 화면)으로 시작
  const uiKey = () => `adminDashUi:${auth.currentUser?.uid || ""}:${actingUid()}`;
  const [uiVersion, setUiVersion] = useState<"new" | "old">(() => { try { return auth.currentUser && localStorage.getItem(uiKey()) === "new" ? "new" : "old"; } catch { return "old"; } });
  const isNew = uiVersion === "new";
  // 화면 전환(2026-12-08): 다시 그리지 않고(카드 슬라이드 · 흐르는 띠 상태 유지) 살짝 흐려졌다가 → 바뀐 배치가 아래에서 스르륵 올라옴
  const uiBodyRef = useRef<HTMLDivElement>(null);
  const uiSwitching = useRef(false);
  const pickUi = (v: "new" | "old") => {
    if (v === uiVersion || uiSwitching.current) return;
    try { if (auth.currentUser) localStorage.setItem(uiKey(), v); } catch { /* 저장 안 되면 이번만 */ }
    // 주보 계정별 기억(2026-12-08): 다른 컴퓨터·브라우저에서도 같은 화면. 내 계정 설정과 공유받은 계정 설정이 섞이지 않음
    const me = auth.currentUser?.uid;
    if (me) setDoc(doc(db, "users", me), { dashUiByAccount: { [actingUid()]: v } }, { merge: true }).catch(() => { /* 실패해도 이 브라우저에는 기억됨 */ });
    const el = uiBodyRef.current;
    if (!el || typeof el.animate !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setUiVersion(v); return; }
    uiSwitching.current = true;
    el.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 160, easing: "ease-in", fill: "forwards" })
      .finished.then(() => {
        setUiVersion(v);
        requestAnimationFrame(() => {
          el.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" })
            .finished.finally(() => { el.getAnimations().forEach((a) => a.cancel()); uiSwitching.current = false; });
        });
      }).catch(() => { setUiVersion(v); uiSwitching.current = false; });
  };
  const actingShared = isActingShared();
  // 편집자 계정(2026-12-02): 교회·부서 없이 공유받은 주보만 편집하는 계정(users/{내 uid}.accountType === "editor")
  // → 늘 공유받은 주보로 들어가고, 공유받은 주보가 하나도 없으면 안내 화면
  const [isEditorAccount, setIsEditorAccount] = useState(false);
  const [editorNoShare, setEditorNoShare] = useState(false);
  // 편집자 계정의 홈페이지 기능: 운영자가 /super 회원 목록에서 허용(websiteAllowed)해야 보임
  const [editorWebsiteAllowed, setEditorWebsiteAllowed] = useState(false);
  // 주보를 공유해 준 계정에 홈페이지가 있으면 그 홈페이지는 같이 편집 가능 → 바로가기 보임
  const [sharerHasSite, setSharerHasSite] = useState(false);
  const hideWebsite = isEditorAccount && !editorWebsiteAllowed && !sharerHasSite;
  useEffect(() => onAuthStateChanged(auth, (u) => {
    if (!u) return;
    Promise.all([
      fetchSharedWithMe(),
      getDoc(doc(db, "users", u.uid)).then((d) => {
        setEditorWebsiteAllowed(d.data()?.websiteAllowed === true);
        // 지금 들어가 있는 주보 계정의 화면 버전(구/신) 적용(2026-12-08)
        // 저장된 값 → 없으면 이 브라우저 칸 → 없으면 구 버전. (내 계정일 때만 오늘 잠깐 쓰던 dashUi 칸도 이어서 인정)
        const acting = actingUid();
        const saved = d.data()?.dashUiByAccount?.[acting] ?? (acting === u.uid ? d.data()?.dashUi : undefined);
        let local: string | null = null; try { local = localStorage.getItem(uiKey()); } catch { /* 무시 */ }
        const v = saved === "old" || saved === "new" ? saved : local === "new" ? "new" : "old";
        setUiVersion(v); try { localStorage.setItem(uiKey(), v); } catch { /* 무시 */ }
        return d.data()?.accountType === "editor";
      }).catch(() => false),
    ]).then(([list, editor]) => {
      setSharedWithMe(list);
      setIsEditorAccount(editor);
      if (editor) {
        Promise.all(list.map((x) => getChurchSitesByOwner(x.ownerUid).catch(() => [])))
          .then((r) => setSharerHasSite(r.some((sites) => sites.length > 0)));
      }
      // 공유가 해제된 부서를 아직 보고 있으면 내 계정으로 되돌림
      // 운영자는 공유 없이도 /super 회원 목록에서 교회 주보로 들어올 수 있어서 되돌리지 않음(2026-11-30)
      if (isActingShared() && !isOperatorEmail(u.email) && !list.some((x) => x.ownerUid === actingUid())) {
        setActingUid(editor && list[0] ? list[0].ownerUid : null); window.location.reload(); return;
      }
      if (editor && !isActingShared()) {
        if (list[0]) { setActingUid(list[0].ownerUid); window.location.reload(); }
        else setEditorNoShare(true);
      }
    }).catch((e) => { console.warn("[편집 공유] 공유 목록을 못 불러옴", e); setSharedWithMe([]); });
  }), []);
  const switchAccount = (owner: string | null) => { setActingUid(owner); window.location.reload(); };
  // 러브링(모금 프로젝트, 2026-12-02): /super/fundraisers 에서 허용한 교회만 버튼이 보임(이 교회 계정에 연결된 프로젝트가 있을 때)
  // 공유받은 부서 계정은 모금 관리 권한이 없어서 숨김(운영자 대신 편집은 보임)
  const [loveringIds, setLoveringIds] = useState<string[]>([]);
  useEffect(() => onAuthStateChanged(auth, (u) => {
    if (!u || (isActingShared() && !isOperatorEmail(u.email))) { setLoveringIds([]); return; }
    getDocs(query(collection(db, "fundraisers"), where("ownerUid", "==", actingUid())))
      .then((snap) => setLoveringIds(snap.docs.map((d) => d.id)))
      .catch(() => setLoveringIds([]));
  }), []);
  const openLovering = () => openBuilder(loveringIds.length === 1 ? `/admin/fundraising/${loveringIds[0]}` : "/admin/fundraising");
  const fixedViewUrl = auth.currentUser ? `${window.location.origin}/view/${actingUid()}` : "";

  const bannerSlides = [
    {
      id: "retreat",
      tag: "SPECIAL SERVICE",
      title: "수련회 준비, 스테이온 플랫폼과 함께 해보세요!",
      desc: "수련회 준비에 필요한 모든 과정을 스마트하게 해결하세요.",
      badge: "수련회 플랫폼 게시",
      link: "https://place.stayon-platform.com/",
      isExternal: true,
      icon: <Sparkles className="w-6 h-6 animate-pulse text-blue-400" />,
      buttonText: "플랫폼 바로가기",
    },
    {
      id: "youtube",
      tag: "YOUTUBE",
      title: "STAYON Youtube 채널 공식 출연!",
      desc: "사역자들을 위한 스테이온 주보 / 수련회 플랫폼 활용 가이드와 생생한 소개 영상을 확인해보세요.",
      badge: "YOUTUBE",
      link: "https://www.youtube.com/watch?v=VqkVecqG_Sg&t=258s",
      isExternal: true,
      icon: <Youtube className="w-6 h-6 animate-bounce text-red-400" />,
      buttonText: "영상 시청하기",
    },
    {
      id: "notice",
      tag: "ADMIN NOTICE",
      title: "새로운 공지사항 탭이 활성화 되었습니다.",
      desc: "교회 행정 효율화를 위한 최신 업데이트 소식을 전체 공지에서 확인해 보세요.",
      badge: "UPDATE",
      link: "/admin/notify",
      isExternal: false,
      icon: <Megaphone className="w-6 h-6 animate-bounce text-blue-400" />,
      buttonText: "공지 보러가기",
    },
    {
      id: "teams",
      tag: "PLACE PLATFORM",
      title: "외부사역팀 섭외, 스테이온 플레이스에서 한번에!",
      desc: "수련회·집회에 필요한 외부 사역팀을 스테이온 플레이스에서 손쉽게 섭외해보세요.",
      badge: "팀 섭외",
      link: "https://place.stayon-platform.com/teams",
      isExternal: true,
      icon: <Briefcase className="w-6 h-6 animate-bounce text-indigo-400" />,
      buttonText: "사역팀 섭외하기",
    },
  ];

  // 좌측 배너 자동 슬라이드 및 수동 조작 시 타이머를 리셋/재시작하는 함수 정의
  const startBannerTimer = () => {
    if (bannerTimerRef.current) clearInterval(bannerTimerRef.current);
    bannerTimerRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % bannerSlides.length);
    }, 6000);
  };

  useEffect(() => {
    startBannerTimer();
    return () => {
      if (bannerTimerRef.current) clearInterval(bannerTimerRef.current);
    };
  }, [bannerSlides.length]);

  const handlePrevBanner = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentSlide((prev) => (prev - 1 + bannerSlides.length) % bannerSlides.length);
    startBannerTimer();
  };

  // 좌측 배너 수동 다음(>) 버튼 핸들러 (타이머 초기화 포함)
  const handleNextBanner = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentSlide((prev) => (prev + 1) % bannerSlides.length);
    startBannerTimer();
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % bannerSlides.length);
    }, 6000); // 6초마다 자동 전환
    return () => clearInterval(timer);
  }, [bannerSlides.length]);

  const activeBanner = bannerSlides[currentSlide];

  const handleBannerClick = () => {
    if (activeBanner.isExternal) {
      window.open(activeBanner.link, "_blank", "noopener,noreferrer");
    } else {
      navigate(activeBanner.link);
    }
  };

  // 남은 일수 계산은 /super 회원 관리 화면과 동일한 계산식을 써야 두 화면이 같은 날짜를 보여준다.
  // → src/utils/subscriptionTier.ts의 calculateDaysLeft를 공용으로 사용 (아래 import 참고).

  // 슬라이더를 위한 현재 인덱스 상태 추가
  const [currentNoticeIndex, setCurrentNoticeIndex] = useState(0);

  // StayOn 섹션의 자동 하이라이트를 위한 상태
  const [activeFeatureIndex, setActiveFeatureIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const handleClose = async () => {
    setShowTrialDialog(false); // 팝업 닫기
    if (auth.currentUser) {
      try {
        const userRef = doc(db, "users", auth.currentUser.uid);
        // DB의 isTrialUsed 필드를 true로 업데이트
        await updateDoc(userRef, { isTrialUsed: true });
      } catch (error) {
        console.error("팝업 상태 업데이트 실패:", error);
      }
    }
  };

  // 화면에 노출할 플랜 등급 정보. "premium"이라는 옛 단일 등급이 사라지고 베이직/스탠다드/프로/올인원으로
  // 나뉘었으니, 더 이상 "프리미엄"이라는 고정 문구를 쓰면 안 된다 — 실제 등급 이름을 그대로 보여준다.
  // (PLAN_TIERS의 "active" 라벨이 이미 "무료체험"이라 별도 분기 없이 getPlanTierMeta 하나로 처리된다.)
  const planMeta = getPlanTierMeta(userData?.status);
  const tierWord = planMeta.label;

  // 2. 이용 상태 UI 구성 (디자인 유지)
  const getPremiumStatusUI = () => {
    const days = daysLeft ?? 0;

    if (days <= 0) {
      return {
        cardBg: "bg-white",
        iconBg: "bg-slate-900",
        textColor: "text-slate-900",
        badgeBg: "bg-slate-100 text-slate-600 border-slate-200",
        title: "이용 기간이 만료되었습니다",
        desc: "모든 기능이 제한되었습니다. 서비스를 계속하시려면 연장 결제가 필요합니다.",
        accentColor: "text-blue-600",
        isUrgent: true,
        label: "만료"
      };
    }
    if (days === 1) {
      return {
        cardBg: "bg-white",
        iconBg: "bg-red-500",
        textColor: "text-red-600",
        badgeBg: "bg-red-50 text-red-600 border-red-100",
        title: `오늘 ${tierWord} 이용 기간이 만료됩니다`,
        desc: "내일부터 서비스 이용이 전면 제한됩니다. 지금 연장하세요!",
        accentColor: "text-red-600",
        isUrgent: true,
        label: `D-1`
      };
    }
    if (days <= 3) {
      return {
        cardBg: "bg-white",
        iconBg: "bg-orange-500",
        textColor: "text-orange-600",
        badgeBg: "bg-orange-50 text-orange-600 border-orange-100",
        title: `${tierWord} 만료까지 ${days}일 남았습니다`,
        desc: "중단 없는 서비스를 위해 미리 결제 정보를 확인해주세요.",
        accentColor: "text-orange-600",
        isUrgent: false,
        label: `D-${days}`
      };
    }
    return {
      cardBg: "bg-white",
      iconBg: "bg-blue-600",
      textColor: "text-blue-600",
      badgeBg: "bg-blue-50 text-blue-600 border-blue-100",
      title: `${tierWord} 기능을 사용 중입니다`,
      desc: "제한 없는 주보 발행과 모든 관리 도구를 이용하고 있습니다.",
      accentColor: "text-blue-600",
      isUrgent: false,
      label: `D-${days}`
    };
  };

  const statusUI = getPremiumStatusUI();

  // 주보 복사(2026-12-08, 새 버전 화면): /admin/history의 [복사]와 같은 방식(내용 그대로 + 제목 "(복사본)" + 임시 저장 상태).
  // 다른 점: 편집 화면으로 바로 넘어가지 않고, 최근 주보 맨 위에 복사본이 생기며 기존 주보가 아래로 밀려 내려가는 걸 보여 줌
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const handleCopy = async (bulletin: any) => {
    const uid = actingUid();
    if (!uid || copyingId) return;
    if (isExpired) { toast.error("이용 기간이 끝나서 복사할 수 없어요."); return; }
    setCopyingId(bulletin.id);
    try {
      const { id: _id, createdAt: _c, views: _v, publishedAt: _p, ...copiedData } = bulletin;
      void _id; void _c; void _v; void _p;
      const ref = await addDoc(collection(db, "bulletins"), {
        ...copiedData,
        title: `${copiedData.title || "주보"} (복사본)`,
        status: "draft",
        views: 0,
        createdAt: serverTimestamp(),
        authorId: uid,
      });
      await fetchBulletinsData(uid);
      setFreshId(ref.id);
      window.setTimeout(() => setFreshId((cur) => (cur === ref.id ? null : cur)), 4000);
      toast.success(`"${bulletin.title || "주보"}" 복사본을 만들었어요. 게시 전이라 성도 화면은 그대로예요.`, {
        action: { label: "바로 고치기", onClick: () => navigate(`/admin/editor/${ref.id}`) },
      });
    } catch (error) {
      console.error("복사 오류:", error);
      toast.error("주보 복사 중 오류가 발생했습니다.");
    } finally {
      setCopyingId(null);
    }
  };

  const fetchBulletinsData = async (uid: string) => {
    try {
      setIsLoading(true);
      const bulletinsRef = collection(db, "bulletins");
      const recentQuery = query(bulletinsRef, where("authorId", "==", uid), orderBy("date", "desc"), limit(5));
      const recentSnap = await getDocs(recentQuery);
      // 같은 날짜(복사본 등)는 나중에 만든 것이 위로(2026-12-08)
      const ms = (v: any) => (v && typeof v.toMillis === "function" ? v.toMillis() : 0);
      setRecentBulletins(recentSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as any))
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || ms(b.createdAt) - ms(a.createdAt)));

      const publishedQuery = query(bulletinsRef, where("authorId", "==", uid), where("status", "==", "published"), orderBy("publishedAt", "desc"), limit(1));
      const publishedSnap = await getDocs(publishedQuery);
      if (!publishedSnap.empty) {
        setPublishedBulletin({ id: publishedSnap.docs[0].id, ...publishedSnap.docs[0].data() });
      } else {
        setPublishedBulletin(null);
      }
    } catch (error: any) {
      console.error("데이터 로드 에러:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userRef = doc(db, "users", actingUid());
        // 공유받은 계정인데 계정 정보를 못 읽어도(보안 규칙) 주보 목록은 불러오게
        const userDoc = await getDoc(userRef).catch((e) => { console.warn("[편집 공유] 계정 정보를 못 읽음", e); return null; });
        if (!userDoc) { fetchBulletinsData(actingUid()); return; }

        if (userDoc.exists()) {
          const data = userDoc.data();
          setUserData(data);

          let calculated;

          if (data.lastPaymentDate) {
            calculated = calculateDaysLeft(data.lastPaymentDate, 0);
          }

          else if (data.createdAt) {
            calculated = calculateDaysLeft(data.createdAt, 1);
          }
          else {
            const now = new Date().toISOString();
            if (!isActingShared()) await updateDoc(userRef, { createdAt: now });
            calculated = 30;
          }

          setDaysLeft(calculated);

          if (data.isTrialUsed !== true && !isActingShared()) {
            setShowTrialDialog(true);
          }
        }
        fetchBulletinsData(actingUid());
      } else {
        navigate("/login");
      }
    });
    return () => unsubscribe();
  }, [navigate]);

  // 공지사항 코드
  useEffect(() => {
    const fetchBannerNotices = async () => {
      try {
        const q = query(collection(db, "notices"), orderBy("createdAt", "desc"), limit(3));
        const querySnapshot = await getDocs(q);
        const list = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (list.length > 0) {
          setBannerNotices(list);
          setCardNotices(list);
        }
      } catch (error) {
        console.error("배너 공지 로드 실패:", error);
      }
    };
    fetchBannerNotices();
  }, []);

  // 왼쪽 카드 6초마다 슬라이드
  useEffect(() => {
    if (bannerNotices.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % bannerNotices.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [bannerNotices]);

  // 오른쪽 카드 6초 마다 슬라이드
  useEffect(() => {
    if (cardNotices.length <= 1) return;
    const cardTimer = setInterval(() => {
      setNoticeCardIndex((prev) => (prev + 1) % cardNotices.length);
    }, 6000);
    return () => clearInterval(cardTimer);
  }, [cardNotices]);

  // 최근 주보 목록에서 바로 "게시하기"를 누르는 경로. AdminEditor.tsx의 saveToFirestore와는
  // 완전히 별개의 함수라서, 발행 알림 메일(bulletin_mail_triggers) 생성 로직을 여기에도
  // 똑같이 넣어줘야 한다 — 안 그러면 이 버튼으로 게시했을 때는 메일이 안 나간다.
  const handlePublish = async (bulletin: { id: string; date?: string }) => {
    const bulletinId = bulletin.id;
    if (isExpired) {
      toast.error(actingShared ? "원래 계정의 이용 기간이 만료되었습니다. 결제는 원래 계정에서 할 수 있어요." : "기간이 만료되었습니다. 결제 후 이용 가능합니다.");
      if (!actingShared) navigate("/admin/pricing");
      return;
    }
    if (!auth.currentUser) return;
    try {
      const uid = actingUid();
      const batch = writeBatch(db);
      const bulletinsRef = collection(db, "bulletins");
      const q = query(bulletinsRef, where("authorId", "==", uid), where("status", "==", "published"));
      const snapshot = await getDocs(q);
      snapshot.forEach((d) => batch.update(doc(db, "bulletins", d.id), { status: "archived" }));
      batch.update(doc(db, "bulletins", bulletinId), { status: "published", publishedAt: serverTimestamp() });

      // 같은 날짜의 주보가 이 교회 계정에 예전에도 발행/보관된 적 있는지 확인해서
      // "신규 발행"인지 "재발행(업데이트)"인지 판별 — AdminEditor.tsx의 saveToFirestore와 동일한 규칙.
      let isPublishUpdate = false;
      try {
        const sameDateSnap = await getDocs(
          query(bulletinsRef, where("authorId", "==", uid), where("date", "==", String(bulletin.date || "")))
        );
        isPublishUpdate = sameDateSnap.docs.some((d) => {
          const st = d.data().status;
          if (d.id === bulletinId) return st !== "draft";
          return st === "published" || st === "archived";
        });
      } catch (e) {
        console.error("발행 이력 조회 실패:", e);
      }

      await batch.commit();

      addDoc(collection(db, "bulletin_mail_triggers"), {
        authorId: uid,
        bulletinId,
        date: String(bulletin.date || ""),
        isUpdate: isPublishUpdate,
        createdAt: serverTimestamp(),
      }).catch((err: unknown) => console.error("주보 알림 트리거 생성 실패:", err));

      toast.success("게시 완료!");
      fetchBulletinsData(uid);
    } catch (error) {
      toast.error("오류 발생");
    }
  };

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(fixedViewUrl);
    toast.success("복사되었습니다!");
  };

  // QR 포스터 저장(2026-12-11)
  const [posterOpen, setPosterOpen] = useState(false);
  // 새 버전만: [QR 저장]을 누르면 "QR 이미지 / A4 포스터" 고르기
  const [qrPickOpen, setQrPickOpen] = useState(false);
  const openPoster = () => { if (!isExpired) setPosterOpen(true); };

  const downloadQRCode = () => {
    const svg = document.getElementById("bulletin-qr");
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      if (ctx) {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
      }
      const pngFile = canvas.toDataURL("image/png");
      const downloadLink = document.createElement("a");
      downloadLink.download = `${userData?.churchName}_qr.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
    };
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

  // 기능 업데이트 알림 문구는 전광판처럼 항상 오른쪽에서 등장해 왼쪽으로 흐르다 사라지고,
  // 잠시 후 다시 오른쪽에서 등장하는 동작을 반복한다(한 줄에 다 들어차도 계속 움직인다).
  useEffect(() => {
    if (!showFeatureUpdate) return;
    const container = noticeContainerRef.current;
    const text = noticeTextRef.current;
    if (container && text) {
      const containerWidth = container.clientWidth;
      const textWidth = text.scrollWidth;
      setNoticeMarqueeNeeded(true);

      // 시작 위치: 텍스트 왼쪽 끝이 컨테이너 오른쪽 끝에 딱 붙는 지점(완전히 화면 밖)
      // 종료 위치: 텍스트 오른쪽 끝이 컨테이너 왼쪽 끝을 완전히 지나는 지점(완전히 화면 밖)
      container.style.setProperty("--notice-start", `${containerWidth}px`);
      container.style.setProperty("--notice-end", `${-textWidth}px`);

      // 이동 거리에 비례해 재생 시간을 계산해 문구 길이와 무관하게 일정한 속도로 흐르게 한다.
      // 키프레임에서 0~70% 구간에 이동을, 70~100% 구간에 정지(사라진 채 대기)를 배치했으므로
      // 전체 재생시간을 "이동 시간 / 0.7"로 잡으면 실제 이동 속도가 늘 SPEED(px/s)로 맞춰진다.
      const SPEED = 25; // px/s — (2026-12-23) 50은 너무 빨라서 절반으로
      const travelDuration = (containerWidth + textWidth) / SPEED;
      setNoticeSweepDuration(travelDuration / 0.7);
    }
  }, [showFeatureUpdate, featureUpdateMessage]);

  const stats = [
    { label: "전체 주보", value: recentBulletins.length.toString(), icon: <FileText className="w-6 h-6" />, color: "bg-blue-600" },
    { label: "이번 달 조회수", value: (userData?.monthlyViews || 0).toLocaleString(), icon: <Eye className="w-6 h-6" />, color: "bg-violet-600" },
    { label: "이용 만료까지", value: daysLeft !== null ? (daysLeft <= 0 ? "만료" : `${daysLeft}일`) : "계산 중", icon: <Calendar className="w-6 h-6" />, color: daysLeft !== null && daysLeft <= 3 ? "bg-red-500" : (daysLeft !== null && daysLeft <= 7 ? "bg-emerald-500" : "bg-blue-600") }
  ];

  const currentNotice = bannerNotices.length > 0 ? bannerNotices[currentSlideIndex] : null;

  // 바로가기 목록(2026-12-08): 넓은 화면 왼쪽 사이드바와 좁은 화면(휴대폰) 위쪽 [바로가기] 메뉴가 같은 목록을 씀
  const webLocked = !!userData && !hasTierOrAbove(userData?.status, "pro") && !isOperatorEmail(auth.currentUser?.email);
  const shortcuts: { icon: React.ReactNode; label: string; sub: string; soon?: boolean; disabled?: boolean; go: () => void }[] = [
            // 두 줄(2026-11-25): 위 = 이름, 아래 = 짧은 설명(준비중 · 새 창 등) — 오른쪽에 작은 꼬리표를 붙이지 않아 좁아 보이지 않게
            // 편집자 계정(주보 편집 전용)은 홈페이지 관련 바로가기를 숨김(2026-12-02)
            // 홈페이지는 프로 · 셀프형부터(2026-12-31): 베이직·스탠다드는 자물쇠 + "프로 요금제부터". 누르면 홈페이지 편집 화면에서 안내가 뜸(운영자는 잠금 없음)
            ...(hideWebsite ? [] : [{ icon: webLocked ? <Lock className="w-4 h-4" /> : <Globe className="w-4 h-4" />, label: "교회 홈페이지 편집", sub: webLocked ? "프로 요금제부터" : "새 탭으로 열려요 ↗", go: () => openBuilder("/website-builder") }]),
            // 종이 주보 만들기 → 홈페이지 편집 화면의 "교회 주보"(올린 종이 주보 목록 + 종이 주보 디자인)로 바로(2026-11-25)
            ...(hideWebsite ? [] : [{ icon: <FileText className="w-4 h-4" />, label: "종이 주보 만들기", sub: "준비중이에요", soon: true, go: () => openBuilder("/website-builder?mode=paper") }]),
            // 인스타 이미지 만들기(2026-12-02): 찬양 콘티 · 예배 안내 등 글자만 넣고 PNG로 내려받기 — 2026-12-08: 설교 쇼츠보다 위로 올림
            { icon: <ImagePlus className="w-4 h-4" />, label: "인스타 이미지 만들기", sub: "찬양 콘티 · 예배 안내 이미지", go: () => openBuilder("/admin/insta") },
            // 설교 쇼츠 만들기(2026-11-29): 유튜브 설교로 1분 쇼츠. 지금은 준비중(운영자만 풀어서 사용)
            { icon: <Clapperboard className="w-4 h-4" />, label: "설교 쇼츠 만들기", sub: "준비중이에요", soon: true, go: () => openBuilder("/admin/shorts") },
            // 러브링(2026-12-02): 운영자가 허용한 교회에만 보임 → 셋팅 · 관리자 화면(새 탭)
            ...(loveringIds.length ? [{ icon: <HeartHandshake className="w-4 h-4" />, label: "러브링 프로젝트", sub: "셋팅 · 관리 화면 ↗", go: openLovering }] : []),
            { icon: <MapPin className="w-4 h-4" />, label: "수련회 장소 찾기", sub: "새 창으로 열려요 ↗", go: () => window.open("https://place.stayon-platform.com/venues", "_blank", "noopener,noreferrer") },
            { icon: <Briefcase className="w-4 h-4" />, label: "외부사역팀 섭외", sub: "새 창으로 열려요 ↗", go: () => window.open("https://place.stayon-platform.com/teams", "_blank", "noopener,noreferrer") },
            // 청빙 게시판: 잠시 숨김(2026-11-25). 다시 보이려면 아래 줄 주석 해제
            // { icon: jobBoardEnabled ? <Briefcase className="w-4 h-4" /> : <Lock className="w-4 h-4" />, label: "청빙 게시판", sub: jobBoardEnabled ? "사역자 채용 공고" : "준비중이에요", soon: !jobBoardEnabled, disabled: !jobBoardEnabled, go: () => navigate("/jobs", { state: { from: "admin" } }) },
            ];

  return (
    <div className="ad-root min-h-screen bg-[#F6F8FB] font-sans">
      {/* 2026-12-08: 형광 그라데이션(파랑→보라)이 "AI가 만든 티"가 나서 대시보드 전체를 단색으로 바꿈 */}
      {/* 홍보 팝업(/super > 홍보 팝업에서 켜고 끔) */}
      <PromoPopup />
      <style>{`
        @keyframes strongGlow {
          0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); border-color: rgba(59, 130, 246, 0); }
          50% { box-shadow: 0 0 30px 8px rgba(59, 130, 246, 0.5); border-color: rgba(59, 130, 246, 0.6); }
          100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); border-color: rgba(59, 130, 246, 0); }
        }
        .animate-strong-glow {
          animation: strongGlow 2s infinite ease-in-out;
          border-width: 2px;
        }
        /* 왼쪽 사이드바 자리(2026-11-25, 주보 편집 화면과 같은 방식): 가로 1280~1479px은 양옆 여백이 좁아 내용을 오른쪽으로 밂 */
        @media (min-width: 1280px) and (max-width: 1479px) {
          .ad-root .container.max-w-5xl { margin-left: 248px !important; margin-right: auto !important; }
          .ad-root .ad-sidebar { left: 28px !important; }
        }
        .locked-feature {
          filter: grayscale(1) opacity(0.5) blur(1px);
          pointer-events: none;
          user-select: none;
          cursor: not-allowed;
        }
        @keyframes noticeSweep {
          0% { transform: translateX(var(--notice-start, 100%)); }
          70% { transform: translateX(var(--notice-end, -100%)); }
          100% { transform: translateX(var(--notice-end, -100%)); }
        }
        .animate-notice-sweep {
          position: absolute;
          top: 0;
          left: 0;
          white-space: nowrap;
          animation-name: noticeSweep;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
      `}</style>

      <div className="bg-white/80 backdrop-blur-md border-b border-slate-100 sticky top-0 z-30 shadow-xs">
        <div className="container mx-auto px-4 py-3.5 max-w-5xl">
          <div className="flex justify-between items-center relative">
            {/* 좌측: 로고 및 사용자 정보 영역 — 마우스를 올리면(휴대폰은 누르면) "로그아웃" 메뉴 */}
            <QuickMenu
              align="left"
              width={288} // 2026-12-03: 200이면 설명이 잘리고 교회·부서 이름이 두 줄로 꺾여서 넓힘(좁은 화면은 QuickMenu가 화면 폭에 맞춤)
              items={[
                // 편집 공유(2026-11-29): 내 계정이면 [편집 공유 설정], 공유받은 부서가 있으면 그 부서로 전환
                ...(isEditorAccount ? [] : actingShared
                  ? [{ label: "내 계정으로 돌아가기", desc: "내 부서 주보로 돌아가요", icon: <Users className="w-4 h-4" />, tone: "blue" as const, onSelect: () => switchAccount(null) }]
                  : [{ label: "편집 공유 설정", desc: "다른 계정도 이 주보를 편집", icon: <Users className="w-4 h-4" />, tone: "blue" as const, onSelect: () => setShareOpen(true) }]),
                ...sharedWithMe.filter((x) => x.ownerUid !== actingUid()).map((x) => ({
                  label: `${[x.churchName, x.department].filter(Boolean).join(" ") || "공유받은 주보"}`, desc: "공유받은 주보 편집하기", icon: <Smartphone className="w-4 h-4" />, tone: "dark" as const, onSelect: () => switchAccount(x.ownerUid),
                })),
                { label: "로그아웃", icon: <LogOut className="w-4 h-4" />, tone: "red", onSelect: () => { setActingUid(null); void auth.signOut(); } },
              ]}
              button={(open) => (
            <div className={`flex items-center gap-3 rounded-2xl -m-1.5 p-1.5 pr-3 cursor-pointer transition-colors ${open ? "bg-slate-100/80" : "hover:bg-slate-50"}`}>
              <div className="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">{userData?.churchName || "불러오는 중..."}</h1>
                  <span className={`hidden sm:inline-flex px-2.5 py-1 rounded-full text-[10px] font-extrabold items-center gap-1 ${planMeta.chipClass} ${planMeta.textClass}`}>
                    {planMeta.icon ? <planMeta.icon className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />} {tierWord}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">{userData?.department || "관리자"}</p>
              </div>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
            </div>
              )}
            />

            {/* 중앙: 정중앙 로고 */}
            <div className="absolute left-1/2 -translate-x-1/2 hidden md:block">
              {/* <button onClick={() => window.location.href = "https://stayon-bulletin.com/"} className="font-black text-xl tracking-tighter hover:opacity-70 transition-opacity">
                <span className="text-black">STAY ON</span>
              </button> */}
              <button onClick={() => window.location.href = "https://bulletin.stayon-platform.com/"} className="font-black text-xl tracking-tighter hover:opacity-70 transition-opacity">
                <span className="text-black">STAY ON</span>
              </button>
            </div>

            {/* 우측: 바로가기(외부사역팀 섭외/청빙 게시판) + 주보 미리보기 + 로그아웃 버튼 그룹 */}
            <div className="flex items-center gap-2">
              {/* 교회 홈페이지 제작(빌더) 바로 열기 — 좁은 화면에선 아이콘 + "홈페이지"만. 잠시 숨김(주석 해제하면 다시 보임)
              <button
                onClick={() => navigate("/website-builder")}
                className="flex items-center gap-1.5 shrink-0 bg-white text-blue-600 ring-1 ring-blue-200 px-3 sm:px-4 py-2 sm:py-2.5 rounded-full shadow-sm hover:bg-blue-50 active:scale-95 transition-all text-xs sm:text-sm font-black"
              >
                <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="sm:hidden">홈페이지</span>
                <span className="hidden sm:inline">교회 사이트 제작</span>
              </button>
              */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  {/* 넓은 화면(1280px 이상)은 왼쪽 사이드바 "바로가기"가 대신함 */}
                  <button className="min-[1280px]:hidden flex items-center gap-1 shrink-0 bg-blue-600 text-white px-3 sm:px-4 py-2 sm:py-2.5 rounded-full shadow-md active:scale-95 transition-all text-xs sm:text-sm font-black relative">
                    바로가기
                    <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-red-400 rounded-full"></span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={8} className="rounded-2xl border-0 shadow-xl p-2 w-64 bg-white">
                  {/* 2026-12-08: 왼쪽 사이드바 바로가기와 같은 목록(인스타 이미지 만들기 · 설교 쇼츠 등). 예전 목록은 git 기록에 있음 */}
                  {shortcuts.map((x) => (
                    <DropdownMenuItem key={x.label} disabled={x.disabled} onClick={x.go} className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">{x.icon}</div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-slate-900 truncate">{x.label}</p>
                        <p className={`text-[11px] truncate ${x.soon ? "text-amber-500 font-semibold" : "text-slate-400"}`}>{x.sub}</p>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* 구 버전 / 새 버전 고르기(2026-12-08) */}
              <div className="hidden sm:flex items-center rounded-xl bg-slate-100 p-1 text-[12.5px] font-bold" role="group" aria-label="화면 버전">
                <button type="button" onClick={() => pickUi("old")} className={`relative rounded-lg px-3 py-1.5 text-[12.5px] transition-colors duration-300 ${!isNew ? "text-slate-900" : "text-slate-500 hover:text-slate-800"}`}>{!isNew && <motion.span layoutId="uiPillPc" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span className="relative">구 버전</span></button>
                <button type="button" onClick={() => pickUi("new")} className={`relative rounded-lg px-3 py-1.5 text-[12.5px] transition-colors duration-300 ${isNew ? "text-blue-600" : "text-slate-500 hover:text-slate-800"}`}>{isNew && <motion.span layoutId="uiPillPc" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span className="relative">새 버전</span></button>
              </div>

              <Button variant="outline" onClick={() => window.open(fixedViewUrl, "_blank")} className="rounded-xl h-10 px-4 hidden sm:flex border-slate-200 bg-slate-50/50 text-slate-700 font-bold hover:bg-slate-100 hover:text-blue-600 text-xs">
                주보 미리보기
              </Button>

              {/* 로그아웃 아이콘은 왼쪽 교회 이름 메뉴로 옮김(2026-11-12)
              <Button variant="ghost" onClick={() => auth.signOut()} className="rounded-xl h-10 w-10 text-slate-400 hover:bg-red-50 hover:text-red-500">
                <LogOut className="w-4 h-4" />
              </Button>
              */}
            </div>
          </div>
        </div>
      </div>

      {/* 주보 편집 공유(2026-11-29): 공유 설정 창 · 공유받은 부서를 편집 중일 때 안내 띠 */}
      {/* 편집자 계정인데 공유받은 주보가 없을 때(공유 해제 등) — 자기 주보가 없어서 안내만 */}
      {editorNoShare && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-xl ring-1 ring-slate-100">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50"><Users className="h-6 w-6 text-blue-600" /></div>
            <h2 className="text-lg font-black text-slate-900">공유받은 주보가 없어요</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500">편집자 계정은 공유받은 주보만 편집할 수 있어요.<br />주보 담당자에게 [편집 공유 설정]에서<br /><b className="text-slate-700">{auth.currentUser?.email}</b> 을(를) 넣어 달라고 해 주세요.</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => window.location.reload()} className="h-11 flex-1 rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700">다시 확인</button>
              <button type="button" onClick={() => { setActingUid(null); void auth.signOut(); }} className="h-11 flex-1 rounded-xl bg-slate-100 text-sm font-bold text-slate-600 hover:bg-slate-200">로그아웃</button>
            </div>
          </div>
        </div>
      )}
      {qrPickOpen && (
        <div className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4" role="dialog" aria-modal="true" onClick={() => setQrPickOpen(false)}>
          <div className="w-full sm:max-w-md rounded-t-[26px] sm:rounded-[26px] bg-white p-5 shadow-2xl" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }} onClick={(e) => e.stopPropagation()}>
            <p className="text-[17px] font-black text-slate-900">어떻게 저장할까요?</p>
            <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">둘 다 같은 부서 고정 QR이에요</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => { setQrPickOpen(false); downloadQRCode(); }} className="flex flex-col items-center rounded-2xl border border-slate-200 p-4 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/40">
                <span className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-100 bg-white p-1.5"><QRCodeSVG value={fixedViewUrl} size={52} /></span>
                <span className="mt-2.5 text-[14.5px] font-bold text-slate-900">QR 이미지</span>
                <span className="mt-0.5 text-[11.5px] font-medium text-slate-400 break-keep">QR만 저장 · 주보·PPT에 넣기</span>
              </button>
              <button type="button" onClick={() => { setQrPickOpen(false); openPoster(); }} className="flex flex-col items-center rounded-2xl border border-slate-200 p-4 text-center transition-colors hover:border-orange-400 hover:bg-orange-50/40">
                <span className="flex h-16 w-12 items-center justify-center overflow-hidden rounded-md border border-slate-100 bg-[#FAF7F1]"><img src="/qr-poster/online_bulletin_QR_A4.png" alt="" className="h-full w-full object-cover" /></span>
                <span className="mt-2.5 text-[14.5px] font-bold text-slate-900">A4 포스터</span>
                <span className="mt-0.5 text-[11.5px] font-medium text-slate-400 break-keep">교회 이름·예배 시간 넣어 인쇄용</span>
              </button>
            </div>
            <button type="button" onClick={() => setQrPickOpen(false)} className="mt-3 w-full rounded-xl py-2.5 text-[13.5px] font-bold text-slate-500 hover:bg-slate-50">닫기</button>
          </div>
        </div>
      )}
      <QrPosterDialog open={posterOpen} onClose={() => setPosterOpen(false)} url={fixedViewUrl} saveUid={actingUid()}
        initial={{ name: String(userData?.qrPoster?.name ?? [userData?.churchName, userData?.department].filter(Boolean).join(" ")), time: String(userData?.qrPoster?.time || ""), place: String(userData?.qrPoster?.place || "") }} />
      <ShareEditorsDialog open={shareOpen} onOpenChange={setShareOpen} churchName={String(userData?.churchName || "")} department={String(userData?.department || "")} />
      {actingShared && (
        <div className="container mx-auto max-w-5xl px-4 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50 px-3.5 py-2 sm:flex-wrap sm:px-4 sm:py-2.5">
            {/* 휴대폰(2026-12-08): 안내 문구와 버튼을 한 줄로 */}
            <p className="min-w-0 flex-1 break-keep text-[12.5px] font-bold leading-snug text-blue-800 sm:flex-none sm:text-[13px]">{/* 편집자 계정이면 지금 로그인한 계정을 같이 보여 줌(2026-12-03) — 위 교회 이름은 공유해 준 교회라 헷갈림 */}{isEditorAccount && <span className="mr-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-violet-600 ring-1 ring-violet-200">편집자 · {auth.currentUser?.email}</span>}{isOperatorEmail(auth.currentUser?.email) && !sharedWithMe.some((x) => x.ownerUid === actingUid()) ? "운영자로 " : "공유받은 "}<span className="text-blue-600">{[userData?.churchName, userData?.department].filter(Boolean).join(" ") || "부서"}</span> 주보를 편집하고 있어요.</p>
            {/* 편집자 계정은 자기 주보가 없어서 "내 계정으로 돌아가기"를 숨김(2026-12-02) */}
            {!isEditorAccount && <button type="button" onClick={() => switchAccount(null)} className="shrink-0 whitespace-nowrap rounded-full bg-white px-3 py-1 text-[12px] font-bold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100"><span className="sm:hidden">내 계정으로</span><span className="hidden sm:inline">내 계정으로 돌아가기</span></button>}
          </div>
        </div>
      )}

      {/* 왼쪽 사이드바(가로 1280px 이상, 2026-11-25): 주보 편집·홈페이지 편집 화면과 같은 모양.
          위: 자주 쓰는 메뉴 / 아래: 바로가기(예전 오른쪽 위 "바로가기" 메뉴). 휴대폰·좁은 화면은 지금 화면 그대로 */}
      <aside ref={sideRef} className="ad-sidebar hidden min-[1280px]:block" style={{ position: "fixed", top: sideTop, left: "calc(50% - 736px)", width: 196, zIndex: 20, maxHeight: "calc(100vh - 100px)", overflowY: "auto", scrollbarWidth: "none" }}>
        {/* 메뉴판처럼 보이게(2026-11-25): 회색 판 위에 메뉴, 지금 화면은 흰 칸 + 그림자, 마우스를 올리면 옅게 밝아짐 */}
        <style>{`.ad-sidebar .ad-panel > button:not(:disabled):hover, .ad-sidebar .ad-panel > div > button:not(:disabled):hover { background: rgba(255,255,255,.7); }`}</style>
        <p style={{ margin: "0 6px 8px", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#94A3B8" }}>주보 관리</p>
        <div className="ad-panel" style={{ display: "flex", flexDirection: "column", gap: 4, background: "#EEF1F5", borderRadius: 18, padding: 6, border: "1px solid #E2E8F0" }}>
          <SidebarItem icon={<Smartphone className="w-[17px] h-[17px]" />} label="대시보드" sub="이번 주 주보 · QR" on onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
          <SidebarItem icon={isExpired ? <Lock className="w-[17px] h-[17px]" /> : <Plus className="w-[17px] h-[17px]" />} label="주보 만들기" sub={isExpired ? "결제 후 사용할 수 있어요" : undefined} on={false} onClick={() => { if (isExpired && actingShared) { toast.error("원래 계정의 이용 기간이 만료되었습니다."); return; } navigate(isExpired ? "/admin/pricing" : "/admin/editor"); }} />
          <SidebarItem icon={<HistoryIcon className="w-[17px] h-[17px]" />} label="지난 주보" on={false} locked={isExpired} blocked={isExpired} onClick={() => navigate("/admin/history")} />
          <SidebarItem icon={<Megaphone className="w-[17px] h-[17px]" />} label="교회 소식" on={false} locked={isExpired} blocked={isExpired} onClick={() => navigate("/admin/church-news")} />
          {/* 공유받은 부서를 편집 중이면 결제 관리 숨김(결제는 원래 계정에서) */}
          {!actingShared && <SidebarItem icon={<Zap className="w-[17px] h-[17px]" />} label="결제 관리" sub="요금제 · 카드 · 정기결제" on={false} onClick={() => navigate("/admin/billing")} />}
        </div>

        {/* 설정(2026-12-08): 대시보드 화면 버전(구 버전 / 신 버전) 고르기. 고른 값은 이 아이디에 저장 */}
        <p style={{ margin: "18px 6px 8px", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#94A3B8" }}>설정</p>
        <div style={{ background: "#EEF1F5", borderRadius: 18, padding: 6, border: "1px solid #E2E8F0" }}>
          <div className="flex items-center gap-3 px-3.5 pb-2 pt-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-[0_1px_2px_rgba(0,0,0,.06)]"><Settings className="w-[17px] h-[17px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-bold text-slate-700">화면 UI</span>
              <span className="mt-0.5 block truncate text-[11px] font-semibold text-slate-400">지금 보는 계정에만 적용돼요</span>
            </span>
          </div>
          <div className="relative grid grid-cols-2 gap-1 rounded-xl bg-white/70 p-1">
            {([["old", "구 버전"], ["new", "신 버전"]] as const).map(([v, label]) => (
              <button key={v} type="button" onClick={() => pickUi(v)}
                className={`relative rounded-lg py-2 text-[12.5px] font-bold transition-colors ${uiVersion === v ? "text-white" : "text-slate-500 hover:text-slate-800"}`}>
                {uiVersion === v && <motion.span layoutId="uiPillSide" className="absolute inset-0 rounded-lg bg-blue-600 shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <p style={{ margin: "18px 6px 8px", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#94A3B8" }}>바로가기</p>
        <div className="ad-panel" style={{ display: "flex", flexDirection: "column", gap: 2, background: "#EEF1F5", borderRadius: 18, padding: 6, border: "1px solid #E2E8F0" }}>
          {shortcuts.map((x) => (
            <button key={x.label} type="button" disabled={x.disabled} onClick={x.go}
              className="group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-white hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-transparent disabled:hover:shadow-none">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-[0_1px_2px_rgba(0,0,0,.06)] group-hover:text-blue-600">{x.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-bold text-slate-700 group-hover:text-slate-900">{x.label}</span>
                <span className={`mt-0.5 block truncate text-[11px] font-semibold ${x.soon ? "text-amber-500" : "text-slate-400"}`}>{x.sub}</span>
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* PC 배치(2026-12-08, A안 "이번 주 주보 중심"): 흐르는 띠 → 이번 주 주보 + QR → 숫자 · 이용 상태 한 줄 → 최근 주보 → 배너 · 공지(맨 아래).
          순서는 md:order-*로만 바꿈. 휴대폰은 위에서부터 원래 순서 그대로 */}
      <div className="sm:hidden container mx-auto px-4 pt-3 max-w-5xl flex justify-end">
        <div className="flex items-center rounded-lg bg-slate-100 p-0.5 text-[11.5px] font-bold" role="group" aria-label="화면 버전">
          <button type="button" onClick={() => pickUi("old")} className={`relative rounded-md px-2.5 py-1 text-[11.5px] transition-colors duration-300 ${!isNew ? "text-slate-900" : "text-slate-500"}`}>{!isNew && <motion.span layoutId="uiPillM" className="absolute inset-0 rounded-md bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span className="relative">구 버전</span></button>
          <button type="button" onClick={() => pickUi("new")} className={`relative rounded-md px-2.5 py-1 text-[11.5px] transition-colors duration-300 ${isNew ? "text-blue-600" : "text-slate-500"}`}>{isNew && <motion.span layoutId="uiPillM" className="absolute inset-0 rounded-md bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span className="relative">새 버전</span></button>
        </div>
      </div>
      <div ref={uiBodyRef} className={`container mx-auto px-4 py-5 max-w-5xl ${isNew ? "flex flex-col" : ""}`}>
        {/* 2026-12-08: 휴대폰 신 버전도 PC 신 버전처럼 → 위쪽 배너·공지 묶음은 구 버전에서만(신 버전은 오른쪽/아래 공지 칸) */}
        <div className={`${isNew ? "hidden" : "grid"} grid-cols-1 lg:grid-cols-12 gap-2.5 md:gap-4 mb-4 md:mb-6 items-stretch`}>
          <div
            onClick={handleBannerClick}
            className={`${isNew ? "lg:col-span-12" : "lg:col-span-7"} bg-slate-900 rounded-[1.25rem] md:rounded-[1.75rem] px-4 py-4 md:px-6 md:py-6 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6 border border-blue-800/40 relative overflow-hidden cursor-pointer group transition-all`}
          >
            {/* 우측 상단 메테리얼 수동 전환 버튼 그룹 */}
            <div className="absolute top-3.5 right-3.5 md:top-4 md:right-5 flex items-center gap-1 z-30">
              <button
                onClick={handlePrevBanner}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                aria-label="이전 배너"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleNextBanner}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                aria-label="다음 배너"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-blue-500/10 rounded-full blur-2xl pointer-events-none"></div>

            <div className="flex items-center gap-4 z-10 w-full md:w-auto min-w-0 overflow-hidden">
              {/* 휴대폰(2026-12-08): 큰 아이콘 · 버튼은 빼고 글자만 — 카드 전체를 누르면 열림 */}
              <div className="hidden md:flex w-12 h-12 rounded-2xl bg-blue-600/30 border border-blue-400/30 items-center justify-center flex-shrink-0 shadow-inner">
                {activeBanner.icon}
              </div>
              <div className="min-w-0 flex-1">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeBanner.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.4 }}
                  >
                    <div className="flex items-center gap-2 mb-1.5 md:mb-1 pr-14 md:pr-0">
                      <span className="bg-blue-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full tracking-wider uppercase shadow-xs">
                        {activeBanner.badge}
                      </span>
                      <span className="text-xs md:text-[12.5px] text-blue-200 font-medium">{activeBanner.tag}</span>
                    </div>
                    <h2 className="text-[15px] md:text-[17px] font-bold text-white tracking-tight truncate group-hover:text-blue-300 transition-colors">
                      {activeBanner.title}<span className="md:hidden ml-1 text-blue-300">↗</span>
                    </h2>
                    <p className="text-[12.5px] md:text-[13.5px] text-blue-100/80 truncate mt-1">
                      {activeBanner.desc}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-3 z-10 flex-shrink-0 w-full md:w-auto justify-end translate-y-3">
              <Button
                onClick={(e) => {
                  e.stopPropagation();
                  handleBannerClick();
                }}
                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl font-bold text-[13px] px-5 py-2.5 transition-all w-full md:w-auto cursor-pointer flex-shrink-0 flex items-center gap-1.5"
              >
                {activeBanner.buttonText}
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </Button>
            </div>

            <div className="absolute bottom-2 right-4 md:bottom-2.5 md:right-6 flex items-center gap-1.5 z-20">
              {bannerSlides.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1 rounded-full transition-all duration-300 ${currentSlide === idx ? "w-4 bg-blue-400" : "w-1 bg-white/30"
                    }`}
                />
              ))}
            </div>
          </div>

          {/* <Card
            className="lg:col-span-5 p-5 rounded-[1.75rem] border border-blue-100 bg-white shadow-sm flex flex-col justify-between cursor-pointer group hover:shadow-md hover:border-blue-300 transition-all"
            onClick={() => toast.info("스마트 주보 핵심 가이드 준비중입니다!")}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-blue-600">
                <Sparkles className="w-4 h-4" />
                <span className="text-[11px] font-extrabold tracking-wider uppercase">SMART GUIDE</span>
              </div>
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
            </div>
            <div>
              <h4 className="text-sm font-black text-gray-900 group-hover:text-blue-600 transition-colors">스마트 주보 200% 활용하기</h4>
              <p className="text-[11px] text-gray-500 mt-0.5 font-medium">핵심 기능 가이드 보기</p>
            </div>
          </Card> */}

          {(() => {
          // (2026-12-23) 최근 7일 안에 올라온 공지면 NEW · 빨간 테두리로 눈에 띄게(구 버전 카드)
          const c = cardNotices[0]?.createdAt;
          const t = c?.toMillis ? c.toMillis() : c?.seconds ? c.seconds * 1000 : 0;
          const fresh = !!t && Date.now() - t < 7 * 864e5;
          return (
          <Card
            className={`${isNew ? "md:hidden" : ""} lg:col-span-5 px-4 py-3.5 md:p-5 rounded-[1.25rem] md:rounded-[1.75rem] border ${fresh ? "border-red-300 ring-2 ring-red-100" : "border-blue-100"} bg-white shadow-sm flex flex-col justify-between cursor-pointer group hover:shadow-md hover:border-blue-300 transition-all relative overflow-hidden`}
            onClick={() => navigate("/admin/notify")}
          >
            {cardNotices.length > 0 ? (
              <div className="flex flex-col justify-between h-full w-full">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-blue-600">
                    <Megaphone className="w-4 h-4" />
                    {/* <span className="text-[11px] font-extrabold tracking-wider uppercase">BULLETIN NOTICE</span> */}
                    <span className="text-[13px] md:text-[14px] font-extrabold tracking-wider uppercase">공지사항</span>
                    {fresh && (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-black text-white">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />NEW
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] font-bold text-gray-400 group-hover:text-blue-600 transition-colors flex items-center gap-0.5">
                      더보기 <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
                <div>
                  {/* 2줄까지 표시되도록 line-clamp-2와 wrapping 관련 클래스 적용 */}
                  <h4 className={`text-[15px] md:text-[17px] font-black ${fresh ? "text-red-600" : "text-gray-900"} group-hover:text-blue-600 transition-colors line-clamp-2 break-keep md:break-all`}>
                    {cardNotices[0]?.title || "공지사항 제목"}
                  </h4>
                  <p className="text-[12.5px] md:text-[13.5px] text-gray-500 mt-1 font-medium truncate">
                    {cardNotices[0]?.content || cardNotices[0]?.desc || "주보 플랫폼 최신 공지사항을 확인하세요."}
                  </p>
                </div>
              </div>
            ) : (
              // 등록된 공지가 없을 경우 기존 스마트 가이드로 안전하게 대체 노출
              <div className="flex flex-col justify-between h-full w-full">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-blue-600">
                    <Sparkles className="w-4 h-4" />
                    <span className="text-[11px] font-extrabold tracking-wider uppercase">SMART GUIDE</span>
                  </div>
                  <span className="text-[11px] font-bold text-gray-400 group-hover:text-blue-600 transition-colors flex items-center gap-0.5">
                    더보기 <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-black text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-2">스마트 주보 200% 활용하기</h4>
                  <p className="text-[11px] text-gray-500 mt-1 font-medium">핵심 기능 가이드 보기</p>
                </div>
              </div>
            )}
          </Card>
          );
          })()}
        </div>

        {/* <Card
          className={`mb-8 p-0 rounded-[2rem] border-0 overflow-hidden shadow-xl bg-white group cursor-pointer transition-all duration-500 ${statusUI.isUrgent ? 'animate-strong-glow ring-2 ring-blue-400' : ''}`}
          onClick={() => navigate("/admin/pricing")}
        >
          <div className="flex flex-col md:flex-row items-stretch">
            <div className={`${statusUI.iconBg} p-8 flex items-center justify-center text-white transition-colors duration-500`}>
              <Zap className="w-10 h-10 animate-pulse" />
            </div>
            <div className="p-8 flex-1 flex flex-col md:flex-row items-center justify-between gap-6 bg-white">
              <div>
                <h3 className={`text-xl font-bold mb-1 flex items-center gap-2 ${statusUI.textColor}`}>
                  {statusUI.title} <span className={`${statusUI.badgeBg} text-[10px] px-2 py-0.5 rounded-full tracking-tighter font-black border`}>{statusUI.label}</span>
                </h3>
                <p className="text-gray-500 font-medium">{statusUI.desc}</p>
              </div>
              <div className={`flex items-center gap-2 font-black group-hover:gap-4 transition-all ${statusUI.accentColor}`}>
                연장 및 결제하기 <ChevronRight className="w-5 h-5" />
              </div>
            </div>
          </div>
        </Card> */}

        {/* /super > 기능 업데이트 알림. 전광판처럼 항상 왼쪽으로 흘러가다 사라지고,
            잠시 후 오른쪽에서 다시 나타나는 것을 반복한다. */}
        {/* 2026-12-08: 신 버전에서는 흐르는 파란 띠를 뺌(지저분해 보여서). 구 버전은 그대로 */}
        {showFeatureUpdate && !isNew && (
          <div className="md:order-1 mb-4 flex items-center gap-2.5 bg-blue-600 text-white rounded-2xl px-4 py-2.5 shadow-md">
            <Megaphone className="w-4 h-4 shrink-0" />
            <div ref={noticeContainerRef} className="flex-1 min-w-0 h-4 sm:h-5 overflow-hidden relative">
              {/* 폭 측정 전용 숨김 사본. 항상 같은 위치에 렌더링해 ref가 흔들리지 않게 한다 */}
              <span ref={noticeTextRef} className="text-xs sm:text-[13.5px] font-bold whitespace-nowrap invisible absolute pointer-events-none">
                {featureUpdateMessage}
              </span>

              {noticeMarqueeNeeded ? (
                <span
                  className="text-xs sm:text-[13.5px] font-bold animate-notice-sweep"
                  style={{ animationDuration: `${noticeSweepDuration}s` }}
                >
                  {featureUpdateMessage}
                </span>
              ) : (
                <span className="text-xs sm:text-[13.5px] font-bold whitespace-nowrap block truncate">{featureUpdateMessage}</span>
              )}
            </div>
          </div>
        )}

        <Card className={`${isNew ? "hidden" : "flex"} border-none shadow-md overflow-hidden rounded-[1.75rem] transition-all relative h-full flex-row items-stretch gap-0 ${statusUI.cardBg} ${statusUI.isUrgent ? 'animate-strong-glow' : ''}`}>

          {/* 좌측 파란색 아이콘 박스 (모바일: w-24, PC: sm:w-32) */}
          <div className={`w-24 sm:w-24 min-h-[120px] sm:min-h-0 ${statusUI.iconBg} flex flex-col items-center justify-center gap-2 relative overflow-hidden shrink-0`}>
            <div className="absolute inset-0 bg-black/5"></div>
            <div className="w-12 h-12 sm:w-12 sm:h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner relative z-10">
              <Zap className="w-6 h-6 fill-white/20 animate-pulse" />
            </div>
            {/* 모바일 전용: D-578 배지를 아이콘 하단에 배치 (PC는 우측 타이틀 옆 배지 유지) */}
            <span className="sm:hidden relative z-10 px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 bg-white/20 backdrop-blur-md text-white border border-white/30">
              <Calendar className="w-3 h-3" /> {statusUI.label}
            </span>
          </div>

          {/* 우측 본문 영역 (가로 배치 유지, 모바일 글자/패딩 축소) */}
          <div className="p-4 sm:px-6 sm:py-5 flex-1 min-w-0 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                {/* PC 가독성(2026-12-08): 제목 · 설명 · 버튼 글자를 키움 */}
                <h2 className="text-xs sm:text-[17px] font-black text-slate-900 tracking-tight">
                  {statusUI.title}
                </h2>
                <span className={`hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] sm:text-[13px] font-black items-center gap-1 border shrink-0 ${statusUI.badgeBg}`}>
                  <Calendar className="w-3 h-3" /> {statusUI.label}
                </span>
              </div>

              <p className="text-[11px] sm:text-sm text-slate-600 font-medium mb-2 leading-relaxed">
                {statusUI.desc}
              </p>
            </div>

            {/* 공유받은 부서를 편집 중이면 결제 버튼 대신 안내(결제는 그 부서 계정에서) — 2026-11-29 */}
            {actingShared ? (
              <p className="pt-2 border-t border-slate-100 text-[11px] sm:text-[13.5px] font-bold text-slate-500">결제·연장은 원래 계정에서 할 수 있어요.</p>
            ) : (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                onClick={() => navigate("/admin/pricing")}
                className="text-[11px] sm:text-[13.5px] font-black text-blue-600 hover:text-blue-700 flex items-center gap-1 group cursor-pointer"
              >
                연장 및 결제하기
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
              <button
                onClick={() => navigate("/admin/billing")}
                className="text-[11px] sm:text-[13.5px] font-black text-slate-500 hover:text-slate-700 flex items-center gap-1 group cursor-pointer"
              >
                카드 · 정기결제 관리
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
            )}
          </div>

        </Card>

        {/* 휴대폰 전용 숫자 줄(2026-12-08): 카드 3장 대신 한 줄 3칸, 아이콘 없이 숫자만. PC는 아래 기존 카드 그대로 */}
        <div className={`${isNew ? "hidden" : "md:hidden"} mt-4 mb-2.5 grid grid-cols-3 divide-x divide-slate-100 rounded-2xl bg-white py-3 shadow-sm ring-1 ring-slate-100`}>
          {stats.map((stat, index) => (
            <div key={index} className="min-w-0 px-2 text-center">
              <p className="truncate text-[12px] font-bold text-slate-500">{stat.label}</p>
              <p className={`mt-0.5 truncate text-[20px] font-black ${index === 2 && daysLeft !== null && daysLeft <= 3 ? "text-red-500" : "text-slate-900"}`}>{stat.value}</p>
            </div>
          ))}
        </div>

        {/* 예전 숫자 카드 3장 — 구 버전 화면에서만 보임(2026-12-08) */}
        <div className={isNew ? "hidden" : "hidden md:grid md:grid-cols-3 gap-3 sm:gap-6 mb-8 mt-6"}>
          {stats.map((stat, index) => (
            <Card key={index} className={`p-4 sm:p-6 rounded-3xl border-0 bg-white shadow-sm hover:shadow-md transition-all ${index === 2 ? "col-span-2 md:col-span-1" : ""}`}>
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="text-gray-500 font-bold mb-1 text-xs sm:text-sm truncate">{stat.label}</p>
                  <p className="text-2xl sm:text-3xl font-black text-gray-900">{stat.value}</p>
                </div>
                <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl ${stat.color} flex items-center justify-center text-white shadow-lg shrink-0 [&_svg]:w-5 [&_svg]:h-5 sm:[&_svg]:w-6 sm:[&_svg]:h-6`}>
                  {stat.icon}
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* ── PC: 이번 주 주보 + QR (2026-12-08 A안) ── */}
        <div className={`${isNew ? "grid" : "hidden"} md:order-2 grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px] gap-3 md:gap-4 mb-3 md:mb-4`}>
          {/* 배경 #191F28(2026-12-08 요청) — 어두운 배경이라 글자 · 버튼 색을 밝게 */}
          <div className="relative overflow-hidden rounded-[1.25rem] md:rounded-3xl bg-[#191F28] px-5 py-5 md:px-7 md:py-6 shadow-sm flex flex-col">
            {/* 너무 밋밋하지 않게(2026-12-08): 형광 그라데이션 대신 #191F28 위에 은은한 빛 번짐 + 옅은 점 무늬 + 큰 주보 아이콘 워터마크 */}
            <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(520px 260px at 100% 0%, rgba(49,130,246,.22), transparent 70%), radial-gradient(420px 220px at 0% 100%, rgba(255,255,255,.06), transparent 70%)" }} />
            <span aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07]" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.9) 1px, transparent 1px)", backgroundSize: "18px 18px", maskImage: "linear-gradient(115deg, transparent 35%, #000 100%)", WebkitMaskImage: "linear-gradient(115deg, transparent 35%, #000 100%)" }} />
            <FileText aria-hidden className="pointer-events-none absolute -right-6 -bottom-8 h-48 w-48 rotate-[-12deg] text-white/[.04]" strokeWidth={1.2} />
            <div className="relative flex flex-1 flex-col">
            <div className="flex items-center gap-2 -mt-1">
              <p className="shrink-0 text-[13px] md:text-[14px] font-bold text-slate-400">이번 주 주보</p>
              {publishedBulletin
                ? <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11.5px] font-black text-white"><span className="h-1.5 w-1.5 rounded-full bg-white" />게시 중</span>
                : <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11.5px] font-bold text-slate-300">게시된 주보 없음</span>}
              <span className="ml-auto flex items-center gap-0.5">
                <button type="button" disabled={isExpired} onClick={() => navigate("/admin/history")} className="inline-flex h-8 md:h-9 items-center gap-1.5 rounded-xl px-2 md:px-3 text-[12.5px] md:text-[13.5px] font-semibold text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-50"><HistoryIcon className="hidden md:block w-4 h-4" />지난 주보</button>
                <button type="button" disabled={isExpired} onClick={() => navigate("/admin/church-news")} className="inline-flex h-8 md:h-9 items-center gap-1.5 rounded-xl px-2 md:px-3 text-[12.5px] md:text-[13.5px] font-semibold text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-50"><Megaphone className="hidden md:block w-4 h-4" />교회 소식</button>
              </span>
            </div>
            {publishedBulletin ? (
              <>
                <h2 className="mt-2 md:mt-2.5 truncate text-[22px] md:text-[28px] font-black tracking-tight text-white">{publishedBulletin.title || "제목 없음"}</h2>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] md:text-[15px] font-semibold text-slate-400">
                  <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />{publishedBulletin.date}</span>
                  {publishedBulletin.scripture && <span className="flex items-center gap-1.5"><BookOpen className="w-4 h-4" />{publishedBulletin.scripture}</span>}
                </p>
              </>
            ) : (
              <p className="mt-3 text-[13.5px] md:text-[15px] font-medium text-slate-400 break-keep">새 주보를 만들고 [게시하기]를 누르면 여기와 QR에 바로 나와요.</p>
            )}
            <div className="mt-auto pt-4 md:pt-5 grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
              <button type="button" onClick={() => { if (isExpired && actingShared) { toast.error("원래 계정의 이용 기간이 만료되었습니다."); return; } navigate(isExpired ? "/admin/pricing" : "/admin/editor"); }}
                className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 text-[14px] md:text-[14.5px] font-bold text-white hover:bg-blue-500 transition-colors">
                {isExpired ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />} 새 주보 만들기
              </button>
              {/* 이번 주보 복사(2026-12-08): 리스트의 [수정하기]와 겹치던 [이번 주보 수정] 자리 */}
              {publishedBulletin && (
                <button type="button" disabled={isExpired || !!copyingId} onClick={() => handleCopy(publishedBulletin)}
                  className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/10 px-3 md:px-4 text-[13.5px] md:text-[14.5px] font-bold text-white hover:bg-white/15 transition-colors disabled:opacity-40">
                  <Copy className="w-4 h-4" /> {copyingId === publishedBulletin.id ? "복사하는 중…" : "이번 주보 복사"}
                </button>
              )}
              <button type="button" disabled={!publishedBulletin || isExpired} onClick={() => publishedBulletin && window.open(fixedViewUrl, "_blank")}
                className={`${publishedBulletin ? "" : "col-span-2"} inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/10 px-3 md:px-4 text-[13.5px] md:text-[14.5px] font-bold text-white hover:bg-white/15 transition-colors disabled:opacity-40`}>
                <Eye className="w-4 h-4" /> 성도 화면 보기 ↗
              </button>
            </div>
            </div>
          </div>
          {/* 휴대폰 신 버전 QR(2026-12-08): 세로 카드 대신 가로 한 줄 — 왼쪽 QR, 오른쪽 안내 + 버튼 */}
          <div className={`md:hidden flex items-center gap-4 rounded-[1.25rem] bg-white p-4 shadow-sm ring-1 ring-slate-100 ${isExpired ? "locked-feature" : ""}`}>
            <div className="shrink-0 rounded-xl border border-slate-100 p-1.5"><QRCodeSVG value={fixedViewUrl} size={84} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-slate-800">부서 고정 QR</p>
              <p className="mt-0.5 text-[12px] font-medium text-slate-400 break-keep">매주 새 주보가 이 QR로 열려요</p>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button type="button" onClick={() => setQrPickOpen(true)} className="inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 text-[12.5px] font-bold text-white"><Download className="w-3.5 h-3.5" />QR 저장</button>
                <button type="button" onClick={() => copyToClipboard()} className="inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-slate-100 text-[12.5px] font-bold text-slate-700"><Copy className="w-3.5 h-3.5" />링크 복사</button>
              </div>
            </div>
          </div>
          <div className={`hidden md:flex rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100 flex-col items-center text-center ${isExpired ? "locked-feature" : ""}`}>
            <p className="text-[14px] font-bold text-slate-500">부서 고정 QR</p>
            <div className="mt-3 rounded-2xl border border-slate-100 p-2.5"><QRCodeSVG value={fixedViewUrl} size={120} /></div>
            <p className="mt-2.5 text-[12.5px] font-medium text-slate-400 break-keep">매주 새 주보가 이 QR로 열려요</p>
            <div className="mt-3 grid w-full grid-cols-2 gap-1.5">
              <button type="button" onClick={() => setQrPickOpen(true)} className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-blue-600 text-[13px] font-bold text-white hover:bg-blue-700"><Download className="w-3.5 h-3.5" />QR 저장</button>
              <button type="button" onClick={() => copyToClipboard()} className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-slate-100 text-[13px] font-bold text-slate-700 hover:bg-slate-200"><Copy className="w-3.5 h-3.5" />링크 복사</button>
            </div>
          </div>
        </div>

        {/* ── PC: 숫자 · 이용 상태 한 줄 (2026-12-08 A안) ── */}
        <div className={`${isNew ? "hidden md:flex" : "hidden"} md:order-3 items-stretch rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 divide-x divide-slate-100 mb-2 ${statusUI.isUrgent ? "ring-2 ring-red-300" : ""}`}>
          <div className="px-6 py-4 min-w-[140px]"><p className="text-[13px] font-bold text-slate-500">전체 주보</p><p className="mt-0.5 text-[24px] font-black text-slate-900">{stats[0].value}</p></div>
          <div className="px-6 py-4 min-w-[140px]"><p className="text-[13px] font-bold text-slate-500">이번 달 조회수</p><p className="mt-0.5 text-[24px] font-black text-slate-900">{stats[1].value}</p></div>
          <div className="px-6 py-4 flex-1 min-w-0 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-slate-500">이용 상태</p>
              <p className={`mt-0.5 truncate text-[17px] font-black ${statusUI.textColor}`}>{statusUI.title} <span className="ml-1 text-[13px] font-bold text-slate-400">{statusUI.label}</span></p>
            </div>
            {actingShared ? (
              <p className="shrink-0 text-[13px] font-bold text-slate-500">결제·연장은 원래 계정에서 할 수 있어요.</p>
            ) : (
              <div className="shrink-0 flex items-center gap-1.5">
                <button type="button" onClick={() => navigate("/admin/pricing")} className="inline-flex h-9 items-center gap-0.5 rounded-lg bg-blue-50 px-3 text-[13px] font-bold text-blue-700 hover:bg-blue-100">연장 · 결제 <ChevronRight className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => navigate("/admin/billing")} className="inline-flex h-9 items-center gap-0.5 rounded-lg px-3 text-[13px] font-bold text-slate-500 hover:bg-slate-50">카드 · 정기결제 <ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
            )}
          </div>
        </div>

        {/* 휴대폰 신 버전 숫자 · 이용 상태(2026-12-08): PC 한 줄을 휴대폰에선 3칸 + 아래 버튼 줄로 */}
        <div className={`${isNew ? "md:hidden" : "hidden"} rounded-[1.25rem] bg-white shadow-sm ring-1 ring-slate-100 ${statusUI.isUrgent ? "ring-2 ring-red-300" : ""}`}>
          <div className="grid grid-cols-3 divide-x divide-slate-100 py-3">
            {stats.map((stat, index) => (
              <div key={index} className="min-w-0 px-2 text-center">
                <p className="truncate text-[12px] font-bold text-slate-500">{stat.label}</p>
                <p className={`mt-0.5 truncate text-[20px] font-black ${index === 2 && daysLeft !== null && daysLeft <= 3 ? "text-red-500" : "text-slate-900"}`}>{stat.value}</p>
              </div>
            ))}
          </div>
          {actingShared ? (
            <p className="border-t border-slate-100 px-4 py-2.5 text-center text-[12px] font-bold text-slate-500">결제·연장은 원래 계정에서 할 수 있어요.</p>
          ) : (
            <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
              <button type="button" onClick={() => navigate("/admin/pricing")} className="inline-flex h-10 items-center justify-center gap-0.5 text-[12.5px] font-bold text-blue-700">연장 · 결제 <ChevronRight className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => navigate("/admin/billing")} className="inline-flex h-10 items-center justify-center gap-0.5 text-[12.5px] font-bold text-slate-500">카드 · 정기결제 <ChevronRight className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </div>

        <div className={`${isNew ? "hidden" : "mb-5 md:mb-10"} relative`}>
          {/* 휴대폰 전용 압축 화면(2026-12-08): 큰 카드 3장 + 게시 중 주보 + QR이 자리를 너무 많이 차지해서 한 화면에 들어오게 줄임. PC는 아래 기존 카드 그대로 */}
          <div className="md:hidden space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              {([
                { label: "새 주보", icon: isExpired ? <Lock className="w-5 h-5" /> : <Plus className="w-5 h-5" />, go: "/admin/editor", primary: true },
                { label: "지난 주보", icon: isExpired ? <Lock className="w-5 h-5" /> : <HistoryIcon className="w-5 h-5" />, go: "/admin/history", color: "bg-emerald-500" },
                { label: "교회 소식", icon: isExpired ? <Lock className="w-5 h-5" /> : <Megaphone className="w-5 h-5" />, go: "/admin/church-news", color: "bg-orange-500" },
              ] as { label: string; icon: React.ReactNode; go: string; primary?: boolean; color?: string }[]).map((x) => (
                <button key={x.label} type="button" disabled={isExpired} onClick={() => navigate(x.go)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3 text-[13px] font-bold shadow-sm active:scale-95 transition-transform disabled:opacity-50 ${x.primary ? "bg-blue-600 text-white" : "bg-white text-slate-800 ring-1 ring-slate-100"}`}>
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${x.primary ? "bg-white/20" : `${x.color} text-white`}`}>{x.icon}</span>
                  {x.label}
                </button>
              ))}
            </div>

            <div className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 ${isExpired ? "locked-feature" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[15px] font-black text-slate-900">
                  현재 게시 중인 주보
                  {publishedBulletin
                    ? <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10.5px] font-black text-white">LIVE</span>
                    : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-500">없음</span>}
                </p>
                <button type="button" disabled={!publishedBulletin || isExpired} onClick={() => publishedBulletin && window.open(fixedViewUrl, "_blank")}
                  className="shrink-0 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12.5px] font-bold text-white disabled:opacity-40">성도 화면 ↗</button>
              </div>
              {publishedBulletin ? (
                <div className="mt-2.5">
                  <p className="truncate text-[15px] font-bold text-slate-800">{publishedBulletin.title || "제목 없음"}</p>
                  <p className="mt-0.5 truncate text-[13px] font-semibold text-slate-500">{publishedBulletin.date}{publishedBulletin.scripture ? ` · ${publishedBulletin.scripture}` : ""}</p>
                </div>
              ) : (
                <p className="mt-2 text-[13px] font-medium text-slate-500">주보를 게시하면 QR에 바로 반영돼요.</p>
              )}
            </div>

            <div className={`flex items-center gap-3.5 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-100 ${isExpired ? "locked-feature" : ""}`}>
              <div className="shrink-0 rounded-xl border border-slate-100 p-1.5">
                <QRCodeSVG value={fixedViewUrl} size={76} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-black text-slate-900">부서 고정 QR 코드</p>
                <p className="mt-0.5 text-[12.5px] font-medium leading-snug text-slate-500">매주 새 주보가 이 QR로 열려요</p>
                <div className="mt-2 flex gap-1.5">
                  <button type="button" disabled={isExpired} onClick={() => downloadQRCode()} className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[12px] font-bold text-white disabled:opacity-50"><Download className="w-3.5 h-3.5" />QR 저장</button>
                  <button type="button" disabled={isExpired} onClick={() => copyToClipboard()} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[12px] font-bold text-slate-700 disabled:opacity-50"><Copy className="w-3.5 h-3.5" />링크 복사</button>
                  <button type="button" disabled={isExpired} onClick={openPoster} className="flex items-center gap-1 rounded-lg bg-orange-50 px-2.5 py-1.5 text-[12px] font-bold text-orange-600 disabled:opacity-50"><FileText className="w-3.5 h-3.5" />포스터</button>
                </div>
              </div>
            </div>
          </div>

          <div className="hidden md:grid md:grid-cols-3 gap-4 mb-6">
            <Card onClick={() => !isExpired && navigate("/admin/editor")} className={`p-5 sm:p-6 rounded-3xl border-0 bg-blue-600 text-white transition-all group shadow-lg ${isExpired ? 'locked-feature' : 'cursor-pointer hover:shadow-2xl hover:-translate-y-1'}`}>
              <div className="flex items-center gap-4 sm:gap-5">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  {isExpired ? <Lock className="w-6 h-6 sm:w-8 sm:h-8" /> : <Plus className="w-6 h-6 sm:w-8 sm:h-8" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-xl font-bold mb-1">새 주보 만들기</h3>
                  <p className="text-blue-100 opacity-80 text-xs sm:text-sm">주보를 작성하고 즉시 발행하세요</p>
                </div>
              </div>
            </Card>
            <Card onClick={() => !isExpired && navigate("/admin/history")} className={`p-5 sm:p-6 rounded-3xl border-0 bg-white transition-all group shadow-sm border border-gray-50 ${isExpired ? 'locked-feature' : 'cursor-pointer hover:shadow-xl'}`}>
              <div className="flex items-center gap-4 sm:gap-5">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-emerald-500 flex items-center justify-center text-white group-hover:scale-110 transition-transform shadow-lg shrink-0">
                  {isExpired ? <Lock className="w-6 h-6 sm:w-8 sm:h-8" /> : <HistoryIcon className="w-6 h-6 sm:w-8 sm:h-8" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-xl font-bold mb-1 text-gray-900">주보 히스토리</h3>
                  <p className="text-gray-500 text-xs sm:text-sm font-medium">과거 주보 보기 및 간편 재사용</p>
                </div>
              </div>
            </Card>
            <Card onClick={() => !isExpired && navigate("/admin/church-news")} className={`p-5 sm:p-6 rounded-3xl border-0 bg-white transition-all group shadow-sm border border-gray-50 ${isExpired ? 'locked-feature' : 'cursor-pointer hover:shadow-xl'}`}>
              <div className="flex items-center gap-4 sm:gap-5">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-orange-500 flex items-center justify-center text-white group-hover:scale-110 transition-transform shadow-lg shrink-0">
                  {isExpired ? <Lock className="w-6 h-6 sm:w-8 sm:h-8" /> : <Megaphone className="w-6 h-6 sm:w-8 sm:h-8" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-xl font-bold mb-1 text-gray-900">교회 소식 모아보기</h3>
                  <p className="text-gray-500 text-xs sm:text-sm font-medium">지난 소식을 날짜순으로 모아 봐요</p>
                </div>
              </div>
            </Card>
          </div>

          <Card className={`hidden md:block mb-6 p-5 sm:p-8 rounded-[2rem] border-0 bg-white shadow-lg overflow-hidden relative border border-blue-50 transition-all ${isExpired ? 'locked-feature' : ''}`}>
            <div className="flex flex-col md:flex-row items-center gap-4 sm:gap-8">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-3xl bg-blue-50 flex items-center justify-center text-blue-600 shadow-inner flex-shrink-0">
                <Globe className="w-7 h-7 sm:w-10 sm:h-10 animate-pulse" />
              </div>
              <div className="flex-1 text-center md:text-left">
                <div className="flex flex-col md:flex-row items-center gap-2 sm:gap-3 mb-2 sm:mb-3">
                  <h3 className="text-lg sm:text-2xl font-black text-gray-900 tracking-tight">현재 게시 중인 주보</h3>
                  {publishedBulletin ? (
                    <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black shadow-sm border border-blue-700 uppercase tracking-widest">
                      <CheckCircle2 className="w-3.5 h-3.5" /> LIVE 게시 중
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-500 text-xs font-bold border border-gray-200">
                      게시된 주보 없음
                    </span>
                  )}
                </div>
                {publishedBulletin ? (
<div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-4 py-1 sm:py-2 text-sm sm:text-base">
                    <div className="flex items-center justify-center md:justify-start gap-2 text-gray-600 font-bold"><Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500" />{publishedBulletin.date}</div>
                    <div className="flex items-center justify-center md:justify-start gap-2 text-gray-600 font-bold"><BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-purple-500" />{publishedBulletin.scripture || "본문 없음"}</div>
                    <div className="flex items-center justify-center md:justify-start gap-2 text-gray-600 font-bold truncate"><FileText className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500 shrink-0" />{publishedBulletin.title}</div>
                  </div>
                ) : (
                  <p className="text-gray-400 font-medium text-sm sm:text-base">작성된 주보를 '게시하기'하면 QR에 즉시 반영됩니다.</p>
                )}
              </div>
              <Button disabled={!publishedBulletin || isExpired} onClick={() => publishedBulletin && window.open(fixedViewUrl, "_blank")} className="bg-gray-900 hover:bg-black text-white px-6 py-4 sm:px-8 sm:py-6 rounded-2xl font-bold shadow-lg transition-all w-full md:w-auto">성도 화면 확인</Button>
            </div>
          </Card>

          <Card className={`hidden md:block p-5 sm:p-8 rounded-[2rem] border-0 bg-white shadow-lg overflow-hidden relative group border border-blue-50 transition-all ${isExpired ? 'locked-feature' : ''}`}>
            <div className="relative z-10 flex flex-col md:flex-row items-center gap-5 sm:gap-10">
              <div className="bg-white p-3 sm:p-4 rounded-3xl shadow-sm border border-gray-100 shrink-0">
                <QRCodeSVG id="bulletin-qr" value={fixedViewUrl} size={150} />
              </div>
              <div className="flex-1 text-center md:text-left">
                <div className="flex flex-col md:flex-row items-center gap-2 sm:gap-3 mb-2 sm:mb-4">
                  <div className="px-4 py-1.5 bg-blue-600 text-white rounded-full text-[10px] font-black tracking-widest uppercase">Active</div>
                  <h3 className="text-lg sm:text-2xl font-black text-gray-900 tracking-tight">부서 고정 QR 코드</h3>
                </div>
                <p className="text-gray-600 text-sm sm:text-base leading-relaxed mb-4 sm:mb-6 font-medium">이 QR 하나로 매주 새롭게 발행되는 주보를 확인할 수 있습니다.</p>
                <div className="flex flex-wrap gap-2 sm:gap-3 justify-center md:justify-start">
                  <Button onClick={() => !isExpired && downloadQRCode()} disabled={isExpired} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 sm:px-8 sm:py-6 rounded-2xl font-bold shadow-lg transition-all text-sm sm:text-base">
                    <Download className="w-4 h-4 mr-2" /> QR 이미지 저장
                  </Button>
                  <Button onClick={() => !isExpired && copyToClipboard()} disabled={isExpired} variant="outline" className="px-5 py-3 sm:px-8 sm:py-6 rounded-2xl font-bold border-gray-200 text-gray-600 hover:bg-gray-50 shadow-sm transition-all text-sm sm:text-base">
                    <Copy className="w-4 h-4 mr-2" /> 링크 복사
                  </Button>
                  <Button onClick={openPoster} disabled={isExpired} variant="outline" className="px-5 py-3 sm:px-8 sm:py-6 rounded-2xl font-bold border-orange-200 bg-orange-50 text-orange-600 hover:bg-orange-100 shadow-sm transition-all text-sm sm:text-base">
                    <FileText className="w-4 h-4 mr-2" /> QR 포스터 디자인 저장
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
        <div className={`md:order-4 ${isNew ? "mt-6" : "mt-2"} md:mt-8 transition-all ${isExpired ? 'relative' : ''} ${isNew ? "md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:gap-5 md:items-start" : ""}`}>
          {/* 새 버전 PC(2026-12-08): 최근 주보는 왼쪽 약 3/5, 오른쪽에 공지사항 */}
          <div className="min-w-0">
          <div className="flex justify-between items-center mb-3 sm:mb-4 px-1 h-10">
            <h2 className="text-xl sm:text-[22px] font-bold flex items-center gap-2"><div className="w-1.5 h-5 bg-blue-600 rounded-full"></div>최근 주보 리스트</h2>
            <Button variant="ghost" onClick={() => !isExpired && navigate("/admin/history")} disabled={isExpired} className="rounded-full font-bold text-gray-500 hover:text-purple-600">전체보기</Button>
          </div>

          <div className="space-y-2.5 sm:space-y-3">
            {isLoading ? (
              <div className="text-center py-20 bg-white/50 rounded-3xl border-2 border-dashed border-gray-100">
                <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
                <p className="text-gray-400 font-medium">데이터 로딩 중...</p>
              </div>
            ) : recentBulletins.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-[2rem] border border-gray-100 shadow-sm">
                {/* <FileText className="w-16 h-16 text-gray-100 mx-auto mb-4" />
                <p className="text-gray-400 font-medium mb-4">아직 작성된 주보가 없습니다</p>
                <Button onClick={() => navigate("/admin/editor")} variant="outline" className="rounded-full border-blue-100 text-blue-600 font-bold">첫 주보 만들기</Button> */}

                {isExpired ? (
                  <>
                    <Lock className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500 font-medium mb-4">이용 기간이 만료되어 주보를 이용할 수 없습니다</p>
                    {actingShared ? <p className="text-sm font-bold text-slate-500">결제·연장은 원래 계정에서 할 수 있어요.</p> : <Button
                      onClick={() => navigate("/admin/pricing")}
                      className="rounded-full bg-blue-600 text-white font-bold hover:bg-blue-700 px-6"
                    >
                      연장 및 결제하기
                    </Button>}
                  </>
                ) : (
                  <>
                    <FileText className="w-16 h-16 text-gray-100 mx-auto mb-4" />
                    <p className="text-gray-400 font-medium mb-4">아직 작성된 주보가 없습니다</p>
                    <Button
                      onClick={() => navigate("/admin/editor")}
                      variant="outline"
                      className="rounded-full border-blue-100 text-blue-600 font-bold"
                    >
                      첫 주보 만들기
                    </Button>
                  </>
                )}
              </div>
            ) : isNew ? (
              // 최근 주보 리스트 새 디자인(2026-12-08): 카드 여러 장 대신 흰 판 하나에 줄 단위 목록.
              // 왼쪽 날짜 칸(월/일/요일) · 가운데 제목+상태 · 오른쪽 할 일 버튼. 게시 중인 주보는 파란 날짜 칸 + 옅은 파란 배경으로 구분(왼쪽 막대는 뺌)
              <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
                <AnimatePresence initial={false}>
                {recentBulletins.map((bullet, idx) => {
                  const isCurrentlyActive = publishedBulletin?.id === bullet.id;
                  const isFresh = freshId === bullet.id;
                  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(bullet.date || ""));
                  const isDraft = bullet.status === "draft";
                  return (
                    <motion.div key={bullet.id} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className={`relative ${idx > 0 ? "border-t border-slate-100" : ""} ${isFresh ? "bg-emerald-50/60" : "hover:bg-slate-50/70"} transition-colors ${isExpired ? "locked-feature" : ""}`}>
                      {/* 휴대폰(2026-12-08): 줄마다 붙던 버튼 줄을 빼고 한 줄로 — 줄을 누르면 수정, 오른쪽 ⋯ 에 게시·미리보기·수정·복사 */}
                      <div className="flex items-center gap-2 px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
                        <div className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 sm:cursor-default"
                          onClick={() => { if (!isExpired && window.matchMedia("(max-width: 639px)").matches) navigate(`/admin/editor/${bullet.id}`); }}>
                          {/* 정리(2026-12-08): 날짜 칸은 모두 같은 회색(게시 중도 파랗게 칠하지 않음), 요일 줄 뺌.
                              상태 표시는 제목 오른쪽에 작은 글자로 한 개만, 아래 줄은 날짜를 다시 쓰지 않고 본문만(요일은 거의 다 일요일이라 뺌) */}
                          <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                            <span className="text-[10.5px] font-bold leading-none text-slate-400">{m ? `${Number(m[2])}월` : ""}</span>
                            <span className="mt-1 text-[18px] font-black leading-none">{m ? Number(m[3]) : "-"}</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <p className="truncate text-[16px] font-bold text-slate-900">{bullet.title || "제목 없음"}</p>
                              {isFresh ? <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-600">방금 복사됨</span>
                                : isCurrentlyActive ? <span className="sm:hidden shrink-0 rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold text-blue-600">게시 중</span> /* (2026-12-13) PC는 오른쪽 [게시] 자리에 "게시 중" 표시, 휴대폰만 뱃지 */
                                : isDraft ? <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-500">임시 저장</span> : null}
                            </div>
                            {bullet.scripture && <p className="mt-1 truncate text-[12.5px] font-medium text-slate-400">{bullet.scripture}</p>}
                          </div>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button type="button" aria-label="주보 메뉴" className="sm:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><MoreHorizontal className="h-5 w-5" /></button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            {!isCurrentlyActive && <DropdownMenuItem disabled={isExpired} onSelect={() => handlePublish(bullet)} className="text-[14px] font-bold text-blue-600"><Send className="h-4 w-4 text-blue-600" />게시하기</DropdownMenuItem>}
                            <DropdownMenuItem onSelect={() => window.open(`${window.location.origin}/view/${bullet.id}`, "_blank")} className="text-[14px] font-semibold"><Eye className="h-4 w-4" />미리보기</DropdownMenuItem>
                            <DropdownMenuItem disabled={isExpired} onSelect={() => navigate(`/admin/editor/${bullet.id}`)} className="text-[14px] font-semibold"><Pencil className="h-4 w-4" />수정</DropdownMenuItem>
                            <DropdownMenuItem disabled={isExpired || !!copyingId} onSelect={() => handleCopy(bullet)} className="text-[14px] font-semibold"><Copy className="h-4 w-4" />복사</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <div className="hidden sm:flex shrink-0 items-center gap-1.5">
                          {!isCurrentlyActive ? (
                            // (2026-12-13) 게시 / 게시 중 한 쌍: 같은 알약 모양·폭, 파랑 / 초록 그라데이션
                            <button type="button" disabled={isExpired} onClick={() => handlePublish(bullet)}
                              style={{ background: "linear-gradient(135deg,#4F8BFF,#2563EB)", boxShadow: "0 4px 12px rgba(37,99,235,.28), inset 0 1px 0 rgba(255,255,255,.25)" }}
                              className="inline-flex h-9 min-w-[88px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-extrabold text-white transition hover:-translate-y-px hover:brightness-105 disabled:opacity-50"><Send className="h-3.5 w-3.5" />게시</button>
                          ) : (
                            // (2026-12-13) 게시 중: [게시] 버튼과 같은 자리·크기의 초록 상태 표시(누르는 버튼 아님)
                            <span title="지금 성도 화면에 보이는 주보예요"
                              style={{ background: "linear-gradient(135deg,#34D399,#10B981)", boxShadow: "0 4px 12px rgba(16,185,129,.28), inset 0 1px 0 rgba(255,255,255,.25)" }}
                              className="inline-flex h-9 min-w-[88px] cursor-default items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-extrabold text-white">
                              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/25"><Check className="h-2.5 w-2.5" strokeWidth={4} /></span>게시 중
                            </span>
                          )}
                          <button type="button" onClick={() => window.open(`${window.location.origin}/view/${bullet.id}`, "_blank")} title="성도 화면처럼 미리 보기"
                            className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100"><Eye className="h-3.5 w-3.5" />미리보기</button>
                          <button type="button" disabled={isExpired} onClick={() => navigate(`/admin/editor/${bullet.id}`)}
                            className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"><Pencil className="h-3.5 w-3.5" />수정</button>
                          <button type="button" disabled={isExpired || !!copyingId} onClick={() => handleCopy(bullet)} title="이 주보를 그대로 복사해 새 주보를 만들어요"
                            className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"><Copy className="h-3.5 w-3.5" />{copyingId === bullet.id ? "복사 중…" : "복사"}</button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            ) : (
              <AnimatePresence initial={false}>
              {recentBulletins.map((bullet) => {
                const isCurrentlyActive = publishedBulletin?.id === bullet.id;
                const isFresh = freshId === bullet.id;
                return (
                  // 복사본이 맨 위에 생길 때 기존 주보들이 스르륵 아래로 밀려 내려가게(2026-12-08)
                  <motion.div key={bullet.id} layout initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
                  <Card className={`p-3.5 sm:px-5 sm:py-4 rounded-2xl border-0 bg-white shadow-sm hover:shadow-md transition-all group ${isCurrentlyActive ? 'ring-2 ring-blue-500 bg-blue-50/20 shadow-blue-100' : ''} ${isFresh ? 'ring-2 ring-emerald-400 bg-emerald-50/40' : ''} ${isExpired ? 'locked-feature' : ''}`}>
                    <div className={`flex flex-col justify-between gap-3 ${isNew ? "" : "sm:flex-row sm:items-center sm:gap-6"}`}>
                      <div className="flex items-center gap-3 sm:gap-5 flex-1 min-w-0">
                        <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shadow-inner transition-all shrink-0 ${isCurrentlyActive ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                          {isExpired ? <Lock className="w-5 h-5 sm:w-6 sm:h-6" /> : <FileText className="w-5 h-5 sm:w-6 sm:h-6" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <h3 className="font-bold text-[15px] sm:text-[17px] text-gray-900 group-hover:text-blue-600 transition-colors truncate">{bullet.title}</h3>
                            {isFresh && <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10.5px] sm:text-[11px] font-black shrink-0">방금 복사됨</span>}
                            {isCurrentlyActive && (
                              <span className="flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-blue-600 text-white text-[10.5px] sm:text-[10px] font-black uppercase tracking-wider sm:tracking-widest shrink-0">
                                <Globe className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> 게시 중
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-[13px] sm:text-sm font-bold text-gray-500 sm:text-gray-400">
                            <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />{bullet.date}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto shrink-0">
                        {/* 이미 게시 중인 주보는 제목 옆 배지로 이미 표시되므로, 눌러도 반응 없는 중복 버튼은 생략합니다 */}
                        {!isCurrentlyActive && (
                          <Button
                            disabled={isExpired}
                            onClick={() => handlePublish(bullet)}
                            className={`flex-1 sm:flex-none whitespace-nowrap h-10 sm:h-9 rounded-xl sm:rounded-2xl font-black transition-all shadow-md text-[13px] sm:text-sm px-2 sm:px-6 ${isExpired ? 'bg-gray-200 text-gray-400' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
                          >
                            <Send className="hidden sm:inline-block sm:w-4 sm:h-4 sm:mr-2" />게시하기
                          </Button>
                        )}
                        {/* 휴대폰(2026-12-08): 글자만 있는 것처럼 보여 버튼인지 애매하던 문제 → 아이콘 + 색 있는 버튼 */}
                        <button type="button" className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 whitespace-nowrap h-10 sm:h-9 rounded-xl sm:rounded-2xl font-bold border border-slate-200 bg-slate-100 text-slate-700 sm:bg-white hover:bg-slate-50 px-2 sm:px-6 text-[13px] sm:text-sm transition-colors" onClick={() => window.open(`${window.location.origin}/view/${bullet.id}`, "_blank")}>미리보기</button>
                        <button type="button" disabled={isExpired} className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 whitespace-nowrap h-10 sm:h-9 rounded-xl sm:rounded-2xl font-bold border border-blue-200 bg-blue-50 text-blue-700 sm:border-slate-200 sm:bg-slate-50 sm:text-slate-600 hover:bg-blue-100 sm:hover:bg-slate-100 px-2 sm:px-6 text-[13px] sm:text-sm transition-colors disabled:opacity-50" onClick={() => navigate(`/admin/editor/${bullet.id}`)}>수정하기</button>
                        {/* 복사(2026-12-08, 새 버전 화면만): /admin/history의 [복사]와 같은 기능 */}
                        {isNew && (
                          <button type="button" disabled={isExpired || !!copyingId} onClick={() => handleCopy(bullet)} title="이 주보를 그대로 복사해 새 주보를 만들어요"
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 whitespace-nowrap h-10 sm:h-9 rounded-xl sm:rounded-2xl font-bold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 px-2 sm:px-5 text-[13px] sm:text-sm transition-colors disabled:opacity-50">
                            <Copy className="hidden sm:block w-4 h-4" />{copyingId === bullet.id ? "복사 중…" : "복사"}
                          </button>
                        )}
                      </div>
                    </div>
                  </Card>
                  </motion.div>
                );
              })}
              </AnimatePresence>
            )}
          </div>
          </div>
          {/* 공지사항(새 버전 PC 오른쪽, 2026-12-08) — 최근 공지 최대 3건 */}
          {isNew && (
            <div className="mt-8 flex flex-col md:mt-0 md:sticky md:top-24">
            {/* 왼쪽 "최근 주보 리스트"와 같은 모양의 섹션 제목(2026-12-08) */}
            <div className="flex justify-between items-center mb-3 sm:mb-4 px-1 h-10">
              <h2 className="text-xl sm:text-[22px] font-bold flex items-center gap-2"><div className="w-1.5 h-5 bg-blue-600 rounded-full"></div>공지사항</h2>
              <button type="button" onClick={() => navigate("/admin/notify")} className="rounded-full px-3 py-2 text-sm font-bold text-gray-500 hover:text-blue-600">전체보기</button>
            </div>
            <aside className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
              {cardNotices.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {cardNotices.slice(0, 3).map((n: any, idx: number) => {
                    // (2026-12-23) 최근 7일 안에 올라온 공지는 연한 빨간 배경 + NEW
                    const c = n.createdAt;
                    const t = c?.toMillis ? c.toMillis() : c?.seconds ? c.seconds * 1000 : 0;
                    const fresh = !!t && Date.now() - t < 7 * 864e5;
                    return (
                    <li key={n.id || idx}>
                      <button type="button" onClick={() => navigate("/admin/notify")} className={`group block w-full px-5 py-3.5 text-left ${fresh ? "bg-red-50" : ""}`}>
                        {fresh && <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-black text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />NEW</span>}
                        <p className={`line-clamp-2 break-keep text-[14.5px] font-bold leading-snug ${fresh ? "text-red-600" : "text-slate-800"} group-hover:text-blue-600`}>{n.title || "공지사항"}</p>
                        <p className={`mt-1 truncate text-[12.5px] font-medium ${fresh ? "text-red-400" : "text-slate-400"}`}>{n.content || n.desc || ""}</p>
                      </button>
                    </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-5 py-4 text-[13px] font-medium text-slate-400">새 공지가 없어요.</p>
              )}
            </aside>
            <div className="h-4" />
            {/* 수련회 등 안내 배너(새 버전 PC 오른쪽, 2026-12-08) — 좁은 칸에 맞춘 세로 모양. 슬라이드 상태 · 버튼 동작은 위 배너와 같음 */}
            <div onClick={handleBannerClick} className="group relative cursor-pointer overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-sm">
              <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-blue-500/15 blur-2xl" />
              <div className="relative flex items-center justify-between gap-2">
                <span className="rounded-full bg-blue-500 px-2 py-0.5 text-[10.5px] font-black text-white">{activeBanner.badge}</span>
                <span className="flex items-center gap-1">
                  <button type="button" onClick={handlePrevBanner} aria-label="이전 배너" className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/25"><ChevronLeft className="h-4 w-4" /></button>
                  <button type="button" onClick={handleNextBanner} aria-label="다음 배너" className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/25"><ChevronRight className="h-4 w-4" /></button>
                </span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={activeBanner.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }} className="relative">
                  <p className="mt-3 text-[11.5px] font-semibold tracking-wide text-blue-200">{activeBanner.tag}</p>
                  <p className="mt-1 break-keep text-[16px] font-bold leading-snug group-hover:text-blue-200 transition-colors">{activeBanner.title}</p>
                  <p className="mt-1.5 line-clamp-2 break-keep text-[12.5px] leading-relaxed text-slate-300">{activeBanner.desc}</p>
                </motion.div>
              </AnimatePresence>
              <div className="relative mt-4 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[12.5px] font-bold">{activeBanner.buttonText}<ExternalLink className="h-3.5 w-3.5 opacity-70" /></span>
                <span className="flex items-center gap-1.5">
                  {bannerSlides.map((_, idx) => <span key={idx} className={`h-1 rounded-full transition-all duration-300 ${currentSlide === idx ? "w-4 bg-blue-400" : "w-1 bg-white/30"}`} />)}
                </span>
              </div>
            </div>
            </div>
          )}
        </div>
      </div>

      <Dialog open={showTrialDialog} onOpenChange={setShowTrialDialog}>
        <DialogContent className="rounded-[2.5rem] max-w-md border-0 p-8 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-3xl font-black tracking-tight text-center">환영합니다! 🎉</DialogTitle>
            <div className="text-base pt-6 space-y-6 text-center">
              <div className="bg-blue-50 p-6 rounded-[1.5rem] border border-blue-100">
                <p className="font-bold text-blue-900 text-lg mb-1">1개월 무료 체험이 시작되었습니다</p>
                <p className="text-blue-700 font-medium opacity-80">{daysLeft && daysLeft > 0 ? daysLeft : 30}일 동안 모든 기능을 마음껏 써보세요!</p>
              </div>
            </div>
          </DialogHeader>
          {/* <Button onClick={() => setShowTrialDialog(false)} className="w-full rounded-2xl py-7 bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-xl font-bold text-lg mt-4 transition-all text-white">지금 시작하기</Button> */}
          <Button onClick={handleClose} className="w-full rounded-2xl py-7 bg-blue-600 hover:bg-blue-700 font-bold text-lg mt-4 transition-all text-white">지금 시작하기</Button>
        </DialogContent>
      </Dialog>
      <KakaoChannelButton />
    </div>
  );
}
