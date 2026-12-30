import { useState, type CSSProperties } from "react";
import { type IGiftItem } from "@/features/gifts/api";
import { type IMe } from "@/shared/api/types";
import { cheapestGiftPrice, groupGifts } from "@/features/gifts/giftGroups";
import { josa } from "@/shared/lib/josa";
import { useSendGiftMutation } from "@/features/gifts/mutations";
import { useGifts } from "@/features/gifts/queries";
import { navigate } from "@/app/router";
import { ShirtIcon } from "@/features/pet/components/PetIcons";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { FIELD } from "@/shared/ui/form";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx, HeartIcon, Modal, TAP_AREA_Y, YarnIcon } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";
import { GiftStage } from "./GiftStage";
import { GiftViewTabs } from "./GiftViewTabs";
import { PASS_SHOP_ID, PassShop } from "./PassShop";
import { PointsShortage } from "./PointsShortage";
import { WalletDialog } from "./WalletDialog";

const goBack = goBackOr("/gifts");

// 서버 giftNoteMaxRunes와 같다.
const NOTE_MAX = 30;

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

interface IColors {
  mine: string;
  partner: string;
}

/** 선물 화면의 상점. 실타래로 선물을 골라 상대에게 보내고, 아래에서 이용권을 산다 */
export const GiftShopPage = ({
  me,
  colors,
  startsAtPass = false,
}: {
  me: IMe;
  colors: IColors;
  /** 주소의 ?view=pass. 이용권 칸까지 내려간다 */
  startsAtPass?: boolean;
}) => {
  const giftsQuery = useGifts();
  const data = giftsQuery.data;
  const [picked, setPicked] = useState<IGiftItem>();
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const partnerName = me.partner?.nickname ?? "상대";
  const cheapest = data && cheapestGiftPrice(data.catalog);
  useFocusItem({
    id: startsAtPass ? PASS_SHOP_ID : undefined,
    param: "view",
    query: giftsQuery,
    stateOf: () => (data ? "shown" : "loading"),
    elementId: id => id,
  });

  return (
    <main data-game-paper className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="선물" onBack={goBack} />
      </PageHeader>
      <GiftViewTabs view="shop" />
      {!data ? (
        <LoadState query={giftsQuery} />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-1 text-[0.9rem] text-muted">
            <p className="flex items-center gap-1.5">
              <YarnIcon className="size-4" />
              {/* 글자를 한 덩어리로 묶지 않으면 gap이 숫자와 "개" 사이까지 벌린다. */}
              <span>
                지금 실타래 <span className="font-bold text-ink tabular-nums">{formatNumber(data.points)}</span>개
              </span>
            </p>
            {/* 이용권은 선물 목록 맨 아래에 있어서 바로 내려가는 길을 둔다. */}
            <button
              type="button"
              onClick={() => document.getElementById(PASS_SHOP_ID)?.scrollIntoView({ behavior: "smooth" })}
              className={cx("-my-2 flex shrink-0 items-center py-2 font-bold text-thread active:opacity-60", TAP_AREA_Y)}
            >
              이용권
              <span className="rotate-90">
                <ChevronIcon direction="right" />
              </span>
            </button>
          </div>
          {cheapest !== undefined && data.points < cheapest && (
            <button
              type="button"
              onClick={() => setIsWalletOpen(true)}
              className="mt-2 flex w-full items-center gap-2 rounded-2xl bg-thread/10 py-2.5 pr-3 pl-4 text-left active:opacity-60"
            >
              <span className="min-w-0 flex-1 text-[0.9rem] break-keep">
                {formatNumber(cheapest)}개부터 선물할 수 있어요. 끄적끄적을 쓰면 하루에 {data.pointsPerEntry}개씩 모여요
              </span>
              <span className="shrink-0 text-thread">
                <ChevronIcon direction="right" />
              </span>
            </button>
          )}
          {groupGifts(data.catalog).map(group => (
            <section key={group.name} className="mt-5 first-of-type:mt-3">
              {group.name && <h2 className="px-1 font-bold">{group.name}</h2>}
              <ul className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {group.items.map(item => (
                  <li key={item.kind}>
                    <button
                      type="button"
                      onClick={() => setPicked(item)}
                      className="game-tile flex w-full flex-col items-center rounded-3xl px-1 pt-2 pb-3 transition-[translate] active:translate-y-0.5"
                    >
                      {/* 실타래가 모자란 선물은 그림만 흐리게 한다. 값까지 흐리면 읽기 어렵다. */}
                      <GiftArt kind={item.kind} accent={colors.mine} className={cx("size-[4.5rem]", data.points < item.price && "opacity-45")} />
                      <span className={cx("mt-0.5 text-[0.9rem] font-bold whitespace-nowrap", data.points < item.price && "text-muted")}>{item.name}</span>
                      <Price amount={item.price} isShort={data.points < item.price} />
                      {data.points < item.price && <span className="sr-only">실타래가 모자라요</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="mt-3 px-1 text-[0.8rem] break-keep text-muted">
            받은 선물을 {partnerName}님이 쓰면 {partnerName}님이 키우는 내 캐릭터에 애정 경험치가 쌓여요.
          </p>
          <button
            type="button"
            onClick={() => navigate("/gifts/pet?tab=shop")}
            className="game-tile mt-4 flex w-full items-center gap-3 rounded-3xl py-4 pr-5 pl-3.5 text-left transition-[translate] active:translate-y-0.5"
          >
            <span className="game-plate flex size-14 shrink-0 items-center justify-center" style={{ "--plate": "#f6cf5f" } as CSSProperties}>
              <ShirtIcon className="size-10" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold break-keep">옷과 방 물건도 선물할 수 있어요</span>
              <span className="block text-[0.85rem] break-keep text-muted">연인 키우기의 상점에서 골라요.</span>
            </span>
            <span className="shrink-0 text-muted">
              <ChevronIcon direction="right" />
            </span>
          </button>
          <PassShop points={data.points} pass={me.passes && data.passPrice ? { price: data.passPrice, left: me.passes.left } : undefined} />
        </>
      )}
      {isWalletOpen && data && <WalletDialog gifts={data} onClose={() => setIsWalletOpen(false)} />}
      {picked && data && (
        <SendModal
          item={picked}
          points={data.points}
          partnerName={partnerName}
          accent={colors.mine}
          isQuiet={me.quietMode ?? false}
          onClose={() => setPicked(undefined)}
        />
      )}
    </main>
  );
};

const Price = ({ amount, isShort }: { amount: number; isShort: boolean }) => (
  <span className="flex items-center gap-1 text-[0.8rem] text-muted tabular-nums">
    <YarnIcon className={cx("size-4", isShort && "opacity-45")} />
    {formatNumber(amount)}
  </span>
);

const SendModal = ({
  item,
  points,
  partnerName,
  accent,
  isQuiet,
  onClose,
}: {
  item: IGiftItem;
  points: number;
  partnerName: string;
  accent: string;
  /** 살금살금 모드라 상대에게 알림이 가지 않는지 */
  isQuiet: boolean;
  onClose: () => void;
}) => {
  const toast = useToast();
  const sendGift = useSendGiftMutation();
  const [note, setNote] = useState("");
  const left = points - item.price;

  const send = () =>
    sendGift.mutate({ kind: item.kind, note: note.trim() }, {
      onSuccess: result => {
        const did = `${partnerName}님에게 ${josa(item.name, "을", "를")} 보냈어요`;
        const message = isQuiet ? `${did}. 살금살금 모드라 알림 없이, 다음에 앱을 열면 바로 보여요` : result.delivered ? did : `${did}. 다음에 앱을 열면 바로 보여요`;
        toast(message, "success", <HeartIcon filled className="size-4 text-thread" />);
        onClose();
      },
    });

  return (
    <Modal label={`${item.name} 선물하기`} title={`${partnerName}님에게 ${item.name} 보내기`} isDirty={note.trim() !== ""} onClose={onClose}>
      <GiftStage className="my-4">
        <GiftArt kind={item.kind} accent={accent} className="size-36" />
      </GiftStage>
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <YarnIcon />
        <span className="tabular-nums">실타래 {formatNumber(item.price)}개를 써요</span>
      </div>
      {left < 0 ? (
        <PointsShortage lacks={-left} onLeave={onClose} />
      ) : (
        <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">보내고 나면 {formatNumber(left)}개가 남아요</p>
      )}
      <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">
        {item.keepsake
          ? `쓸 수 없고 ${partnerName}님 선물함에 간직되는 선물이에요`
          : `${partnerName}님이 쓰면 애정 경험치가 ${formatNumber(item.xp ?? 0)} 쌓여요`}
      </p>
      {left >= 0 && (
        <label className="mt-4 flex flex-col gap-1">
          <span className="sr-only">선물에 붙일 한마디</span>
          <input
            value={note}
            maxLength={NOTE_MAX}
            enterKeyHint="done"
            placeholder="한마디 (안 써도 돼요)"
            onChange={event => setNote(event.target.value)}
            className={cx(FIELD, "h-12")}
          />
          <span className="self-end pr-1 text-[0.75rem] text-muted tabular-nums">
            {note.length}/{NOTE_MAX}
          </span>
        </label>
      )}
      {sendGift.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{sendGift.error.message}</p>}
      <div className="mt-5 flex justify-end gap-1">
        <Button variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button variant="primary" disabled={left < 0 || sendGift.isPending} onClick={send}>
          {sendGift.isPending ? "보내는 중" : "선물 보내기"}
        </Button>
      </div>
    </Modal>
  );
};
