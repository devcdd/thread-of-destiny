import type { TActor } from "./actor";
import type { IHome } from "./home";
import type { ICharacterSpec } from "./parts.js";
import type { IFigure } from "./rig";
import type { TMarks } from "./stageMarks";
import type { TRoom } from "./stageRoom";

/** night는 재우기, love는 사랑해다. 둘 다 방에서 하고, 산책과 노래는 장소를 옮긴다 */
export type TScene = "room" | "night" | "park" | "stage" | "love";

/** canvas에서 그림 원점이 놓이는 자리와 화소 배율. 화면 크기와 자리는 그림 좌표로 잰다 */
export interface IView {
  width: number;
  height: number;
  ratio: number;
  originX: number;
  originY: number;
}

/** 한 장면을 그리는 데 필요한 것. petStage가 움직임을 다 계산해서 넘기고, 그리는 쪽은 읽기만 한다 */
export interface IStageFrame {
  view: IView;
  scene: TScene;
  home: IHome;
  room: TRoom;
  marks: TMarks;
  actor: TActor;
  /** 화면에 보일 차림. 캐릭터가 없으면 비운다 */
  spec?: ICharacterSpec;
  /** 산책할 때 옆에서 같이 걷는 캐릭터 */
  mate: TActor;
  mateSpec?: ICharacterSpec;
  time: number;
  strolled: number;
  /** 침대가 아래에서 올라온 정도 */
  bed: number;
  darkness: number;
  snore: number;
  /** 크게 보기를 열고 닫는 중이다 */
  isGliding: boolean;
  isStill: boolean;
  /** 떠 둔 앞 장면을 동그랗게 걷어 내는 중이면 얼마나 걷었는지(0~1)와 그 가운데 */
  iris?: { t: number; x: number; y: number };
}

export interface IPainter {
  /** 화소로 잰 canvas 크기 */
  resize: (width: number, height: number) => void;
  /** 아직 준비하지 못해 빠뜨린 그림이 있으면 false를 돌려준다. 다음 프레임에 이어서 준비한다 */
  draw: (frame: IStageFrame) => boolean;
  /** 지금 화면을 떠 둔다. 다음 장면을 그리면서 iris대로 걷어 낸다 */
  keepScene: () => void;
  /** 그리는 쪽마다 선을 흔드는 폭이 달라서 인형도 따로 읽는다 */
  figureOf: (spec: ICharacterSpec) => IFigure;
  destroy: () => void;
}

/** 의자나 이불 속처럼 바닥에 발이 닿지 않아 그림자를 그리지 않는지 */
export const castsShadow = ({ scene, bed }: IStageFrame) => scene !== "stage" && bed < 0.4;
