import { useLayoutEffect } from "react";

/**
 * 연인 키우기나 지도처럼 화면 전체를 쓰는 동안 페이지 전체가 스크롤되거나 iOS에서 통째로 끌려 내려오지 않게 막는다. 아래 패널의 안쪽 스크롤만 남긴다.
 * 팝업의 useScrollLock은 body를 붙잡아서, 겹쳐 열려도 서로 풀지 않게 이쪽은 html만 건드린다.
 */
export const usePageScrollLock = () => {
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    // 앞 화면에서 내려 둔 스크롤이 남아 있으면 잠긴 채로 화면 위쪽이 잘려 보인다.
    window.scrollTo(0, 0);
    Object.assign(style, { overflow: "hidden", overscrollBehavior: "none" });
    return () => void Object.assign(style, { overflow: "", overscrollBehavior: "" });
  }, []);
};
