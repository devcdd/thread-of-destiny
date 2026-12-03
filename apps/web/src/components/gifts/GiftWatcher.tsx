import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { markGiftsSeen, type IGift, type IPointGrant } from "../../api";
import { giftMessage } from "../../giftMessage";
import { haptic } from "../../haptics";
import { queryKeys, useUnseenGifts } from "../../queries";
import { navigate, useRoute } from "../../router";
import { Button, HeartIcon, Modal, YarnIcon } from "../ui";
import { GiftArt } from "./GiftArt";

/** 열어 볼 차례를 기다리는 것 하나. 받은 선물이거나 관리자가 준 실타래다 */
type TUnopened = { type: "gift"; item: IGift } | { type: "grant"; item: IPointGrant };

/**
 * 받았지만 열어 보지 않은 선물과 관리자가 준 실타래를 앱을 열자마자 하나씩 받은 순서대로 연다. 푸시를 받았든 아니든 열어 볼 때까지 보여 준다.
 * 하나를 닫으면 그것만 열어 본 것으로 적고 다음 것을 연다. 열어 보는 동안 새로 온 것은 줄 끝에 붙는다
 */
export const GiftWatcher = ({ partnerName, partnerColor }: { partnerName: string; partnerColor: string }) => {
  const queryClient = useQueryClient();
  const { data } = useUnseenGifts(true);
  // 서버에 열어 봤다고 적는 동안 다시 받아 온 목록이 같은 것을 또 띄우지 않게 닫은 것을 기억한다.
  const [closedIds, setClosedIds] = useState<ReadonlySet<string>>(new Set());
  const queue: TUnopened[] = [
    ...(data?.grants ?? []).map(item => ({ type: "grant" as const, item })),
    ...(data?.gifts ?? []).map(item => ({ type: "gift" as const, item })),
  ]
    .filter(({ item }) => !closedIds.has(item.id))
    .sort((a, b) => a.item.createdAt.localeCompare(b.item.createdAt));
  const current = queue[0];

  // 하나를 열 때마다 손에 느낌을 준다.
  const currentId = current?.item.id;
  useEffect(() => {
    if (currentId) haptic("success");
  }, [currentId]);

  // 이미 선물 화면이면 답례하기는 팝업만 닫는다.
  const isGiftsRoute = useRoute().name === "gifts";

  const close = (goToGifts = false) => {
    if (!current) return;
    const { id } = current.item;
    setClosedIds(previous => new Set([...previous, id]));
    void (current.type === "gift" ? markGiftsSeen([id]) : markGiftsSeen([], [id]))
      .catch(() => undefined)
      .finally(() => {
        // 선물 화면, 선물함, 캘린더가 모두 gifts나 schedules 키 아래에 있다.
        void queryClient.invalidateQueries({ queryKey: queryKeys.gifts });
        void queryClient.invalidateQueries({ queryKey: ["schedules"] });
      });
    if (goToGifts && !isGiftsRoute) navigate("/gifts");
  };

  if (!current) return null;
  const left = queue.length - 1;
  return (
    <Modal label={current.type === "gift" ? "받은 선물" : "받은 실타래"} onClose={() => close()}>
      {/* 다음 것으로 넘어갈 때마다 새로 그려서 톡 튀어나오게 한다. */}
      <div key={current.item.id} className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
        {current.type === "gift" ? (
          <GiftArt kind={current.item.kind} accent={partnerColor} className="size-40" />
        ) : (
          <YarnIcon className="my-4 size-24" />
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[1.05rem] font-bold break-keep">
          <span>
            {current.type === "gift"
              ? giftMessage(partnerName, [current.item])
              : `실타래 ${current.item.amount.toLocaleString("ko-KR")}개를 받았어요`}
          </span>
          <HeartIcon filled className="size-5 shrink-0 text-thread" />
        </p>
        {current.type === "grant" && (
          <p className="mt-1.5 text-[0.9rem] break-keep text-muted">{["운명의 실에서 보냈어요", current.item.note].filter(Boolean).join(" · ")}</p>
        )}
      </div>
      <div className="mt-6 flex justify-center gap-2">
        {current.type === "gift" ? (
          <>
            <Button onClick={() => close()}>{left > 0 ? "다음 선물 열기" : "고마워요"}</Button>
            <Button variant="primary" onClick={() => close(true)}>
              답례하기
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => close()}>
            {left > 0 ? "다음 선물 열기" : "고마워요"}
          </Button>
        )}
      </div>
      {left > 0 && <p className="mt-3 text-center text-[0.8rem] text-muted tabular-nums">열어 볼 선물이 {left}개 더 있어요</p>}
    </Modal>
  );
};
