import { PointsShortage } from "@/features/gifts/components/PointsShortage";
import type { IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { josa } from "@/shared/lib/josa";
import { Button, Modal } from "@/shared/ui/ui";
import { colorInfoOf, itemLabelOf } from "@/features/pet/wardrobe";
import { ItemThumb } from "./shop/ItemThumb";
import { PriceRow } from "./shop/PriceRow";
import { formatNumber, YarnCount } from "./shop/YarnCount";

/** 외형에서 입혀 본 안 산 옷과 잠긴 색을 사서 저장하기 전에 값을 한 번 더 보여 주는 창 */
export const LookCheckoutModal = ({
  clothes,
  colors,
  spec,
  home,
  priceOf,
  points,
  isBusy,
  onConfirm,
  onOpenLevel,
  onClose,
}: {
  /** 살 옷의 상품 id */
  clothes: string[];
  /** 열 색의 상품 id */
  colors: string[];
  /** 옷 그림에 쓸 지금 꾸미던 모습과 방 */
  spec: ICharacterSpec;
  home: IHome;
  priceOf: (id: string) => number;
  points: number;
  isBusy: boolean;
  onConfirm: () => void;
  onOpenLevel: () => void;
  onClose: () => void;
}) => {
  const ids = [...clothes, ...colors];
  const isColorOnly = clothes.length === 0;
  const verb = isColorOnly ? "열" : "살";
  const total = ids.reduce((sum, id) => sum + priceOf(id), 0);
  const left = points - total;
  return (
    <Modal
      label={isColorOnly ? "색 열기" : "사서 입히기"}
      title={ids.length === 1 ? `${josa(itemLabelOf(ids[0]!), "을", "를")} ${verb}까요?` : `${isColorOnly ? "색 " : ""}${ids.length}개를 ${verb}까요?`}
      onClose={() => !isBusy && onClose()}
      footer={
        <>
          <Button variant="primary" size="lg" disabled={isBusy || left < 0} onClick={onConfirm} className="w-full">
            {left < 0 ? `실타래가 ${formatNumber(-left)}개 모자라요` : isBusy ? "저장하는 중" : isColorOnly ? "색 열고 저장하기" : "사서 입히기"}
          </Button>
          {left < 0 && <PointsShortage onLeave={onClose} onOpenLevel={onOpenLevel} />}
        </>
      }
    >
      <ul className="divide-y divide-line">
        {clothes.map(id => (
          <li key={id} className="flex items-center gap-3 py-2">
            <ItemThumb id={id} spec={spec} home={home} className="w-14" />
            <span className="min-w-0 flex-1 leading-tight font-bold break-keep">{itemLabelOf(id)}</span>
            <YarnCount value={priceOf(id)} />
          </li>
        ))}
        {colors.map(id => {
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
        <PriceRow label={isColorOnly ? "열고 남는 실타래" : "사고 남는 실타래"} value={left} />
      </dl>
    </Modal>
  );
};
