import { useState, useEffect, useRef } from "react";
import { useSmoothNavigate as useNavigate, preloadAdminPages } from "../../utils/smoothNavigate"; // 관리자 화면 사이 부드러운 이동(2026-11-25)
import { PromoPopup } from "../components/PromoPopup";
import { auth, db } from "../../firebase";
import { KakaoChannelButton } from "../components/KakaoChannelButton";
import { AnimatePresence, motion } from "framer-motion";
import {
  doc, getDoc, updateDoc, serverTimestamp, collection, query,
  where, orderBy, getDocs, limit, writeBatch, addDoc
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
  Plus, FileText, History as HistoryIcon, LogOut, Calendar, Eye, Smartphone, Download, Send,
  CheckCircle2, BookOpen, Globe, Copy, Zap, ChevronRight, ShieldCheck, Lock, Megaphone,
  X, Sparkles, Youtube, ExternalLink, ChevronLeft, Briefcase, ChevronDown, MapPin, Music2,
  Clapperboard, Users, ImagePlus, HeartHandshake,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "../components/ui/dialog";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "../components/ui/dropdown-menu";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { useJobBoardEnabled } from "../../hooks/useJobBoardEnabled";
import { useFeatureUpdateNotice } from "../../hooks/useFeatureUpdateNotice";
import { calculateDaysLeft, getPlanTierMeta } from "../../utils/subscriptionTier";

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
  const [sideMaxH, setSideMaxH] = useState<number | null>(null);
  useEffect(() => {
    const calc = () => {
      const f = document.querySelector("footer");
      const top = f ? f.getBoundingClientRect().top : Infinity;
      setSideMaxH(Math.max(120, Math.min(window.innerHeight - 100, top - 84 - 16)));
    };
    calc();
    window.addEventListener("scroll", calc, { passive: true });
    window.addEventListener("resize", calc);
    return () => { window.removeEventListener("scroll", calc); window.removeEventListener("resize", calc); };
  }, []);
  // 주보 편집 공유(2026-11-29): 나에게 공유된 부서 목록 · 공유 설정 창
  const [sharedWithMe, setSharedWithMe] = useState<SharedAccount[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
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
      getDoc(doc(db, "users", u.uid)).then((d) => { setEditorWebsiteAllowed(d.data()?.websiteAllowed === true); return d.data()?.accountType === "editor"; }).catch(() => false),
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

  const fetchBulletinsData = async (uid: string) => {
    try {
      setIsLoading(true);
      const bulletinsRef = collection(db, "bulletins");
      const recentQuery = query(bulletinsRef, where("authorId", "==", uid), orderBy("date", "desc"), limit(5));
      const recentSnap = await getDocs(recentQuery);
      setRecentBulletins(recentSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));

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
      const SPEED = 50; // px/s
      const travelDuration = (containerWidth + textWidth) / SPEED;
      setNoticeSweepDuration(travelDuration / 0.7);
    }
  }, [showFeatureUpdate, featureUpdateMessage]);

  const stats = [
    { label: "전체 주보", value: recentBulletins.length.toString(), icon: <FileText className="w-6 h-6" />, color: "from-blue-500 to-blue-600" },
    { label: "이번 달 조회수", value: (userData?.monthlyViews || 0).toLocaleString(), icon: <Eye className="w-6 h-6" />, color: "from-purple-500 to-purple-600" },
    { label: "이용 만료까지", value: daysLeft !== null ? (daysLeft <= 0 ? "만료" : `${daysLeft}일`) : "계산 중", icon: <Calendar className="w-6 h-6" />, color: daysLeft !== null && daysLeft <= 3 ? "from-red-500 to-orange-600" : (daysLeft !== null && daysLeft <= 7 ? "from-emerald-500 to-teal-600" : "from-blue-500 to-indigo-600") }
  ];

  const currentNotice = bannerNotices.length > 0 ? bannerNotices[currentSlideIndex] : null;

  return (
    <div className="ad-root min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 font-sans">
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
                  {/* 종이 주보 만들기(2026-11-24): 홈페이지 없이도 종이 주보를 만드는 화면. 지금은 준비중(들어가면 흐린 미리보기) */}
                  <DropdownMenuItem
                    onClick={() => navigate("/admin/paper-jubo")}
                    className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50"
                  >
                    <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900">종이 주보 만들기</p>
                      <p className="text-[11px] text-slate-400 truncate">A4 접는 주보 · PDF 내려받기</p>
                    </div>
                    <span className="text-[9px] font-black tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full shrink-0">준비중</span>
                  </DropdownMenuItem>

                  {/* 러브링(2026-12-02): 운영자가 허용한 교회에만 보임 */}
                  {loveringIds.length > 0 && (
                    <DropdownMenuItem onClick={openLovering} className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                        <HeartHandshake className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-slate-900">러브링 프로젝트</p>
                        <p className="text-[11px] text-slate-400 truncate">셋팅 · 관리 화면</p>
                      </div>
                    </DropdownMenuItem>
                  )}

                  {/* 1) 수련회 장소 찾기: 항상 이용 가능, 외부 링크로 새 탭 오픈 */}
                  <DropdownMenuItem
                    onClick={() => window.open("https://place.stayon-platform.com/venues", "_blank", "noopener,noreferrer")}
                    className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50"
                  >
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900">수련회 장소 찾기</p>
                      <p className="text-[11px] text-slate-400 truncate">STAYON 수련회 장소 둘러보기</p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </DropdownMenuItem>

                  {/* 2) 외부사역팀 섭외: 항상 이용 가능, 외부 링크로 새 탭 오픈 */}
                  <DropdownMenuItem
                    onClick={() => window.open("https://place.stayon-platform.com/teams", "_blank", "noopener,noreferrer")}
                    className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50"
                  >
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900">외부사역팀 섭외</p>
                      <p className="text-[11px] text-slate-400 truncate">STAYON 에서 섭외하기</p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </DropdownMenuItem>

                  

                  {/* 3) 합주실/연습실 찾기: 항상 이용 가능, 외부 링크로 새 탭 오픈 */}
                  <DropdownMenuItem
                    onClick={() => window.open("https://place.stayon-platform.com/teams?category=bandroom", "_blank", "noopener,noreferrer")}
                    className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50"
                  >
                    <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
                      <Music2 className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900">합주실/연습실 찾기</p>
                      <p className="text-[11px] text-slate-400 truncate">STAYON 에서 합주실·연습실 둘러보기</p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </DropdownMenuItem>

                  {/* 교회 사이트 제작: 오픈(2026-11-25) — 홈페이지 편집 화면(/website-builder)으로 이동. 편집자 계정은 숨김(2026-12-02) */}
                  {!hideWebsite && <DropdownMenuItem
                    onClick={() => openBuilder("/website-builder")}
                    className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50"
                  >
                    <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900">교회 사이트 제작</p>
                      <p className="text-[11px] text-slate-400 truncate">주보 내용으로 우리 교회 홈페이지 만들기</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </DropdownMenuItem>}

                  {/* 4) 청빙 게시판: 기존 기능 플래그(jobBoardEnabled)를 그대로 따름 — 켜지면 활성, 꺼지면 자물쇠+비활성 */}
                  {jobBoardEnabled ? (
                    <DropdownMenuItem
                      onClick={() => navigate("/jobs", { state: { from: "admin" } })}
                      className="rounded-xl px-2.5 py-2.5 gap-3 cursor-pointer focus:bg-blue-50"
                    >
                      <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                        <Briefcase className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-slate-900">청빙 게시판</p>
                        <p className="text-[11px] text-slate-400 truncate">사역자 채용 공고 보기</p>
                      </div>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem disabled className="rounded-xl px-2.5 py-2.5 gap-3">
                      <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-gray-400">청빙 게시판</p>
                        <p className="text-[11px] text-gray-300 truncate">서비스 준비 중입니다</p>
                      </div>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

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
      <ShareEditorsDialog open={shareOpen} onOpenChange={setShareOpen} churchName={String(userData?.churchName || "")} department={String(userData?.department || "")} />
      {actingShared && (
        <div className="container mx-auto max-w-5xl px-4 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-2.5">
            <p className="text-[13px] font-bold text-blue-800">{/* 편집자 계정이면 지금 로그인한 계정을 같이 보여 줌(2026-12-03) — 위 교회 이름은 공유해 준 교회라 헷갈림 */}{isEditorAccount && <span className="mr-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-violet-600 ring-1 ring-violet-200">편집자 · {auth.currentUser?.email}</span>}{isOperatorEmail(auth.currentUser?.email) && !sharedWithMe.some((x) => x.ownerUid === actingUid()) ? "운영자로 " : "공유받은 "}<span className="text-blue-600">{[userData?.churchName, userData?.department].filter(Boolean).join(" ") || "부서"}</span> 주보를 편집하고 있어요.</p>
            {/* 편집자 계정은 자기 주보가 없어서 "내 계정으로 돌아가기"를 숨김(2026-12-02) */}
            {!isEditorAccount && <button type="button" onClick={() => switchAccount(null)} className="rounded-full bg-white px-3 py-1 text-[12px] font-bold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100">내 계정으로 돌아가기</button>}
          </div>
        </div>
      )}

      {/* 왼쪽 사이드바(가로 1280px 이상, 2026-11-25): 주보 편집·홈페이지 편집 화면과 같은 모양.
          위: 자주 쓰는 메뉴 / 아래: 바로가기(예전 오른쪽 위 "바로가기" 메뉴). 휴대폰·좁은 화면은 지금 화면 그대로 */}
      <aside className="ad-sidebar hidden min-[1280px]:block" style={{ position: "fixed", top: 84, left: "calc(50% - 736px)", width: 196, zIndex: 20, maxHeight: sideMaxH ?? "calc(100vh - 100px)", overflowY: "auto", scrollbarWidth: "none" }}>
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

        <p style={{ margin: "18px 6px 8px", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#94A3B8" }}>바로가기</p>
        <div className="ad-panel" style={{ display: "flex", flexDirection: "column", gap: 2, background: "#EEF1F5", borderRadius: 18, padding: 6, border: "1px solid #E2E8F0" }}>
          {([
            // 두 줄(2026-11-25): 위 = 이름, 아래 = 짧은 설명(준비중 · 새 창 등) — 오른쪽에 작은 꼬리표를 붙이지 않아 좁아 보이지 않게
            // 편집자 계정(주보 편집 전용)은 홈페이지 관련 바로가기를 숨김(2026-12-02)
            ...(hideWebsite ? [] : [{ icon: <Globe className="w-4 h-4" />, label: "교회 홈페이지 편집", sub: "새 탭으로 열려요 ↗", go: () => openBuilder("/website-builder") }]),
            // 종이 주보 만들기 → 홈페이지 편집 화면의 "교회 주보"(올린 종이 주보 목록 + 종이 주보 디자인)로 바로(2026-11-25)
            ...(hideWebsite ? [] : [{ icon: <FileText className="w-4 h-4" />, label: "종이 주보 만들기", sub: "준비중이에요", soon: true, go: () => openBuilder("/website-builder?mode=paper") }]),
            // 설교 쇼츠 만들기(2026-11-29): 유튜브 설교로 1분 쇼츠. 지금은 준비중(운영자만 풀어서 사용)
            { icon: <Clapperboard className="w-4 h-4" />, label: "설교 쇼츠 만들기", sub: "준비중이에요", soon: true, go: () => openBuilder("/admin/shorts") },
            // 인스타 이미지 만들기(2026-12-02): 찬양 콘티 · 예배 안내 등 글자만 넣고 PNG로 내려받기
            { icon: <ImagePlus className="w-4 h-4" />, label: "인스타 이미지 만들기", sub: "찬양 콘티 · 예배 안내 이미지", go: () => openBuilder("/admin/insta") },
            // 러브링(2026-12-02): 운영자가 허용한 교회에만 보임 → 셋팅 · 관리자 화면(새 탭)
            ...(loveringIds.length ? [{ icon: <HeartHandshake className="w-4 h-4" />, label: "러브링 프로젝트", sub: "셋팅 · 관리 화면 ↗", go: openLovering }] : []),
            { icon: <MapPin className="w-4 h-4" />, label: "수련회 장소 찾기", sub: "새 창으로 열려요 ↗", go: () => window.open("https://place.stayon-platform.com/venues", "_blank", "noopener,noreferrer") },
            { icon: <Briefcase className="w-4 h-4" />, label: "외부사역팀 섭외", sub: "새 창으로 열려요 ↗", go: () => window.open("https://place.stayon-platform.com/teams", "_blank", "noopener,noreferrer") },
            // 청빙 게시판: 잠시 숨김(2026-11-25). 다시 보이려면 아래 줄 주석 해제
            // { icon: jobBoardEnabled ? <Briefcase className="w-4 h-4" /> : <Lock className="w-4 h-4" />, label: "청빙 게시판", sub: jobBoardEnabled ? "사역자 채용 공고" : "준비중이에요", soon: !jobBoardEnabled, disabled: !jobBoardEnabled, go: () => navigate("/jobs", { state: { from: "admin" } }) },
          ] as { icon: React.ReactNode; label: string; sub: string; soon?: boolean; disabled?: boolean; go: () => void }[]).map((x) => (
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

      <div className="container mx-auto px-4 py-5 max-w-5xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-6 items-stretch">
          <div
            onClick={handleBannerClick}
            className="lg:col-span-7 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 rounded-[1.75rem] px-6 py-8 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6 border border-blue-800/40 relative overflow-hidden cursor-pointer group transition-all"
          >
            {/* 우측 상단 메테리얼 수동 전환 버튼 그룹 */}
            <div className="absolute top-4 right-5 flex items-center gap-1 z-30">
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
              <div className="w-12 h-12 rounded-2xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center flex-shrink-0 shadow-inner">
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
                    <div className="flex items-center gap-2 mb-1">
                      <span className="bg-blue-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full tracking-wider uppercase shadow-xs">
                        {activeBanner.badge}
                      </span>
                      <span className="text-xs text-blue-200 font-medium">{activeBanner.tag}</span>
                    </div>
                    <h2 className="text-xs sm:text-sm font-bold text-white tracking-tight truncate group-hover:text-blue-300 transition-colors">
                      {activeBanner.title}
                    </h2>
                    <p className="text-[11px] text-blue-200/80 truncate mt-0.5">
                      {activeBanner.desc}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="flex items-center gap-3 z-10 flex-shrink-0 w-full md:w-auto justify-end translate-y-3">
              <Button
                onClick={(e) => {
                  e.stopPropagation();
                  handleBannerClick();
                }}
                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl font-bold text-xs px-5 py-2.5 transition-all w-full md:w-auto cursor-pointer flex-shrink-0 flex items-center gap-1.5"
              >
                {activeBanner.buttonText}
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </Button>
            </div>

            <div className="absolute bottom-2.5 right-6 flex items-center gap-1.5 z-20">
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

          <Card
            className="lg:col-span-5 p-5 rounded-[1.75rem] border border-blue-100 bg-white shadow-sm flex flex-col justify-between cursor-pointer group hover:shadow-md hover:border-blue-300 transition-all relative overflow-hidden"
            onClick={() => navigate("/admin/notify")}
          >
            {cardNotices.length > 0 ? (
              <div className="flex flex-col justify-between h-full w-full">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-blue-600">
                    <Megaphone className="w-4 h-4" />
                    {/* <span className="text-[11px] font-extrabold tracking-wider uppercase">BULLETIN NOTICE</span> */}
                    <span className="text-[13px] font-extrabold tracking-wider uppercase">공지사항</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-gray-400 group-hover:text-blue-600 transition-colors flex items-center gap-0.5">
                      더보기 <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
                <div>
                  {/* 2줄까지 표시되도록 line-clamp-2와 wrapping 관련 클래스 적용 */}
                  <h4 className="text-sm font-black text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-2 break-all">
                    {cardNotices[0]?.title || "공지사항 제목"}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-1 font-medium truncate">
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
        {showFeatureUpdate && (
          <div className="mb-4 flex items-center gap-2.5 bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl px-4 py-2.5 shadow-md">
            <Megaphone className="w-4 h-4 shrink-0" />
            <div ref={noticeContainerRef} className="flex-1 min-w-0 h-4 overflow-hidden relative">
              {/* 폭 측정 전용 숨김 사본. 항상 같은 위치에 렌더링해 ref가 흔들리지 않게 한다 */}
              <span ref={noticeTextRef} className="text-xs font-bold whitespace-nowrap invisible absolute pointer-events-none">
                {featureUpdateMessage}
              </span>

              {noticeMarqueeNeeded ? (
                <span
                  className="text-xs font-bold animate-notice-sweep"
                  style={{ animationDuration: `${noticeSweepDuration}s` }}
                >
                  {featureUpdateMessage}
                </span>
              ) : (
                <span className="text-xs font-bold whitespace-nowrap block truncate">{featureUpdateMessage}</span>
              )}
            </div>
          </div>
        )}

        <Card className={`border-none shadow-md overflow-hidden rounded-[1.75rem] transition-all relative h-full flex flex-row items-stretch gap-0 ${statusUI.cardBg} ${statusUI.isUrgent ? 'animate-strong-glow' : ''}`}>

          {/* 좌측 파란색 아이콘 박스 (모바일: w-24, PC: sm:w-32) */}
          <div className={`w-24 sm:w-32 min-h-[120px] ${statusUI.iconBg} flex flex-col items-center justify-center gap-2 relative overflow-hidden shrink-0`}>
            <div className="absolute inset-0 bg-black/5"></div>
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner relative z-10">
              <Zap className="w-6 h-6 sm:w-8 sm:h-8 fill-white/20 animate-pulse" />
            </div>
            {/* 모바일 전용: D-578 배지를 아이콘 하단에 배치 (PC는 우측 타이틀 옆 배지 유지) */}
            <span className="sm:hidden relative z-10 px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 bg-white/20 backdrop-blur-md text-white border border-white/30">
              <Calendar className="w-3 h-3" /> {statusUI.label}
            </span>
          </div>

          {/* 우측 본문 영역 (가로 배치 유지, 모바일 글자/패딩 축소) */}
          <div className="p-4 sm:p-6 flex-1 min-w-0 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                <h2 className="text-xs sm:text-base font-black text-slate-900 tracking-tight">
                  {statusUI.title}
                </h2>
                <span className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-black items-center gap-1 border shrink-0 ${statusUI.badgeBg}`}>
                  <Calendar className="w-3 h-3" /> {statusUI.label}
                </span>
              </div>

              <p className="text-[11px] sm:text-xs text-slate-600 font-medium mb-2 leading-relaxed">
                {statusUI.desc}
              </p>
            </div>

            {/* 공유받은 부서를 편집 중이면 결제 버튼 대신 안내(결제는 그 부서 계정에서) — 2026-11-29 */}
            {actingShared ? (
              <p className="pt-2 border-t border-slate-100 text-[11px] sm:text-xs font-bold text-slate-500">결제·연장은 원래 계정에서 할 수 있어요.</p>
            ) : (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                onClick={() => navigate("/admin/pricing")}
                className="text-[11px] sm:text-xs font-black text-blue-600 hover:text-blue-700 flex items-center gap-1 group cursor-pointer"
              >
                연장 및 결제하기
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
              <button
                onClick={() => navigate("/admin/billing")}
                className="text-[11px] sm:text-xs font-black text-slate-500 hover:text-slate-700 flex items-center gap-1 group cursor-pointer"
              >
                카드 · 정기결제 관리
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
            )}
          </div>

        </Card>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6 mb-8 mt-6">
          {stats.map((stat, index) => (
            <Card key={index} className={`p-4 sm:p-6 rounded-3xl border-0 bg-white shadow-sm hover:shadow-md transition-all ${index === 2 ? "col-span-2 md:col-span-1" : ""}`}>
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="text-gray-500 font-bold mb-1 text-xs sm:text-sm truncate">{stat.label}</p>
                  <p className="text-2xl sm:text-3xl font-black text-gray-900">{stat.value}</p>
                </div>
                <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br ${stat.color} flex items-center justify-center text-white shadow-lg shrink-0 [&_svg]:w-5 [&_svg]:h-5 sm:[&_svg]:w-6 sm:[&_svg]:h-6`}>
                  {stat.icon}
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div className="mb-10 relative">
          <div className="grid md:grid-cols-3 gap-4 mb-6">
            <Card onClick={() => !isExpired && navigate("/admin/editor")} className={`p-5 sm:p-6 rounded-3xl border-0 bg-gradient-to-br from-blue-600 to-indigo-700 text-white transition-all group shadow-lg ${isExpired ? 'locked-feature' : 'cursor-pointer hover:shadow-2xl hover:-translate-y-1'}`}>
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
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white group-hover:scale-110 transition-transform shadow-lg shrink-0">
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
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white group-hover:scale-110 transition-transform shadow-lg shrink-0">
                  {isExpired ? <Lock className="w-6 h-6 sm:w-8 sm:h-8" /> : <Megaphone className="w-6 h-6 sm:w-8 sm:h-8" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-xl font-bold mb-1 text-gray-900">교회 소식 모아보기</h3>
                  <p className="text-gray-500 text-xs sm:text-sm font-medium">지난 주보들의 교회 소식을 날짜순으로</p>
                </div>
              </div>
            </Card>
          </div>

          <Card className={`mb-6 p-5 sm:p-8 rounded-[2rem] border-0 bg-white shadow-lg overflow-hidden relative border border-blue-50 transition-all ${isExpired ? 'locked-feature' : ''}`}>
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

          <Card className={`p-5 sm:p-8 rounded-[2rem] border-0 bg-white shadow-lg overflow-hidden relative group border border-blue-50 transition-all ${isExpired ? 'locked-feature' : ''}`}>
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
                </div>
              </div>
            </div>
          </Card>
        </div>
        <div className={`mt-12 transition-all ${isExpired ? 'relative' : ''}`}>
          <div className="flex justify-between items-center mb-6 px-2">
            <h2 className="text-2xl font-bold flex items-center gap-2"><div className="w-2 h-6 bg-purple-600 rounded-full"></div>최근 주보 리스트</h2>
            <Button variant="ghost" onClick={() => !isExpired && navigate("/admin/history")} disabled={isExpired} className="rounded-full font-bold text-gray-500 hover:text-purple-600">전체보기</Button>
          </div>

          <div className="space-y-4">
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
            ) : (
              recentBulletins.map((bullet) => {
                const isCurrentlyActive = publishedBulletin?.id === bullet.id;
                return (
                  <Card key={bullet.id} className={`p-4 sm:p-6 rounded-[1.75rem] sm:rounded-[2rem] border-0 bg-white shadow-sm hover:shadow-xl transition-all group ${isCurrentlyActive ? 'ring-4 ring-blue-500 bg-blue-50/20 shadow-blue-100' : ''} ${isExpired ? 'locked-feature' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
                      <div className="flex items-center gap-3 sm:gap-5 flex-1 min-w-0">
                        <div className={`w-12 h-12 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shadow-inner transition-all shrink-0 ${isCurrentlyActive ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                          {isExpired ? <Lock className="w-6 h-6 sm:w-8 sm:h-8" /> : <FileText className="w-6 h-6 sm:w-8 sm:h-8" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1 sm:mb-2">
                            <h3 className="font-bold text-base sm:text-xl text-gray-900 group-hover:text-blue-600 transition-colors truncate">{bullet.title}</h3>
                            {isCurrentlyActive && (
                              <span className="flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-blue-600 text-white text-[9px] sm:text-[10px] font-black uppercase tracking-widest shrink-0">
                                <Globe className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> 게시 중
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-xs sm:text-sm font-bold text-gray-400">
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
                            className={`flex-1 sm:flex-none rounded-xl sm:rounded-2xl font-black transition-all shadow-md text-xs sm:text-sm px-3 sm:px-6 ${isExpired ? 'bg-gray-200 text-gray-400' : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:scale-105'}`}
                          >
                            <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1 sm:mr-2" /> 게시하기
                          </Button>
                        )}
                        <Button variant="outline" className="flex-1 sm:flex-none rounded-xl sm:rounded-2xl font-bold border border-gray-200 hover:bg-gray-50 px-3 sm:px-6 py-2 text-xs sm:text-sm" onClick={() => window.open(`${window.location.origin}/view/${bullet.id}`, "_blank")}>미리보기</Button>
                        <Button disabled={isExpired} variant="outline" className="flex-1 sm:flex-none rounded-xl sm:rounded-2xl font-bold bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100 px-3 sm:px-6 py-2 text-xs sm:text-sm" onClick={() => navigate(`/admin/editor/${bullet.id}`)}>수정하기</Button>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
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
          <Button onClick={handleClose} className="w-full rounded-2xl py-7 bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-xl font-bold text-lg mt-4 transition-all text-white">지금 시작하기</Button>
        </DialogContent>
      </Dialog>
      <KakaoChannelButton />
    </div>
  );
}
