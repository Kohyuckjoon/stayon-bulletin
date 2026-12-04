// 유튜브 화면(채널·영상·/live·동영상 목록) HTML 받기 (2026-12-02)
// 유튜브가 응답 헤더를 16KB 넘게 보내기 시작해서, 기본 fetch(헤더 한도 16KB)는
// "Headers Overflow"로 실패함 → 교회 홈페이지 영상 목록·실시간 방송 확인이 500.
// 이 함수만 헤더 한도를 64KB로 늘려서 받음(Node 기본 https, 새 패키지 없음).
// 리디렉션(youtu.be → youtube.com 등)은 5번까지 따라감. 다른 기능에는 영향 없음
import * as https from "https";

const MAX_HEADER = 64 * 1024;

/**
 * 유튜브 화면 HTML을 받아 글자로 돌려줌(헤더 한도 64KB, 리디렉션 따라감)
 * @param {string} url 받을 주소
 * @param {Record<string, string>} headers 보낼 헤더
 * @param {number} redirects 남은 리디렉션 횟수
 * @return {Promise<string>} HTML
 */
export function ytGetText(
  url: string,
  headers: Record<string, string>,
  redirects = 5
): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {headers, maxHeaderSize: MAX_HEADER}, (res) => {
      const code = res.statusCode || 0;
      const loc = res.headers.location;
      if (code >= 300 && code < 400 && loc && redirects > 0) {
        res.resume();
        const next = new URL(loc, url).toString();
        resolve(ytGetText(next, headers, redirects - 1));
        return;
      }
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      res.on("error", reject);
    });
    req.setTimeout(15000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
