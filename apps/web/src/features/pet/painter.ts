import type { TActor } from "./actor";
import type { IInk } from "./ink";
import type { ICharacterSpec } from "./parts.js";
import { toStage, type IFigure } from "./rig";
import type { IShownMark, TMarks } from "./stageMarks";
import type { ILamp } from "./gpu/light";
import type { IRoomLook } from "./room/roomPlan";
import type { IItem, ILight, TLayer, TMover, TRoom } from "./stageRoom";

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

/** 방에 가구 말고 더 그릴 그림. 만나기가 집의 문과 바닥의 고리를 넘긴다 */
export interface IStageExtra {
  /** 구워 둔 그림을 찾는 이름 */
  key: string;
  inks: () => IInk[];
  /** 그릴 자리로 옮기고 돌린다 */
  place: (pen: TMover) => void;
  alpha?: number;
  /** 빛을 받지 않아도 제 색으로 빛나는 정도 */
  glow?: number;
}

/** 자리와 크기를 따로 정해 놓은 가구. 각자의 집과 우리 방에서 쓴다 */
export interface IStagePlaced {
  /** 자리가 바뀌면 달라지는 값. 그려 둔 뒤쪽 장면을 다시 그릴지 가린다 */
  key: string;
  item: IItem;
  layer: TLayer;
  /** 바닥에 놓인 것이 캐릭터와 앞뒤를 견주는 깊이 */
  ground: number;
  isLit: boolean;
  isFlipped: boolean;
  /** 가구 그림의 좌표를 방의 자리로 옮긴다 */
  place: (pen: TMover) => void;
  /** 바닥에 드리울 그림자의 가운데와 반지름. 다른 가구 위에 놓인 것에는 없다 */
  shadow?: readonly [x: number, y: number, half: number];
  /** 켜 둔 조명이면 방의 자리로 옮긴 불빛. 불빛을 lamps로 따로 넘기는 방에는 없다 */
  lights?: readonly ILight[];
}

/** canvas 2D로 그리는 방. 가구를 좌표로 놓은 집이 room 대신 넘긴다 */
export interface IStageInterior {
  /** 벽과 바닥, 캐릭터보다 늘 뒤에 있는 가구 */
  drawBack: (ctx: CanvasRenderingContext2D, isLove: boolean) => void;
  /** 캐릭터와 앞뒤를 견줘 그릴 것 */
  drawables: () => { ground: number; draw: (ctx: CanvasRenderingContext2D) => void }[];
  drawCeiling: (ctx: CanvasRenderingContext2D) => void;
  drawLights: (ctx: CanvasRenderingContext2D, darkness: number) => void;
}

/** 한 장면을 그리는 데 필요한 것. petStage가 움직임을 다 계산해서 넘기고, 그리는 쪽은 읽기만 한다 */
export interface IStageFrame {
  view: IView;
  scene: TScene;
  home: IRoomLook;
  room: TRoom;
  marks: TMarks;
  actor: TActor;
  /** 화면에 보일 차림. 캐릭터가 없으면 비운다 */
  spec?: ICharacterSpec;
  /** 산책할 때 옆에서 같이 걷는 캐릭터 */
  mate: TActor;
  mateSpec?: ICharacterSpec;
  /** 옆 캐릭터가 방에도 함께 있다. 만나기에서 집에 둘이 있을 때다 */
  isShared?: boolean;
  /** 캐릭터가 걸으면 카메라가 따라가는 화면. 뒤쪽 장면을 화면보다 넓게 그려 두고 밀어서 쓴다 */
  isRoaming?: boolean;
  /** 방에 놓인 가구와 문을 그리는 방법. canvas 2D로 그릴 때만 보고, 없으면 빈 방이다 */
  interior?: IStageInterior;
  /** 벽과 뒤쪽 가구 위에 그려 두는 것. 모양과 자리가 바뀌지 않아야 한다. GPU로 그릴 때만 본다 */
  extras?: IStageExtra[];
  /** 창문이 여럿이면 방 그림의 창에서 옆으로 벗어난 거리들. GPU로 그릴 때만 본다 */
  windows?: readonly number[];
  /** 방에 놓인 가구. GPU로 그릴 때만 본다 */
  placed?: IStagePlaced[];
  /** 가구의 조명 말고 더 켜진 조명. GPU로 그릴 때만 본다 */
  lamps?: ILamp[];
  /** 바닥에 그리는 표시. 프레임마다 움직여도 되고, 바닥에 놓인 가구와 캐릭터보다 아래에 그린다. GPU로 그릴 때만 본다 */
  signs?: IStageExtra[];
  time: number;
  strolled: number;
  /** 침대가 아래에서 올라온 정도 */
  bed: number;
  /** 캐릭터가 이불 뒤에 들어가 있는지와, 이불이 허리에서 턱까지 올라온 정도(0~1). 비우면 턱까지 덮고 누워 있다 */
  tucked?: { isIn: boolean; blanket: number; grip: number };
  /** 머리를 쓰다듬는 손이 놓인 화면 자리. from이 -1이면 팔이 왼쪽에서 들어온다 */
  hand?: { x: number; y: number; angle: number; scale: number; alpha: number; from: -1 | 1 };
  darkness: number;
  snore: number;
  /** 구도를 옮기는 중이다 */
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

/** 이불 끝의 가운데 높이(방 그림 좌표)와, 허리까지 내렸을 때 더 내려가는 거리 */
const BLANKET = { top: 224, drop: 34 };
export const blanketDropOf = (blanket: number) => BLANKET.drop * (1 - blanket);
export const blanketTopOf = (blanket: number) => BLANKET.top + blanketDropOf(blanket);
/** 이불 끝을 쥔 두 손이 가운데에서 떨어진 거리 */
export const BLANKET_GRIP = 17;
export const GRIP_SCALE = 1.05;
/** 피부색을 고르지 않은 캐릭터의 색 */
export const DEFAULT_SKIN = "#ffe3cf";

/** 의자나 이불 속처럼 바닥에 발이 닿지 않아 그림자를 그리지 않는지 */
export const castsShadow = ({ scene, bed }: IStageFrame) => scene !== "stage" && bed < 0.4;

/** 다 그린 장면 위에 얹을 표시를 차례로 넘긴다. 잠든 코에서 부푸는 방울도 여기에 든다 */
export const eachMark = ({ actor, spec, bed, snore, time, marks }: IStageFrame, visit: (mark: IShownMark) => void) => {
  if (spec && bed > 0.02 && snore > 0.7) {
    const nose = toStage(actor.place, 103, 44);
    const r = 2.4 + Math.sin(time * 2.1) * 1.8;
    visit({ mark: "bubble", color: "#eef7fd", x: nose.x + r * 0.8, y: nose.y + r * 0.35, size: r / 6, angle: 0, alpha: 1 });
  }
  marks.each(visit);
};
