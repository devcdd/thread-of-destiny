import type { TFace } from "./expression";
import type { IPull, TArmLayer } from "./rig";

/** 앉은 사람의 자세. 옆과 도는 값은 오른쪽이 양수고 길이는 캐릭터 좌표다 */
export interface ISeatPose {
  turn: number;
  yaw: number;
  pitch: number;
  tilt: number;
  headX: number;
  headY: number;
  bend: number;
  bow: number;
  sway: number;
  stretch: number;
  /** 다리를 흔드는 정도와 박자(초) */
  kick: number;
  beat: number;
  /** 상대에게 눌린 뒷머리. rig의 IPose.tuck이다 */
  tuck: number;
  left?: ISeatHand;
  right?: ISeatHand;
  face?: TFace;
  /** 몸은 두고 고개만 돌리는 정도와, 엉덩이를 들썩여 올라앉은 높이 */
  headTurn?: number;
  rise?: number;
  /** 몸과 고개를 옮기는 빠르기. 비우면 기대고 둘러볼 때의 느린 빠르기다 */
  hz?: number;
  /** 손을 자리로 옮기는 빠르기. 비우면 팔의 각도로 옮긴다. 크게 들었다 내리는 동작은 각도로 옮기면 접힌 팔이 휘둘린다 */
  handHz?: number;
  isShut?: boolean;
  isClasping?: boolean;
  /** 눌린 볼 */
  dent?: IPull;
  /** 기댄 쪽을 앞에 그려야 두 얼굴이 다 보인다 */
  isFront: boolean;
}
export interface ISeatHand {
  x: number;
  y: number;
  /** 무릎에서 그 자리로 간 정도 */
  k: number;
  elbow?: number;
  layer?: TArmLayer;
  /** 이 손에 우산을 들고 있으면 다른 손으로 대신하는지 */
  isSwappable?: boolean;
}
