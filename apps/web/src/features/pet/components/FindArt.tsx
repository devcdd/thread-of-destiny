import type { ReactNode } from "react";
import type { TFindId } from "@/features/pet/meet/finds";
import { FIELD_ART } from "./find/fieldFinds";
import { HILL_ART } from "./find/hillFinds";
import { SHORE_ART } from "./find/shoreFinds";
import { TOWN_ART } from "./find/townFinds";
import { Doodle } from "./PetIcons";

/** 줍도감에 모으는 것의 그림. 만나기 장면의 그림은 canvas로 굽는 크기라서 아이콘으로 새로 그린다. 그림은 장소를 묶어 find 폴더에 나눠 둔다 */

interface IIconProps {
  className?: string;
}

const ART: Record<TFindId, ReactNode> = { ...SHORE_ART, ...FIELD_ART, ...TOWN_ART, ...HILL_ART };

export const FindArt = ({ id, className }: IIconProps & { id: TFindId }) => <Doodle className={className}>{ART[id]}</Doodle>;

/** 줍도감. 조개를 붙인 초록 도감 */
export const FindBookIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M12.6 34.6h26.2v6.6H12.6c-2 0-3.4-1.4-3.4-3.2s1.4-3.4 3.4-3.4Z" fill="#fffaf0" />
    <path d="M12.8 6.6h23.4c1.6 0 2.6 1 2.6 2.6v25.4H12.6c-2 0-3.4 1.4-3.4 3.2V10.2c0-2.2 1.4-3.6 3.6-3.6Z" fill="#8fcf9a" />
    <path d="M15 7v27.4" strokeWidth={2} />
    <path d="M25.4 28.4c-5-.8-7.6-4.6-7-8 .4-2.2 2.6-2.4 3.8-3.6 1.2-1.6 3.4-1 5-2 1.6 1 3.8.4 5 2 1.2 1.2 3.4 1.4 3.8 3.6.6 3.4-2 7.2-7 8Z" fill="#f7b2c4" strokeWidth={2.2} />
    <path d="M27.2 26v-7.2M24.8 25.6l-2.4-5M29.6 25.6l2.4-5" stroke="#e07d9a" strokeWidth={1.7} />
  </Doodle>
);

/** 아직 아무것도 줍지 않은 빈 바구니 */
export const EmptyBasketIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M12.4 22.4C12.6 12.6 17 7 24 7s11.4 5.6 11.6 15.4" strokeWidth={6.4} />
    <path d="M12.4 22.4C12.6 12.6 17 7 24 7s11.4 5.6 11.6 15.4" stroke="#d9a86c" strokeWidth={2.4} />
    <path d="M8.6 24.4h30.8c-.6 6.4-1.8 11.4-3.8 15.2-7.6 1.6-15.6 1.6-23.2 0-2-3.8-3.2-8.8-3.8-15.2Z" fill="#e2b57c" />
    <path d="M10 30.2c9.2 1.6 18.8 1.6 28 0M11.6 35.4c8.2 1.4 16.6 1.4 24.8 0M17.6 25.6l1.4 14.4M24 25.8v14.8M30.4 25.6 29 40" stroke="#a8743f" strokeWidth={2} />
    <path d="M6.8 20.8h34.4c1 0 1.6.6 1.6 1.6v2.4c0 1-.6 1.6-1.6 1.6H6.8c-1 0-1.6-.6-1.6-1.6v-2.4c0-1 .6-1.6 1.6-1.6Z" fill="#f0cb98" />
  </Doodle>
);
