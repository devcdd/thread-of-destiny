import { useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { SWIPE_BACK_EDGE } from "@/app/screenStack";
import { REPLY_PULL_PX, replyPullOf } from "@/features/chat/reply";
import { HOLD_MS, HOLD_SLOP_PX } from "@/shared/hooks/useLongPress";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { ReplyIcon } from "./ChatIcons";

const DOUBLE_TAP_MS = 300;

/**
 * 메시지 한 줄. 말풍선(children)을 길게 누르거나 PC에서 오른쪽 버튼을 누르면 onHold, 두 번 치면 onDoubleTap을 부른다.
 * 줄을 옆으로 밀었다 놓으면 onReply를 부른다. 내 메시지는 왼쪽, 상대 메시지는 오른쪽으로 민다. side는 말풍선 안쪽 옆에 붙는 표시다.
 * 말풍선 안에서 누르면 열리는 카드와 사진에는 data-opens-on-tap을 붙인다. 두 번 치는지 기다렸다가 연다
 */
export const MessageRow = ({
  isMine,
  side,
  onHold,
  onReply,
  onDoubleTap,
  children,
}: {
  isMine: boolean;
  side: ReactNode;
  onHold?: () => void;
  onReply?: () => void;
  onDoubleTap?: () => void;
  children: ReactNode;
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const touchRef = useRef<{ x: number; y: number; timer?: ReturnType<typeof setTimeout>; canSwipe: boolean; isSwiping: boolean; originX: number; pull: number }>(undefined);
  // 길게 누르거나 민 손을 뗄 때 오는 클릭은 삼켜서 카드나 사진이 같이 열리지 않게 한다.
  const swallowsClickRef = useRef(false);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const isInContent = (target: EventTarget) => contentRef.current?.contains(target as Node) ?? false;
  const hold = () => {
    if (swallowsClickRef.current) return;
    clearTimeout(touchRef.current?.timer);
    touchRef.current = undefined;
    swallowsClickRef.current = true;
    haptic("medium");
    onHold?.();
  };
  const place = (pull: number, isAnimated: boolean) => {
    const [row, icon] = [rowRef.current, iconRef.current];
    if (!row || !icon) return;
    const ratio = Math.min(1, pull / REPLY_PULL_PX);
    row.style.transition = isAnimated ? "transform 200ms ease-out" : "none";
    row.style.transform = pull > 0 ? `translateX(${isMine ? -pull : pull}px)` : "";
    icon.style.transition = isAnimated ? "opacity 200ms ease-out" : "none";
    icon.style.opacity = String(ratio);
    icon.style.transform = `scale(${0.6 + ratio * 0.4})`;
  };

  const handlePointerDown = (event: PointerEvent) => {
    swallowsClickRef.current = false;
    // 파형은 끌어서 들을 자리를 고르는 곳이라 길게 누르거나 밀어도 받지 않는다.
    if (event.pointerType === "mouse" || !event.isPrimary || (event.target as Element).closest("[role=slider]")) return;
    clearTimeout(touchRef.current?.timer);
    touchRef.current = {
      x: event.clientX,
      y: event.clientY,
      timer: onHold && isInContent(event.target) ? setTimeout(hold, HOLD_MS) : undefined,
      // 왼쪽 끝에서 오른쪽으로 미는 것은 뒤로 가기다.
      canSwipe: Boolean(onReply) && (isMine || event.clientX > SWIPE_BACK_EDGE),
      isSwiping: false,
      originX: 0,
      pull: 0,
    };
  };
  const handlePointerMove = (event: PointerEvent) => {
    const touch = touchRef.current;
    if (!touch) return;
    const [dx, dy] = [event.clientX - touch.x, event.clientY - touch.y];
    if (!touch.isSwiping) {
      if (Math.hypot(dx, dy) <= HOLD_SLOP_PX) return;
      clearTimeout(touch.timer);
      if (!touch.canSwipe || Math.abs(dx) <= Math.abs(dy) || (isMine ? dx > 0 : dx < 0)) {
        touchRef.current = undefined;
        return;
      }
      touch.isSwiping = true;
      // 알아채기까지 움직인 만큼은 빼서 메시지가 튀지 않고 손가락 밑에서 출발한다.
      touch.originX = event.clientX;
      swallowsClickRef.current = true;
    }
    const pull = replyPullOf(event.clientX - touch.originX, isMine);
    if (pull >= REPLY_PULL_PX && touch.pull < REPLY_PULL_PX) haptic("light");
    touch.pull = pull;
    place(pull, false);
  };
  const finish = (isCancelled: boolean) => {
    const touch = touchRef.current;
    touchRef.current = undefined;
    clearTimeout(touch?.timer);
    if (!touch?.isSwiping) return;
    place(0, true);
    if (!isCancelled && touch.pull >= REPLY_PULL_PX) onReply?.();
  };

  const handleClick = (event: MouseEvent) => {
    if (swallowsClickRef.current) {
      swallowsClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // 키보드로 누른 것과 아래에서 다시 누른 것은 detail이 0이다.
    if (!onDoubleTap || event.detail === 0 || !isInContent(event.target)) return;
    const control = (event.target as Element).closest<HTMLElement>("a, button, [role=slider]");
    const opener = control?.closest<HTMLElement>("[data-opens-on-tap]");
    if (control && !opener) return;
    if (opener) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (tapTimerRef.current !== undefined) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = undefined;
      onDoubleTap();
      return;
    }
    tapTimerRef.current = setTimeout(() => {
      tapTimerRef.current = undefined;
      opener?.click();
    }, DOUBLE_TAP_MS);
  };

  return (
    <div className="relative w-full">
      <span
        ref={iconRef}
        aria-hidden
        className={cx("pointer-events-none absolute inset-y-0 my-auto flex size-8 items-center justify-center rounded-full bg-ink/8 text-ink opacity-0", isMine ? "right-0" : "left-0")}
      >
        <ReplyIcon />
      </span>
      <div
        ref={rowRef}
        // 세로로 밀면 목록이 스크롤되고 가로로 미는 것만 받는다. 두 번 칠 때 화면이 확대되는 것도 막는다.
        className={cx("flex w-full touch-pan-y items-end gap-1", isMine && "flex-row-reverse")}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => finish(false)}
        onPointerCancel={() => finish(true)}
        onMouseDown={event => {
          // 마우스로 두 번 누르면 브라우저가 단어를 골라 버린다.
          if (onDoubleTap && event.detail > 1) event.preventDefault();
        }}
        onContextMenu={event => {
          if (!onHold || !isInContent(event.target)) return;
          event.preventDefault();
          hold();
        }}
        onClickCapture={handleClick}
      >
        <div ref={contentRef} className="contents [-webkit-touch-callout:none] [@media(hover:none)]:select-none [@media(hover:none)]:**:select-none">
          {children}
        </div>
        {side}
      </div>
    </div>
  );
};
