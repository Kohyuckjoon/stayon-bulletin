// 교회 소식 일괄 입력(2026-11-29): 한글·워드·카톡에서 통째로 복사한 교회 소식 글 → 상단 고정 문구 + 소식 목록
// 나누는 기준: 번호(1. 2) ①), "제목 : 내용" 줄, 빈 줄.
//  - 맨 앞 문단(빈 줄 전까지)에 번호·"제목 :"이 없으면 상단 고정 문구(환영 인사 등)
//  - "제목 : 내용" 줄이나 번호 줄은 새 소식. 그 밖의 줄은 바로 앞 소식 내용에 이어 붙임(빈 줄이 있으면 새 소식)
//  - 줄 앞 장식 기호(♣ ■ ● ※ - • ▶ 등)는 지움

export type BulkNews = { title: string; content: string };
export type BulkResult = { intro: string; items: BulkNews[] };

const BULLET = /^[\s♣♠♥♡◆◇■□●○◎•·▶▷►★☆※✔✓\-–—*>]+/;
const NUMBER = /^(?:\(?\d{1,2}[.)]|[①-⑳]|\d{1,2}\s*[.)])\s*/;
// "제목 : 내용" — 제목은 짧게(20자 이내), 문장 부호 없이
const TITLED = /^([^:：.?!]{1,20}?)\s*[:：]\s*(.*)$/;

const clean = (s: string) => s.replace(BULLET, "").trim();
// "오전 11:00" 같은 시간은 "제목 : 내용"으로 보지 않음
const titled = (s: string): RegExpMatchArray | null => {
  const m = s.match(TITLED);
  if (!m || !m[1].trim()) return null;
  const raw = s.slice(m[1].length);
  if (/\d\s*$/.test(m[1]) && /^[:：]\d/.test(raw.trimStart())) return null;
  return m;
};

export function parseNewsBulk(raw: string): BulkResult {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  let intro = "";
  const items: BulkNews[] = [];
  let cur: BulkNews | null = null;
  let first = true; // 아직 첫 문단 안인지
  let firstBuf: string[] = [];
  let firstHasMarker = false;

  const push = () => { if (cur && (cur.title || cur.content)) items.push({ title: cur.title.trim(), content: cur.content.trim() }); cur = null; };
  const startLine = (line: string) => {
    const numbered = NUMBER.test(line);
    const body = clean(line.replace(NUMBER, ""));
    const m = titled(body);
    if (m) return { isNew: true, item: { title: m[1].trim(), content: m[2].trim() } };
    if (numbered) return { isNew: true, item: body.length <= 20 ? { title: body, content: "" } : { title: "", content: body } };
    return { isNew: false, item: { title: "", content: body } };
  };

  const flushFirst = () => {
    if (!first) return;
    first = false;
    if (!firstHasMarker && firstBuf.length) { intro = firstBuf.map(clean).join(" ").trim(); firstBuf = []; return; }
    // 첫 문단에 번호·제목 줄이 있으면 일반 소식으로 처리
    const buf = firstBuf; firstBuf = [];
    buf.forEach(handle);
  };

  function handle(line: string) {
    const r = startLine(line);
    if (!r.item.title && !r.item.content) return;
    if (r.isNew) { push(); cur = { ...r.item }; return; }
    const c = cur as BulkNews | null;
    if (c) c.content = c.content ? `${c.content}\n${r.item.content}` : r.item.content;
    // 문단 첫 줄이 짧으면(■ 바자회) 제목으로, 길면 제목 없는 소식으로
    else cur = r.item.content.length <= 20 ? { title: r.item.content, content: "" } : { title: "", content: r.item.content };
  }

  for (const line0 of lines) {
    const line = line0.trim();
    if (!line) { if (first && firstBuf.length) flushFirst(); else push(); continue; }
    if (first) {
      firstBuf.push(line);
      if (NUMBER.test(line) || !!titled(clean(line))) firstHasMarker = true;
      continue;
    }
    handle(line);
  }
  if (first) {
    // 빈 줄이 하나도 없는 글: 번호·제목 줄이 있으면 전부 소식, 없으면 줄마다 소식
    first = false;
    if (firstHasMarker) firstBuf.forEach(handle);
    else firstBuf.forEach((l) => { push(); cur = { title: "", content: clean(l) }; });
  }
  push();
  return { intro, items };
}
