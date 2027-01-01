import type { TFace } from "./expression";
import type { IPoint } from "./ink";
import type { TArmLayer } from "./rig";
import { ease, easeOut, pulse, track } from "./timing";

/**
 * 놀 것을 쓰는 사람 곁에 가만히 서거나 앉아 있는 사람의 반응. 안무(routine.ts)가 때마다 하나씩 고르고, 몸은 actor.ts가 여기서 받은 값으로 움직인다.
 * 난수를 쓰지 않아서 두 화면이 따로 셈해도 같은 모습이 된다
 */
export type TOnlook = "watch" | "listen" | "gaze" | "clap" | "startle" | "laugh";

export interface IOnlookCue {
  do: TOnlook;
  /** 안무의 때(초). from을 비우면 처음부터고 to를 비우면 끝까지다 */
  from?: number;
  to?: number;
  /** 바라볼 데. 놀 것의 가운데에서 노는 사람이 보는 쪽과 위로 잰 장소 좌표이고, 비우면 노는 사람의 손 언저리를 본다 */
  at?: readonly [out: number, up: number];
}

/** 안무의 t초에 할 반응. 적어 둔 것이 없는 사이에는 쳐다본다 */
export const onlookOf = (cues: readonly IOnlookCue[] | undefined, t: number): IOnlookCue => cues?.find(({ from = 0, to = Infinity }) => t >= from && t < to) ?? WATCH;
const WATCH: IOnlookCue = { do: "watch" };

/** 손뼉을 치는 간격과 웃을 때 어깨가 들썩이는 간격(초) */
export const CLAP_GAP = 0.27;
const LAUGH_PACE = 17;
/** 좌우로 한 번 흔들리는 시간(초). 기타 네 박과 같다 */
const SWAY = 2.24;

/** 옆과 도는 값은 보는 쪽이 양수고, 손은 그림판의 가운데에서 보는 쪽으로 잰 거리와 높이다 */
export interface IOnlookPose {
  turn: number;
  /** 바라보는 데로 고개를 돌리는 정도 */
  gaze: number;
  tilt?: number;
  bend?: number;
  bow?: number;
  headY?: number;
  rise?: number;
  crouch?: number;
  stretch?: number;
  near?: IOnlookHand;
  far?: IOnlookHand;
  face?: TFace;
  isShut?: boolean;
}
interface IOnlookHand extends IPoint {
  /** 내린 손에서 그 자리로 간 정도 */
  k: number;
  layer?: TArmLayer;
  elbow?: number;
}

/** 반응을 시작한 지 t초의 자세 */
export const onlookAt = (kind: TOnlook, t: number): IOnlookPose => {
  const on = ease(t / 0.35);
  switch (kind) {
    case "watch": {
      // 가끔 고개를 갸웃하고 몸을 조금 내밀어 들여다본다.
      const peer = track(t % 4.6, [[1.1, 0], [1.6, 1], [2.9, 1], [3.5, 0]]);
      return { turn: 0.42, gaze: 1, tilt: 0.05 * peer, bend: 1.5 + 2.5 * peer, bow: 2 * peer, face: peer > 0.5 ? "happy" : undefined };
    }
    case "listen": {
      const sway = Math.sin((t / SWAY) * Math.PI * 2);
      const late = Math.sin((t / SWAY) * Math.PI * 2 - 0.5);
      const bob = Math.sin((t / SWAY) * Math.PI * 8);
      // 두 손을 앞에 모아 쥐고 몸을 맡긴다.
      const clasp = { y: 131, k: on, layer: 1, elbow: 0.22 } as const;
      return { turn: 0.24, gaze: 0.5, tilt: 0.075 * late * on, bend: 4.2 * sway * on, crouch: (1.5 + 1.5 * bob) * on, headY: 0.9 * bob * on, near: { ...clasp, x: 3 }, far: { ...clasp, x: -3 }, face: "happy", isShut: t % 7 > 3.4 && t % 7 < 5.4 };
    }
    case "gaze": {
      // 손차양을 하고 올려다보다가, 팔이 아프면 내리고 본다.
      const shade = track(t % 6.4, [[0.3, 0], [0.72, 1, easeOut], [3.6, 1], [4.1, 0]]);
      return { turn: 0.3, gaze: 1, headY: -1.5 * on, stretch: 0.014 * on, rise: 1.5 * shade, tilt: -0.03, near: { x: 21, y: 24, k: shade, layer: 1, elbow: 1.1 }, face: shade > 0.5 ? undefined : "happy" };
    }
    case "clap": {
      const beat = Math.abs(Math.cos((t / CLAP_GAP) * Math.PI));
      const open = 3 + 11 * (1 - beat);
      return { turn: 0.32, gaze: 0.8, rise: 2.4 * beat * on, headY: 0.8 * beat, tilt: 0.04 * Math.sin(t * 5), near: { x: 8 + open, y: 88, k: on, layer: 1, elbow: 0.55 }, far: { x: 8 - open, y: 90, k: on, layer: 1, elbow: 0.55 }, face: "happy" };
    }
    case "startle": {
      const jump = pulse(t, 0, 0.34);
      const back = track(t, [[0, 0], [0.12, 1, easeOut], [0.7, 0.8], [1.15, 0]]);
      // 놀란 손은 입 앞에 모았다가 내린다.
      const hands = track(t, [[0.02, 0], [0.2, 1, easeOut], [0.85, 1], [1.25, 0]]);
      return { turn: 0.36, gaze: 1, bend: -5 * back + 3 * (1 - back), rise: 7 * jump, stretch: 0.03 * back, headY: -1.5 * back, near: { x: 20, y: 74, k: hands, layer: 1, elbow: 0.5 }, far: { x: -15, y: 76, k: hands, layer: 1, elbow: 0.5 }, face: t < 0.95 ? "surprised" : "eager" };
    }
    case "laugh": {
      const shake = Math.sin(t * LAUGH_PACE) * on;
      return { turn: 0.34, gaze: 0.7, bow: 4 * on + 0.8 * shake, headY: 1 + 0.9 * shake, tilt: 0.06 * Math.sin(t * 3.2) * on, crouch: 1.5 + 0.8 * shake, far: { x: 7, y: 64, k: on, layer: 1, elbow: 0.45 }, face: "happy", isShut: t % 1.9 > 0.5 && t % 1.9 < 1.3 };
    }
  }
};
