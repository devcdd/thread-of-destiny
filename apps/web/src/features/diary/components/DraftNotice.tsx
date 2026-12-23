import type { ReactNode } from "react";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";

/** 쓰던 글에 딸린 안내 한 줄. action을 주면 뒤에 밑줄 글자 버튼을 붙인다 */
export const DraftNotice = ({ children, action, onAction, className }: { children: ReactNode; action?: string; onAction?: () => void; className?: string }) => (
  <p className={cx("flex flex-wrap items-center gap-x-2 rounded-xl bg-thread/10 px-3 py-2 text-[0.8rem] break-keep", className)}>
    <span>{children}</span>
    {action && (
      <button
        type="button"
        onClick={onAction}
        // 음수 여백으로 줄 높이는 두고 누르는 자리만 넓힌다.
        className={cx("-my-2 min-w-11 px-1 py-2 font-bold underline underline-offset-2 active:opacity-60", TAP_AREA_Y)}
      >
        {action}
      </button>
    )}
  </p>
);
