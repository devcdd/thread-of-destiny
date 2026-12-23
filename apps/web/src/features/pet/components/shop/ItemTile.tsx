import { memo } from "react";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { IShopItem } from "@/features/pet/shop";
import { isHomeSlot, itemLabelOf, splitItem } from "@/features/pet/wardrobe";
import { CheckIcon, cx } from "@/shared/ui/ui";
import { ItemThumb } from "./ItemThumb";
import { YarnCount } from "./YarnCount";

/** 상점의 상품 한 칸. 가진 것도 눌러서 담을 수 있다. 담으면 위쪽 방에서 입어 보거나 놓아 본다 */
export const ItemTile = memo(({
  item: { id, price },
  spec,
  home,
  isOwned,
  isInUse,
  isNew,
  isPicked,
  onToggle,
}: {
  item: IShopItem;
  spec: ICharacterSpec;
  home: IHome;
  isOwned: boolean;
  /** 지금 입고 있거나 방에 놓여 있다 */
  isInUse: boolean;
  isNew: boolean;
  isPicked: boolean;
  onToggle: (id: string) => void;
}) => (
  <li>
    <button
      type="button"
      aria-pressed={isPicked}
      onClick={() => onToggle(id)}
      className={cx(
        "relative flex h-full w-full flex-col items-center rounded-2xl border bg-card p-1 pb-1.5 text-center active:scale-95",
        isPicked ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
      )}
    >
      <ItemThumb id={id} spec={spec} home={home} className="w-full" />
      <span className="mt-1.5 text-[0.85rem] leading-tight font-bold break-keep">{itemLabelOf(id)}</span>
      <span className="mt-auto flex h-6 items-center text-[0.8rem]">
        {!isOwned ? (
          <YarnCount value={price} iconClassName="size-3.5" />
        ) : (
          <span className="text-muted">{!isInUse ? "갖고 있음" : isHomeSlot(splitItem(id).slot) ? "놓여 있음" : "입고 있음"}</span>
        )}
      </span>
      {isNew && <span className="absolute top-2 left-2 rounded-full bg-thread px-1.5 text-[0.65rem] leading-5 font-bold text-paper">새로 나옴</span>}
      {isPicked && (
        // 그림 바탕이 늘 밝아서 어두운 화면에서도 색을 뒤집지 않는다.
        <span className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-[#2d2b28] text-white">
          <CheckIcon className="size-3.5" />
        </span>
      )}
    </button>
  </li>
));
