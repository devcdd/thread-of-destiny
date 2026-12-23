import { useMemo } from "react";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { ItemThumb } from "@/features/pet/components/shop/ItemThumb";
import { DEFAULT_HOME, sanitizeHome } from "@/features/pet/home";
import { usePet } from "@/features/pet/queries";

/** 연인 키우기 선물을 받는 캐릭터에 입히거나 그 방에 놓아 보여 준다. isSent면 내가 보내서 내 캐릭터가 받은 것이다 */
export const PetGiftThumb = ({ item, isSent = false, className }: { item: string; isSent?: boolean; className?: string }) => {
  const pet = usePet().data;
  const { character, home } = (isSent ? pet?.mine : pet) ?? {};
  const spec = useMemo(() => sanitizeCharacter(character), [character]);
  const room = useMemo(() => (home ? sanitizeHome(home) : DEFAULT_HOME), [home]);
  return <ItemThumb id={item} spec={spec} home={room} className={className} />;
};
