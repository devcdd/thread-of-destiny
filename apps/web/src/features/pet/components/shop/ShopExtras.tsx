import { useState, type ReactNode } from "react";
import { PointsShortage } from "@/features/gifts/components/PointsShortage";
import { SwapIcon, TagIcon } from "@/features/pet/components/PetIcons";
import { Button, Modal } from "@/shared/ui/ui";
import { PriceRow } from "./PriceRow";
import { formatNumber, YarnCount } from "./YarnCount";

export interface IShopExtras {
  /** 이름 변경권. price가 0이면 처음 한 번이라 무료다. 누르면 onOpen이 이름 짓는 창을 연다 */
  rename?: { price: number; onOpen: () => void };
  /** 성별 교환권. 성별을 고른 캐릭터에만 준다. onSwap은 바꿨거나 이미 바뀌어 있어서 창을 닫아도 되면 true */
  genderSwap?: { gender: "male" | "female"; price: number; onSwap: () => Promise<boolean> };
}

/** 상점의 기타 분류. 담지 않고 누르는 대로 바로 사서 쓰는 것이 있다 */
export const ShopExtras = ({ rename, genderSwap, points, isBusy, onOpenLevel }: IShopExtras & { points: number; isBusy: boolean; onOpenLevel: () => void }) => {
  const [isSwapConfirming, setIsSwapConfirming] = useState(false);
  const nextGender = genderSwap?.gender === "male" ? "여자" : "남자";
  return (
    <>
      <ul className="mt-3 space-y-2">
        {rename && (
          <Ticket icon={<TagIcon className="size-9 shrink-0" />} title="이름 변경권" description="캐릭터에게 새 이름을 지어 줘요" onClick={rename.onOpen}>
            {rename.price === 0 ? <span className="text-thread">처음 한 번 무료</span> : <YarnCount value={rename.price} />}
          </Ticket>
        )}
        {genderSwap && (
          <Ticket
            icon={<SwapIcon className="size-9 shrink-0" />}
            title="성별 교환권"
            description={`${nextGender}로 바꾸고 기본 옷으로 갈아입어요`}
            onClick={() => setIsSwapConfirming(true)}
          >
            <YarnCount value={genderSwap.price} />
          </Ticket>
        )}
      </ul>
      {isSwapConfirming && genderSwap && (
        <Modal label="성별 교환권" title={`${nextGender}로 바꿀까요?`} onClose={() => !isBusy && setIsSwapConfirming(false)}>
          <p className="text-[0.9rem] break-keep text-muted">지금 입은 옷은 벗고 {nextGender} 기본 모습으로 바뀌어요. 사 둔 옷은 외형에 그대로 남아요.</p>
          <dl className="mt-3 space-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.9rem]">
            <PriceRow label="성별 교환권" value={genderSwap.price} isBold />
            <PriceRow label="지금 실타래" value={points} />
            <PriceRow label="사고 남는 실타래" value={points - genderSwap.price} />
          </dl>
          <Button
            variant="primary"
            disabled={isBusy || points < genderSwap.price}
            onClick={() => void genderSwap.onSwap().then(done => done && setIsSwapConfirming(false))}
            className="mt-4 h-12 w-full"
          >
            {points < genderSwap.price ? `실타래가 ${formatNumber(genderSwap.price - points)}개 모자라요` : isBusy ? "바꾸는 중" : `${nextGender}로 바꾸기`}
          </Button>
          {points < genderSwap.price && <PointsShortage onLeave={() => setIsSwapConfirming(false)} onOpenLevel={onOpenLevel} />}
        </Modal>
      )}
    </>
  );
};

const Ticket = ({ icon, title, description, onClick, children }: { icon: ReactNode; title: string; description: string; onClick: () => void; children: ReactNode }) => (
  <li>
    <button
      type="button"
      onClick={onClick}
      className="game-tile flex w-full items-center gap-3 game-corner px-3 py-2.5 text-left transition-[translate] active:translate-y-0.5"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9rem] font-bold">{title}</span>
        <span className="block text-[0.78rem] break-keep text-muted">{description}</span>
      </span>
      <span className="shrink-0 text-[0.85rem] font-bold">{children}</span>
    </button>
  </li>
);
