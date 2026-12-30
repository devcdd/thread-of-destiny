import { useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { useBuyPassesMutation } from "@/features/gifts/mutations";
import { useGifts } from "@/features/gifts/queries";
import { PokeIcon, TicketIcon } from "@/features/pet/components/PetIcons";
import { useBuySuperPokeResetMutation } from "@/features/poke/mutations";
import { useSuperPoke } from "@/features/poke/queries";
import { errorText } from "@/shared/lib/errorText";
import { LoadState, type ILoadQuery } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, YarnIcon } from "@/shared/ui/ui";
import { GiftStage } from "./GiftStage";
import { PointsShortage } from "./PointsShortage";

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

// 한 번에 살 수 있는 이용권 수. 서버 passBuyMax와 맞춘다.
const PASS_BUY_MAX = 10;

export const PASS_SHOP_ID = "pass-shop";

/** 선물 상점 아래의 이용권 칸. pass는 지난 날짜 쓰기 이용권을 팔 수 있을 때만 있다 */
export const PassShop = ({ points, pass }: { points: number; pass?: { price: number; left: number } }) => (
  // 상점 위쪽 버튼으로 내려올 때 화면에 붙은 머리에 제목이 가리지 않게 띄운다.
  <section id={PASS_SHOP_ID} className="mt-6 scroll-mt-20">
    <h2 className="px-1 font-bold">이용권</h2>
    <div className="mt-2.5 flex flex-col gap-2.5">
      {pass && <PastDayPassRow left={pass.left} price={pass.price} isShort={points < pass.price} />}
      <SuperPokeResetRow points={points} />
    </div>
  </section>
);

// 실타래가 모자라면(isShort) 선물 상점의 선물 칸처럼 그림만 흐리게 두고 누를 수 있게 한다. 창에서 몇 개가 모자라고 어떻게 모으는지 보여 준다.
const PassRow = ({
  icon: Icon,
  plate,
  title,
  caption,
  price,
  isShort,
  disabled = false,
  onBuy,
}: {
  icon: ComponentType<{ className?: string }>;
  plate: string;
  title: string;
  caption: ReactNode;
  price: number;
  isShort: boolean;
  disabled?: boolean;
  onBuy: () => void;
}) => (
  <div className="game-tile flex items-center gap-3 rounded-3xl py-4 pr-4 pl-3.5">
    <span className="game-plate flex size-14 shrink-0 items-center justify-center" style={{ "--plate": plate } as CSSProperties}>
      <Icon className={cx("size-10", isShort && "opacity-60")} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-bold break-keep">{title}</span>
      <span className="block text-[0.85rem] break-keep text-muted">{caption}</span>
    </span>
    <Button size="sm" disabled={disabled} onClick={onBuy} aria-label={`${title} 실타래 ${formatNumber(price)}개로 사기`}>
      <YarnIcon className={cx("size-4", isShort && "opacity-45")} />
      <span className={cx(isShort && "text-muted")}>{formatNumber(price)}</span>
    </Button>
  </div>
);

const PastDayPassRow = ({ left, price, isShort }: { left: number; price: number; isShort: boolean }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <PassRow
        icon={TicketIcon}
        plate="#8fb4e3"
        title="지난 날짜 쓰기 이용권"
        caption={`그제보다 지난 날에도 끄적끄적을 남길 수 있어요. 지금 ${left}장 있어요.`}
        price={price}
        isShort={isShort}
        onBuy={() => setIsOpen(true)}
      />
      {isOpen && <PastDayPassBuyModal passesLeft={left} onClose={() => setIsOpen(false)} />}
    </>
  );
};

/** 실타래가 모자라면 모자란 수와 모으는 법을, 넉넉하면 사고 난 뒤 남는 수를 보여 준다. 선물 상점의 보내기 창과 같은 말을 쓴다 */
const PointsAfterBuying = ({ points, cost, after, onLeave }: { points: number; cost: number; after: string; onLeave: () => void }) => {
  const left = points - cost;
  return (
    <>
      <div className="mt-3 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <YarnIcon />
        <span className="tabular-nums">실타래 {formatNumber(cost)}개를 써요</span>
      </div>
      {left < 0 ? (
        <>
          <PointsShortage lacks={-left} onLeave={onLeave} />
          <p className="text-center text-[0.85rem] break-keep text-muted tabular-nums">지금 실타래 {formatNumber(points)}개가 있어요</p>
        </>
      ) : (
        <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">{after}</p>
      )}
    </>
  );
};

/** 실타래를 받는 동안이나 못 받았을 때의 사기 창 */
const LoadingBuyModal = ({ label, query, onClose }: { label: string; query: ILoadQuery | readonly ILoadQuery[]; onClose: () => void }) => (
  <Modal label={label} title={label} onClose={onClose}>
    <LoadState query={query} className="py-6" />
  </Modal>
);

/**
 * 지난 날짜 쓰기 이용권을 사는 창. 선물 상점과 끄적끄적의 빈 날 칸이 같이 쓴다.
 * 실타래 수와 값은 선물 정보에서 읽고, 사고 나면 내 정보를 다시 받아 이용권 수가 따라 바뀐다
 */
export const PastDayPassBuyModal = ({ passesLeft, onClose }: { passesLeft: number; onClose: () => void }) => {
  const giftsQuery = useGifts();
  const gifts = giftsQuery.data;
  if (!gifts?.passPrice) return <LoadingBuyModal label="지난 날짜 쓰기 이용권 사기" query={giftsQuery} onClose={onClose} />;
  return <PastDayPassBuyForm price={gifts.passPrice} points={gifts.points} passesLeft={passesLeft} onClose={onClose} />;
};

