import { useMemo, useState } from "react";
import { Pin } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { parseNewsBulk, type BulkResult } from "../../utils/newsBulkParse";

// 교회 소식 일괄 입력 창(2026-11-29) — 주보 편집 "교회 소식"의 [교회 소식 일괄 입력]
// 통째로 붙여넣은 글을 상단 고정 문구 + 소식들로 나눠 미리 보여 주고, [채우기]를 누르면 편집 화면에 넣음
export function NewsBulkDialog({ open, onOpenChange, hasExisting, onApply }: {
  open: boolean; onOpenChange: (v: boolean) => void; hasExisting: boolean; onApply: (r: BulkResult) => void;
}) {
  const [raw, setRaw] = useState("");
  const r = useMemo(() => parseNewsBulk(raw), [raw]);
  const total = r.items.length;
  const label = `${r.intro ? "고정 문구 + " : ""}소식 ${total}개로 채우기`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-[1.5rem] p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle className="text-lg font-bold">교회 소식 일괄 입력</DialogTitle>
          <p className="text-[13px] leading-relaxed text-gray-500">
            한글·워드·카톡에서 교회 소식 전체를 복사해서 붙여넣으세요.<br />
            번호(1. 2. 3.) · 빈 줄 · "제목 :" 줄을 기준으로 소식을 자동으로 나눠요.
          </p>
        </DialogHeader>
        <div className="max-h-[62vh] overflow-y-auto px-6 pb-4">
          <Textarea value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={"예)\n♣ 우리 교회를 찾아 주신 모든 분들을 환영합니다.\n\n전도 : 목요전도를 하고 있습니다.\n기도제목 : 새로운 기도제목이 있으면 적어 주세요."}
            className="min-h-[180px] rounded-xl border-gray-200 bg-white text-sm" />

          {raw.trim() && (
            <>
              <div className="mt-5 mb-2 flex items-center justify-between">
                <p className="text-sm font-bold text-gray-800">미리보기 · 소식 {total}개</p>
                <button type="button" onClick={() => setRaw("")} className="text-xs font-semibold text-gray-400 hover:text-gray-600">지우기</button>
              </div>
              <div className="space-y-2">
                {r.intro && (
                  <div className="rounded-xl border border-gray-200 bg-white p-3.5">
                    <p className="mb-1 flex items-center gap-1 text-xs font-bold text-blue-600"><Pin className="h-3.5 w-3.5" /> 상단 고정 문구</p>
                    <p className="text-sm font-semibold leading-relaxed text-gray-800">{r.intro}</p>
                  </div>
                )}
                {r.items.map((it, i) => (
                  <div key={i} className="rounded-xl border border-gray-200 bg-white p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-600">{i + 1}</span>
                      <span className="text-sm font-bold text-gray-800">{it.title || <span className="font-medium text-gray-400">(제목 없음)</span>}</span>
                    </div>
                    {it.content && <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-gray-500">{it.content}</p>}
                  </div>
                ))}
              </div>
              {hasExisting && <p className="mt-3 text-xs font-semibold text-orange-600">※ 채우면 지금 입력되어 있는 교회 소식{r.intro ? "과 고정 문구" : ""}는 이 내용으로 바뀌어요.</p>}
            </>
          )}
        </div>
        <div className="border-t border-gray-100 px-6 py-4">
          <Button type="button" disabled={!total && !r.intro} onClick={() => { onApply(r); setRaw(""); onOpenChange(false); }}
            className="h-12 w-full rounded-xl bg-blue-600 text-[15px] font-bold text-white hover:bg-blue-700">{label}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
