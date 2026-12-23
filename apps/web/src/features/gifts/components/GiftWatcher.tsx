import { useEffect, useState } from "react";
import { type IPetItemGift } from "@/features/gifts/api";
import { giftMessage } from "@/features/gifts/giftMessage";
import { seenIdsOf, unopenedOf, type TUnopened } from "@/features/gifts/unopened";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useMarkGiftsSeenMutation } from "@/features/gifts/mutations";
import { usePet } from "@/features/pet/queries";
import { useUnseenGifts } from "@/features/gifts/queries";
import { useMe } from "@/features/account/queries";
import { navigate, useHasLeaveGuard } from "@/app/router";
import { useToast } from "@/shared/ui/Toast";
import { Button, HeartIcon, Modal, useIsOverlayOpen, YarnIcon } from "@/shared/ui/ui";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME, sanitizeHome } from "@/features/pet/home";
import { ItemThumb } from "@/features/pet/components/shop/ItemThumb";
import { isHomeSlot, itemLabelOf, splitItem } from "@/features/pet/wardrobe";
import { GiftArt } from "./GiftArt";
import { GiftNote } from "./GiftNote";

/**
 * 받았지만 열어 보지 않은 선물과 운영자가 준 실타래를 앱을 열자마자 한 창에 모아 보여 준다. 푸시를 받았든 아니든 열어 볼 때까지 보여 준다.
 * 다른 팝업이나 끄적끄적 글쓰기 창이 열려 있거나 쓰던 화면이면 그것이 끝날 때까지 기다린다. 위에 뜨면 초점을 가져가서 키보드가 내려간다
 */
