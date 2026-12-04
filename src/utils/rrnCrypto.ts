// 수련회 신청서 주민등록번호 보호(2026-12-01)
//  - 질문에 "주민"이 들어가면(또는 kind === "rrn") 주민번호 칸으로 봄
//  - 성도 브라우저에서 아래 공개키로 암호화(RSA-OAEP SHA-256)해서 rrnEnc[질문id]에 넣고,
//    answers[질문id]에는 가린 값(900101-1******)만 저장 → 신청자 표·구글 시트·엑셀·메일 어디에도 원래 번호가 없음
//  - 원래 번호는 서버(retreatRrnReveal)만 풀 수 있음(개인키는 서버 비밀값 RETREAT_RRN_KEY, 저장소에 없음)
//  - 서버도 새 신청이 들어오면 혹시 남은 원래 번호를 한 번 더 찾아 암호화(retreatRrn.ts), 수련회 끝나고 30일 뒤 자동 삭제
export const RRN_PUBLIC_KEY = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2a6uSDRITWwjzIRXaDKj1+Mo3uBWg/SKNMFUXdfrlGpFy97Fby/RkOaPe2YsCeLxceuQH7e/ui6Jmm99G2NaXa/bpoETdCVHfxi1TKObCu3cEAP9pAsPqMDZi2vQGa1TH4I5DHkUCSGJFfeGNoy+gfHwE3WOOcr2quMs+vGdgTofAYAm0T5oquOtKpsbLUdZvjz3AclTkM5f0GrGws9YA2yJE/nO7q3DS+PTG4z4X+rLqem0y4qSwqbq2Qbu4JTspO9DSez1y5/LupiQXta3J/b46CrMVgEFdkSRamT+eBnZOfWr+HuSYAKWvvymDF9p9nl/Fk0/22ZO4Qh2s88NwQIDAQAB";

/** 이 질문이 주민번호 칸인지 */
export const isRrnQuestion = (q: { label?: string; kind?: string }) => q.kind === "rrn" || /주민/.test(q.label || "");

/** 숫자만 13자리로 */
export const rrnDigits = (v: string) => (v || "").replace(/\D/g, "").slice(0, 13);

/** 입력 중 모양: 900101-1234567 */
export const formatRrn = (v: string) => { const d = rrnDigits(v); return d.length > 6 ? `${d.slice(0, 6)}-${d.slice(6)}` : d; };

/** 올바른 주민번호 모양인지(생년월일 앞 6자리 + 성별 자리 1~8) */
export const isValidRrn = (v: string) => {
  const d = rrnDigits(v);
  if (d.length !== 13) return false;
  const mm = +d.slice(2, 4), dd = +d.slice(4, 6), g = +d[6];
  return mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && g >= 1 && g <= 8;
};

/** 가린 값: 900101-1****** */
export const maskRrn = (v: string) => { const d = rrnDigits(v); return d.length >= 7 ? `${d.slice(0, 6)}-${d[6]}******` : ""; };

let keyPromise: Promise<CryptoKey> | null = null;
const publicKey = () => (keyPromise ??= crypto.subtle.importKey(
  "spki", Uint8Array.from(atob(RRN_PUBLIC_KEY), (c) => c.charCodeAt(0)),
  { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"],
));

/** 주민번호 암호화 → base64 */
export async function encryptRrn(v: string): Promise<string> {
  const buf = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, await publicKey(), new TextEncoder().encode(formatRrn(v)));
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

/** 글 속 주민번호 모양을 모두 가림(신청자 표·엑셀·시트 내보내기 안전장치) */
const RRN_IN_TEXT = /(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\s*-?\s*([1-8])\d{6}/g;
export const maskRrnInText = (s: string) => (s || "").replace(RRN_IN_TEXT, (_m, y, m, d, g) => `${y}${m}${d}-${g}******`);
