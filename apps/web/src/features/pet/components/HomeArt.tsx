import { useEffect, useRef } from "react";
import type { IHome } from "@/features/pet/home";
import { cx } from "@/shared/ui/ui";

/** 멈춰 있는 방 그림. view는 방 그림에서 잘라 보일 자리(left, top, width, height)이고, 비율이 다른 칸에서는 가운데를 채운다 */
export const HomeArt = ({ home, view, className }: { home: IHome; view: readonly [number, number, number, number]; className?: string }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = JSON.stringify([home, view]);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let isGone = false;
    void import("@/features/pet/homeArt").then(({ mountHomeArt }) => {
      const [shown, at] = JSON.parse(look) as [IHome, number[]];
      if (!isGone && ref.current) stop = mountHomeArt(ref.current, shown, at);
    });
    return () => {
      isGone = true;
      stop?.();
    };
  }, [look]);
  return <canvas ref={ref} aria-hidden className={cx("size-full object-cover", className)} />;
};
