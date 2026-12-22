// (2026-12-19) 고정 안내(목장모임 순서·새가족 명단 등) 내용. 긴 글은 접어 두고 [펼쳐 보기]로 연다.
//  성도 화면 기본 디자인 · WarmIvory 두 디자인이 같이 씀
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

export type FixedGuide = { id?: string; title: string; content: string; open?: boolean };

// 6줄 넘거나 글자가 많으면 접음
const isLong = (t: string) => t.split("\n").length > 6 || t.length > 220;

export function cleanGuides(v: unknown): FixedGuide[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((g: any) => ({ title: String(g?.title || "").trim(), content: String(g?.content || "").trim(), open: g?.open === true }))
    .filter((g) => g.title || g.content);
}

export function FixedGuideBody({ text, color, btnColor, className = "", defaultOpen = false }: { text: string; color: string; btnColor: string; className?: string; defaultOpen?: boolean }) {
  // defaultOpen(2026-12-19): 편집 화면에서 "처음부터 다 펼쳐서 보여 주기"를 고르면 다 보이는 채로 시작(접기는 그대로 가능)
  const long = isLong(text);
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { setOpen(defaultOpen); }, [defaultOpen]); // 편집 미리보기에서 체크를 바꾸면 바로 반영
  return (
    <div className={className}>
      <p
        className={`text-[13px] leading-relaxed whitespace-pre-wrap font-medium ${long && !open ? "line-clamp-5" : ""}`}
        style={{ color }}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-1.5 inline-flex items-center gap-0.5 text-[12px] font-bold active:opacity-60"
          style={{ color: btnColor }}
        >
          {open ? "접기" : "펼쳐 보기"}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    </div>
  );
}
