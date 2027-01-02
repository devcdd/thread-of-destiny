import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { haptic, type THaptic } from "@/shared/lib/haptics";
import { useRoute } from "@/app/router";
import { HAS_NATIVE_TAB_BAR } from "@/shared/lib/shell";
import { ChevronIcon, cx, useIsOverlayOpen } from "./ui";

// 긴 안내도 끝까지 읽을 수 있게 글자 수만큼 오래 띄운다.
const showMsOf = (message: string) => Math.min(6000, 1600 + message.length * 70);

/** icon은 문구 오른쪽에 붙는다. onPress를 주면 토스트를 누를 수 있고, 누르면 토스트를 닫고 부른다 */
type TShowToast = (message: string, feel?: THaptic, icon?: ReactNode, onPress?: () => void) => void;

const ToastContext = createContext<{ show: TShowToast; queue: TShowToast }>({ show: () => undefined, queue: () => undefined });

// 토스트가 사라지는 애니메이션(200ms)이 끝난 뒤에 다음 것을 띄운다.
const NEXT_TOAST_MS = 250;

/** 글을 남기거나 댓글을 달았을 때처럼 잘 됐다는 것과 상대가 보낸 새 소식을 알리는 짧은 안내. 실패는 그 자리에 빨간 글로 보여 준다 */
export const useToast = () => use(ToastContext).show;

/** 누르면 그 소식으로 가는 토스트의 icon */
export const ToastChevron = () => (
  <span className="-mr-1.5 flex opacity-70 [&_svg]:size-4">
    <ChevronIcon direction="right" />
  </span>
);

/** 떠 있는 토스트를 덮지 않고 그것이 사라진 뒤에 띄운다. 앱을 열 때 저절로 받은 출석 보상이 상대의 소식을 지우지 않게 한다 */
export const useQueuedToast = () => use(ToastContext).queue;

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toast, setToast] = useState<{ message: string; feel: THaptic; icon?: ReactNode; onPress?: () => void; key: number }>();
  const [isVisible, setIsVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isBusyRef = useRef(false);
  const queueRef = useRef<Parameters<TShowToast>[]>([]);
  // 차례를 기다렸다가 지금 떠 있는 것. 미처 읽기 전에 다른 토스트가 덮으면 그다음에 다시 띄운다.
  const shownRef = useRef<{ args: Parameters<TShowToast>; readAt: number }>(undefined);

  const show = useCallback<TShowToast>((message, feel = "success", icon, onPress) => {
    if (shownRef.current && Date.now() < shownRef.current.readAt) queueRef.current.unshift(shownRef.current.args);
    shownRef.current = undefined;
    haptic(feel);
    clearTimeout(timerRef.current);
    isBusyRef.current = true;
    setToast({ message, feel, icon, onPress, key: Date.now() });
    setIsVisible(true);
    timerRef.current = setTimeout(() => hideRef.current(), showMsOf(message));
  }, []);
  const showQueued = (args: Parameters<TShowToast>) => {
    show(...args);
    shownRef.current = { args, readAt: Date.now() + showMsOf(args[0]) / 2 };
  };
  const hideRef = useRef(() => {
    clearTimeout(timerRef.current);
    shownRef.current = undefined;
    setIsVisible(false);
    timerRef.current = setTimeout(() => {
      isBusyRef.current = false;
      const next = queueRef.current.shift();
      if (next) showQueued(next);
    }, NEXT_TOAST_MS);
  });
  const queue = useCallback<TShowToast>((...toastArgs) => {
    if (isBusyRef.current) queueRef.current.push(toastArgs);
    else showQueued(toastArgs);
  }, []);
  const context = useMemo(() => ({ show, queue }), [show, queue]);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  const screen = useRoute().name;
  // 채팅은 아래에 입력 막대가 있어서 그 위로 올린다.
  const isChat = screen === "chat";
  // 먹도감 게시글은 아래 막대에 별점 줄이 하나 더 있다.
  const isFoodPost = screen === "food";
  const isCovered = useIsOverlayOpen();
  // 연인 키우기와 만나기는 버튼이 화면 아래 끝까지 있어서 위쪽 나가기 버튼 줄 바로 아래에 띄운다. 창이 열려 있으면 그 자리에 창 제목이 있어서 아래에 띄운다.
  const isGame = screen === "pet" || screen === "pet-meet";
  const isAtTop = isGame && !isCovered;
  const isProblem = toast?.feel === "error" || toast?.feel === "warning";
  const press = () => {
    hideRef.current();
    toast?.onPress?.();
  };
  const bubble = cx(
    "flex items-center gap-1.5 rounded-3xl px-4 py-2 text-center text-[0.9rem] break-keep",
    isGame ? cx("game-page game-tile game-lift font-bold", isProblem && "text-thread!") : cx("text-paper shadow-lg shadow-black/20", isProblem ? "bg-thread" : "bg-ink"),
  );
  const content = toast && (
    <>
      {toast.message}
      {/* inline으로 두면 아이콘이 글자 기준선에 붙어 위로 뜬다 */}
      {toast.icon && <span className="flex shrink-0">{toast.icon}</span>}
    </>
  );

  return (
    <ToastContext value={context}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={cx(
          // 사진 뷰어(z-60) 위에서도 보이게 가장 위에 둔다. 누르는 것은 막지 않는다.
          "pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4 transition-all duration-200 select-none",
          // 웹과 Android 앱은 하단 앱바 위에 띄운다. 키보드가 올라오면 --kb만큼 더 올린다.
          // iOS 앱은 safe-area-inset-bottom이 탭바 높이까지 담고 있어서, 그대로 두면 탭바 윗변에 붙어 겹쳐 보인다.
          isAtTop
            ? "top-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)]"
            : isChat
              ? "bottom-[calc(max(env(safe-area-inset-bottom),var(--kb,0px))+5rem)]"
              : isFoodPost
                ? "bottom-[calc(max(env(safe-area-inset-bottom),var(--kb,0px))+7rem)]"
                : HAS_NATIVE_TAB_BAR
                  ? "bottom-[calc(max(1.5rem,env(safe-area-inset-bottom)+1rem)+var(--kb,0px))]"
                  : "bottom-[calc(5rem+env(safe-area-inset-bottom)+var(--kb,0px))]",
          isVisible ? "translate-y-0 opacity-100" : cx("opacity-0", isAtTop ? "-translate-y-2" : "translate-y-2"),
        )}
      >
        {toast &&
          (toast.onPress ? (
            // 사라지는 중에는 보이지 않는 토스트가 아래 화면을 누르는 것을 가로채지 않게 한다.
            <button
              key={toast.key}
              type="button"
              onClick={press}
              className={cx(bubble, "min-h-11", isVisible && "pointer-events-auto", "active:opacity-80")}
            >
              {content}
            </button>
          ) : (
            <p key={toast.key} className={bubble}>
              {content}
            </p>
          ))}
      </div>
    </ToastContext>
  );
};
