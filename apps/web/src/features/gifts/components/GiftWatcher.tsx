import { useEffect, useState } from "react";
import { type IGift, type IPetItemGift, type IPointGrant } from "@/features/gifts/api";
import { giftMessage } from "@/features/gifts/giftMessage";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useMarkGiftsSeenMutation } from "@/features/gifts/mutations";
import { usePet } from "@/features/pet/queries";
import { useUnseenGifts } from "@/features/gifts/queries";
import { navigate, useHasLeaveGuard } from "@/app/router";
import { Button, HeartIcon, Modal, useIsOverlayOpen, YarnIcon } from "@/shared/ui/ui";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME, sanitizeHome } from "@/features/pet/home";
import { ItemThumb } from "@/features/pet/components/ShopPanel";
import { isHomeSlot, itemLabelOf, splitItem } from "@/features/pet/wardrobe";
import { GiftArt } from "./GiftArt";

/** 열어 볼 차례를 기다리는 것 하나. 받은 선물, 관리자가 준 실타래, 상점에서 받은 연인 키우기 선물 묶음이다 */
type TUnopened =
  | { type: "gift"; item: IGift }
  | { type: "grant"; item: IPointGrant }
  | { type: "pet"; item: { id: string; createdAt: string }; items: IPetItemGift[] };

/**
 * 받았지만 열어 보지 않은 선물과 관리자가 준 실타래를 앱을 열자마자 하나씩 받은 순서대로 연다. 푸시를 받았든 아니든 열어 볼 때까지 보여 준다.
 * 하나를 닫으면 그것만 열어 본 것으로 적고 다음 것을 연다. 열어 보는 동안 새로 온 것은 줄 끝에 붙는다.
 * 다른 팝업이나 끄적끄적 글쓰기 창이 열려 있거나 쓰던 화면이면 그것이 끝날 때까지 기다린다. 위에 뜨면 초점을 가져가서 키보드가 내려간다
 */
export const GiftWatcher = ({ partnerName, partnerColor }: { partnerName: string; partnerColor: string }) => {
  const { data } = useUnseenGifts(true);
  const markGiftsSeen = useMarkGiftsSeenMutation();
  const isOverlayOpen = useIsOverlayOpen();
  const hasLeaveGuard = useHasLeaveGuard();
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

  // 한 번 열면 줄이 빌 때까지 이어서 연다. 열린 뒤에는 이 팝업도 열린 팝업으로 잡혀서 기다리는 조건을 다시 보지 않는다.
  const [isShown, setIsShown] = useState(false);
  if (current && !isShown && !isOverlayOpen && !hasLeaveGuard) setIsShown(true);
  if (!current && isShown) setIsShown(false);

  // 하나를 열 때마다 손에 느낌을 준다.
  const shownId = isShown ? current?.item.id : undefined;
  useEffect(() => {
    if (shownId) haptic("success");
  }, [shownId]);

  const close = ({ goToShop = false } = {}) => {
    if (!current) return;
    const ids = current.type === "pet" ? current.items.map(gift => gift.id) : [current.item.id];
    setClosedIds(previous => new Set([...previous, ...ids]));
    markGiftsSeen.mutate(current.type === "gift" ? { giftIds: ids } : current.type === "grant" ? { grantIds: ids } : { petGiftIds: ids });
    if (goToShop) navigate("/gifts/shop");
  };

  if (!current || !isShown) return null;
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
        {current.type === "pet" && <p className="mt-1.5 text-[0.9rem] break-keep text-muted">{petGiftUseOf(partnerName, current.items)}</p>}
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
                // 연인 키우기에 있으면 탭만 바꿔서, 나가기를 눌렀을 때 같은 화면으로 돌아가지 않게 한다.
                navigate(`/gifts/pet?tab=${hasPetClothes(current.items) ? "look" : "home"}`, { replace: location.pathname === "/gifts/pet" });
              }}
            >
              꾸미러 가기
            </Button>
          </>
        ) : current.type === "gift" ? (
          <>
            <Button onClick={() => close({ goToShop: left === 0 })}>{left > 0 ? "다음 선물 열기" : "고마워요"}</Button>
            <Button variant="primary" onClick={() => close({ goToShop: true })}>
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

const hasPetClothes = (gifts: IPetItemGift[]) => gifts.some(gift => !isHomeSlot(splitItem(gift.item).slot));

/** 받은 선물을 어디서 쓰는지. 선물은 보낸 사람 캐릭터, 곧 내가 키우는 상대 캐릭터의 외형에 들어온다 */
const petGiftUseOf = (partnerName: string, gifts: IPetItemGift[]) => {
  const hasHome = gifts.some(gift => isHomeSlot(splitItem(gift.item).slot));
  if (!hasHome) return `${partnerName}님 캐릭터의 외형에서 입혀 줄 수 있어요`;
  if (!hasPetClothes(gifts)) return `${partnerName}님 캐릭터의 집 꾸미기에서 놓아 줄 수 있어요`;
  return `${partnerName}님 캐릭터의 외형과 집 꾸미기에서 쓸 수 있어요`;
};

/** 받은 옷은 내가 키우는 상대 캐릭터에 입혀 보고, 가구는 그것만 놓인 방으로 보여 준다 */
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
