// 브라우저에서 아이폰 화면처럼 찍기 위한 설정. iPhone 16 Pro(402x874pt)를 기준으로 한다.

export const VIEWPORT = { width: 402, height: 874 };
const SAFE_TOP = 62;
const SAFE_BOTTOM = 34;

const STATUS_ICONS =
  '<svg width="19" height="12" viewBox="0 0 19 12"><rect x="0" y="7.5" width="3.2" height="4.5" rx="0.8"/><rect x="5" y="5" width="3.2" height="7" rx="0.8"/><rect x="10" y="2.5" width="3.2" height="9.5" rx="0.8"/><rect x="15" y="0" width="3.2" height="12" rx="0.8"/></svg>' +
  '<svg width="17" height="12" viewBox="0 0 17 12"><path d="M8.5 2.6c2.3 0 4.4.9 6 2.4l1.2-1.3A10.3 10.3 0 0 0 8.5.8 10.3 10.3 0 0 0 1.3 3.7L2.5 5a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3a6.8 6.8 0 0 0-9.2 0l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.5c-.4 0-.8.2-1.1.4l1.1 1.2 1.1-1.2c-.3-.2-.7-.4-1.1-.4Z"/></svg>' +
  '<svg width="27" height="13" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.5"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill-opacity=".45"/></svg>';

const STATUS_CSS = `
#promo-status { position: fixed; top: 0; left: 0; right: 0; height: 54px; z-index: 44; pointer-events: none;
  display: flex; align-items: center; justify-content: space-between; padding: 4px 34px 0 50px;
  font: 600 17px/1 -apple-system, "SF Pro Text", system-ui, sans-serif; color: #1c1b1a; letter-spacing: -.2px; }
#promo-status .r { display: flex; gap: 6px; align-items: center; }
#promo-status svg { fill: currentColor; }
/* 개발 모드의 남녀 전환 버튼 */
.fixed.right-4.z-40.font-sans { display: none !important; }
`;

/**
 * 페이지가 뜨기 전에 넣는 스크립트.
 * 크롬은 env(safe-area-inset-*)가 늘 0이라, Vite가 넣는 style의 값을 아이폰 값으로 바꿔 쓴다.
 * 상태 표시줄은 포스터가 아니라 앱 화면 안에 넣는다. 팝업 배경(z-45)보다 아래(z-44)라서 팝업이 뜨면 같이 어두워진다.
 */
export const deviceInitScript = `(() => {
  const patch = el => {
    if (el.dataset.safePatched || !el.textContent.includes("safe-area-inset")) return;
    el.textContent = el.textContent
      .replaceAll("env(safe-area-inset-top)", "${SAFE_TOP}px")
      .replaceAll("env(safe-area-inset-bottom)", "${SAFE_BOTTOM}px");
    el.dataset.safePatched = "1";
  };
  new MutationObserver(() => document.querySelectorAll("style").forEach(patch))
    .observe(document, { childList: true, subtree: true, characterData: true });
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("style").forEach(patch);
    const bar = document.createElement("div");
    bar.id = "promo-status";
    bar.innerHTML = '<span>9:41</span><span class="r">${STATUS_ICONS}</span>';
    document.body.append(bar);
    const style = document.createElement("style");
    style.textContent = ${JSON.stringify(STATUS_CSS)};
    document.head.append(style);
  });
})();`;
