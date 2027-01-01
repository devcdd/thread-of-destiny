import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { isTextField } from "@/shared/lib/keyboard";
import { cx, useScrollLock } from "./ui";

const SLIDE_MS = 280;
// 손잡이를 이만큼 끌어내리고 놓으면 닫는다.
const CLOSE_DRAG_PX = 70;

/**
 * 화면 아래에서 올라와 입력칸과 탭바까지 덮는 시트. 바깥이나 Esc를 누르거나 손잡이를 끌어내리면 닫힌다.
 * children이 받는 close로 닫으면 다 내려간 뒤에 onClose를 부른다.
 * 시트 안에서 한 단계 들어가 있는 동안 onBack을 넘기면 Esc와 Android의 뒤로 가기가 닫는 대신 그것을 부른다
 */
export const BottomSheet = ({
  label,
  onClose,
  onBack,
  children,
}: {
  label: string;
  onClose: () => void;
  onBack?: () => void;
  children: (close: () => void) => ReactNode;
}) => {
  const overlay = useScrollLock("sheet");
  const panelRef = useRef<HTMLDivElement>(null);
  // 입력칸으로 초점을 돌려보내면 키보드가 다시 올라와서, 입력칸에서 열었으면 기억하지 않는다.
  const [opener] = useState(() => (isTextField(document.activeElement) ? null : (document.activeElement as HTMLElement | null)));
  const [isUp, setIsUp] = useState(false);
  // 끄는 동안 상태를 바꾸면 손가락이 움직일 때마다 시트 안을 다 다시 그려서, 시트를 바로 옮긴다. from은 시트가 제자리에 있을 때의 손가락 자리다.
  const dragRef = useRef<{ id: number; from: number; by: number }>(undefined);
  // 길게 눌러 연 시트는 손을 뗄 때 오는 클릭이 바깥에 떨어진다. 바깥에서 누르기 시작했을 때만 닫는다.
  const isPressedOutsideRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // 내려가 있는 모습을 한 번 그려야 올라오는 움직임이 보인다.
    void panelRef.current?.offsetHeight;
    // 초점을 가져와야 떠 있던 키보드가 내려간다.
    panelRef.current?.focus({ preventScroll: true });
    setIsUp(true);
    return () => {
      clearTimeout(timerRef.current);
      // 시트에서 연 창이 초점을 가져갔으면 그대로 둔다.
      if (document.activeElement === document.body && opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);
  const close = () => {
    if (timerRef.current !== undefined) return;
    setIsUp(false);
    timerRef.current = setTimeout(onClose, SLIDE_MS);
  };
  useEscapeKey(onBack ?? close, true, overlay);
  const startDrag = (event: PointerEvent<HTMLElement>) => {
    const panel = panelRef.current;
    if (!panel) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // 놓은 시트가 돌아가는 중에 다시 잡으면 그 자리에서 이어 끈다.
    const by = parseFloat(getComputedStyle(panel).translate.split(" ")[1] ?? "0");
    dragRef.current = { id: event.pointerId, from: event.clientY - by, by };
    // 올라오는 중에 잡아도 끊기지 않게 transform의 움직임은 남긴다. translate까지 남기면 시트가 손가락을 뒤늦게 쫓아온다.
    panel.style.transitionProperty = "transform";
    panel.style.translate = `0 ${by}px`;
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag?.id !== event.pointerId) return;
    drag.by = Math.max(0, event.clientY - drag.from);
    panelRef.current!.style.translate = `0 ${drag.by}px`;
  };
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag?.id !== event.pointerId) return;
    dragRef.current = undefined;
    const { style } = panelRef.current!;
    style.transitionProperty = "";
    style.translate = "";
    if (drag.by > CLOSE_DRAG_PX) close();
  };
  return (
    <div className="fixed inset-0 z-[45] flex items-end justify-center overflow-hidden overscroll-contain">
      <div
        aria-hidden
        onPointerDown={() => {
          isPressedOutsideRef.current = true;
        }}
        onClick={() => {
          if (isPressedOutsideRef.current) close();
        }}
        className={cx("absolute inset-0 bg-black/40 transition-opacity dark:bg-black/60", !isUp && "opacity-0")}
        style={{ transitionDuration: `${SLIDE_MS}ms` }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal
        aria-label={label}
        tabIndex={-1}
        className="relative flex max-h-[80dvh] game:lying:max-h-[92dvh] w-full max-w-3xl flex-col rounded-t-3xl bg-card shadow-lg outline-none game:shadow-[0_0_0_1.5px_var(--game-line)] select-none transition-transform ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform motion-reduce:transition-none"
        style={{ transform: isUp ? "translateY(0)" : "translateY(100%)", transitionDuration: `${SLIDE_MS}ms` }}
      >
        <div
          aria-hidden
          className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span className="h-1 w-9 rounded-full bg-ink/15" />
        </div>
        <div inert={!isUp} className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          {children(close)}
        </div>
      </div>
    </div>
  );
};
