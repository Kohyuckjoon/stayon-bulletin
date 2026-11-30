// 예배 순서 텍스트 → [{항목, 담당}] (2026-11-30) — 예배 형식 "텍스트로 한꺼번에 입력"
// 한 줄에 순서 하나. 항목과 담당을 나누는 기준(먼저 맞는 것):
//   탭 · 점선(……, ·····, ---, ___) · 콜론(:) · 빗금(/) · 세로줄(|) · 두 칸 이상 띄어쓰기 · " - "
// 세 덩어리면(찬송 / 8장 / 다같이) 앞 둘을 항목으로 합침(찬송 8장). 나눌 기준이 없으면 줄 전체가 항목
// 줄 앞 번호(1. 2) ①)·기호(•, -, ▶)는 지움
export type ParsedOrder = { label: string; value: string };

const LEAD = /^(?:\(?\d{1,2}[.)]|[①-⑳]|[-•·*▶▷■□●○◆◇※])\s*/;
// 나누는 기호들 — 한 줄에 여러 가지가 섞여 있어도 모두 기준으로 씀. 성경 장절(3:16)의 콜론은 제외
const SEP = /\t+|\s*[.·…ㆍ‥_─—-]{2,}\s*|\s*(?<!\d)[:：](?!\d)\s*|\s*[/／]\s*|\s*[|｜]\s*|\s{2,}|\s+-\s+/g;

export function parseWorshipOrder(raw: string): ParsedOrder[] {
  return raw.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const t = line.replace(LEAD, "").trim();
    const parts = t.split(SEP).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) return { label: parts.slice(0, -1).join(" "), value: parts[parts.length - 1] };
    return { label: t, value: "" };
  }).filter((x) => x.label);
}
