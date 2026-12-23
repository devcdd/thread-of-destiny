import type { ReactNode } from "react";
import { Button, CloseIcon, cx, TAP_AREA } from "@/shared/ui/ui";

/** 지도 아래에 띄우는 안내 카드. isRaised면 그 자리에 있는 찾아가기 알약과 버튼 위로 올린다 */
export const MapHint = ({
  label,
  action,
  isBusy = false,
  isRaised,
  onAction,
  onClose,
  children,
}: {
  label: string;
  action: string;
  isBusy?: boolean;
  isRaised: boolean;
  onAction: () => void;
  onClose: () => void;
  children: ReactNode;
}) => (
  <section
    data-map-block
    data-map-bottom
    aria-label={label}
    className={cx(
      "absolute right-3 left-3 z-10 flex items-center gap-2 rounded-2xl bg-card py-2 pr-1.5 pl-3.5 text-ink shadow-[0_2px_8px_rgb(0_0_0/0.25)]",
      isRaised ? "bottom-[4.5rem]" : "bottom-3",
    )}
  >
    <p className="min-w-0 flex-1 text-[0.85rem] leading-snug break-keep">{children}</p>
    <Button size="sm" variant="primary" disabled={isBusy} onClick={onAction} className="shrink-0">
      {action}
    </Button>
    <button type="button" aria-label="안내 닫기" onClick={onClose} className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60", TAP_AREA)}>
      <CloseIcon />
    </button>
  </section>
);
