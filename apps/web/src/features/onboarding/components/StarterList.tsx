import { useState } from "react";
import { navigate } from "@/app/router";
import { closeStarterList, isStarterListClosed, starterItemsOf } from "@/features/onboarding/starterList";
import { usePet } from "@/features/pet/queries";
import type { IMe } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { ChevronIcon, CloseIcon, cx, TAP_AREA } from "@/shared/ui/ui";

/** 이어진 첫 주에 끄적끄적 위쪽에 두는 할 일 목록. 한 일은 빠지고, 다 하거나 닫으면 사라진다 */
export const StarterList = ({ me }: { me: IMe }) => {
  const pet = usePet();
  const [isClosed, setIsClosed] = useState(() => isStarterListClosed(me));
  const items = starterItemsOf(me, Boolean(pet.data?.gender));
  // 캐릭터를 골랐는지 알기 전에 그리면 이미 한 일이 보였다가 사라진다.
  if (isClosed || pet.isPending || items.length === 0) return null;
  return (
    <section aria-label="먼저 해 두면 좋은 일" className="mb-3 rounded-3xl border border-line bg-card px-4 pt-3 pb-1.5 select-none">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[0.9rem] font-bold">이것부터 해 볼까요?</h2>
        <button
          type="button"
          aria-label="할 일 목록 닫기"
          onClick={() => {
            haptic("selection");
            closeStarterList(me);
            setIsClosed(true);
          }}
          className={cx("-mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60", TAP_AREA)}
        >
          <CloseIcon />
        </button>
      </div>
      <ul className="mt-1">
        {items.map(({ label, hint, path }) => (
          <li key={path} className="border-t border-line first:border-t-0">
            <button
              type="button"
              onClick={() => {
                haptic("selection");
                navigate(path);
              }}
              className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left active:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9rem] leading-snug break-keep">{label}</span>
                <span className="block text-[0.8rem] leading-snug break-keep text-muted">{hint}</span>
              </span>
              <span className="text-muted">
                <ChevronIcon direction="right" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
