// "함께한 이야기"(/story) — STAYON이 교회들과 함께한 일(나눔 모금·영상 촬영·홈페이지 등)을 카드로 소개.
// 주보·결제·정기결제·성도 화면과 완전히 별개인 컬렉션만 씀.
//   stories/{id}                 카드 한 장 (누구나 읽기, 운영자만 쓰기 — firestore.rules)
//   storyMeta/categories         분류 목록 { list: string[] }

export type StoryLinkType = "none" | "give" | "youtube" | "url";

// 상세 글(블로그처럼, 2026-12-14) — 카드를 누르면 /story/{id}에서 위에서 아래로 읽는 글.
//   h: 소제목 · p: 글(줄바꿈 그대로) · img: 사진(+설명) · quote: 강조 문구
export type StoryBlock =
  | { type: "h"; text: string }
  | { type: "p"; text: string }
  | { type: "quote"; text: string }
  | { type: "img"; url: string; caption: string };

export interface Story {
  id: string;
  category: string;
  title: string;
  churchName: string;
  desc: string; // 카드에 보일 간단한 내용(한두 줄)
  date: string; // YYYY-MM-DD (카드 정렬·표시용)
  imageUrl: string;
  linkType: StoryLinkType;
  link: string; // youtube·url 일 때 주소
  fundraiserId: string; // give 일 때 모금 프로젝트 id
  visible: boolean;
  body: StoryBlock[]; // 상세 글(비어 있으면 카드를 눌렀을 때 예전처럼 링크로 바로 이동)
}

const toBlock = (b: unknown): StoryBlock | null => {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  const text = String(o.text || "");
  if (o.type === "h" || o.type === "p" || o.type === "quote") return { type: o.type, text };
  if (o.type === "img" && o.url) return { type: "img", url: String(o.url), caption: String(o.caption || "") };
  return null;
};

// 내용이 있는 칸만 남김(빈 글·빈 소제목은 저장·표시 안 함)
export const cleanBlocks = (list: StoryBlock[]): StoryBlock[] =>
  list.filter((b) => (b.type === "img" ? !!b.url : !!b.text.trim()));

export const hasBody = (s: Pick<Story, "body">) => cleanBlocks(s.body).length > 0;

export const DEFAULT_STORY_CATEGORIES = ["나눔 모금", "영상 촬영", "홈페이지"];

export const toStory = (id: string, d: Record<string, unknown>): Story => ({
  id,
  category: String(d.category || ""),
  title: String(d.title || ""),
  churchName: String(d.churchName || ""),
  desc: String(d.desc || ""),
  date: String(d.date || ""),
  imageUrl: String(d.imageUrl || ""),
  linkType: (["give", "youtube", "url"].includes(String(d.linkType)) ? d.linkType : "none") as StoryLinkType,
  link: String(d.link || ""),
  fundraiserId: String(d.fundraiserId || ""),
  visible: d.visible !== false,
  body: Array.isArray(d.body) ? (d.body.map(toBlock).filter(Boolean) as StoryBlock[]) : [],
});

// 최신순(날짜 내림차순)
export const sortStories = (list: Story[]) => [...list].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

export const youtubeId = (url: string): string => {
  const m = url.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
};

// 사진이 없으면 유튜브 영상 썸네일을 대신 씀
export const storyImage = (s: Story): string => {
  if (s.imageUrl) return s.imageUrl;
  if (s.linkType === "youtube") {
    const id = youtubeId(s.link);
    if (id) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  return "";
};

// 링크 주소(모금 화면·유튜브·직접 넣은 링크). 상세 글 아래 버튼에도 씀
export const storyLink = (s: Story): string => {
  if (s.linkType === "give" && s.fundraiserId) return `/give/${s.fundraiserId}`;
  if ((s.linkType === "youtube" || s.linkType === "url") && s.link) return s.link;
  return "";
};

// 카드를 눌렀을 때 갈 곳: 상세 글이 있으면 /story/{id}, 없으면 링크로 바로
export const storyHref = (s: Story): string => (hasBody(s) ? `/story/${s.id}` : storyLink(s));

// 상세 글 아래 버튼 글자
export const storyLinkLabel = (s: Story): string =>
  s.linkType === "give" ? "모금에 함께하기" : s.linkType === "youtube" ? "영상 보기" : "바로가기";

// 2026-11-12 → 2026. 11
export const storyDate = (d: string) => (d ? d.slice(0, 7).replace("-", ". ") : "");
