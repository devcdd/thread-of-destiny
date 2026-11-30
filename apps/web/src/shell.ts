// 웹뷰 앱 안에서는 앱의 자체 탭바를 쓰므로 웹의 하단 앱바를 숨긴다.
// 앱 껍데기는 User-Agent에 ThreadOfDestinyApp을 붙이거나 처음 열 때 ?shell=app을 붙인다.
const SHELL_KEY = "tod.shell";

const detect = () => {
  if (navigator.userAgent.includes("ThreadOfDestinyApp")) return true;
  const fromQuery = new URLSearchParams(location.search).get("shell");
  try {
    // 처음 연 주소에만 쿼리가 붙어서, 화면을 옮겨도 알 수 있게 탭이 살아 있는 동안 기억한다.
    if (fromQuery) sessionStorage.setItem(SHELL_KEY, fromQuery);
    return (fromQuery ?? sessionStorage.getItem(SHELL_KEY)) === "app";
  } catch {
    return fromQuery === "app";
  }
};

export const IS_NATIVE_SHELL = detect();

/** 마우스처럼 정밀한 포인터가 있는 기기. PC에서만 Enter로 댓글을 보내는 데 쓴다 */
export const IS_FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
