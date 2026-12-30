import type { IWorld } from "@/features/pet/actor";

/** 방에서 움직이는 범위와 배율. petStage의 world와 같고, 그림이 잘리지 않게 바닥의 폭만 넓혔다 */
export const WORLD: IWorld = {
  left: 40,
  right: 1000,
  back: 264,
  front: 312,
  top: -400,
  scaleAt: ground => 0.83 * (0.9 + (0.1 * (ground - 264)) / 48),
  emit: () => {},
  say: () => {},
  haptic: () => {},
  spots: [],
  hasMusic: false,
  random: () => Math.random(),
};
