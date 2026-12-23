import { isHomeSlot, itemLabelOf, splitItem } from "@/features/pet/wardrobe";
import type { IPetItemGift } from "./api";

type TPetGifts = readonly Pick<IPetItemGift, "item">[];

const isHomeItem = ({ item }: Pick<IPetItemGift, "item">) => isHomeSlot(splitItem(item).slot);

/** 연인 키우기 선물의 이름. 한꺼번에 받은 것이 여럿이면 "고양이 귀 외 2개"로 줄인다 */
export const petGiftNameOf = (gifts: TPetGifts) => {
  const first = itemLabelOf(gifts[0]?.item ?? "");
  return gifts.length > 1 ? `${first} 외 ${gifts.length - 1}개` : first;
};

/** 받은 것을 쓰는 화면. 옷이 하나라도 있으면 외형을 열고, 받은 것이 든 분류를 바로 펼치게 item으로 넘긴다 */
export const petGiftPathOf = (gifts: TPetGifts) =>
  `/gifts/pet?tab=${gifts.every(isHomeItem) ? "home" : "look"}&item=${gifts.map(({ item }) => item).join(",")}`;

/** 받은 선물을 어디서 쓰는지. 선물은 보낸 사람 캐릭터, 곧 내가 키우는 상대 캐릭터의 외형에 들어온다 */
export const petGiftUseOf = (partnerName: string, gifts: TPetGifts) => {
  if (!gifts.some(isHomeItem)) return `${partnerName}님 캐릭터의 외형에서 입혀 줄 수 있어요`;
  if (gifts.every(isHomeItem)) return `${partnerName}님 캐릭터의 집 꾸미기에서 놓아 줄 수 있어요`;
  return `${partnerName}님 캐릭터의 외형과 집 꾸미기에서 쓸 수 있어요`;
};
