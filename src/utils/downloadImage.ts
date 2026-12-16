// 올린 사진 내려받기(2026-12-11) — 홈페이지 빌더 사진 칸의 [다운로드]
// Firebase Storage 사진은 다른 주소에서 바로 못 읽어서(CORS) imageProxy 서버 기능을 거쳐 받는다.
// 같은 사이트 안 그림(/edu-presets 등)은 바로 받고, 그 밖의 주소는 새 탭으로 열어 줌.
const PROXY = "https://asia-northeast3-stayonsbplatform.cloudfunctions.net/imageProxy?url=";
const NEED_PROXY = /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//;

const extOf = (type: string) => (type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg");

export async function downloadImage(src: string, baseName: string) {
  if (!src) return;
  const abs = new URL(src, window.location.href);
  const sameSite = abs.origin === window.location.origin;
  const fetchUrl = sameSite ? abs.href : NEED_PROXY.test(abs.href) ? PROXY + encodeURIComponent(abs.href) : "";
  if (!fetchUrl) { window.open(abs.href, "_blank", "noopener"); return; }
  try {
    const r = await fetch(fetchUrl);
    if (!r.ok) throw new Error(String(r.status));
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName.replace(/[\\/:*?"<>|]+/g, "_") || "사진"}.${extOf(blob.type)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e) {
    console.error("사진 내려받기 실패:", e);
    window.open(abs.href, "_blank", "noopener"); // 실패하면 새 탭에서 열어 길게 눌러/우클릭 저장
  }
}
