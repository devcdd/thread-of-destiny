import { useState, type ReactNode } from "react";
import { type IGift, type TGiftKind } from "@/features/gifts/api";
import { kindCountsOf, receivedTotalOf } from "@/features/gifts/giftBox";
import { historyOf, rowIdsOf } from "@/features/gifts/giftHistory";
import { claimableRewardOf } from "@/features/gifts/levelReward";
import { petGiftPathOf } from "@/features/gifts/petGift";
import { type IMe } from "@/shared/api/types";
import { formatDayLabel } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useApplyGiftMutation, useClaimLevelRewardsMutation } from "@/features/gifts/mutations";
import { useGifts, useReceivedGifts } from "@/features/gifts/queries";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { LoadState } from "@/shared/ui/LoadState";
import { navigate } from "@/app/router";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, HeartIcon, Modal, TAP_AREA_Y, YarnIcon } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";
import { GiftHistory, shownHistoryOf } from "./GiftHistory";
import { GiftNote } from "./GiftNote";
import { GiftStage } from "./GiftStage";
import { GiftViewTabs } from "./GiftViewTabs";

const goBack = goBackOr("/gifts");

// 받은 선물이 수백 개여도 아래의 주고받은 기록까지 금방 내려가게 먼저 이만큼만 보인다. 한 줄에 셋이나 넷이라 둘 다로 나누어떨어지는 수로 둔다.
const RECEIVED_PREVIEW = 12;

interface IColors {
  mine: string;
  partner: string;
}

/**
 * 선물 화면의 내 선물함. 상대에게 받은 선물을 종류별로 모아 보고, 받은 순서대로 늘어놓는다. 종류를 누르면 그 선물만 본다.
 * 선물 하나를 누르면 써서 내가 키우는 상대 캐릭터에 애정 경험치를 쌓는다. 쓴 선물은 여기서 빠지고, 보낸 사람에게는 알리지 않는다.
 * 아래에는 두 사람이 주고받은 기록을 둔다
 */
