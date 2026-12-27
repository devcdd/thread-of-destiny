import { PointsShortage } from "@/features/gifts/components/PointsShortage";
import { PriceRow } from "@/features/pet/components/shop/PriceRow";
import { formatNumber } from "@/features/pet/components/shop/YarnCount";
import { Button, Modal } from "@/shared/ui/ui";

/** 실타래가 모자라 네컷을 완성하지 못할 때 띄운다. 만들던 것은 그대로 두고 닫는다 */
export const BoothPriceModal = ({ price, points, onClose }: { price: number; points: number; onClose: () => void }) => (
  <Modal label="실타래가 모자라요" title="실타래가 모자라요" onClose={onClose}>
    <p className="text-[0.95rem] leading-relaxed break-keep text-muted">네컷을 한 장 완성할 때마다 실타래 {formatNumber(price)}개가 들어요.</p>
    <dl className="mt-3 space-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.9rem] tabular-nums">
      <PriceRow label="네컷 한 장" value={price} isBold />
      <PriceRow label="지금 실타래" value={points} />
      <PriceRow label="완성하고 남는 실타래" value={points - price} />
    </dl>
    <Button variant="primary" size="lg" className="mt-4 w-full" onClick={onClose}>
      확인
    </Button>
    <PointsShortage lacks={price - points} onLeave={onClose} />
  </Modal>
);
