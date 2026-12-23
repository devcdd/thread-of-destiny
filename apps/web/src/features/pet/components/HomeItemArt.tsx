import { memo } from "react";
import { applyHomeItem, isSameHome, type IHome, type THomeSlot } from "@/features/pet/home";
import { cx } from "@/shared/ui/ui";
import { Scenery } from "./Scenery";

// Scenery는 가구 이름으로 자를 자리를 정한다. 벽시계 자리는 벽만, 러그 자리는 바닥이 가장 넓게 보인다. 창문은 맞는 자리가 없어서 방 전체를 키워 자른다.
const SURFACE_FOCUS: Record<Exclude<THomeSlot, "home">, string | undefined> = { wall: "clock", pattern: "clock", floor: "rug", curtain: undefined };

/** 벽지, 바닥, 커튼, 가구 가운데 하나의 그림. 지금 방에서 그것만 바꾸거나 놓아 본 자리를 크게 보여 준다. 가로세로 비율이 12:11인 칸을 채운다 */
export const HomeItemArt = memo(
  ({ home, slot, part }: { home: IHome; slot: THomeSlot; part: string }) => {
    const focus = slot === "home" ? part : SURFACE_FOCUS[slot];
    // 벽지 무늬는 도형이 칸마다 수백 개라서, 수십 칸을 한꺼번에 그리는 가구에서는 뺀다.
    const shown: IHome = slot === "home" ? { ...home, pattern: "none", furniture: [part] } : { ...applyHomeItem(home, slot, part), furniture: [] };
    return <Scenery home={shown} focus={focus} className={cx("pointer-events-none", focus ? "size-full" : "h-auto w-[286%] max-w-none -translate-x-[5%] -translate-y-[15.8%]")} />;
  },
  // 연인 키우기 화면은 1초마다 다시 그려진다. 방 그림은 무거워서 모습이 바뀐 칸만 그린다. 놓여 있는 가구는 그림에 안 나온다.
  (prev, next) => prev.slot === next.slot && prev.part === next.part && isSameHome({ ...prev.home, furniture: [] }, { ...next.home, furniture: [] }),
);
