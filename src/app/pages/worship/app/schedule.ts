// 콘티온 웹(2026-12-16) — 예배 일정 계산. 앱 lib/core/schedule_data.dart 를 그대로 옮김
import type { Schedule, Service, Extra } from "./data";

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseDayKey = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
export const KO_WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const KO_NTH = ["첫째", "둘째", "셋째", "넷째", "다섯째"];

export function toSchedule(raw: unknown): Schedule {
  const r = (raw || {}) as Record<string, unknown>;
  const services: Service[] = Array.isArray(r.services) ? (r.services as Record<string, unknown>[]).map((s) => ({
    id: String(s.id || ""), name: String(s.name || "예배"), repeat: (["weekly", "biweekly", "monthly"].includes(String(s.repeat)) ? s.repeat : "weekly") as Service["repeat"],
    weekday: Number(s.weekday) || 0, nth: Number(s.nth) || 1, hour: s.hour == null ? 11 : Number(s.hour), minute: Number(s.minute) || 0, start: String(s.start || dayKey(new Date())),
  })) : [];
  const extras: Extra[] = Array.isArray(r.extras) ? (r.extras as Record<string, unknown>[]).map((e) => ({
    id: String(e.id || ""), date: String(e.date || ""), name: String(e.name || "특별 예배"), hour: e.hour == null ? 11 : Number(e.hour), minute: Number(e.minute) || 0,
  })) : [];
  const offs = Array.isArray(r.offs) ? (r.offs as unknown[]).map(String) : [];
  return { services, extras, offs };
}

export const repeatLabel = (s: Service) => {
  const w = `${KO_WEEK[s.weekday]}요일`;
  if (s.repeat === "biweekly") return `격주 ${w}`;
  if (s.repeat === "monthly") return `매달 ${KO_NTH[Math.min(4, Math.max(0, s.nth - 1))]} 주 ${w}`;
  return `매주 ${w}`;
};

export function occursOn(s: Service, day: Date) {
  if (day.getDay() !== s.weekday) return false;
  if (s.repeat === "monthly") return Math.floor((day.getDate() - 1) / 7) + 1 === s.nth;
  if (s.repeat === "biweekly") {
    const first = parseDayKey(s.start);
    if (!first) return true;
    const diff = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() - first.getTime()) / 86400000);
    return diff >= 0 && Math.floor(diff / 7) % 2 === 0;
  }
  return true;
}

export interface WEvent { when: Date; name: string; serviceId?: string; extraId?: string }
export function eventsOn(sc: Schedule, day: Date): WEvent[] {
  const k = dayKey(day);
  const out: WEvent[] = [];
  for (const s of sc.services) if (occursOn(s, day) && !sc.offs.includes(`${k}|${s.id}`)) out.push({ when: new Date(day.getFullYear(), day.getMonth(), day.getDate(), s.hour, s.minute), name: s.name, serviceId: s.id });
  for (const e of sc.extras) if (e.date === k) out.push({ when: new Date(day.getFullYear(), day.getMonth(), day.getDate(), e.hour, e.minute), name: e.name, extraId: e.id });
  return out.sort((a, b) => a.when.getTime() - b.when.getTime());
}
// 지금부터 다가오는 예배 count개(최대 days일 앞까지). 끝난 지 2시간 넘은 예배는 뺌
export function upcoming(sc: Schedule, count = 5, days = 120): WEvent[] {
  const now = new Date();
  const out: WEvent[] = [];
  for (let i = 0; i < days && out.length < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    for (const e of eventsOn(sc, d)) {
      if (e.when.getTime() < now.getTime() - 2 * 3600e3) continue;
      out.push(e);
      if (out.length >= count) break;
    }
  }
  return out;
}

export const mdLabel = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
export const koDate = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
// 다가오는 주일(오늘이 주일이면 오늘)
export const nextSunday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((7 - n.getDay()) % 7)); };
