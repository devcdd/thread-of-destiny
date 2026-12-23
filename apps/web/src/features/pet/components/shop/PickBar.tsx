import { FloatingBar } from "@/features/pet/components/FloatingBar";
import { GiftIcon } from "@/features/pet/components/PetIcons";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { inUseTextOf, type IPickSummary, type IShopItem } from "@/features/pet/shop";
import { itemLabelOf } from "@/features/pet/wardrobe";
import { Button, cx } from "@/shared/ui/ui";
import { ItemThumb } from "./ItemThumb";
import { formatNumber, YarnCount } from "./YarnCount";

// 좁은 화면이나 큰 글자에서는 값이 다음 줄로 내려간다.
const WIDE_BUTTON = "h-full! min-w-0 flex-1 flex-wrap gap-y-0! px-3! leading-tight font-bold break-keep whitespace-normal!";

/** 담은 것이 있는 동안 방 아래에 뜨는 막대. onUse는 사거나 바로 입히고, onGift는 내 캐릭터에게 줄 선물로 산다. onOpenList는 담은 것을 하나씩 뺄 수 있는 목록을 연다 */
export const PickBar = ({
  summary: { items, toBuy, cost, lacks, useLabel, canGift, giftCost },
  spec,
  home,
  isBusy,
  onUse,
  onGift,
  onOpenList,
}: {
  summary: IPickSummary;
  spec: ICharacterSpec;
  home: IHome;
  isBusy: boolean;
  onUse: () => void;
  onGift: () => void;
  onOpenList: () => void;
}) => (
  <FloatingBar>
    <PickStack items={items} spec={spec} home={home} isDisabled={isBusy} onOpen={onOpenList} />
    {useLabel && canGift && (
      <Button aria-label="선물하기" disabled={isBusy} onClick={onGift} className="size-11! px-0!">
        <GiftIcon className="size-7" />
      </Button>
    )}
    {useLabel ? (
      <Button variant="primary" disabled={isBusy} onClick={onUse} className={WIDE_BUTTON}>
        {lacks > 0 ? (
          `실타래 ${formatNumber(lacks)}개 모자라요`
        ) : toBuy.length > 0 ? (
          <>
            <span>
              {toBuy.length}개 사서 {useLabel}
            </span>
            <YarnCount value={cost} />
          </>
        ) : (
          useLabel
        )}
      </Button>
    ) : canGift ? (
      <Button variant="primary" disabled={isBusy} onClick={onGift} className={WIDE_BUTTON}>
        <span>{items.length}개 선물하기</span>
        <YarnCount value={giftCost} />
      </Button>
    ) : (
      <p className="min-w-0 flex-1 text-center text-[0.9rem] break-keep text-muted">{inUseTextOf(items)}</p>
    )}
  </FloatingBar>
);

const STACK_SIZE = 3;

/** 담은 것의 그림. 막 담은 것이 맨 앞에 오게 겹쳐 놓고, 누르면 목록을 연다 */
const PickStack = ({ items, spec, home, isDisabled, onOpen }: { items: IShopItem[]; spec: ICharacterSpec; home: IHome; isDisabled: boolean; onOpen: () => void }) => {
  const shown = items.slice(-STACK_SIZE).reverse();
  const hiddenCount = items.length - shown.length;
  return (
    <button
      type="button"
      aria-label={`담은 것 ${items.length}개 보기, ${items.map(({ id }) => itemLabelOf(id)).join(", ")}`}
      disabled={isDisabled}
      onClick={onOpen}
      className="relative flex h-11 shrink-0 items-center px-0.5 active:opacity-60"
    >
      {shown.map(({ id }, i) => (
        <span
          key={id}
          style={{ zIndex: STACK_SIZE - i }}
          className={cx("flex size-10 items-center justify-center overflow-hidden rounded-full border-2 border-card", i > 0 && "-ml-5")}
        >
          <ItemThumb id={id} spec={spec} home={home} className="w-12" />
        </span>
      ))}
      {hiddenCount > 0 && (
        <span className="absolute -right-0.5 bottom-0 z-10 rounded-full bg-ink px-1 text-[0.65rem] leading-4 font-bold text-paper tabular-nums">+{hiddenCount}</span>
      )}
    </button>
  );
};
