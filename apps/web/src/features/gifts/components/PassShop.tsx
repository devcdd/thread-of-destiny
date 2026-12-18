import { useState, type ReactNode } from "react";
import { useBuyPassesMutation } from "@/features/gifts/mutations";
import { useBuySuperPokeResetMutation } from "@/features/poke/mutations";
import { useSuperPoke } from "@/features/poke/queries";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal, YarnIcon } from "@/shared/ui/ui";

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
      {pass && <PastDayPassRow points={points} price={pass.price} left={pass.left} />}
      <SuperPokeResetRow points={points} />
    </div>
  </section>
);

const PassRow = ({ title, caption, price, disabled, onBuy }: { title: string; caption: ReactNode; price: number; disabled: boolean; onBuy: () => void }) => (
  <div className="flex items-center gap-3 rounded-3xl border border-line bg-card px-5 py-4">
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{title}</span>
      <span className="block text-[0.85rem] break-keep text-muted">{caption}</span>
    </span>
    <Button size="sm" disabled={disabled} onClick={onBuy}>
      <YarnIcon className="size-4" />
      {formatNumber(price)}
    </Button>
  </div>
);

const PastDayPassRow = ({ points, price, left }: { points: number; price: number; left: number }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <PassRow
        title="지난 날짜 쓰기 이용권"
        caption={`그제보다 지난 날에도 끄적끄적을 남길 수 있어요. 지금 ${left}장 있어요.`}
        price={price}
        disabled={points < price}
        onBuy={() => setIsOpen(true)}
      />
      {isOpen && <BuyPassModal passPrice={price} points={points} passesLeft={left} onClose={() => setIsOpen(false)} />}
    </>
  );
};

const BuyPassModal = ({ passPrice, points, passesLeft, onClose }: { passPrice: number; points: number; passesLeft: number; onClose: () => void }) => {
  const toast = useToast();
  const buyPasses = useBuyPassesMutation();
  const affordable = Math.max(1, Math.min(PASS_BUY_MAX, Math.floor(points / passPrice)));
  const [count, setCount] = useState(1);
  const cost = passPrice * count;

  const buy = () =>
    buyPasses.mutate(count, {
      onSuccess: result => {
        toast(`이용권 ${count}장을 샀어요. 이제 ${result.passes.left}장 있어요`);
        onClose();
      },
    });

  return (
    <Modal label="이용권 사기" title="지난 날짜 쓰기 이용권 사기" onClose={onClose}>
      <div className="flex items-center justify-center gap-4">
        <Button aria-label="한 장 덜" disabled={count <= 1} onClick={() => setCount(value => value - 1)}>
          −
        </Button>
        <span className="w-16 text-center text-[1.4rem] font-bold tabular-nums">{count}장</span>
        <Button aria-label="한 장 더" disabled={count >= affordable} onClick={() => setCount(value => value + 1)}>
          +
        </Button>
      </div>
      <div className="mt-3 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <YarnIcon />
        <span className="tabular-nums">실타래 {formatNumber(cost)}개를 써요</span>
      </div>
      <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">
        사고 나면 이용권 {passesLeft + count}장, 실타래 {formatNumber(points - cost)}개가 남아요
      </p>
      {buyPasses.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{buyPasses.error.message}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={points < cost || buyPasses.isPending} onClick={buy}>
          {buyPasses.isPending ? "사는 중" : "사기"}
        </Button>
      </div>
    </Modal>
  );
};

/** 사는 순간 오늘 슈퍼 찌르기가 한 번 더 생긴다. 모아 둘 수 없어서 오늘 것을 다 쓴 뒤에만 살 수 있다 */
const SuperPokeResetRow = ({ points }: { points: number }) => {
  const toast = useToast();
  const superPoke = useSuperPoke().data;
  const buyReset = useBuySuperPokeResetMutation();
  const [isOpen, setIsOpen] = useState(false);
  if (!superPoke) return null;
  const { left, resetPrice } = superPoke;
  const isUsedUp = left === 0;

  const close = () => {
    buyReset.reset();
    setIsOpen(false);
  };
  const buy = () =>
    buyReset.mutate(undefined, {
      onSuccess: () => {
        toast("초기화권을 써서 오늘 슈퍼 찌르기를 한 번 더 할 수 있어요", "success");
        close();
      },
    });

  return (
    <>
      <PassRow
        title="슈퍼 찌르기 초기화권"
        caption={isUsedUp ? "오늘 슈퍼 찌르기를 다 썼어요. 사면 바로 한 번 더 할 수 있어요." : "오늘 슈퍼 찌르기를 다 쓴 뒤에 사면 한 번 더 할 수 있어요."}
        price={resetPrice}
        disabled={!isUsedUp || points < resetPrice}
        onBuy={() => setIsOpen(true)}
      />
      {isOpen && (
        <Modal label="초기화권 사기" title="슈퍼 찌르기 초기화권 사기" onClose={close}>
          <div className="flex items-center justify-center gap-1.5 text-[0.95rem]">
            <YarnIcon />
            <span className="tabular-nums">실타래 {formatNumber(resetPrice)}개를 써요</span>
          </div>
          <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">
            사면 오늘 슈퍼 찌르기를 한 번 더 할 수 있고, 실타래 {formatNumber(points - resetPrice)}개가 남아요
          </p>
          {buyReset.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{buyReset.error.message}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={close}>취소</Button>
            <Button variant="primary" disabled={points < resetPrice || buyReset.isPending} onClick={buy}>
              {buyReset.isPending ? "사는 중" : "사기"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
};
