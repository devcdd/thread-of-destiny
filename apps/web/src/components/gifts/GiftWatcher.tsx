import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { markGiftsSeen, type IGift, type IPetItemGift, type IPointGrant } from "../../api";
import { giftMessage } from "../../giftMessage";
import { haptic } from "../../haptics";
import { josa } from "../../josa";
import { queryKeys, usePet, useUnseenGifts } from "../../queries";
import { navigate, useRoute } from "../../router";
import { Button, HeartIcon, Modal, YarnIcon } from "../ui";
import { sanitizeCharacter } from "../character/Character";
import { DEFAULT_HOME, sanitizeHome } from "../character/home";
import { ItemThumb } from "../character/ShopPanel";
import { itemLabelOf } from "../character/wardrobe";
import { GiftArt } from "./GiftArt";

/** 열어 볼 차례를 기다리는 것 하나. 받은 선물, 관리자가 준 실타래, 상점에서 받은 연인 키우기 선물 묶음이다 */
type TUnopened =
  | { type: "gift"; item: IGift }
  | { type: "grant"; item: IPointGrant }
  | { type: "pet"; item: { id: string; createdAt: string }; items: IPetItemGift[] };

/**
 * 받았지만 열어 보지 않은 선물과 관리자가 준 실타래를 앱을 열자마자 하나씩 받은 순서대로 연다. 푸시를 받았든 아니든 열어 볼 때까지 보여 준다.
 * 하나를 닫으면 그것만 열어 본 것으로 적고 다음 것을 연다. 열어 보는 동안 새로 온 것은 줄 끝에 붙는다
 */
export const GiftWatcher = ({ partnerName, partnerColor }: { partnerName: string; partnerColor: string }) => {
  const queryClient = useQueryClient();
  const { data } = useUnseenGifts(true);
  // 서버에 열어 봤다고 적는 동안 다시 받아 온 목록이 같은 것을 또 띄우지 않게 닫은 것을 기억한다.
  const [closedIds, setClosedIds] = useState<ReadonlySet<string>>(new Set());
  // 상점에서 여러 개를 한 번에 선물해도 한 장으로 연다.
  const petGifts = (data?.petGifts ?? []).filter(gift => !closedIds.has(gift.id));
  const queue: TUnopened[] = [
    ...(data?.grants ?? []).map(item => ({ type: "grant" as const, item })),
    ...(data?.gifts ?? []).map(item => ({ type: "gift" as const, item })),
    ...(petGifts.length > 0 ? [{ type: "pet" as const, item: petGifts[0]!, items: petGifts }] : []),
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

  const close = ({ goToGifts = false, goToShop = false } = {}) => {
    if (!current) return;
    const ids = current.type === "pet" ? current.items.map(gift => gift.id) : [current.item.id];
    setClosedIds(previous => new Set([...previous, ...ids]));
    void (current.type === "gift" ? markGiftsSeen(ids) : current.type === "grant" ? markGiftsSeen([], ids) : markGiftsSeen([], [], ids))
      .catch(() => undefined)
      .finally(() => {
        // 선물 화면, 선물함, 캘린더가 모두 gifts나 schedules 키 아래에 있다.
        void queryClient.invalidateQueries({ queryKey: queryKeys.gifts });
        void queryClient.invalidateQueries({ queryKey: ["schedules"] });
      });
    if (current.type === "pet") void queryClient.invalidateQueries({ queryKey: queryKeys.pet });
    if (goToShop) navigate("/gifts/shop");
    else if (goToGifts && !isGiftsRoute) navigate("/gifts");
  };

  if (!current) return null;
  const left = queue.length - 1;
  return (
    <Modal label={current.type === "grant" ? "받은 실타래" : "받은 선물"} onClose={() => close()}>
      {/* 다음 것으로 넘어갈 때마다 새로 그려서 톡 튀어나오게 한다. */}
      <div key={current.item.id} className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
        {current.type === "gift" ? (
          <GiftArt kind={current.item.kind} accent={partnerColor} className="size-40" />
        ) : current.type === "pet" ? (
          <PetGiftItems items={current.items.map(gift => gift.item)} />
        ) : (
          <YarnIcon className="my-4 size-24" />
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[1.05rem] font-bold break-keep">
          <span>
            {current.type === "gift"
              ? giftMessage(partnerName, [current.item])
              : current.type === "pet"
                ? `${partnerName}님이 ${current.items.length > 1 ? `${itemLabelOf(current.items[0]!.item)} 외 ${current.items.length - 1}개를` : josa(itemLabelOf(current.items[0]!.item), "을", "를")} 선물했어요`
                : `실타래 ${current.item.amount.toLocaleString("ko-KR")}개를 받았어요`}
          </span>
          <HeartIcon filled className="size-5 shrink-0 text-thread" />
        </p>
        {current.type === "pet" && <p className="mt-1.5 text-[0.9rem] break-keep text-muted">캐릭터 옷장에 넣어 뒀어요. {josa(partnerName, "을", "를")} 꾸며 줄 때 써 보세요</p>}
        {current.type === "grant" && (
          <p className="mt-1.5 text-[0.9rem] break-keep text-muted">{["운명의 실에서 보냈어요", current.item.note].filter(Boolean).join(" · ")}</p>
        )}
      </div>
      <div className="mt-6 flex justify-center gap-2">
        {current.type === "pet" ? (
          <>
            <Button onClick={() => close({ goToShop: left === 0 })}>{left > 0 ? "다음 선물 열기" : "고마워요"}</Button>
            <Button
              variant="primary"
              onClick={() => {
                close();
                navigate("/gifts/pet");
              }}
            >
              꾸미러 가기
            </Button>
          </>
        ) : current.type === "gift" ? (
          <>
            <Button onClick={() => close({ goToShop: left === 0 })}>{left > 0 ? "다음 선물 열기" : "고마워요"}</Button>
            <Button variant="primary" onClick={() => close({ goToGifts: true })}>
              답례하기
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => close({ goToShop: left === 0 })}>
            {left > 0 ? "다음 선물 열기" : "고마워요"}
          </Button>
        )}
      </div>
      {left > 0 && <p className="mt-3 text-center text-[0.8rem] text-muted tabular-nums">열어 볼 선물이 {left}개 더 있어요</p>}
    </Modal>
  );
};

/** 받은 옷은 내가 키우는 상대 캐릭터에 입혀 보고, 가구는 그것만 놓인 방으로 보여 준다. 선물은 그 캐릭터의 옷장에 들어온다 */
const PetGiftItems = ({ items }: { items: string[] }) => {
  const pet = usePet().data;
  const spec = sanitizeCharacter(pet?.character);
  const home = pet?.home ? sanitizeHome(pet.home) : DEFAULT_HOME;
  const shown = items.slice(0, 4);
  return (
    <ul className="flex flex-wrap justify-center gap-2">
      {shown.map(id => (
        <li key={id} className="flex size-24 items-center justify-center overflow-hidden rounded-2xl bg-paper">
          <ItemThumb item={{ id, price: 0 }} spec={spec} home={home} size={shown.length > 1 ? 80 : 120} />
        </li>
      ))}
    </ul>
  );
};
