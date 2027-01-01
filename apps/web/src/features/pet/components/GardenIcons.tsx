import type { ReactNode } from "react";
import { isPlantId, PLANT_IDS, plantScaleOf, stageOf, type TPlantStage } from "@/features/pet/meet/garden";
import { GardenBed, GardenPlants, Produce, SOIL_Y } from "@/features/pet/meet/venueArtGarden";
import { cx } from "@/shared/ui/ui";
import { Doodle, INK } from "./PetIcons";

interface IIconProps {
  className?: string;
}

const artOf = (plant: string) => (isPlantId(plant) ? plant : PLANT_IDS[0]!);

/** 거둔 것 하나. 장면에서 튀어 오르는 것과 같은 그림이다 */
export const PlantIcon = ({ plant, className }: IIconProps & { plant: string }) => (
  <Doodle className={className}>
    <g transform="translate(24 24)">
      <Produce plant={artOf(plant)} />
    </g>
  </Doodle>
);

/** 물방울. isEmpty면 아직 물을 안 준 것이라 윤곽만 그린다 */
export const DropIcon = ({ isEmpty = false, className }: IIconProps & { isEmpty?: boolean }) => (
  <Doodle className={className}>
    <path d="M24 5.5c6.4 8.2 12.6 15.2 12.6 23 0 7.6-5.4 13.2-12.6 13.2s-12.6-5.6-12.6-13.2c0-7.8 6.2-14.8 12.6-23Z" fill={isEmpty ? "none" : "#8cc4ee"} strokeDasharray={isEmpty ? "4.5 5" : undefined} />
    {!isEmpty && <path d="M17.4 29.5c.2 3.2 1.8 5.2 4.4 6" stroke="#ffffff" strokeWidth={2.8} />}
  </Doodle>
);

/** 흙에서 돋은 새싹과 물방울. 텃밭을 나타내는 그림이다 */
export const GardenIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M5.5 40.5c1.6-7 9.4-10 18.5-10s16.9 3 18.5 10c-9.6 2.4-27.4 2.4-37 0Z" fill="#a9805f" />
    <path d="M24 32c-.6-5 .4-8.6 0-13" stroke="#5f9a5c" strokeWidth={3.4} />
    <path d="M24 20.5c-9.6.6-14-4.8-12.8-11.6 7.4-.6 12.4 3.4 12.8 11.6Z" fill="#9ccf9a" />
    <path d="M24 23c.2-7.4 4.4-11.4 11.4-11 .8 6.6-3.4 11.2-11.4 11Z" fill="#7dbb7f" />
    <path d="M39 20.5c2 2.6 3.6 4.6 3.6 6.8a3.6 3.6 0 0 1-7.2 0c0-2.2 1.6-4.2 3.6-6.8Z" fill="#8cc4ee" strokeWidth={2} />
  </Doodle>
);

/** 어린 식물은 밭 가까이에서 보고, 키가 큰 것은 다 들어오게 물러난다. 밭의 가운데에서 위로 보이는 높이다 */
const headroomOf = (plant: string, stage: TPlantStage) => (stage < 2 ? 72 : plant === "sunflower" ? 146 : plant === "tulip" ? 122 : 104);

/** 지금 밭의 모습. 장면의 텃밭과 같은 그림이다 */
export const GardenPicture = ({ plant, growth, goal, isWet, className }: IIconProps & { plant: string; growth: number; goal: number; isWet: boolean }) => {
  const scale = plantScaleOf(growth, goal);
  const stage = stageOf(growth, goal);
  const headroom = headroomOf(plant, stage);
  return (
    <svg viewBox={`-100 ${-headroom} 200 ${headroom + 26}`} className={cx("doodle", className)} fill="none" stroke={INK} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M-900 -18 H900 V200 H-900 Z" fill="#cfe8b0" stroke="none" />
      <GardenBed isWet={isWet} />
      <g transform={`translate(0 ${SOIL_Y}) scale(${0.5 + scale * 0.5} ${scale}) translate(0 ${-SOIL_Y})`}>
        <GardenPlants plant={artOf(plant)} stage={stage} />
      </g>
    </svg>
  );
};

const Badge = ({ className, children }: IIconProps & { children: ReactNode }) => (
  <span aria-hidden className={cx("game-float flex size-5.5 items-center justify-center rounded-full border-2 border-white", className)}>
    {children}
  </span>
);

/** 텃밭에 거둘 것이 있다는 작은 표시. className은 붙일 자리다 */
export const HarvestBadge = ({ plant, className }: IIconProps & { plant: string }) => (
  <Badge className={cx("bg-[#ffe9a8]", className)}>
    <PlantIcon plant={plant} className="size-4.5" />
  </Badge>
);

/** 오늘 아직 텃밭에 물을 안 줬다는 작은 표시 */
export const WaterBadge = ({ className }: IIconProps) => (
  <Badge className={cx("bg-[#fffaf2]", className)}>
    <DropIcon className="size-4" />
  </Badge>
);
