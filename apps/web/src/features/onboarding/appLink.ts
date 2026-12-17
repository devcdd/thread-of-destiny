/** App Store의 운명의 실 페이지. 앱이 없는 iPhone에서 "앱에서 열기"를 누르면 여기로 간다 */
export const APP_STORE_URL = "https://apps.apple.com/kr/app/id6840917746";

/** iOS 앱의 주소 스킴(Info.plist CFBundleURLTypes). threadofdestiny://open?path=/invite?code=… 처럼 연다 */
export const APP_SCHEME = "threadofdestiny";

// 앱으로 넘어가면 화면이 가려진다. 이 시간 안에 가려지지 않으면 앱이 없는 것으로 보고 App Store로 보낸다.
const FALLBACK_MS = 1600;

/** iPhone, iPad인지. 데스크톱처럼 보이는 iPadOS Safari는 터치로 가려낸다. 앱 안 웹뷰인지는 부르는 쪽이 IS_NATIVE_SHELL로 따로 본다 */
export const isAppleMobile = (userAgent: string, maxTouchPoints: number) =>
  /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1);

export const appUrlOf = (path: string) => `${APP_SCHEME}://open?${new URLSearchParams({ path }).toString()}`;

/** 우리 앱에서 path를 연다. 앱이 없어서 화면이 그대로면 App Store로 간다 */
export const openInApp = (path: string) => {
  const timer = setTimeout(() => {
    if (document.visibilityState === "visible") location.href = APP_STORE_URL;
  }, FALLBACK_MS);
  // 앱으로 넘어가면 페이지가 가려지므로 App Store로 보내지 않는다.
  const cancel = () => {
    if (document.visibilityState === "hidden") clearTimeout(timer);
  };
  document.addEventListener("visibilitychange", cancel, { once: true });
  window.addEventListener("pagehide", () => clearTimeout(timer), { once: true });
  location.href = appUrlOf(path);
};
