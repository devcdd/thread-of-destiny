import { PointsShortage } from "@/features/gifts/components/PointsShortage";
import { FURNITURE_LABELS, furnitureReplacedBy, type IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { giftNoteOf, inUseTextOf, type IPickSummary } from "@/features/pet/shop";
import { itemLabelOf, splitItem } from "@/features/pet/wardrobe";
import { josa } from "@/shared/lib/josa";
import { Button, cx, Modal, TAP_AREA_Y } from "@/shared/ui/ui";
import { ItemThumb } from "./ItemThumb";
import { PriceRow } from "./PriceRow";
import { formatNumber, YarnCount } from "./YarnCount";

/** 담은 것을 하나씩 빼고, 사거나 선물하기 전에 값을 한 번 더 보여 주는 창. 가진 것은 살 때 값이 들지 않고, 선물할 때는 모두 새로 산다 */
export const CheckoutModal = ({
  isGift,
  summary: { items, toBuy, cost, useLabel, giftCost },
  spec,
  home,
  bottomCover,
  partnerName,
  points,
  isBusy,
  onToggle,
  onConfirm,
  onOpenLevel,
  onClose,
}: {
  isGift: boolean;
  summary: IPickSummary;
  /** 상품 그림에서 입어 볼 캐릭터와 방. 선물이면 내 캐릭터다 */
  spec: ICharacterSpec;
  home: IHome;
  /** 하의를 덮어 가리는 상의의 이름 */
  bottomCover?: string;
  partnerName: string;
  points: number;
  isBusy: boolean;
  onToggle: (id: string) => void;
  onConfirm: () => void;
  onOpenLevel: () => void;
  onClose: () => void;
}) => {
  const paid = isGift ? items : toBuy;
  const total = isGift ? giftCost : cost;
  const left = points - total;
  // 가진 것만 담았으면 낼 값이 없어서 목록만 보여 준다.
  const isFree = paid.length === 0;
  return (
    <Modal
      label={isGift ? "선물할 목록" : isFree ? "담은 목록" : "구매할 목록"}
      title={isGift ? `${paid.length}개를 선물할까요?` : isFree ? `담은 것 ${items.length}개` : `${paid.length}개를 살까요?`}
      onClose={() => !isBusy && onClose()}
    >
      {isGift && <p className="-mt-1 mb-1 text-[0.85rem] break-keep text-muted">{giftNoteOf(items, partnerName)}</p>}
      <ul className="divide-y divide-line">
        {items.map(item => (
          <li key={item.id} className="flex items-center gap-2.5 py-2">
            <ItemThumb id={item.id} spec={spec} home={home} className="w-14" />
            <span className="min-w-0 flex-1">
              <span className="block leading-tight font-bold break-keep">{itemLabelOf(item.id)}</span>
              {!isGift && <UseNote home={home} bottomCover={bottomCover} id={item.id} />}
            </span>
            {paid.includes(item) ? <YarnCount value={item.price} /> : <span className="text-[0.85rem] text-muted">갖고 있음</span>}
            <button
              type="button"
              aria-label={`${itemLabelOf(item.id)} 빼기`}
              disabled={isBusy}
              onClick={() => onToggle(item.id)}
              className={cx("-mr-2 flex h-8 shrink-0 items-center rounded-full px-2 text-[0.8rem] text-muted hover:bg-paper active:opacity-60", TAP_AREA_Y)}
            >
              빼기
            </button>
          </li>
        ))}
      </ul>
      {!isFree && (
        <dl className="mt-3 space-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.9rem]">
          <PriceRow label="합계" value={total} isBold />
          <PriceRow label="지금 실타래" value={points} />
          <PriceRow label="사고 남는 실타래" value={left} />
        </dl>
      )}
      <Button variant="primary" size="lg" disabled={isBusy || left < 0 || (isFree && !useLabel)} onClick={onConfirm} className="mt-4 w-full">
        {isFree
          ? isBusy
            ? "꾸미는 중"
            : (useLabel ?? inUseTextOf(items))
          : left < 0
            ? `실타래가 ${formatNumber(-left)}개 모자라요`
            : isBusy
              ? isGift
                ? "선물하는 중"
                : "사는 중"
              : `${josa(`${paid.length}개`, "을", "를")} ${isGift ? "선물하기" : `사서 ${useLabel}`}`}
      </Button>
      {left < 0 && <PointsShortage onLeave={onClose} onOpenLevel={onOpenLevel} />}
    </Modal>
  );
};

/** 사기 전에 알아야 할 것. 가구는 같은 자리에 놓여 있던 것이 빠지고, 하의는 원피스나 우비에 덮이면 안 보인다 */
const UseNote = ({ home, bottomCover, id }: { home: IHome; bottomCover?: string; id: string }) => {
  const { slot, part } = splitItem(id);
  const replaced = slot === "home" ? furnitureReplacedBy(home, part) : undefined;
  const note = replaced ? `${FURNITURE_LABELS[replaced]} 대신 놓여요` : slot === "bottom" && bottomCover ? `${bottomCover}에 덮여서 안 보여요` : undefined;
  return note ? <span className="block truncate text-[0.8rem] text-muted">{note}</span> : null;
};
