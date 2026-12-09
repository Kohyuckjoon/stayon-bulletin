import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { doc, onSnapshot } from "firebase/firestore";
import { Maximize, Minimize } from "lucide-react";
import { db } from "../../firebase";
import { useRevealed, revealLabel } from "../components/CellGroupImages"; // 공개 시간(2026-12-06)

// 소그룹 편성표 큰 화면(2026-11-30) — /cell-group/{id}/screen. 로그인 없이 열림(편성표 문서는 누구나 읽기).
// 검은 배경에 가로 이미지(screenImage)만 꽉 차게. 교회가 이미지를 바꾸면 띄워 둔 화면도 바로 바뀜(onSnapshot).
// [전체 화면] 버튼은 마우스를 움직일 때만 잠깐 보임
export function CellGroupScreen() {
  const { planId } = useParams();
  const [img, setImg] = useState<string | null | undefined>(undefined);
  const [title, setTitle] = useState("");
  const [revealAt, setRevealAt] = useState<number | undefined>(undefined);
  const revealed = useRevealed(revealAt); // 공개 시간 전이면 이미지 대신 안내(시간 되면 저절로 바뀜)
  const [full, setFull] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const timer = useRef<number>();

  useEffect(() => {
    if (!planId) return;
    return onSnapshot(doc(db, "cellGroupPlans", planId), (s) => {
      const d = s.data() as { screenImage?: string; title?: string; revealAt?: number } | undefined;
      setRevealAt(typeof d?.revealAt === "number" ? d.revealAt : undefined);
      setImg(d?.screenImage || null);
      setTitle(d?.title || "");
    }, () => setImg(null));
  }, [planId]);

  useEffect(() => { document.title = title ? `${title} · 화면` : "소그룹 편성 화면"; }, [title]);

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    const poke = () => {
      setShowUi(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setShowUi(false), 2500);
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("mousemove", poke);
    window.addEventListener("touchstart", poke);
    poke();
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("mousemove", poke);
      window.removeEventListener("touchstart", poke);
      window.clearTimeout(timer.current);
    };
  }, []);

  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black" style={{ cursor: showUi ? "default" : "none" }}>
      {img === undefined ? null : img && !revealed ? (
        <div className="px-6 text-center text-white/70">
          <p className="text-3xl font-bold text-white">곧 공개돼요</p>
          <p className="mt-3 text-lg">{revealLabel(revealAt!)}</p>
        </div>
      ) : img ? (
        <img src={img} alt={title} className="h-full w-full object-contain select-none" draggable={false} />
      ) : (
        <div className="px-6 text-center text-white/70">
          <p className="text-2xl font-bold text-white">아직 화면용 이미지가 없어요</p>
          <p className="mt-2 text-base">편성표 화면의 [이미지] 버튼에서 가로(1920×1080) 이미지를 올려 주세요.</p>
        </div>
      )}
      <button type="button" onClick={toggle}
        className={`absolute right-5 top-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2.5 text-[15px] font-semibold text-white backdrop-blur transition-opacity hover:bg-white/25 ${showUi ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        {full ? <><Minimize className="h-4 w-4" />전체 화면 끝내기</> : <><Maximize className="h-4 w-4" />전체 화면</>}
      </button>
    </div>
  );
}
