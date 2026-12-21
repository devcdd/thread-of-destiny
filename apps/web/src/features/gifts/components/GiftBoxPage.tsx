import { useState } from "react";
import { type IGift, type TGiftKind } from "@/features/gifts/api";
import { type IMe } from "@/shared/api/types";
import { formatDayLabel, formatRelativeTime } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useApplyGiftMutation } from "@/features/gifts/mutations";
import { useGifts, useReceivedGifts } from "@/features/gifts/queries";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { LoadState } from "@/shared/ui/LoadState";
import { navigate } from "@/app/router";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, HeartIcon, Modal, TAP_AREA_Y } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";
import { GiftViewTabs } from "./GiftViewTabs";

const goBack = goBackOr("/gifts");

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
  /** 주소의 ?item=. 선물 알림으로 들어오면 받은 그 선물까지 내려가 잠깐 강조한다. 이미 쓴 선물이면 목록에 없어서 그만둔다 */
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
  const received = receivedQuery.data?.gifts;
  const partnerName = me.partner?.nickname ?? "상대";

  const counts = new Map<TGiftKind, number>();
  for (const gift of received ?? []) counts.set(gift.kind, (counts.get(gift.kind) ?? 0) + 1);
  const countOf = (kind: TGiftKind) => counts.get(kind) ?? 0;
  // 고른 종류의 마지막 하나를 쓰면 그 종류의 타일이 빠지니 고르기도 푼다.
  if (picked && received && countOf(picked) === 0) setPicked(undefined);
  const shown = picked ? received?.filter(gift => gift.kind === picked) : received;
  useFocusItem({
    id: focusGiftId,
    param: "item",
    query: receivedQuery,
    stateOf: id =>
      !received || !catalog ? "loading" : !received.some(gift => gift.id === id) ? "missing" : shown?.some(gift => gift.id === id) ? "shown" : "hidden",
    reveal: () => setPicked(undefined),
    elementId: giftElementId,
  });
  // 상점의 종류를 다 늘어놓으면 받은 선물 목록이 한참 아래로 밀려서, 아직 못 받은 종류는 접어 두고 펼치면 뒤에 붙인다.
  const owned = catalog?.filter(item => countOf(item.kind) > 0) ?? [];
  const missing = catalog?.filter(item => countOf(item.kind) === 0) ?? [];
  const tiles = showsMissing ? [...owned, ...missing] : owned;

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="선물" onBack={goBack} />
      </PageHeader>
      <GiftViewTabs view="box" />
      {!received || !catalog ? (
        <LoadState query={[receivedQuery, giftsQuery]} />
      ) : (
        <>
          <p className="px-1 text-[0.9rem] text-muted">
            {partnerName}님에게 받은 선물 <span className="font-bold text-ink tabular-nums">{received.length}</span>개
          </p>
          <ul className="mt-3 grid grid-cols-4 gap-2 empty:hidden">
            {tiles.map(item => {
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
          {missing.length > 0 && (
            <button
              type="button"
              aria-expanded={showsMissing}
              onClick={() => setShowsMissing(value => !value)}
              className={cx("mt-2 w-full rounded-2xl border border-line bg-card py-2 text-center text-[0.8rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
            >
              {showsMissing ? "아직 못 받은 선물 접기" : `아직 못 받은 선물 ${missing.length}종 보기`}
            </button>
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
              <div className="mt-3 flex flex-col items-center gap-3 rounded-3xl border border-line bg-card px-5 py-6 text-center">
                <p className="text-[0.9rem] break-keep text-muted">아직 받은 선물이 없어요. 먼저 선물해 보면 어떨까요?</p>
                <Button variant="primary" onClick={() => navigate("/gifts/shop", { replace: true })}>
                  선물하러 가기
                </Button>
              </div>
            )}
            {shown && shown.length > 0 && (
              <p className="mt-3 px-1 text-[0.8rem] break-keep text-muted">
                선물을 누르면 써서 {partnerName}님 캐릭터에 애정 경험치를 쌓을 수 있어요. {partnerName}님에게는 알리지 않아요.
              </p>
            )}
          </section>
          {giftsData && <History gifts={giftsData.gifts} partnerName={partnerName} colors={colors} />}
        </>
      )}
      {opened && <UseModal gift={opened} partnerName={partnerName} accent={colors.partner} onClose={() => setOpened(undefined)} />}
    </main>
  );
};

const giftElementId = (id: string) => `gift-${id}`;

const ReceivedTile = ({ gift, today, accent, onOpen }: { gift: IGift; today: string; accent: string; onOpen: () => void }) => (
  <li id={giftElementId(gift.id)} className="[--flash-radius:1rem]">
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

const UseModal = ({ gift, partnerName, accent, onClose }: { gift: IGift; partnerName: string; accent: string; onClose: () => void }) => {
  const toast = useToast();
  const applyGift = useApplyGiftMutation();
  const xp = gift.useXp ?? 0;

  const use = () =>
    applyGift.mutate(gift.id, {
      onSuccess: result => {
        haptic("success");
        toast(`${josa(gift.name, "을", "를")} 써서 애정 경험치가 ${result.xp.toLocaleString("ko-KR")} 올랐어요. 이제 ${result.affection.level}레벨이에요`);
        onClose();
      },
    });

  if (gift.keepsake) {
    return (
      <Modal label={gift.name} title={gift.name} onClose={onClose}>
        <GiftArt kind={gift.kind} accent={accent} className="mx-auto size-32" />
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
    <Modal label={`${gift.name} 쓰기`} title={`${gift.name} 쓰기`} onClose={onClose}>
      <GiftArt kind={gift.kind} accent={accent} className="mx-auto size-32" />
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <HeartIcon filled className="size-4 text-thread" />
        <span className="tabular-nums">애정 경험치가 {xp.toLocaleString("ko-KR")} 쌓여요</span>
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

// 주고받은 기록은 처음에 이만큼만 보이고 나머지는 더보기로 편다.
const HISTORY_PREVIEW = 5;

const History = ({ gifts, partnerName, colors }: { gifts: IGift[]; partnerName: string; colors: IColors }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const shown = isExpanded ? gifts : gifts.slice(0, HISTORY_PREVIEW);
  const hidden = gifts.length - shown.length;
  return (
    <section className="mt-6">
      <h2 className="px-1 font-bold">주고받은 기록</h2>
      {gifts.length === 0 ? (
        <p className="mt-2.5 rounded-3xl border border-line bg-card px-5 py-4 text-center text-[0.85rem] text-muted">아직 주고받은 선물이 없어요</p>
      ) : (
        <div className="mt-2.5 rounded-3xl border border-line bg-card px-4">
          <ul className="flex flex-col">
            {shown.map(gift => (
              <li key={gift.id} className="flex items-center gap-2.5 border-b border-line py-2 last:border-b-0">
                <GiftArt kind={gift.kind} small accent={gift.fromMe ? colors.mine : colors.partner} className="size-8 shrink-0" />
                <p className="min-w-0 flex-1 truncate text-[0.85rem]">
                  {gift.fromMe ? `${partnerName}님에게 ${josa(gift.name, "을", "를")} 보냈어요` : `${partnerName}님이 ${gift.name} 선물을 보냈어요`}
                  {gift.used && <span className="text-muted"> · 씀</span>}
                </p>
                <span className="shrink-0 text-[0.75rem] text-muted">{formatRelativeTime(gift.createdAt)}</span>
              </li>
            ))}
          </ul>
          {gifts.length > HISTORY_PREVIEW && (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded(value => !value)}
              className={cx("w-full border-t border-line py-2 text-center text-[0.8rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
            >
              {isExpanded ? "접기" : `더보기 ${hidden}개`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
