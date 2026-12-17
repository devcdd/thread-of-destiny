// iOS는 body를 fixed로 붙잡아도 키보드가 올라와 있으면 화면 전체를 키보드 높이만큼 끌어 올릴 수 있고, 맨 위에서는 고무줄처럼 끌려 내려온다.
// 팝업이 열린 동안에는 팝업 안의 스크롤 칸만 움직이게, 그 밖에서 시작한 끌기를 막는다.

const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// 이만큼 움직여야 어느 쪽으로 끄는지 안다.
const SLOP_PX = 4;

const TEXT_FIELD = "input, textarea, [contenteditable]";

// 커서를 옮기거나 블록을 잡는 손짓은 길게 누른 뒤에 움직인다. 이보다 빨리 움직이면 화면을 끄는 손짓이다.
const HOLD_MS = 350;

let start: { x: number; y: number; at: number } | undefined;
let verdict: "allow" | "block" | undefined;

/** 끄는 쪽으로 더 움직일 수 있는 스크롤 칸이 손가락 밑에 있는지 */
const canScrollInside = (target: Element, dx: number, dy: number) => {
  const isVertical = Math.abs(dy) >= Math.abs(dx);
  for (let element: Element | null = target; element && element !== document.body; element = element.parentElement) {
    const style = getComputedStyle(element);
    const overflow = isVertical ? style.overflowY : style.overflowX;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    const [offset, size, view] = isVertical ? [element.scrollTop, element.scrollHeight, element.clientHeight] : [element.scrollLeft, element.scrollWidth, element.clientWidth];
    if (size <= view) continue;
    // 끝에서 밖으로 넘기지 않는 칸은 끝에 닿아도 스스로 튕겨서 화면 전체가 끌리지 않는다.
    if ((isVertical ? style.overscrollBehaviorY : style.overscrollBehaviorX) !== "auto") return true;
    const delta = isVertical ? dy : dx;
    if (delta > 0 ? offset > 0 : offset + view < size - 1) return true;
  }
  return false;
};

const handleTouchStart = (event: TouchEvent) => {
  const touch = event.touches[0];
  start = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp } : undefined;
  verdict = undefined;
};

const handleTouchMove = (event: TouchEvent) => {
  const touch = event.touches[0];
  if (!start || !touch || event.touches.length !== 1 || !(event.target instanceof Element)) return;
  if (verdict === undefined) {
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SLOP_PX && Math.abs(dy) < SLOP_PX) return;
    // 쓰고 있는 입력칸에서 길게 눌러 커서를 옮기거나 블록을 잡는 손짓은 막지 않는다.
    const field = event.target.closest(TEXT_FIELD);
    const isTextGesture = field !== null && field === document.activeElement && event.timeStamp - start.at >= HOLD_MS;
    verdict = isTextGesture || canScrollInside(event.target, dx, dy) ? "allow" : "block";
  }
  if (verdict === "block" && event.cancelable) event.preventDefault();
};

/** 팝업이 열릴 때 부르고, 돌려받은 함수를 닫힐 때 부른다 */
export const lockTouchScroll = () => {
  if (!IS_IOS) return () => {};
  document.addEventListener("touchstart", handleTouchStart, { passive: true });
  document.addEventListener("touchmove", handleTouchMove, { passive: false });
  return () => {
    document.removeEventListener("touchstart", handleTouchStart);
    document.removeEventListener("touchmove", handleTouchMove);
  };
};
