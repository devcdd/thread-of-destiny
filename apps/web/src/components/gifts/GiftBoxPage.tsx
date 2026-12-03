import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { exchangeGift, type IGift, type IMe, type TGiftKind } from "../../api";
import { formatDayLabel } from "../../dates";
import { haptic } from "../../haptics";
import { josa } from "../../josa";
import { queryKeys, useGifts, useReceivedGifts } from "../../queries";
import { BackTitle, goBackOr, PageHeader } from "../PageHeader";
import { useToast } from "../Toast";
import { Button, cx, Modal, YarnIcon } from "../ui";
import { GiftArt } from "./GiftArt";

const goBack = goBackOr("/gifts");

interface IColors {
  mine: string;
  partner: string;
}

/**
 * 상대에게 받은 선물을 종류별로 모아 보고, 받은 순서대로 늘어놓는다. 종류를 누르면 그 선물만 본다.
 * 선물 하나를 누르면 실타래로 바꿀 수 있다. 바꾼 선물은 여기서 빠지고, 보낸 사람에게는 알리지 않는다
 */
export const GiftBoxPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const receivedQuery = useReceivedGifts();
  // 상점 순서와 이름을 그대로 쓰려고 상점 목록을 같이 받는다. 선물 화면에서 왔으면 캐시에 있다.
  const catalog = useGifts().data?.catalog;
  const [picked, setPicked] = useState<TGiftKind>();
  const [exchanging, setExchanging] = useState<IGift>();
  const received = receivedQuery.data?.gifts;
  const partnerName = me.partner?.nickname ?? "상대";

  const countOf = (kind: TGiftKind) => received?.filter(gift => gift.kind === kind).length ?? 0;
  const shown = picked ? received?.filter(gift => gift.kind === picked) : received;

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="내 선물함" onBack={goBack} />
      </PageHeader>
      {!received || !catalog ? (
        <p className={cx("py-16 text-center", receivedQuery.error ? "text-thread" : "text-muted")}>{receivedQuery.error?.message ?? "불러오는 중"}</p>
      ) : (
        <>
          <p className="mt-1 px-1 text-[0.9rem] text-muted">
            {partnerName}님에게 받은 선물 <span className="font-bold text-ink tabular-nums">{received.length}</span>개
          </p>
          <ul className="mt-3 grid grid-cols-4 gap-2">
            {catalog.map(item => {
              const count = countOf(item.kind);
              const isPicked = picked === item.kind;
              return (
                <li key={item.kind}>
                  <button
                    type="button"
                    aria-pressed={isPicked}
                    disabled={count === 0}
                    onClick={() => {
                      haptic("selection");
                      setPicked(isPicked ? undefined : item.kind);
                    }}
                    className={cx(
                      "flex w-full flex-col items-center rounded-2xl border bg-card px-1 pt-2 pb-2 enabled:active:opacity-60",
                      isPicked ? "border-ink/50 ring-1 ring-ink/30" : "border-line enabled:hover:border-ink/30",
                    )}
                  >
                    {/* 아직 못 받은 선물은 흐리게 두어 모으는 재미를 준다. */}
                    <GiftArt kind={item.kind} small accent={colors.partner} className={cx("size-14", count === 0 && "opacity-25 grayscale")} />
                    <span className={cx("mt-0.5 text-[0.8rem] font-bold whitespace-nowrap", count === 0 && "text-muted")}>{item.name}</span>
                    <span className="text-[0.8rem] text-muted tabular-nums">{count > 0 ? `${count}개` : "아직"}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <section className="mt-6">
            <h2 className="flex items-baseline gap-2 px-1 font-bold">
              {picked ? `받은 ${catalog.find(item => item.kind === picked)?.name ?? "선물"}` : "받은 순서"}
              {picked && (
                <button type="button" onClick={() => setPicked(undefined)} className="text-[0.85rem] font-normal text-muted hover:text-ink">
                  모두 보기
                </button>
              )}
            </h2>
            {shown && shown.length > 0 ? (
              <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {shown.map(gift => (
                  <ReceivedTile key={gift.id} gift={gift} today={me.today} accent={colors.partner} onOpen={() => setExchanging(gift)} />
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-3xl border border-line bg-card px-5 py-6 text-center text-[0.9rem] break-keep text-muted">
                아직 받은 선물이 없어요. 먼저 선물해 보면 어떨까요?
              </p>
            )}
            {shown && shown.length > 0 && (
              <p className="mt-3 px-1 text-[0.8rem] break-keep text-muted">선물을 누르면 실타래로 바꿀 수 있어요. {partnerName}님에게는 알리지 않아요.</p>
            )}
          </section>
        </>
      )}
      {exchanging && <ExchangeModal gift={exchanging} partnerName={partnerName} accent={colors.partner} onClose={() => setExchanging(undefined)} />}
    </main>
  );
};

const ReceivedTile = ({ gift, today, accent, onOpen }: { gift: IGift; today: string; accent: string; onOpen: () => void }) => (
  <li>
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col items-center rounded-2xl border border-line bg-card px-1 pt-2 pb-2.5 text-center hover:border-ink/30 active:opacity-60"
    >
      {/* 받은 선물이 수백 개여도 가볍게 그리게 목록은 정지 그림을 쓴다. */}
      <GiftArt kind={gift.kind} still accent={accent} className="size-14" />
      <span className="text-[0.85rem] font-bold">{gift.name}</span>
      <span className="text-[0.75rem] text-muted">{formatDayLabel(gift.day, today)}</span>
    </button>
  </li>
);

const ExchangeModal = ({ gift, partnerName, accent, onClose }: { gift: IGift; partnerName: string; accent: string; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const value = gift.exchangeValue ?? 0;

  const exchange = async () => {
    setIsSaving(true);
    setError(undefined);
    try {
      const result = await exchangeGift(gift.id);
      // 선물 화면의 실타래, 선물함 목록을 다시 받는다.
      await queryClient.invalidateQueries({ queryKey: queryKeys.gifts });
      toast(`${josa(gift.name, "을", "를")} 실타래 ${result.exchanged}개로 바꿨어요. 이제 ${result.points.toLocaleString("ko-KR")}개예요`);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      void queryClient.invalidateQueries({ queryKey: queryKeys.gifts });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal label={`${gift.name} 바꾸기`} title={`${gift.name} 실타래로 바꾸기`} onClose={onClose}>
      <GiftArt kind={gift.kind} accent={accent} className="mx-auto size-32" />
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <YarnIcon />
        <span className="tabular-nums">실타래 {value.toLocaleString("ko-KR")}개를 받아요</span>
      </div>
      <p className="mt-1 text-center text-[0.85rem] break-keep text-muted">
        바꾼 선물은 선물함에서 사라지고 되돌릴 수 없어요. {partnerName}님에게는 알리지 않아요.
      </p>
      {error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={value <= 0 || isSaving} onClick={() => void exchange()}>
          {isSaving ? "바꾸는 중" : "실타래로 바꾸기"}
        </Button>
      </div>
    </Modal>
  );
};
