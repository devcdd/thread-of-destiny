import { PointsShortage } from "@/features/gifts/components/PointsShortage";
import { josa } from "@/shared/lib/josa";
import { Button, Modal } from "@/shared/ui/ui";
import { colorInfoOf, itemLabelOf } from "@/features/pet/wardrobe";
import { PriceRow } from "./shop/PriceRow";
import { formatNumber, YarnCount } from "./shop/YarnCount";

/** 입혀 본 색을 실타래로 열고 저장하기 전에 값을 한 번 더 보여 주는 창. ids는 색 상품 id다 */
export const UnlockColorsModal = ({
  ids,
  priceOf,
  points,
  isBusy,
  onUnlock,
  onOpenLevel,
  onClose,
}: {
  ids: string[];
  priceOf: (id: string) => number;
  points: number;
  isBusy: boolean;
  onUnlock: () => void;
  onOpenLevel: () => void;
  onClose: () => void;
}) => {
  const total = ids.reduce((sum, id) => sum + priceOf(id), 0);
  const left = points - total;
  return (
    <Modal label="색 열기" title={ids.length === 1 ? `${josa(itemLabelOf(ids[0]!), "을", "를")} 열까요?` : `색 ${ids.length}개를 열까요?`} onClose={() => !isBusy && onClose()}>
      <ul className="divide-y divide-line">
        {ids.map(id => {
          const { hex, scope } = colorInfoOf(id);
          return (
            <li key={id} className="flex items-center gap-3 py-2">
              <span className="size-10 shrink-0 rounded-full border border-ink/20" style={{ background: hex }} />
              <span className="min-w-0 flex-1 break-keep">
                <span className="block leading-tight font-bold">{itemLabelOf(id)}</span>
                <span className="block text-[0.85rem] text-muted">한 번 열면 {scope} 쓸 수 있어요</span>
              </span>
              <YarnCount value={priceOf(id)} />
            </li>
          );
        })}
      </ul>
      <dl className="mt-3 space-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.9rem]">
        {ids.length > 1 && <PriceRow label="합계" value={total} isBold />}
        <PriceRow label="지금 실타래" value={points} />
        <PriceRow label="열고 남는 실타래" value={left} />
      </dl>
      <Button variant="primary" size="lg" disabled={isBusy || left < 0} onClick={onUnlock} className="mt-4 w-full">
        {left < 0 ? `실타래가 ${formatNumber(-left)}개 모자라요` : isBusy ? "저장하는 중" : "색 열고 저장하기"}
      </Button>
      {left < 0 && <PointsShortage onLeave={onClose} onOpenLevel={onOpenLevel} />}
    </Modal>
  );
};
