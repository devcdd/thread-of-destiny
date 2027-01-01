import type { TFace } from "./expression";
import type { TArmLayer } from "./rig";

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
}
