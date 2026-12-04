// 찬양팀 앱 "STAYON 워십레디" 소개 페이지 전용 주소 — worship.stayon-platform.com (2026-12-04)
// worship 주소에선 첫 화면(/)만 소개 페이지로 보여 주고, 그 밖의 주소는 bulletin 주소로 넘김(src/main.tsx).
// 검색봇에게는 siteOG 함수가 미리 그려 둔 worship.html·robots.txt·sitemap.xml을 내려줌
export const WORSHIP_HOST = "worship.stayon-platform.com";
export const WORSHIP_ORIGIN = `https://${WORSHIP_HOST}`;
export const isWorshipHost = () =>
  typeof window !== "undefined" && window.location.hostname === WORSHIP_HOST;
