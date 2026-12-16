// 주보 이미지 저장용 사진 대신 받아오기(2026-12-11)
// 성도 화면 ≡ 메뉴 [주보 이미지로 저장]은 브라우저에서 화면을 그림으로 그리는데,
// Firebase Storage 사진은 다른 주소(bulletin.stayon-platform.com)에서 읽어 가는 것을
// 허용하지 않아(CORS) 배경·교회 사진이 빠짐. 그래서 이 함수가 대신 받아서 돌려준다.
// 아무 사이트나 대신 받아 주는 통로가 되지 않도록 우리 저장소·유튜브 썸네일만 허용.
import {onRequest} from "firebase-functions/v2/https";

const REGION = "asia-northeast3";
const MAX_BYTES = 15 * 1024 * 1024;
const BUCKET = "stayonsbplatform\\.(firebasestorage\\.app|appspot\\.com)";
const ALLOWED = [
  new RegExp(
    `^https://firebasestorage\\.googleapis\\.com/v0/b/${BUCKET}/o/`
  ),
  new RegExp(`^https://storage\\.googleapis\\.com/${BUCKET}/`),
  /^https:\/\/(i\.ytimg\.com|img\.youtube\.com)\/vi\//,
];

export const imageProxy = onRequest(
  {region: REGION, memory: "256MiB", timeoutSeconds: 30},
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    if (req.method === "OPTIONS") {
      res.status(204).send("");
      return;
    }
    const url = String(req.query.url || "");
    if (!ALLOWED.some((r) => r.test(url))) {
      res.status(400).send("not allowed");
      return;
    }
    try {
      const r = await fetch(url);
      const type = r.headers.get("content-type") || "";
      if (!r.ok || !type.startsWith("image/")) {
        res.status(404).send("not found");
        return;
      }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX_BYTES) {
        res.status(413).send("too large");
        return;
      }
      res.set("Content-Type", type);
      res.set("Cache-Control", "public, max-age=86400");
      res.send(buf);
    } catch (e) {
      console.error("imageProxy 실패:", e);
      res.status(502).send("fetch failed");
    }
  }
);