const PastDayPassBuyForm = ({ price, points, passesLeft, onClose }: { price: number; points: number; passesLeft: number; onClose: () => void }) => {
  const toast = useToast();
  const buyPasses = useBuyPassesMutation();
  const affordable = Math.max(1, Math.min(PASS_BUY_MAX, Math.floor(points / price)));
  const [count, setCount] = useState(1);
  const cost = price * count;

  const buy = () =>
    buyPasses.mutate(count, {
      onSuccess: result => {
        toast(`이용권 ${count}장을 샀어요. 이제 ${result.passes.left}장 있어요`);
        onClose();
      },
    });

  return (
    <Modal label="이용권 사기" title="지난 날짜 쓰기 이용권 사기" onClose={onClose}>
      <GiftStage className="mb-3">
        <TicketIcon className="size-32" />
      </GiftStage>
      <div className="flex items-center justify-center gap-4">
        <Button aria-label="한 장 덜" disabled={count <= 1} onClick={() => setCount(value => value - 1)}>
          −
        </Button>
        <span className="w-16 text-center text-[1.4rem] font-bold tabular-nums">{count}장</span>
        <Button aria-label="한 장 더" disabled={count >= affordable} onClick={() => setCount(value => value + 1)}>
          +
        </Button>
      </div>
      <PointsAfterBuying points={points} cost={cost} after={`사고 나면 이용권 ${passesLeft + count}장, 실타래 ${formatNumber(points - cost)}개가 남아요`} onLeave={onClose} />
      {buyPasses.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{errorText(buyPasses.error)}</p>}
      <div className="mt-5 flex justify-end gap-1">
        <Button variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button variant="primary" disabled={points < cost || buyPasses.isPending} onClick={buy}>
          {buyPasses.isPending ? "사는 중" : "사기"}
        </Button>
      </div>
    </Modal>
  );
};

/**
 * 슈퍼 찌르기 초기화권을 사는 창. 선물 상점과 슈퍼 찌르기 팝업이 같이 쓴다.
 * 누르는 즉시 실타래를 쓰지 않게, 사고 난 뒤 남는 실타래를 보여 주고 한 번 더 누르게 한다
 */
export const SuperPokeResetBuyModal = ({
  onClose,
  onLeave = onClose,
}: {
  onClose: () => void;
  /** 다른 창 위에 열었을 때, 실타래 창에서 다른 화면으로 떠나면서 그 창까지 닫는다 */
  onLeave?: () => void;
}) => {
  const toast = useToast();
  const giftsQuery = useGifts();
  const points = giftsQuery.data?.points;
  const superPokeQuery = useSuperPoke();
  const price = superPokeQuery.data?.resetPrice;
  const buyReset = useBuySuperPokeResetMutation();
  if (points === undefined || price === undefined) {
    return <LoadingBuyModal label="슈퍼 찌르기 초기화권 사기" query={[giftsQuery, superPokeQuery]} onClose={onClose} />;
  }

  const buy = () =>
    buyReset.mutate(undefined, {
      onSuccess: () => {
        toast("초기화권을 써서 오늘 슈퍼 찌르기를 한 번 더 할 수 있어요", "success");
        onClose();
      },
    });

  return (
    <Modal label="초기화권 사기" title="슈퍼 찌르기 초기화권 사기" onClose={onClose}>
      <GiftStage className="mb-3">
        <PokeIcon className="size-32" />
      </GiftStage>
      <p className="text-center text-[0.9rem] break-keep">사면 오늘 슈퍼 찌르기를 한 번 더 할 수 있어요.</p>
      <PointsAfterBuying points={points} cost={price} after={`사고 나면 실타래 ${formatNumber(points - price)}개가 남아요`} onLeave={onLeave} />
      {buyReset.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{errorText(buyReset.error)}</p>}
      <div className="mt-5 flex justify-end gap-1">
        <Button variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button variant="primary" disabled={points < price || buyReset.isPending} onClick={buy}>
          {buyReset.isPending ? "사는 중" : "사기"}
        </Button>
      </div>
    </Modal>
  );
};

/** 사는 순간 오늘 슈퍼 찌르기가 한 번 더 생긴다. 모아 둘 수 없어서 오늘 것을 다 쓴 뒤에만 살 수 있다 */
const SuperPokeResetRow = ({ points }: { points: number }) => {
  const superPoke = useSuperPoke().data;
  const [isOpen, setIsOpen] = useState(false);
  if (!superPoke) return null;
  const { left, resetPrice } = superPoke;
  const isUsedUp = left === 0;

  return (
    <>
      {/* 다 쓰기 전에 막는 이유는 설명에 적혀 있다. */}
      <PassRow
        icon={PokeIcon}
        plate="#f3a6b8"
        title="슈퍼 찌르기 초기화권"
        caption={isUsedUp ? "오늘 슈퍼 찌르기를 다 썼어요. 사면 바로 한 번 더 할 수 있어요." : "오늘 슈퍼 찌르기를 다 쓴 뒤에 사면 한 번 더 할 수 있어요."}
        price={resetPrice}
        isShort={points < resetPrice}
        disabled={!isUsedUp}
        onBuy={() => setIsOpen(true)}
      />
      {isOpen && <SuperPokeResetBuyModal onClose={() => setIsOpen(false)} />}
    </>
  );
};
