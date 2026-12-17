// 배포가 바뀌었는지 보고 화면을 새로 불러온다. 앱 웹뷰는 며칠씩 켜 둔 채로 쓰여서 새 배포가 늦게 반영된다.
// 입력하던 글이 날아가지 않게, 새 버전을 알아채도 앱으로 돌아올 때나 화면을 옮길 때만 새로 불러온다.

const CURRENT = import.meta.env.VITE_APP_VERSION as string | undefined;
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

let hasUpdate = false;

const fetchVersion = async () => {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    if (!response.ok) return undefined;
    const { version } = (await response.json()) as { version?: string };
    return version;
  } catch {
    return undefined;
  }
};

const isTyping = () => {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type !== "button")) return true;
  return active instanceof HTMLElement && active.isContentEditable;
};

const check = async () => {
  const latest = await fetchVersion();
  if (latest && CURRENT && latest !== CURRENT) hasUpdate = true;
};

/** 화면을 옮기기 직전에 부른다. 새 버전이 있으면 true를 돌려주고 그 주소를 새로 불러온다 */
export const reloadIfUpdated = (path: string) => {
  if (!hasUpdate) return false;
  location.assign(path);
  return true;
};

export const startVersionWatch = () => {
  if (!import.meta.env.PROD || !CURRENT) return;
  setInterval(() => void check(), CHECK_INTERVAL_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    void check().then(() => {
      if (hasUpdate && !isTyping()) location.reload();
    });
  });
};
