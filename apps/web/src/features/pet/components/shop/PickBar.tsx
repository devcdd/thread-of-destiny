import { useEffect, useRef } from "react";
import { FloatingBar, PRICED_BUTTON } from "@/features/pet/components/FloatingBar";
import { GiftIcon } from "@/features/pet/components/PetIcons";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { inUseTextOf, type IPickSummary, type IShopItem } from "@/features/pet/shop";
import { itemLabelOf } from "@/features/pet/wardrobe";
import { Button, cx } from "@/shared/ui/ui";
import { ItemThumb } from "./ItemThumb";
import { formatNumber, YarnCount } from "./YarnCount";

/** 맨 아랫줄의 상품을 두 번 누르면 두 번째가 막 떠오른 막대의 사기에 닿는다. 그사이에 누른 것은 받지 않는다 */
const SETTLE_MS = 450;

/** 담은 것이 있는 동안 방 아래에 뜨는 막대. 값과 남는 실타래를 적어 두어서 onUse는 더 묻지 않고 사서 입힌다. onShort는 모자랄 때 실타래를 받는 곳을 보여 주고, onGift는 내 캐릭터에게 줄 선물로 산다. onOpenList는 담은 것을 하나씩 뺄 수 있는 목록을 연다 */
export const PickBar = ({
  summary: { items, toBuy, cost, lacks, useLabel, canGift, giftCost },
  spec,
  home,
  points,
  isBusy,
  onUse,
  onShort,
  onGift,
  onOpenList,
}: {
  summary: IPickSummary;
  spec: ICharacterSpec;
  home: IHome;
  points: number;
  isBusy: boolean;
  onUse: () => void;
  onShort: () => void;
  onGift: () => void;
  onOpenList: () => void;
}) => {
  const pickedAtRef = useRef(0);
  useEffect(() => {
    pickedAtRef.current = performance.now();
  }, [items.length]);
  const use = () => {
    if (performance.now() - pickedAtRef.current >= SETTLE_MS) onUse();
  };
  const isBuying = !!useLabel && toBuy.length > 0;
  const note = isBuying && (lacks > 0 ? <span className="text-thread">실타래 {formatNumber(lacks)}개가 모자라요</span> : `사고 나면 실타래 ${formatNumber(points - cost)}개가 남아요`);
  return (
    <FloatingBar note={note}>
      <PickStack items={items} spec={spec} home={home} isDisabled={isBusy} onOpen={onOpenList} />
      {useLabel && canGift && (
        <Button aria-label="내 캐릭터에게 줄 선물로 사기" disabled={isBusy} onClick={onGift} className="size-11! px-0!">
          <GiftIcon className="size-7" />
        </Button>
      )}
      {useLabel ? (
        <Button variant="primary" disabled={isBusy} onClick={lacks > 0 ? onShort : use} className={PRICED_BUTTON}>
          {lacks > 0 ? (
            "실타래 모으는 곳 보기"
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
        <Button variant="primary" disabled={isBusy} onClick={onGift} className={PRICED_BUTTON}>
          <span>{items.length}개 선물하기</span>
          <YarnCount value={giftCost} />
        </Button>
      ) : (
        <p className="min-w-0 flex-1 text-center text-[0.9rem] break-keep text-muted">{inUseTextOf(items)}</p>
      )}
    </FloatingBar>
  );
};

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
          className={cx("flex size-10 items-center justify-center overflow-hidden rounded-full border-(length:--game-line-width) border-(--game-line)", i > 0 && "-ml-5")}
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
