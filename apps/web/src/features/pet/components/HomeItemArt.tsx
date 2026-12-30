import { memo, useEffect, useRef } from "react";
import { applyHomeItem, isSameHome, WALLS, type IHome, type THomeSlot } from "@/features/pet/home";
import { cropOf } from "./Scenery";

// 가구 이름으로 자를 자리를 정한다. 벽시계 자리는 벽만, 러그 자리는 바닥이 가장 넓게 보인다. 창문은 맞는 가구가 없어서 따로 둔다.
const SURFACE_FOCUS: Record<Exclude<THomeSlot, "home">, string | undefined> = { wall: "clock", pattern: "clock", floor: "rug", curtain: undefined };
const WINDOW_VIEW = [7, 46, 148, 135.7] as const;
/** 방 너비만큼 길게 매달린 전구와 가랜드는 천장 쪽 가운데를 보여 준다 */
const WIDE_VIEW = [96, 0, 168, 154] as const;

/** 벽지, 바닥, 커튼, 가구 가운데 하나의 그림. 지금 방에서 그것만 바꾸거나 놓아 본 자리를 크게 보여 준다. 가로세로 비율이 12:11인 칸을 채운다 */
export const HomeItemArt = memo(
  ({ home, slot, part }: { home: IHome; slot: THomeSlot; part: string }) => {
    const ref = useRef<HTMLCanvasElement>(null);
    const focus = slot === "home" ? part : SURFACE_FOCUS[slot];
    const shown: IHome = slot === "home" ? { ...home, furniture: [part] } : { ...applyHomeItem(home, slot, part), furniture: [] };
    const look = JSON.stringify(shown);
    useEffect(() => {
      let stop: (() => void) | undefined;
      let isGone = false;
      const view = (focus && cropOf(focus)) || (slot === "curtain" ? WINDOW_VIEW : WIDE_VIEW);
      void import("@/features/pet/homeArt").then(({ mountHomeArt }) => {
        if (!isGone && ref.current) stop = mountHomeArt(ref.current, JSON.parse(look) as IHome, view);
      });
      return () => {
        isGone = true;
        stop?.();
      };
    }, [look, focus, slot]);
    return <canvas ref={ref} aria-hidden className="pointer-events-none size-full object-cover" style={{ background: WALLS[shown.wall].color }} />;
  },
  // 연인 키우기 화면은 1초마다 다시 그려진다. 방 그림은 무거워서 모습이 바뀐 칸만 그린다. 놓여 있는 가구는 그림에 안 나온다.
  (prev, next) => prev.slot === next.slot && prev.part === next.part && isSameHome({ ...prev.home, furniture: [] }, { ...next.home, furniture: [] }),
);
