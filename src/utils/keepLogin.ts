// "로그인 상태 유지" (2026-12-17)
//  - 켜면: 브라우저·탭을 닫아도 로그인 유지(indexedDBLocalPersistence — 2026-12-22 바꿈)
//  - 끄면: 탭을 닫으면 로그아웃(browserSessionPersistence, 기존 방식)
//  - 고른 값은 이 기기(주소별)에 저장. 고른 적 없으면 기존처럼 '끔'
//  - 로그인 화면 체크박스 처음 값: 고른 적 있으면 그 값, 없으면 휴대폰·태블릿은 켬 / PC는 끔
import { indexedDBLocalPersistence, browserSessionPersistence, setPersistence } from "firebase/auth";
import { auth } from "../firebase";

const KEY = "stayon_keep_login";

function readPref(): boolean | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}

export function saveKeepLogin(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* 저장 못 해도 로그인은 진행 */ }
}

// 로그인 화면 체크박스 처음 값
export function defaultKeepLogin(): boolean {
  const saved = readPref();
  if (saved !== null) return saved;
  try { return window.matchMedia("(pointer: coarse)").matches; } catch { return false; }
}

// 저장된 선택대로 로그인 유지 방식 적용(고른 적 없으면 기존처럼 탭 단위)
export function applyKeepLogin(): Promise<void> {
  // (2026-12-22) 켰을 때 저장 위치를 Firebase 기본 자리(indexedDB)로. 예전(localStorage)엔 새 탭이 열릴 때마다
  // Firebase가 로그인을 기본 자리로 옮기며 원래 자리를 지워서, 주보 편집 중이던 탭이 로그아웃되고
  // 저장할 때 "로그인이 필요합니다"가 떴음(미리보기 · 새 탭으로 누른 뒤)
  return setPersistence(auth, readPref() ? indexedDBLocalPersistence : browserSessionPersistence);
}
