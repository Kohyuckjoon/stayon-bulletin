// 주보 편집 > 생일(2026-12-23) — 부서 아이들 이름 + 생년월일(주민번호 앞 6자리)을 넣어 두면
// 성도 화면 메뉴 "이번 달 생일"에 이번 달 생일자만 나옴(매월 1일 0시에 저절로 바뀜, 다시 발행할 필요 없음)
//  - 한 줄에 한 명: "홍길동 950615" (띄어쓰기 · 탭 · 쉼표 아무거나). 엑셀에서 이름 · 생년월일 두 칸을 복사해 붙여 넣어도 됨
//  - 태어난 해는 저장하지 않음(월 · 일만). 명단은 서버 기능(birthdayRoster)으로만 읽고 씀 — 주보 주인 · 편집 공유받은 사람만
//  - 고치면 바로 저장
//  - (2026-12-23) "생일파티 자동 분류" 켜기/끄기 — 기본 꺼짐, 켜야만 성도 화면에 나옴. 성도 화면 날짜는 "2/14" 모양
import { useEffect, useMemo, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { Cake, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { auth } from "../../firebase";
import { actingUid } from "../../utils/actingAccount";

type Person = { name: string; md: string }; // md: "0615"
const DAYS = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** "950615" → "0615" (틀리면 null) */
function mdOf(six: string): string | null {
  if (!/^\d{6}$/.test(six)) return null;
  const m = Number(six.slice(2, 4)); const d = Number(six.slice(4));
  if (m < 1 || m > 12 || d < 1 || d > DAYS[m]) return null;
  return six.slice(2);
}
/** 여러 줄 → 사람들 + 못 읽은 줄 */
function parseLines(text: string) {
  const ok: Person[] = []; const bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const a = line.match(/^(.+?)[\s,]+(\d{6})$/); // 홍길동 950615
    const b = a ? null : line.match(/^(\d{6})[\s,]+(.+)$/); // 950615 홍길동 (순서가 바뀐 경우)
    const name = (a ? a[1] : b ? b[2] : "").trim(); const six = a ? a[2] : b ? b[1] : "";
    const md = mdOf(six);
    if (!name || !md) { bad.push(line); continue; }
    ok.push({ name: name.slice(0, 30), md });
  }
  return { ok, bad };
}
const label = (md: string) => `${Number(md.slice(0, 2))}/${Number(md.slice(2))}`; // 성도 화면과 같은 "2/14" 모양
const call = <T,>(data: Record<string, unknown>) => httpsCallable<Record<string, unknown>, T>(getFunctions(auth.app, "asia-northeast3"), "birthdayRoster")(data).then((r) => r.data);

export function BirthdayRoster() {
  const owner = actingUid();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [on, setOn] = useState(false);
  const [onBusy, setOnBusy] = useState(false);
  const [err, setErr] = useState("");
  const [bulk, setBulk] = useState("");
  const [bad, setBad] = useState<string[]>([]);
  const [one, setOne] = useState({ name: "", six: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!owner) return;
    call<{ people: Person[]; on?: boolean }>({ ownerUid: owner, action: "get" })
      .then((r) => { setPeople(r.people || []); setOn(r.on === true); })
      .catch((e) => { setErr((e as Error).message || "명단을 불러오지 못했어요"); setPeople([]); });
  }, [owner]);

  const save = async (next: Person[], msg: string) => {
    const prev = people;
    setPeople(next); setSaving(true);
    try { const r = await call<{ people: Person[] }>({ ownerUid: owner, action: "save", people: next }); setPeople(r.people); toast.success(msg); }
    catch (e) { setPeople(prev); toast.error((e as Error).message || "저장하지 못했어요. 다시 해 주세요"); }
    finally { setSaving(false); }
  };
  const merge = (add: Person[]) => {
    const seen = new Set((people || []).map((p) => `${p.name}|${p.md}`));
    const fresh = add.filter((p) => { const k = `${p.name}|${p.md}`; if (seen.has(k)) return false; seen.add(k); return true; });
    return { next: [...(people || []), ...fresh], n: fresh.length };
  };
  const addBulk = () => {
    const { ok, bad: b } = parseLines(bulk);
    setBad(b);
    if (ok.length === 0) { if (b.length) toast.error("읽을 수 있는 줄이 없어요. 아래 형식을 확인해 주세요"); return; }
    const { next, n } = merge(ok);
    setBulk(b.join("\n")); // 못 읽은 줄만 남겨서 고치게
    if (n === 0) { toast("이미 명단에 있는 사람들이에요"); return; }
    void save(next, `${n}명을 넣었어요`);
  };
  const addOne = () => {
    const md = mdOf(one.six.trim());
    if (!one.name.trim()) { toast.error("이름을 넣어 주세요"); return; }
    if (!md) { toast.error("생년월일 6자리를 확인해 주세요 (예: 950615)"); return; }
    const { next, n } = merge([{ name: one.name.trim().slice(0, 30), md }]);
    if (n === 0) { toast("이미 명단에 있어요"); return; }
    setOne({ name: "", six: "" });
    void save(next, "넣었어요");
  };
  const toggle = async () => {
    if (onBusy) return;
    const next = !on;
    setOn(next); setOnBusy(true);
    try { await call({ ownerUid: owner, action: "setOn", on: next }); toast.success(next ? "켰어요 · 성도 주보 메뉴에 \"이번 달 생일\"이 보여요" : "껐어요 · 성도 주보에 안 보여요"); }
    catch (e) { setOn(!next); toast.error((e as Error).message || "바꾸지 못했어요. 다시 해 주세요"); }
    finally { setOnBusy(false); }
  };
  const remove = (p: Person) => void save((people || []).filter((x) => x !== p), `${p.name} 님을 뺐어요`);
  const removeAll = () => { if (window.confirm("생일 명단을 모두 지울까요?")) void save([], "명단을 모두 지웠어요"); };

  const nowMonth = new Date().getMonth() + 1;
  const sorted = useMemo(() => [...(people || [])].sort((a, b) => a.md.localeCompare(b.md) || a.name.localeCompare(b.name, "ko")), [people]);
  const thisMonth = sorted.filter((p) => Number(p.md.slice(0, 2)) === nowMonth);

  const card = "rounded-[1.75rem] bg-white p-6 shadow-sm border border-slate-100 max-sm:rounded-none max-sm:shadow-none max-sm:border-x-0 max-sm:border-gray-200 max-sm:p-4";
  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl space-y-5 max-sm:px-0 max-sm:py-2">
      <div className={card}>
        <h2 className="text-lg font-black text-slate-900 max-sm:text-base max-sm:font-bold">생일</h2>
        <p className="mt-1 text-[13px] text-slate-500 break-keep max-sm:text-xs">
          이름과 생년월일(주민번호 앞 6자리)을 넣어 두면 성도 주보 메뉴 <b>"이번 달 생일"</b>에 이번 달 생일자만 보여요.
          매월 1일이 되면 저절로 다음 달로 바뀌어요. 태어난 해는 저장하지 않고, 전체 명단은 성도 화면에 나가지 않아요.
        </p>

        {/* 생일파티 자동 분류 켜기/끄기 — 기본 꺼짐 */}
        {!err && people !== null && (
          // 줄 전체가 버튼(role="switch"는 안 씀 — 편집 화면 모바일 공통 스타일이 switch 버튼을 46px로 줄여서 줄이 깨졌음)
          <button type="button" aria-pressed={on} aria-label="생일파티 자동 분류" onClick={() => void toggle()} disabled={onBusy}
            className={`mt-5 flex w-full items-center gap-4 rounded-2xl border px-5 py-4 text-left transition-colors ${on ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-slate-50"}`}>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-slate-900 max-sm:text-[14.5px]">생일파티 자동 분류</span>
              <span className="mt-0.5 block text-[13px] text-slate-500 break-keep">{on ? "켜짐 · 성도 주보 메뉴에 이번 달 생일자가 보여요" : "꺼짐 · 켜야 성도 주보에 보여요"}</span>
            </span>
            <span aria-hidden className={`relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-blue-600" : "bg-slate-300"}`}>
              <span className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-200 ${on ? "translate-x-6" : "translate-x-0"}`} />
            </span>
          </button>
        )}

        {err ? (
          <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600 break-keep">{err}</p>
        ) : people === null ? (
          <p className="mt-5 text-sm font-semibold text-slate-400">불러오는 중…</p>
        ) : (
          <>
            {/* 한꺼번에 넣기 */}
            <div className="mt-5">
              <p className="text-[13px] font-bold text-slate-700">한꺼번에 넣기</p>
              <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={6}
                placeholder={"한 줄에 한 명씩 \"이름 생년월일 6자리\"\n홍길동 950615\n홍순이 980318\n김길동 000519"}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[16px] leading-relaxed sm:text-[15px] outline-none focus:border-blue-500 focus:bg-white" />
              {bad.length > 0 && <p className="mt-1.5 text-[12.5px] font-semibold text-rose-500 break-keep">읽지 못한 줄 {bad.length}개는 위 칸에 남겨 뒀어요. "이름 6자리" 형식인지 확인해 주세요.</p>}
              <button type="button" onClick={addBulk} disabled={saving || !bulk.trim()}
                className="mt-2 h-11 w-full rounded-xl bg-blue-600 text-[15px] font-bold text-white transition hover:bg-blue-700 disabled:opacity-40 sm:w-auto sm:px-6">명단에 넣기</button>
            </div>

            {/* 한 명씩 넣기 */}
            <div className="mt-6">
              <p className="text-[13px] font-bold text-slate-700">한 명씩 넣기</p>
              <div className="mt-2 flex gap-2 max-sm:flex-col">
                <input value={one.name} onChange={(e) => setOne({ ...one, name: e.target.value })} placeholder="이름" maxLength={30}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-[16px] outline-none focus:border-blue-500 focus:bg-white sm:h-11 sm:w-auto sm:flex-1 sm:text-[15px]" />
                <input value={one.six} onChange={(e) => setOne({ ...one, six: e.target.value.replace(/\D/g, "").slice(0, 6) })} placeholder="생년월일 6자리 (예: 950615)" inputMode="numeric"
                  onKeyDown={(e) => { if (e.key === "Enter") addOne(); }}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-[16px] outline-none focus:border-blue-500 focus:bg-white sm:h-11 sm:w-auto sm:flex-1 sm:text-[15px]" />
                <button type="button" onClick={addOne} disabled={saving}
                  className="flex h-12 shrink-0 items-center justify-center gap-1 rounded-xl bg-slate-900 px-5 sm:h-11 text-[15px] font-bold text-white disabled:opacity-40"><Plus className="h-4 w-4" />넣기</button>
              </div>
            </div>
          </>
        )}
      </div>

      {people && people.length > 0 && (
        <div className={card}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[15px] font-black text-slate-900">명단 <span className="text-blue-600">{people.length}명</span></p>
            <button type="button" onClick={removeAll} disabled={saving} className="text-[13px] font-bold text-slate-400 hover:text-rose-500 disabled:opacity-40">모두 지우기</button>
          </div>
          {/* 이번 달 미리보기 — 성도 화면에 이렇게 나가요 */}
          {/* (2026-12-23) 대표 "가독성 좀 더" → 한 줄로 잇던 것을 사람마다 칸(날짜 · 이름)으로 */}
          <div className="mt-3 rounded-2xl bg-amber-50 p-4">
            <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-amber-800"><Cake className="h-4 w-4" />{nowMonth}월 생일파티 {thisMonth.length}명</p>
            <p className="mt-0.5 text-[12.5px] font-medium text-amber-700/80">{on ? "성도 화면에 이렇게 나가요" : "켜면 성도 화면에 이렇게 나가요"}</p>
            {thisMonth.length ? (
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {thisMonth.map((p) => (
                  <li key={`${p.name}|${p.md}`} className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                    <span className="shrink-0 text-[14px] font-extrabold tabular-nums text-amber-700">{label(p.md)}</span>
                    <span className="min-w-0 truncate text-[15px] font-bold text-slate-900">{p.name}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[14px] font-medium text-amber-900 break-keep">이번 달 생일자가 없어요</p>
            )}
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {sorted.map((p) => (
              <li key={`${p.name}|${p.md}`} className="flex items-center gap-3 py-2.5">
                <span className="w-14 shrink-0 text-[14px] font-semibold text-slate-500 tabular-nums">{label(p.md)}</span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-slate-900">{p.name}</span>
                <button type="button" onClick={() => remove(p)} disabled={saving} aria-label={`${p.name} 빼기`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
