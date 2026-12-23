import { memo, type CSSProperties } from "react";
import { Character } from "@/features/pet/components/Character";
import { Scenery } from "@/features/pet/components/Scenery";
import { applyHomeItem, type IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { applyItem, isHomeSlot, itemLabelOf, splitItem } from "@/features/pet/wardrobe";
import { cx } from "@/shared/ui/ui";

// 온몸을 그리면 모자나 안경이 작아서 안 보인다. 걸치는 자리만 방 그림과 같은 가로세로 비율(12:11)로 잘라 크게 보여 준다.
const WEAR_CROPS: Record<string, string> = {
  hat: "8 -43 184 168.7",
  glasses: "38 42 124 113.7",
  top: "36 106 128 117.3",
  bottom: "44 124 112 102.7",
  held: "58 40 142 130.2",
};

// Scenery는 가구 자리만 크게 보여 줄 수 있다. 벽지와 바닥, 커튼은 방 전체를 크게 그린 뒤 바뀌는 자리가 보이게 민다.
const WALL_ZOOM: CSSProperties = { width: "164%", marginLeft: "-38%", marginTop: "-6%" };
const HOME_ZOOMS: Record<string, CSSProperties> = {
  wall: WALL_ZOOM,
  pattern: WALL_ZOOM,
  floor: { width: "200%", marginLeft: "-50%", marginTop: "-88%" },
  curtain: { width: "240%", marginLeft: "-7%", marginTop: "-29%" },
};

/** 상품 하나의 그림. 옷은 spec에 입힌 모습, 가구는 놓이는 자리, 벽지와 바닥은 home에 바꿔 본 모습이다. 크기는 className의 폭으로 정한다 */
export const ItemThumb = memo(({ id, spec, home, className }: { id: string; spec: ICharacterSpec; home: IHome; className?: string }) => {
  const { slot, part } = splitItem(id);
  return (
    // 캐릭터 선이 짙은 색이라 어두운 화면에서도 묻히지 않게 바탕을 늘 밝게 둔다.
    <span aria-hidden className={cx("pointer-events-none block aspect-[12/11] shrink-0 overflow-hidden rounded-xl bg-[#fdf3e6] [&_svg]:block [&_svg]:h-auto [&_svg]:w-full", className)}>
      {isHomeSlot(slot) ? (
        <span className="block" style={HOME_ZOOMS[slot]}>
          {slot === "home" ? (
            // 벽지 무늬는 도형이 칸마다 수백 개라서, 수십 칸을 한꺼번에 그리는 가구에서는 뺀다.
            <Scenery home={{ ...home, pattern: "none", furniture: [part] }} focus={part} />
          ) : (
            <Scenery home={{ ...applyHomeItem(home, slot, part), furniture: [] }} />
          )}
        </span>
      ) : (
        <Character spec={applyItem(spec, id)} label={itemLabelOf(id)} plain crop={WEAR_CROPS[slot]} />
      )}
    </span>
  );
});
