// 콘티온 웹(2026-12-16) — 로그인 상태 공유(WorshipApp이 채움)
import { createContext, useContext } from "react";
import type { User } from "firebase/auth";
import type { Me } from "./data";

export interface WrCtx { user: User | null; me: Me | null; reloadMe: () => Promise<void> }
export const AuthCtx = createContext<WrCtx>({ user: null, me: null, reloadMe: async () => {} });
export const useWr = () => useContext(AuthCtx);
