import type { IRoutineStand } from "@/features/pet/routine";
import { fitTo, scaleAt, type ISpotAt, type IVenue } from "@/features/pet/meet/venues";

interface IStander {
  /** 지금 서 있는 x. 다루는 것의 왼쪽인지 오른쪽인지 본다 */
  x: number;
  stature: number;
  /** 놀 것의 결과 값 */
  value: number;
  /** 다른 사람이 서 있는 자리. 겹치면 반대쪽에 선다 */
  taken?: ISpotAt;
}

/** 두 사람의 몸이 겹치지 않는 거리(장소 좌표) */
const APART = 34;

/** 안무에서 설 자리. 키와 배율만큼 줄이고 늘여서, 작은 캐릭터는 더 다가서고 큰 캐릭터는 조금 떨어져 선다 */
export const standBy = (venue: IVenue, toy: ISpotAt, stand: IRoutineStand, { x, stature, value, taken }: IStander): ISpotAt => {
  const ground = toy.ground + (stand.front ?? 0);
  const middle = toy.x + (stand.at?.(value) ?? 0);
  const out = stand.out * scaleAt(venue, ground) * stature;
  const side = stand.from ?? (x <= middle ? -1 : 1);
  const [mine, other] = [side, -side].map(each => fitTo(venue, middle + each * out, ground)) as [ISpotAt, ISpotAt];
  const isTaken = (spot: ISpotAt) => !!taken && Math.abs(taken.x - spot.x) < APART * stature && Math.abs(taken.ground - spot.ground) < APART;
  if (isTaken(mine) && !isTaken(other)) return other;
  if (stand.from) return mine;
  // 다가온 쪽이 막혀서 밀려나면 반대쪽에 선다.
  const missOf = (spot: ISpotAt) => Math.abs(Math.abs(spot.x - middle) - out) + Math.abs(spot.ground - ground);
  return missOf(mine) > out * 0.3 && missOf(other) < missOf(mine) ? other : mine;
};
