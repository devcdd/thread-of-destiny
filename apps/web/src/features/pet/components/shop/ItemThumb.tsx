import { memo } from "react";
import { Character } from "@/features/pet/components/Character";
import { HomeItemArt } from "@/features/pet/components/HomeItemArt";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { isHomeSlot, itemLabelOf, splitItem, thumbLookOf } from "@/features/pet/wardrobe";
import { cx } from "@/shared/ui/ui";

// 온몸을 그리면 모자나 안경이 작아서 안 보인다. 걸치는 자리만 방 그림과 같은 가로세로 비율(12:11)로 잘라 크게 보여 준다.
const WEAR_CROPS: Record<string, string> = {
  hat: "8 -43 184 168.7",
  glasses: "38 42 124 113.7",
  top: "36 106 128 117.3",
  bottom: "44 124 112 102.7",
  held: "58 40 142 130.2",
};

/** 상품 하나의 그림. 옷은 spec에 입힌 모습, 방 물건은 home에 바꾸거나 놓아 본 모습이다. 크기는 className의 폭으로 정한다 */
export const ItemThumb = memo(({ id, spec, home, className }: { id: string; spec: ICharacterSpec; home: IHome; className?: string }) => {
  const { slot, part } = splitItem(id);
  return (
    // 캐릭터 선이 짙은 색이라 어두운 화면에서도 묻히지 않게 바탕을 늘 밝게 둔다.
    <span aria-hidden className={cx("pointer-events-none block aspect-[12/11] shrink-0 overflow-hidden rounded-xl bg-[#fdf3e6]", className)}>
      {isHomeSlot(slot) ? (
        <HomeItemArt home={home} slot={slot} part={part} />
      ) : (
        <Character spec={thumbLookOf(spec, id)} label={itemLabelOf(id)} plain crop={WEAR_CROPS[slot]} className="size-full [&>svg]:size-full" />
      )}
    </span>
  );
});
