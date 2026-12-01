import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { haptic, type THaptic } from "../haptics";
import { IS_NATIVE_SHELL } from "../shell";
import { cx } from "./ui";

const SHOW_MS = 2200;

/** icon은 문구 오른쪽에 붙는다 */
type TShowToast = (message: string, feel?: THaptic, icon?: ReactNode) => void;

const ToastContext = createContext<TShowToast>(() => undefined);

/** 글을 남기거나 댓글을 달았을 때처럼 잘 됐다는 것만 알리는 짧은 안내. 실패는 그 자리에 빨간 글로 보여 준다 */
export const useToast = () => use(ToastContext);

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toast, setToast] = useState<{ message: string; icon?: ReactNode; key: number }>();
  const [isVisible, setIsVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<TShowToast>((message, feel = "success", icon) => {
    haptic(feel);
    clearTimeout(timerRef.current);
    setToast({ message, icon, key: Date.now() });
    setIsVisible(true);
    timerRef.current = setTimeout(() => setIsVisible(false), SHOW_MS);
  }, []);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={cx(
          "pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 transition-all duration-200 select-none",
          // 웹은 하단 앱바 위에 띄운다.
          IS_NATIVE_SHELL ? "bottom-[max(1.5rem,env(safe-area-inset-bottom))]" : "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
          isVisible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
        )}
      >
        {toast && (
          <p key={toast.key} className="flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[0.9rem] text-paper shadow-lg shadow-ink/20">
            {toast.message}
            {/* inline으로 두면 아이콘이 글자 기준선에 붙어 위로 뜬다 */}
            {toast.icon && <span className="flex shrink-0">{toast.icon}</span>}
          </p>
        )}
      </div>
    </ToastContext>
  );
};
