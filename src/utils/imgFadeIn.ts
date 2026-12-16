import { useEffect } from "react";

// 교회 홈페이지 사진 부드럽게 나타나기(2026-12-15)
// 사진이 다 받아지기 전엔 투명하게 두었다가, 받아지면 0.8초에 걸쳐 서서히 나타나게 함(예전엔 띡- 하고 튀어나옴).
// - 이미 받아진 사진(캐시)은 건드리지 않음 → 다시 들어올 땐 바로 보임
// - 스스로 opacity를 쓰는 사진(첫 화면 큰 사진 등, 이미 서서히 나타남)은 건드리지 않음
// - 나중에 생기는 사진(메뉴 이동·더보기 등)도 MutationObserver로 같이 처리
// - "동작 줄이기"를 켠 기기는 그대로
export function useImageFadeIn(on: boolean) {
  useEffect(() => {
    if (!on || typeof MutationObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const prep = (img: HTMLImageElement) => {
      if (img.dataset.fi) return;
      img.dataset.fi = "1";
      if (img.complete && img.naturalWidth > 0) return; // 이미 받아짐
      if (img.style.opacity) return; // 스스로 나타나기 처리하는 사진
      const prevTransition = img.style.transition;
      img.style.opacity = "0";
      img.style.transition = "opacity .8s ease-out";
      const done = () => {
        img.style.opacity = "";
        window.setTimeout(() => { img.style.transition = prevTransition; }, 900);
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    };

    const scan = (root: ParentNode) => {
      if (root instanceof HTMLImageElement) prep(root);
      root.querySelectorAll?.("img").forEach(prep);
    };
    scan(document);
    const mo = new MutationObserver((list) => {
      for (const m of list) m.addedNodes.forEach((n) => { if (n instanceof Element) scan(n); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [on]);
}
