import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sendGift, type IGiftItem, type IGifts, type IMe } from "../../api";
import { groupGifts } from "../../giftGroups";
import { josa } from "../../josa";
import { queryKeys, useGifts } from "../../queries";
import { BackTitle, goBackOr, PageHeader } from "../PageHeader";
import { useToast } from "../Toast";
import { Button, cx, HeartIcon, Modal, YarnIcon } from "../ui";
import { GiftArt } from "./GiftArt";

const goBack = goBackOr("/gifts");

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

interface IColors {
  mine: string;
  partner: string;
}

/** 선물 상점. 실타래로 선물을 골라 상대에게 보낸다 */
export const GiftShopPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const giftsQuery = useGifts();
  const data = giftsQuery.data;
  const [picked, setPicked] = useState<IGiftItem>();
  const partnerName = me.partner?.nickname ?? "상대";

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="선물 상점" onBack={goBack} />
      </PageHeader>
      {!data ? (
        <p className={cx("py-16 text-center", giftsQuery.error ? "text-thread" : "text-muted")}>{giftsQuery.error?.message ?? "불러오는 중"}</p>
      ) : (
        <>
          <p className="mt-1 flex items-center gap-1.5 px-1 text-[0.9rem] text-muted">
            <YarnIcon className="size-4" />
            지금 실타래 <span className="font-bold text-ink tabular-nums">{formatNumber(data.points)}</span>개
          </p>
          {groupGifts(data.catalog).map(group => (
            <section key={group.name} className="mt-5 first-of-type:mt-3">
              {group.name && <h2 className="px-1 font-bold">{group.name}</h2>}
              <ul className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {group.items.map(item => (
                  <li key={item.kind}>
                    <button
                      type="button"
                      onClick={() => setPicked(item)}
                      className={cx(
                        "flex w-full flex-col items-center rounded-3xl border border-line bg-card px-1 pt-2 pb-3 hover:border-ink/30 active:opacity-60",
                        data.points < item.price && "opacity-55",
                      )}
                    >
                      <GiftArt kind={item.kind} accent={colors.mine} className="size-[4.5rem]" />
                      <span className="mt-0.5 text-[0.9rem] font-bold whitespace-nowrap">{item.name}</span>
                      <Price amount={item.price} className="text-[0.8rem]" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="mt-3 px-1 text-[0.8rem] break-keep text-muted">
            받은 선물을 {partnerName}님이 쓰면 {partnerName}님이 키우는 내 캐릭터에 애정 경험치가 쌓여요.
          </p>
        </>
      )}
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

const Price = ({ amount, className }: { amount: number; className?: string }) => (
  <span className={cx("flex items-center gap-1 text-[0.9rem] text-muted tabular-nums", className)}>
    <YarnIcon className="size-4" />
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
  const queryClient = useQueryClient();
  const toast = useToast();
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string>();
  const left = points - item.price;

  const send = async () => {
    setIsSending(true);
    setError(undefined);
    try {
      const result = await sendGift(item.kind);
      queryClient.setQueryData<IGifts>(queryKeys.gifts, previous =>
        previous ? { ...previous, points: result.points, gifts: [result.gift, ...previous.gifts] } : previous,
      );
      // 캘린더 칸에도 오늘 보낸 선물 그림이 들어간다.
      void queryClient.invalidateQueries({ queryKey: ["schedules"] });
      const did = `${partnerName}님에게 ${josa(item.name, "을", "를")} 보냈어요`;
      const note = isQuiet ? `${did}. 살금살금 모드라 알림 없이, 다음에 앱을 열면 바로 보여요` : result.delivered ? did : `${did}. 다음에 앱을 열면 바로 보여요`;
      toast(note, "success", <HeartIcon filled className="size-4 text-thread" />);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      void queryClient.invalidateQueries({ queryKey: queryKeys.gifts });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal label={`${item.name} 선물하기`} title={`${partnerName}님에게 ${item.name} 보내기`} onClose={onClose}>
      <GiftArt kind={item.kind} accent={accent} className="mx-auto size-36" />
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <YarnIcon />
        <span className="tabular-nums">실타래 {formatNumber(item.price)}개를 써요</span>
      </div>
      <p className={cx("mt-1 text-center text-[0.85rem] break-keep tabular-nums", left < 0 ? "text-thread" : "text-muted")}>
        {left < 0 ? `실타래가 ${formatNumber(-left)}개 모자라요. 끄적끄적을 남기면 쌓여요` : `보내고 나면 ${formatNumber(left)}개가 남아요`}
      </p>
      <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">
        {item.keepsake
          ? `쓸 수 없고 ${partnerName}님 선물함에 간직되는 선물이에요`
          : `${partnerName}님이 쓰면 애정 경험치가 ${formatNumber(item.xp ?? 0)} 쌓여요`}
      </p>
      {error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={left < 0 || isSending} onClick={() => void send()}>
          {isSending ? "보내는 중" : "선물 보내기"}
        </Button>
      </div>
    </Modal>
  );
};
