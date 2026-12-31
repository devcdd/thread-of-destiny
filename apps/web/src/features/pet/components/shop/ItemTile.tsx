import { memo } from "react";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { inUseWordOf, type IShopItem } from "@/features/pet/shop";
import { itemLabelOf } from "@/features/pet/wardrobe";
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
        "game-tile relative flex h-full w-full flex-col items-center overflow-hidden rounded-2xl border border-line pb-1 text-center active:scale-95",
        isPicked ? "game-picked" : "hover:border-ink/30",
      )}
    >
      <ItemThumb id={id} spec={spec} home={home} className="w-full rounded-none!" />
      <span className="mt-1 px-0.5 text-[0.78rem] leading-tight font-bold break-keep">{itemLabelOf(id)}</span>
      <span className="mt-auto flex h-5.5 items-center text-[0.75rem]">
        {!isOwned ? (
          <YarnCount value={price} iconClassName="size-3.5" />
        ) : (
          <span className="text-muted">{isInUse ? inUseWordOf(id) : "갖고"} 있음</span>
        )}
      </span>
      {isNew && <span className="absolute top-1 left-1 rounded-full bg-thread px-1.5 text-[0.65rem] leading-4 font-bold text-paper">새로 나옴</span>}
      {isPicked && (
        <span className="game-badge absolute top-1 right-1 flex size-5 items-center justify-center rounded-full">
          <CheckIcon className="size-3.5" />
        </span>
      )}
    </button>
  </li>
));
