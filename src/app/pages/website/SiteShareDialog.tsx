import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { toast } from 'sonner'
import { auth, db } from '../../../firebase'
import { createEditorInvite, fetchShareStatus, normEmail, updateShare, type ShareState, SHARE_LIMIT } from '../../../utils/actingAccount'

// 홈페이지 편집 화면의 [편집 공유] 창(2026-12-03) — 왼쪽 사이드 메뉴에서 엶
// 주보 대시보드의 [편집 공유 설정]과 같은 공유 목록(users/{내 uid}.sharedEditors)을 씀 → 어디서 넣든 같음.
// 초대받아 편집자로 가입한 계정은 이 교회의 주보와 홈페이지를 둘 다 편집(요금·결제는 원래 계정만)
// 화면은 홈페이지 편집 화면용으로 따로 만듦(주보 쪽 창을 가져다 쓰지 않음)
export function SiteShareDialog({ open, onClose, churchName, department }: {
  open: boolean; onClose: () => void; churchName: string; department: string
}) {
  const [emails, setEmails] = useState<string[]>([])
  const [status, setStatus] = useState<Record<string, ShareState>>({})
  // 2026-12-03: 확인 전에는 [초대 링크 복사]를 숨기고 "확인 중…" 표시. 서버 확인이 실패했을 때만 링크를 보여 줌
  const [statusFailed, setStatusFailed] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !auth.currentUser) return
    getDoc(doc(db, 'users', auth.currentUser.uid))
      .then((s) => {
        const list = ((s.data()?.sharedEditors as string[]) || []).filter(Boolean)
        setEmails(list)
        setStatus({}); setStatusFailed(false)
        // 2026-12-03: 덮어쓰지 않고 합침 — 이 답이 늦게 오는 사이 새로 넣은 이메일 결과가 지워지지 않게
        fetchShareStatus(list).then((st) => { setStatus((p) => ({ ...st, ...p })); setStatusFailed(list.length > 0 && Object.keys(st).length === 0) })
      })
      .catch(() => setEmails([]))
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const info = { churchName, department }

  const add = async () => {
    const e = normEmail(input)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { toast.error('이메일 주소를 확인해 주세요.'); return }
    if (e === normEmail(auth.currentUser?.email || '')) { toast.error('내 계정은 넣지 않아도 돼요.'); return }
    if (emails.includes(e)) { toast.error('이미 공유된 계정이에요.'); return }
    if (emails.length >= SHARE_LIMIT) { toast.error(`편집 공유는 최대 ${SHARE_LIMIT}명까지예요. 다른 분을 넣으려면 먼저 한 분을 해제해 주세요.`); return }
    setBusy(true)
    try {
      await updateShare('add', e, info)
      setEmails((p) => [...p, e]); setInput('')
      const st = await fetchShareStatus([e])
      setStatus((p) => ({ ...p, ...st }))
      if (!(e in st)) setStatusFailed(true) // 확인 실패 → "확인 중…"에 멈추지 않고 초대 링크를 보여 줌
      if (st[e] === 'withdrawn') toast.error('탈퇴 처리된 이메일이라 지금은 편집할 수 없어요. 다시 쓰시려면 1:1 문의로 알려 주세요.', { duration: 7000 })
      else if (st[e] === false) toast.success("아직 STAYON에 가입하지 않은 이메일이라 '초대 대기'로 넣었어요. [초대 링크 복사]로 보내 주세요.", { duration: 7000 })
      else toast.success('공유했어요.')
    } catch { toast.error('공유하지 못했어요. 잠시 후 다시 해 주세요.') } finally { setBusy(false) }
  }
  const remove = async (e: string) => {
    setBusy(true)
    try { await updateShare('remove', e, info); setEmails((p) => p.filter((x) => x !== e)); toast.success('공유를 해제했어요.') }
    catch { toast.error('해제하지 못했어요.') } finally { setBusy(false) }
  }
  const copyInvite = async (e: string) => {
    let url = ''
    try { url = await createEditorInvite(e, info) } catch { toast.error('초대 링크를 만들지 못했어요.'); return }
    try { await navigator.clipboard.writeText(url); toast.success('초대 링크를 복사했어요. 카톡이나 문자로 보내 주세요.') }
    catch { window.prompt('아래 초대 링크를 복사해 보내 주세요.', url) }
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-5" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <button type="button" onClick={onClose} aria-label="닫기" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">✕</button>
        <h3 className="text-lg font-black text-slate-900">🤝 편집 공유</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
          이메일을 넣으면 그 사람도 <b className="text-slate-700">{[churchName, department].filter(Boolean).join(' ') || '우리 교회'}</b>의 <b className="text-slate-700">홈페이지와 주보</b>를 같이 편집할 수 있어요.
        </p>
        <div className="mt-4 flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }}
            placeholder="공유할 사람 이메일" className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-sky-400" />
          <button type="button" onClick={add} disabled={busy || !input.trim() || emails.length >= SHARE_LIMIT} className="h-11 shrink-0 rounded-xl bg-[#1B3A6B] px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-40">공유</button>
        </div>
        <p className="mt-2 text-right text-[12px] font-bold text-slate-400">공유 <span className={emails.length >= SHARE_LIMIT ? 'text-rose-500' : 'text-slate-600'}>{emails.length}</span>/{SHARE_LIMIT}명 · 주보 편집 공유와 같은 목록이에요</p>
        <div className="mt-1 space-y-1.5">
          {emails.length === 0 ? (
            <p className="rounded-xl bg-slate-50 py-5 text-center text-[13px] text-slate-400">아직 공유한 사람이 없어요.</p>
          ) : emails.map((e) => (
            <div key={e} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-slate-700">{e}</span>
                {status[e] === true && <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-600">가입됨</span>}
                {status[e] === false && <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-600">초대 대기</span>}
                {!(e in status) && !statusFailed && <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-400">확인 중…</span>}
                {/* 탈퇴함(2026-12-03): 초대 링크로 다시 가입 못 함 */}
                {status[e] === "withdrawn" && <span className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-black text-rose-600" title="탈퇴 처리된 계정이에요. 같은 이메일로 다시 가입할 수 없어서 초대 링크도 쓸 수 없어요. 1:1 문의로 알려 주세요.">탈퇴함</span>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {(status[e] === false || (!(e in status) && statusFailed)) && (
                  <button type="button" onClick={() => copyInvite(e)} className="rounded-full bg-white px-2 py-1 text-[11px] font-bold text-sky-700 ring-1 ring-sky-100 hover:bg-sky-50">초대 링크 복사</button>
                )}
                <button type="button" onClick={() => remove(e)} disabled={busy} title="공유 해제" className="rounded-full px-2 py-1 text-[11px] font-bold text-slate-400 hover:bg-red-50 hover:text-red-500">해제</button>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
          ※ 아직 가입하지 않은 분은 '초대 대기'로 표시돼요. 초대 링크로 가입하면 교회·부서를 고르지 않고 바로 편집할 수 있어요.<br />
          ※ 공유받은 사람은 요금제·결제는 바꿀 수 없어요. 주보 관리자의 [편집 공유 설정]과 같은 목록이에요.
        </p>
      </div>
    </div>
  )
}