export const GiftWatcher = ({ partnerName, partnerColor }: { partnerName: string; partnerColor: string }) => {
  const { data } = useUnseenGifts(true);
  const markGiftsSeen = useMarkGiftsSeenMutation();
  const isQuiet = useMe().data?.quietMode ?? false;
  const toast = useToast();
  const isOverlayOpen = useIsOverlayOpen();
  const hasLeaveGuard = useHasLeaveGuard();
  // 서버에 열어 봤다고 적는 동안 다시 받아 온 목록이 같은 것을 또 띄우지 않게 닫은 것을 기억한다.
  const [closedIds, setClosedIds] = useState<ReadonlySet<string>>(new Set());
  // 보는 동안 새로 온 것이 닫으려던 창에 끼어들어 못 보고 지나가지 않게, 연 순간의 것만 보여 주고 나머지는 닫은 뒤에 연다.
  const [opened, setOpened] = useState<TUnopened[]>();
  const waiting = unopenedOf(data, closedIds);
  if (!opened && waiting.length > 0 && !isOverlayOpen && !hasLeaveGuard) setOpened(waiting);

  useEffect(() => {
    if (opened) haptic("success");
  }, [opened]);

  if (!opened) return null;
  const seenIds = seenIdsOf(opened);
  const closeWith = (isThankful: boolean) => {
    setClosedIds(previous => new Set([...previous, ...Object.values(seenIds).flat()]));
    setOpened(undefined);
    markGiftsSeen.mutate(
      { ...seenIds, isThankful },
      {
        onSuccess: () => {
          if (isThankful) toast(isQuiet ? "살금살금 모드라 알리지 않고 기록에만 남겼어요" : `${partnerName}님에게 고맙다고 전했어요`, "success", <HeartIcon filled className="size-4 text-thread" />);
        },
      },
    );
  };
  const close = () => closeWith(false);
  const petGifts = opened.flatMap(each => (each.type === "pet" ? each.items : []));
  const goToShop = () => {
    close();
    navigate("/gifts/shop");
  };
  const goToPet = () => {
    close();
    // 연인 키우기에 있으면 탭만 바꿔서, 나가기를 눌렀을 때 같은 화면으로 돌아가지 않게 한다.
    navigate(`/gifts/pet?tab=${hasPetClothes(petGifts) ? "look" : "home"}`, { replace: location.pathname === "/gifts/pet" });
  };
  const hasGift = seenIds.giftIds.length > 0;
  const hasOnlyGrants = opened.every(({ type }) => type === "grant");
  const label = hasOnlyGrants ? "받은 실타래" : "받은 선물";
  const only = opened.length === 1 ? opened[0] : undefined;

  return (
    <Modal label={label} title={only ? undefined : label} onClose={close}>
      {only ? (
        <div className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
          <UnopenedArt unopened={only} accent={partnerColor} />
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[1.05rem] font-bold break-keep">
            <span>{messageOf(partnerName, only)}</span>
            <HeartIcon filled className="size-5 shrink-0 text-thread" />
          </p>
          {only.type === "gift" ? (
            <GiftNote note={only.item.note} className="mt-3 max-w-full" />
          ) : (
            <p className="mt-1.5 text-[0.9rem] break-keep text-muted">{detailOf(partnerName, only)}</p>
          )}
        </div>
      ) : (
        // 많이 쌓여도 아래 버튼이 늘 보이게 목록만 스크롤한다.
        <ul className="flex max-h-[55dvh] animate-[gift-open_320ms_ease-out] flex-col gap-2 overflow-y-auto overscroll-contain">
          {opened.map(each => (
            <li key={each.item.id} className="flex items-center gap-3 rounded-2xl bg-paper px-3 py-2.5">
              <UnopenedArt unopened={each} accent={partnerColor} isSmall />
              <div className="min-w-0 flex-1">
                <p className="text-[0.95rem] font-bold break-keep">{nameOf(each)}</p>
                <p className="mt-0.5 text-[0.85rem] break-keep text-muted">{detailOf(partnerName, each)}</p>
                {each.type === "gift" && each.item.note && <p className="mt-0.5 text-[0.85rem] break-keep [overflow-wrap:anywhere]">“{each.item.note}”</p>}
                {each.type === "pet" && hasGift && (
                  <Button size="sm" className="mt-2" onClick={goToPet}>
                    꾸미러 가기
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex justify-center gap-2">
        {hasOnlyGrants ? (
          <Button variant="primary" onClick={close}>
            확인
          </Button>
        ) : (
          <>
            <Button onClick={() => closeWith(true)}>고마워요</Button>
            <Button variant="primary" onClick={hasGift ? goToShop : goToPet}>
              {hasGift ? "답례하기" : "꾸미러 가기"}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
};

/** 받은 것의 이름. 연인 키우기 선물이 여럿이면 "고양이 귀 외 2개"로 줄인다 */
const nameOf = (unopened: TUnopened) => {
  if (unopened.type === "gift") return unopened.item.name;
  if (unopened.type === "grant") return `실타래 ${unopened.item.amount.toLocaleString("ko-KR")}개`;
  const first = itemLabelOf(unopened.item.item);
  return unopened.items.length > 1 ? `${first} 외 ${unopened.items.length - 1}개` : first;
};

const messageOf = (partnerName: string, unopened: TUnopened) => {
  if (unopened.type === "gift") return giftMessage(partnerName, [unopened.item]);
  if (unopened.type === "grant") return `${josa(nameOf(unopened), "을", "를")} 받았어요`;
  return `${partnerName}님이 ${josa(nameOf(unopened), "을", "를")} 선물했어요`;
};

const detailOf = (partnerName: string, unopened: TUnopened) => {
  if (unopened.type === "gift") return `${partnerName}님이 보냈어요`;
  if (unopened.type === "grant") return ["운명의 실에서 보냈어요", unopened.item.note].filter(Boolean).join(" · ");
  return petGiftUseOf(partnerName, unopened.items);
};

const UnopenedArt = ({ unopened, accent, isSmall = false }: { unopened: TUnopened; accent: string; isSmall?: boolean }) => {
  if (unopened.type === "gift") return <GiftArt kind={unopened.item.kind} accent={accent} className={isSmall ? "size-14 shrink-0" : "size-40"} />;
  if (unopened.type === "grant") return <YarnIcon className={isSmall ? "mx-2 size-10 shrink-0" : "my-4 size-24"} />;
  return <PetGiftItems items={unopened.items.map(gift => gift.item)} isSmall={isSmall} />;
};

const hasPetClothes = (gifts: IPetItemGift[]) => gifts.some(gift => !isHomeSlot(splitItem(gift.item).slot));

/** 받은 선물을 어디서 쓰는지. 선물은 보낸 사람 캐릭터, 곧 내가 키우는 상대 캐릭터의 외형에 들어온다 */
const petGiftUseOf = (partnerName: string, gifts: IPetItemGift[]) => {
  const hasHome = gifts.some(gift => isHomeSlot(splitItem(gift.item).slot));
  if (!hasHome) return `${partnerName}님 캐릭터의 외형에서 입혀 줄 수 있어요`;
  if (!hasPetClothes(gifts)) return `${partnerName}님 캐릭터의 집 꾸미기에서 놓아 줄 수 있어요`;
  return `${partnerName}님 캐릭터의 외형과 집 꾸미기에서 쓸 수 있어요`;
};

/** 받은 옷은 내가 키우는 상대 캐릭터에 입혀 보고, 가구는 그것만 놓인 방으로 보여 준다. isSmall이면 첫 물건만 작게 그린다 */
const PetGiftItems = ({ items, isSmall }: { items: string[]; isSmall: boolean }) => {
  const pet = usePet().data;
  const spec = sanitizeCharacter(pet?.character);
  const home = pet?.home ? sanitizeHome(pet.home) : DEFAULT_HOME;
  if (isSmall) return <ItemThumb id={items[0]!} spec={spec} home={home} className="w-14" />;
  const shown = items.slice(0, 4);
  return (
    <ul className="flex flex-wrap justify-center gap-2">
      {shown.map(id => (
        <li key={id}>
          <ItemThumb id={id} spec={spec} home={home} className={shown.length > 1 ? "w-24" : "w-36"} />
        </li>
      ))}
    </ul>
  );
};
