import { useEffect, type CSSProperties } from "react";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { itemLabelOf } from "@/features/pet/wardrobe";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { cx } from "@/shared/ui/ui";
import { Confetti, SplashWord } from "../Splash";
import { ItemThumb } from "./ItemThumb";

const SHOW_MS = 2900;
/** 한 줄에 보여 주는 수. 나머지는 개수로 적는다 */
const SHOWN_MAX = 3;

export interface IAcquired {
  ids: string[];
  isGift: boolean;
  /** 무엇을 몇 개 사서 어떻게 했는지 */
  caption: string;
  key: number;
}

/** 상점에서 산 것이 튀어나오는 장면. 새로 입은 모습이 보이게 방을 비우고 아래 판 위에 띄우고, 누르는 것은 막지 않는다 */
export const AcquiredSplash = ({ ids, isGift, caption, spec, home, onClose }: Omit<IAcquired, "key"> & { spec: ICharacterSpec; home: IHome; onClose: () => void }) => {
  const closeRef = useLatestRef(onClose);
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), SHOW_MS);
    return () => clearTimeout(timer);
  }, [closeRef]);
  const shown = ids.slice(0, SHOWN_MAX);
  const rest = ids.length - shown.length;
  return (
    <div role="status" className="splash-level pointer-events-none fixed inset-x-0 top-[44dvh] bottom-0 z-[44] flex flex-col items-center justify-center pb-[8dvh] [--veil-y:48%]" style={{ "--show": `${SHOW_MS}ms` } as CSSProperties}>
      <div className="relative isolate flex flex-col items-center">
        <span aria-hidden className="gift-rays [--rays:25rem]" />
        <Confetti delay={160} />
        <SplashWord text={isGift ? "선물 완료!" : "획득!"} className="text-[2.6rem]" />
        <ul className="mt-4 flex items-start justify-center gap-2.5">
          {shown.map((id, i) => (
            <li key={id} className="splash-medal flex w-24 flex-col items-center" style={{ animationDelay: `${360 + i * 120}ms` }}>
              <span className="game-tile rounded-3xl p-1.5">
                <ItemThumb id={id} spec={spec} home={home} className={cx("rounded-[1.1rem]", shown.length === 1 ? "w-28" : "w-20")} />
              </span>
              <span className="game-label mt-1.5 text-center text-[0.95rem] leading-tight font-bold break-keep">{itemLabelOf(id)}</span>
            </li>
          ))}
        </ul>
        <p className="splash-medal mt-3 text-[0.95rem] font-bold text-[#fff3dc] [text-shadow:0_1.5px_3px_rgb(50_16_30/0.8)]" style={{ animationDelay: "620ms" }}>
          {rest > 0 && `외 ${rest}개, `}
          {caption}
        </p>
      </div>
    </div>
  );
};
