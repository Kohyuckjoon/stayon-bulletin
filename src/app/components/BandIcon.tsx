// 네이버 밴드 아이콘(2026-11-30) — 아이콘 모음(lucide)에 없어서 초록 둥근 사각형 + 흰 "b" 로 그림
export function BandIcon({ className = "w-5 h-5" }: { className?: string; style?: unknown }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="#06C755" />
      <text x="12" y="17" textAnchor="middle" fontSize="14" fontWeight="900" fill="#fff" fontFamily="Arial, sans-serif">b</text>
    </svg>
  );
}
