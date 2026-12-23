import { rememberViewportHeight } from "./keyboard";
import { lockTouchScroll } from "./touchScrollLock";

let locks = 0;
let savedScrollY = 0;
let unlockTouchScroll = () => {};

/**
 * body를 fixed로 붙잡아 창이 스크롤되지 않게 하고, 푸는 함수를 돌려준다. 여러 곳이 잡아도 마지막 것이 풀 때 푼다.
 * iOS Safari는 overflow: hidden만으로는 뒤 화면이 끌려 와서 fixed로 고정하고 풀 때 위치를 되돌린다.
 */
export const lockBody = () => {
  const { body } = document;
  if (locks === 0) {
    savedScrollY = window.scrollY;
    rememberViewportHeight();
    Object.assign(body.style, { position: "fixed", top: `-${savedScrollY}px`, left: "0", right: "0", overflow: "hidden" });
    unlockTouchScroll = lockTouchScroll();
  }
  locks += 1;
  return () => {
    locks -= 1;
    if (locks > 0) return;
    Object.assign(body.style, { position: "", top: "", left: "", right: "", overflow: "" });
    unlockTouchScroll();
    window.scrollTo(0, savedScrollY);
  };
};

/** 페이지 스크롤. body를 붙잡은 동안은 창 스크롤이 0으로 읽혀서 붙잡기 전 값을 준다 */
export const pageScrollY = () => (locks > 0 ? savedScrollY : window.scrollY);

/** 페이지 스크롤을 바로 옮긴다. body를 붙잡은 동안은 창이 움직이지 않아서 붙잡은 자리와 풀 때 돌아갈 자리를 바꾼다 */
export const scrollPageTo = (y: number) => {
  if (locks === 0) {
    window.scrollTo(0, y);
    return;
  }
  savedScrollY = y;
  document.body.style.top = `-${y}px`;
};
