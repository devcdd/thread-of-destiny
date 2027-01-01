import type { ReactNode } from "react";
import type { IInk } from "@/features/pet/ink";
import type { IMindPlan, IMood } from "./mind";
import type { TLimb, TPen } from "./puppet";

/** 걷거나 헤엄치는 정도. phase는 걸음에 맞춰 도는 각도(라디안)고 pace는 0이면 서 있고 1이면 제 빠르기로 간다 */
export interface IGait {
  phase: number;
  pace: number;
}

/** 손을 얹을 자리. 장소의 길이로 바닥에서 얼마나 위인지(up)와 옆으로 얼마인지(dx)다 */
export interface ITouch {
  dx: number;
  up: number;
}

/** 동물 한 종류의 그림과 움직임. 바닥에 닿는 가운데가 (0, 0)이다 */
export interface ICritter {
  /** 그림의 단위에 곱해 장소의 크기로 줄이는 값 */
  k: number;
  /** 멈춰 선 모습을 한 장으로 읽은 것. 그림자와 물에 비친 모습에 쓴다 */
  still: () => IInk[];
  /** 지도처럼 멈춘 그림만 필요한 곳에 넣을 그림 */
  node?: () => ReactNode;
  /** 그림에서 가장 높은 데까지의 높이. 하트가 이 위에서 떠오른다 */
  tall: number;
  /** 그림의 왼쪽 끝과 오른쪽 끝 */
  span: readonly [left: number, right: number];
  /** 발밑 그늘의 [가운데 x, 반지름]. 물에 떠 있는 것처럼 비우면 그리지 않는다 */
  shadow?: readonly [x: number, reach: number];
  /** 물에 잠긴 동물 둘레에 이는 잔물결의 [가운데 x, 가로 반지름] */
  ripple?: readonly [x: number, reach: number];
  mind: Omit<IMindPlan, "seed" | "isStill">;
  /** 쓰다듬을 자리를 그림의 좌표로 적은 것 */
  touch?: Record<"head" | "back", readonly [x: number, y: number]>;
  /** 쓰다듬는 동안 머리와 등이 움직이는 관절. 손이 이것을 따라간다 */
  limbs?: (mood: IMood) => Record<"head" | "back", TLimb>;
  draw: (pen: TPen, mood: IMood, gait?: IGait) => void;
}
