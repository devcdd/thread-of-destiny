import type { ISpotAt, TOutdoorId } from "@/features/pet/meet/venues";

interface IFlight extends ISpotAt {
  /** 바닥에서 몸통까지의 높이 */
  lift: number;
  /** 0이면 날개를 폈고 1이면 접었다 */
  fold: number;
  turn: number;
}

/** 나비가 나는 자리. 앉거나 무릎 꿇는 데가 가까우면 그보다 뒤에 둬야 낮아진 얼굴 앞을 지나지 않는다 */
export const BUTTERFLY_HOMES = {
  park: { x: 320, ground: 660 },
  blossom: { x: 1300, ground: 650 },
  farm: { x: 330, ground: 770 },
  forest: { x: 1270, ground: 634 },
  lookout: { x: 520, ground: 700 },
  falls: { x: 1720, ground: 680 },
} as const satisfies Partial<Record<TOutdoorId, ISpotAt>>;

/** 몇 번 치고는 날개를 펴고 미끄러져서 길이 오르락내리락한다. 가장 작은 키로 선 사람의 턱보다 낮게 난다 */
export const flightOf = (home: ISpotAt, index: number, time: number): IFlight => {
  const phase = index * 2.1;
  const beat = (time * 1.1 + phase) % 1.9;
  const along = time * 0.5 + phase;
  return {
    x: home.x + Math.sin(along) * 150 + Math.sin(time * 1.3 + phase) * 24,
    ground: home.ground + Math.sin(time * 0.37 + phase) * 12,
    lift: 32 + index * 3 + Math.cos(time * 0.7 + phase * 1.7) * 12 - Math.sin((beat / 1.9) * Math.PI * 2) * 5,
    fold: beat > 1.35 ? 0.12 : 0.5 - 0.5 * Math.cos(beat * 21),
    turn: Math.cos(along) * 0.45 + Math.sin(time * 2 + phase) * 0.1,
  };
};