export const GiftBoxPage = ({
  me,
  colors,
  focusGiftId,
}: {
  me: IMe;
  colors: IColors;
  /** 주소의 ?item=. 선물 알림으로 들어오면 받은 그 선물까지 내려가 잠깐 강조한다. 보냈거나 이미 쓴 선물이면 주고받은 기록의 줄로 내려간다 */
  focusGiftId?: string;
}) => {
  const receivedQuery = useReceivedGifts();
  // 상점 순서와 이름을 그대로 쓰려고 상점 목록을 같이 받는다. 선물 화면에서 왔으면 캐시에 있다.
  const giftsQuery = useGifts();
  const giftsData = giftsQuery.data;
  const catalog = giftsData?.catalog;
  const [picked, setPicked] = useState<TGiftKind>();
  const [opened, setOpened] = useState<IGift>();
  const [showsMissing, setShowsMissing] = useState(false);
  const [showsAllReceived, setShowsAllReceived] = useState(false);
  const [showsAllHistory, setShowsAllHistory] = useState(false);
  const received = receivedQuery.data?.gifts;
  const history = historyOf(giftsData?.gifts ?? [], giftsData?.petGifts);
  const receivedPetGifts = giftsData?.petGifts?.filter(gift => !gift.fromMe) ?? [];
  const partnerName = me.partner?.nickname ?? "상대";
  // 고른 종류의 마지막 하나를 쓰면 보여 줄 것이 없으니 고르기도 푼다.
  if (picked && received && !received.some(gift => gift.kind === picked)) setPicked(undefined);
  const matched = picked ? received?.filter(gift => gift.kind === picked) : received;
  const shown = showsAllReceived ? matched : matched?.slice(0, RECEIVED_PREVIEW);
  const has = (gifts: IGift[] | undefined, id: string) => gifts?.some(gift => gift.id === id) ?? false;
  const historyRowOf = (id: string) => history.find(row => rowIdsOf(row).includes(id));
  useFocusItem({
    id: focusGiftId,
    param: "item",
    query: receivedQuery,
    stateOf: id => {
      if (!received || !catalog) return "loading";
      if (has(received, id)) return has(shown, id) ? "shown" : "hidden";
      const row = historyRowOf(id);
      if (!row) return "missing";
      return shownHistoryOf(history, showsAllHistory).includes(row) ? "shown" : "hidden";
    },
    reveal: id => {
      if (!has(received, id)) return setShowsAllHistory(true);
      setPicked(undefined);
      setShowsAllReceived(true);
    },
    // 한 줄에 모인 연인 키우기 선물은 첫 물건의 id가 그 줄에 붙어 있다.
    elementId: id => giftElementId(historyRowOf(id)?.item.id ?? id),
  });
  // 상점의 종류를 다 늘어놓으면 받은 선물 목록이 한참 아래로 밀려서, 아직 못 받은 종류는 접어 두고 펼치면 뒤에 붙인다.
  const kinds = catalog && receivedQuery.data ? kindCountsOf(catalog, receivedQuery.data) : [];
  const collected = kinds.filter(kind => kind.received > 0);
  const missing = kinds.filter(kind => kind.received === 0);
  const tiles = showsMissing ? [...collected, ...missing] : collected;
  const receivedTotal = receivedQuery.data ? receivedTotalOf(receivedQuery.data) : 0;

  return (
    <main data-game-paper className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="선물" onBack={goBack} />
      </PageHeader>
      <GiftViewTabs view="box" />
      {!received || !catalog ? (
        <LoadState query={[receivedQuery, giftsQuery]} />
      ) : (
        <>
          {receivedTotal > 0 && (
            <p className="px-1 text-[0.9rem] break-keep text-muted">
              {partnerName}님에게 받은 선물 <span className="font-bold text-ink tabular-nums">{receivedTotal}</span>개
              {received.length > 0 && received.length < receivedTotal && (
                <>
                  , 남은 선물 <span className="font-bold text-ink tabular-nums">{received.length}</span>개
                </>
              )}
            </p>
          )}
          <ul className="mt-3 grid grid-cols-4 gap-2 empty:hidden">
            {tiles.map(({ item, left, received: receivedCount }) => {
              const isPicked = picked === item.kind;
              return (
                <li key={item.kind}>
                  <button
                    type="button"
                    aria-pressed={isPicked}
                    disabled={left === 0}
                    onClick={() => {
                      haptic("selection");
                      setPicked(isPicked ? undefined : item.kind);
                    }}
                    className={cx(
                      "game-tile flex w-full flex-col items-center rounded-2xl px-1 pt-2 pb-2 transition-[translate] enabled:active:translate-y-0.5",
                      isPicked && "game-picked",
                    )}
                  >
                    {/* 아직 못 받은 선물은 흐리게 두어 모으는 재미를 준다. */}
                    <GiftArt kind={item.kind} still accent={colors.partner} className={cx("size-14", receivedCount === 0 && "opacity-25 grayscale")} />
                    <span className={cx("mt-0.5 text-[0.8rem] font-bold whitespace-nowrap", receivedCount === 0 && "text-muted")}>{item.name}</span>
                    <span className="text-[0.8rem] whitespace-nowrap text-muted tabular-nums">{left > 0 ? `${left}개` : receivedCount > 0 ? "다 썼어요" : "아직"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {missing.length > 0 && (
            <FoldButton isOpen={showsMissing} onToggle={() => setShowsMissing(value => !value)}>
              {showsMissing ? "아직 못 받은 선물 접기" : `아직 못 받은 선물 ${missing.length}종 보기`}
            </FoldButton>
          )}

          <section className="mt-6">
            <h2 className="flex items-center gap-0.5 px-1 font-bold">
              {picked ? `받은 ${catalog.find(item => item.kind === picked)?.name ?? "선물"}` : "받은 순서"}
              {picked && (
                <Button size="sm" variant="ghost" className="-my-1.5 font-normal" onClick={() => setPicked(undefined)}>
                  모두 보기
                </Button>
              )}
            </h2>
            {shown && shown.length > 0 ? (
              <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {shown.map(gift => (
                  <ReceivedTile key={gift.id} gift={gift} today={me.today} accent={colors.partner} onOpen={() => setOpened(gift)} />
                ))}
              </ul>
            ) : (
              <div className="game-tile mt-3 flex flex-col items-center gap-3 rounded-3xl px-5 py-6 text-center">
                <p className="text-[0.9rem] text-balance break-keep text-muted">
                  {receivedTotal > 0
                    ? "받은 선물을 모두 썼어요. 주고받은 기록에는 그대로 남아 있어요."
                    : receivedPetGifts.length > 0
                      ? "받은 옷과 방 물건은 연인 키우기에서 쓸 수 있어요."
                      : "아직 받은 선물이 없어요. 먼저 선물해 보면 어떨까요?"}
                </p>
                {receivedTotal === 0 && receivedPetGifts.length > 0 ? (
                  <Button variant="primary" onClick={() => navigate(petGiftPathOf(receivedPetGifts))}>
                    꾸미러 가기
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => navigate("/gifts/shop", { replace: true })}>
                    선물하러 가기
                  </Button>
                )}
              </div>
            )}
            {matched && matched.length > RECEIVED_PREVIEW && (
              <FoldButton isOpen={showsAllReceived} onToggle={() => setShowsAllReceived(value => !value)}>
                {showsAllReceived ? "접기" : `더보기 ${matched.length - RECEIVED_PREVIEW}개`}
              </FoldButton>
            )}
            {shown && shown.length > 0 && (
              <p className="mt-3 px-1 text-[0.8rem] break-keep text-muted">
                선물을 누르면 써서 {partnerName}님 캐릭터에 애정 경험치를 쌓을 수 있어요. {partnerName}님에게는 알리지 않아요.
              </p>
            )}
          </section>
          <GiftHistory
            rows={history}
            partnerName={partnerName}
            colors={colors}
            isExpanded={showsAllHistory}
            onToggle={() => setShowsAllHistory(value => !value)}
            elementId={giftElementId}
          />
        </>
      )}
      {opened && <UseModal gift={opened} partnerName={partnerName} accent={colors.partner} onClose={() => setOpened(undefined)} />}
    </main>
  );
};

const giftElementId = (id: string) => `gift-${id}`;

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 목록 아래에 붙어 나머지를 펴고 접는 줄 */
const FoldButton = ({ isOpen, onToggle, children }: { isOpen: boolean; onToggle: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-expanded={isOpen}
    onClick={onToggle}
    className={cx("game-tile mt-3 w-full rounded-2xl py-2 text-center text-[0.8rem] text-muted transition-[translate] hover:text-ink active:translate-y-0.5", TAP_AREA_Y)}
  >
    {children}
  </button>
);

const ReceivedTile = ({ gift, today, accent, onOpen }: { gift: IGift; today: string; accent: string; onOpen: () => void }) => (
  <li id={giftElementId(gift.id)} className="[--flash-radius:1rem]">
    <button
      type="button"
      onClick={onOpen}
      className="game-tile flex w-full flex-col items-center rounded-2xl px-1 pt-2 pb-2.5 text-center transition-[translate] active:translate-y-0.5"
    >
      {/* 받은 선물이 수백 개여도 가볍게 그리게 목록은 정지 그림을 쓴다. */}
      <GiftArt kind={gift.kind} still accent={accent} className="size-14" />
      <span className="text-[0.85rem] font-bold">{gift.name}</span>
      <span className="text-[0.75rem] text-muted">{formatDayLabel(gift.day, today)}</span>
    </button>
  </li>
);

const UseModal = ({ gift, partnerName, accent, onClose }: { gift: IGift; partnerName: string; accent: string; onClose: () => void }) => {
  const toast = useToast();
  const applyGift = useApplyGiftMutation();
  const claimRewards = useClaimLevelRewardsMutation();
  const xp = gift.useXp ?? 0;

  // 토스트를 누를 때는 이 창이 이미 닫혀 있어서, 창과 함께 사라지는 mutate의 콜백 대신 약속으로 받는다.
  const claim = () =>
    claimRewards.mutateAsync().then(
      ({ claimed }) => toast(`애정 레벨 보상으로 실타래 ${formatNumber(claimed)}개를 받았어요`, "success", <YarnIcon className="size-4" />),
      error => toast(error instanceof Error ? error.message : "보상을 받지 못했어요", "error"),
    );

  const use = () =>
    applyGift.mutate(gift.id, {
      onSuccess: result => {
        haptic("success");
        const level = `이제 ${result.affection.level}레벨이에요`;
        const reward = claimableRewardOf(result.affection);
        if (reward > 0) toast(`${level}. 누르면 보상 실타래 ${formatNumber(reward)}개를 받아요`, "success", <YarnIcon className="size-4" />, claim);
        else toast(`${josa(gift.name, "을", "를")} 써서 애정 경험치가 ${formatNumber(result.xp)} 올랐어요. ${level}`);
        onClose();
      },
    });

  if (gift.keepsake) {
    return (
      <Modal label={gift.name} title={gift.name} onClose={onClose} className="game-page">
        <GiftStage className="my-4">
          <GiftArt kind={gift.kind} accent={accent} className="size-32" />
        </GiftStage>
        <GiftNote note={gift.note} className="mt-2" />
        <p className="mt-2 text-center text-[0.9rem] break-keep text-muted">
          {partnerName}님이 보낸 {josa(gift.name, "은", "는")} 쓸 수 없어요. 선물함에 간직해 둬요.
        </p>
        <div className="mt-5 flex justify-end">
          <Button onClick={onClose}>닫기</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal label={`${gift.name} 쓰기`} title={`${gift.name} 쓰기`} onClose={onClose} className="game-page">
      <GiftStage className="my-4">
        <GiftArt kind={gift.kind} accent={accent} className="size-32" />
      </GiftStage>
      <GiftNote note={gift.note} className="mt-2" />
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <HeartIcon filled className="size-4 text-thread" />
        <span className="tabular-nums">애정 경험치가 {formatNumber(xp)} 쌓여요</span>
      </div>
      <p className="mt-1 text-center text-[0.85rem] break-keep text-muted">
        {partnerName}님 캐릭터에 쌓여요. 쓴 선물은 선물함에서 사라지고 되돌릴 수 없어요. {partnerName}님에게는 알리지 않아요.
      </p>
      {applyGift.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{applyGift.error.message}</p>}
      <div className="mt-5 flex justify-end gap-1">
        <Button variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button variant="primary" disabled={xp <= 0 || applyGift.isPending} onClick={use}>
          {applyGift.isPending ? "쓰는 중" : "쓰기"}
        </Button>
      </div>
    </Modal>
  );
};
