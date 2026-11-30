// 수련회 신청자 → 구글 시트로 내보내기(2026-11-30)
// [구글 시트로 내보내기] 한 번: 교회 구글 계정으로 로그인 → 교회 드라이브에 시트 만들고 신청자 전체 채움
// → 그 시트를 우리 서버 계정에 편집자로 자동 공유 → 이후 새 신청은 서버(onRetreatApplication)가 실시간으로 한 줄씩 추가
// 권한은 drive.file(이 앱이 만든 파일만)이라 교회 드라이브의 다른 파일은 보지도 고치지도 못함
// OAuth 클라이언트 ID(웹)는 아래 GOOGLE_CLIENT_ID(.env 의 VITE_GOOGLE_OAUTH_CLIENT_ID 가 있으면 그 값)

declare global {
  interface Window {
    google?: { accounts: { oauth2: { initTokenClient: (cfg: {
      client_id: string; scope: string; prompt?: string;
      callback: (r: { access_token?: string; error?: string }) => void;
      error_callback?: (e: { type?: string; message?: string }) => void;
    }) => { requestAccessToken: (o?: { prompt?: string }) => void } } } };
  }
}

// OAuth 클라이언트 ID(웹, 2026-11-30 생성 · 공개돼도 되는 값). 승인된 원본: localhost:5173, stayonsbplatform.web.app, bulletin.stayon-platform.com
export const GOOGLE_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || "604749074375-tsnv80376g9utbeqj327o3o51c1geqbk.apps.googleusercontent.com");
const SCOPE = "https://www.googleapis.com/auth/drive.file";

let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisLoading = null; reject(new Error("구글 로그인을 불러오지 못했어요.")); };
      document.head.appendChild(s);
    });
  }
  return gisLoading;
}

/** 구글 로그인 창을 띄워 접근 토큰을 받음(버튼을 누른 직후에 불러야 팝업이 막히지 않음) */
export async function getGoogleToken(): Promise<string> {
  if (!GOOGLE_CLIENT_ID) throw new Error("구글 연동 설정(OAuth 클라이언트 ID)이 아직 없어요. 운영자에게 알려 주세요.");
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
      callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error("구글 로그인을 하지 못했어요."))),
      error_callback: (e) => reject(new Error(e?.type === "popup_closed" ? "구글 로그인 창을 닫았어요." : "구글 로그인을 하지 못했어요.")),
    });
    client.requestAccessToken();
  });
}

async function api(token: string, url: string, method: string, body?: unknown) {
  const r = await fetch(url, {
    method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = String(j?.error?.message || r.status);
    const e = new Error(msg) as Error & { status?: number };
    e.status = r.status;
    throw e;
  }
  return j;
}

const TAB = "신청자";
export const sheetIdFrom = (url: string) => (String(url || "").match(/\/spreadsheets\/d\/([\w-]+)/) || [])[1] || "";

/**
 * 시트를 만들거나(처음) 같은 시트를 최신 내용으로 다시 채우고, 서버 계정을 편집자로 공유.
 * @returns 시트 주소
 */
export async function exportToGoogleSheet(opts: {
  token: string; title: string; rows: string[][]; existingUrl?: string; serviceAccount: string;
}): Promise<string> {
  const { token, title, rows, serviceAccount } = opts;
  let id = sheetIdFrom(opts.existingUrl || "");
  let tab = TAB;
  if (id) {
    // 전에 이 앱이 만든 시트면 내용만 다시 채움. 지워졌거나 이 앱이 만든 게 아니면 새로 만듦
    try {
      const meta = await api(token, `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties.title`, "GET");
      tab = meta?.sheets?.[0]?.properties?.title || TAB;
      await api(token, `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(`'${tab}'`)}:clear`, "POST", {});
    } catch { id = ""; tab = TAB; }
  }
  if (!id) {
    const created = await api(token, "https://sheets.googleapis.com/v4/spreadsheets", "POST", {
      properties: { title }, sheets: [{ properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } }],
    });
    id = created.spreadsheetId;
  }
  await api(token, `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(`'${tab}'!A1`)}?valueInputOption=RAW`, "PUT", { values: rows });
  // 실시간 추가를 위해 서버 계정을 편집자로(알림 메일 없이). 이미 공유돼 있으면 그대로
  if (serviceAccount) {
    await api(token, `https://www.googleapis.com/drive/v3/files/${id}/permissions?sendNotificationEmail=false`, "POST", {
      role: "writer", type: "user", emailAddress: serviceAccount,
    });
  }
  return `https://docs.google.com/spreadsheets/d/${id}/edit`;
}
