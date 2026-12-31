import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Church, ArrowUp, ArrowDown, Trash2, ExternalLink, Plus } from "lucide-react";
import { getPublishedChurchSites, type ChurchSite } from "../../../utils/churchSite";
import { getPartnerChurches, savePartnerChurches, normalizeUrl, hostOf, type PartnerChurch } from "../../../utils/partnerChurches";
import { DENOMINATIONS, resolveDenomination } from "../../../utils/denominations";

// /super > 함께하는 교회(2026-12-29)
// 소개 페이지(website) "스테이온과 함께 하고 있는 교회"에 보이는 교회.
//  - 위: 홈페이지 빌더로 만들고 배포한 교회 — 자동으로 뜸(여기서는 보기만)
//  - 아래: 운영자가 직접 넣는 교회(맞춤형 홈페이지 등) — 넣고 · 빼고 · 순서 바꾸기. 저장하면 바로 소개 페이지에 반영
export const AdminPartnerChurches = () => {
  const [auto, setAuto] = useState<ChurchSite[] | null>(null);
  const [items, setItems] = useState<PartnerChurch[] | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [denom, setDenom] = useState("none");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPublishedChurchSites().then(setAuto).catch((e) => { console.error("[함께하는 교회] 자동 목록 실패", e); setAuto([]); });
    getPartnerChurches().then(setItems).catch((e) => { console.error("[함께하는 교회] 직접 넣은 목록 실패", e); setItems([]); toast.error("목록을 불러오지 못했어요"); });
  }, []);

  const save = async (next: PartnerChurch[], msg: string) => {
    setBusy(true);
    try { await savePartnerChurches(next); setItems(next); toast.success(msg); }
    catch (e) { console.error("[함께하는 교회] 저장 실패", e); toast.error("저장하지 못했어요. 잠시 뒤 다시 해 주세요"); }
    finally { setBusy(false); }
  };

  const add = () => {
    const n = name.trim();
    const u = normalizeUrl(url);
    if (!n) { toast.error("교회 이름을 적어 주세요"); return; }
    if (!hostOf(u)) { toast.error("홈페이지 주소를 확인해 주세요"); return; }
    const list = items || [];
    if (list.some((x) => hostOf(x.url) === hostOf(u))) { toast.error("이미 넣은 주소예요"); return; }
    if ((auto || []).some((s) => `${s.slug}.stayon-platform.com` === hostOf(u))) { toast.error("이 교회는 이미 자동으로 떠요"); return; }
    void save([...list, { id: `p${Date.now()}`, churchName: n, url: u, denomination: denom }], `'${n}'을 넣었어요`).then(() => { setName(""); setUrl(""); setDenom("none"); });
  };
  const move = (i: number, d: number) => {
    const list = [...(items || [])]; const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    void save(list, "순서를 바꿨어요");
  };
  const remove = (p: PartnerChurch) => {
    if (!window.confirm(`'${p.churchName}'을 목록에서 뺄까요?`)) return;
    void save((items || []).filter((x) => x.id !== p.id), `'${p.churchName}'을 뺐어요`);
  };

  const input = "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-400";
  return (
    <div className="p-3 md:px-5 md:py-4">
      <h1 className="flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Church className="h-5 w-5 text-blue-500" /> 함께하는 교회</h1>
      <p className="mt-1 text-sm text-slate-500">소개 페이지의 "스테이온과 함께 하고 있는 교회"에 보이는 교회예요. 자동으로 뜨는 교회 뒤에, 여기서 넣은 교회가 순서대로 붙어요.</p>

      {/* 직접 넣기 */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-[15px] font-extrabold text-slate-900">교회 넣기 <span className="ml-1 text-xs font-semibold text-slate-400">맞춤형 홈페이지 등</span></p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="교회 이름 (예: 곤지암만나교회)" className={`${input} w-56`} />
          <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} placeholder="홈페이지 주소 (예: www.church.kr)" className={`${input} min-w-[240px] flex-1`} />
          <select value={denom} onChange={(e) => setDenom(e.target.value)} className={`${input} w-56`}>
            <option value="none">교단 표시 안 함</option>
            {DENOMINATIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button type="button" onClick={add} disabled={busy} className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#191F28] px-4 text-sm font-bold text-white disabled:opacity-40"><Plus className="h-4 w-4" /> 넣기</button>
        </div>
      </div>

      {/* 직접 넣은 교회 */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <p className="border-b border-slate-100 px-4 py-3 text-[15px] font-extrabold text-slate-900">직접 넣은 교회 <span className="ml-1 tabular-nums text-slate-400">{items?.length ?? ""}</span></p>
        {items === null ? <p className="px-4 py-8 text-center text-sm text-slate-400">불러오는 중…</p>
          : items.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-400">아직 넣은 교회가 없어요</p>
          : items.map((p, i) => {
            const d = resolveDenomination(p.denomination);
            return (
              <div key={p.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                <span className="w-6 text-center text-sm font-bold tabular-nums text-slate-400">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-slate-900">{p.churchName}</span>
                  <span className="block truncate text-xs text-slate-400">{d ? d.name : "교단 표시 안 함"} · {p.url}</span>
                </span>
                <a href={p.url} target="_blank" rel="noopener noreferrer" title="홈페이지 열기" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-700"><ExternalLink className="h-4 w-4" /></a>
                <button type="button" title="위로" disabled={busy || i === 0} onClick={() => move(i, -1)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-50 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" title="아래로" disabled={busy || i === items.length - 1} onClick={() => move(i, 1)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-50 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                <button type="button" title="빼기" disabled={busy} onClick={() => remove(p)} className="grid h-8 w-8 place-items-center rounded-lg text-red-400 hover:bg-red-50 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
              </div>
            );
          })}
      </div>

      {/* 자동으로 뜨는 교회(보기만) */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <p className="border-b border-slate-100 px-4 py-3 text-[15px] font-extrabold text-slate-900">자동으로 뜨는 교회 <span className="ml-1 tabular-nums text-slate-400">{auto?.length ?? ""}</span>
          <span className="ml-2 text-xs font-semibold text-slate-400">홈페이지 빌더로 만들고 배포한 교회 · 여기서는 보기만</span></p>
        {auto === null ? <p className="px-4 py-8 text-center text-sm text-slate-400">불러오는 중…</p>
          : auto.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-400">배포된 교회가 없어요</p>
          : auto.map((s) => (
            <div key={s.slug} className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-0">
              <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{s.churchName}</span>
              <a href={`https://${s.slug}.stayon-platform.com`} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-slate-400 hover:text-blue-500">{s.slug}.stayon-platform.com</a>
            </div>
          ))}
      </div>
    </div>
  );
};

export default AdminPartnerChurches;
