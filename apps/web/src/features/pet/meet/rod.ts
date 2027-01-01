import type { IPoint } from "@/features/pet/ink";

/**
 * 둘이 마주 보고 낚게 낚싯대를 놀 것의 가운데에서 양옆으로 이만큼씩 떨어뜨려 하나씩 세운다.
 * 아래 자리는 모두 오른쪽 낚싯대를 세운 데에서 잰 것이고, 왼쪽은 좌우를 뒤집어 쓴다
 */
export const ROD_APART = 80;
/** 낚싯대를 쓰는 쪽. 1이 오른쪽에 서서 왼쪽 물에 던진다 */
export type TRodSide = -1 | 1;
export const ROD_SIDES = [1, -1] as const satisfies TRodSide[];

/**
 * 낚싯대를 세운 자리. 그림(venueArtField의 RodStand)과 놀 것의 그림(venuePropsField의 fishing)과 안무(routines/fishing.ts)가 같이 쓴다.
 * 물과 찌는 늘 두 낚싯대 사이에 있다
 */
const BUTT = [32, -6] as const;
/** 세워 둔 낚싯대의 끝 */
export const ROD_TIP = [-58, -118] as const;
export const ROD_LONG = Math.hypot(ROD_TIP[0] - BUTT[0], ROD_TIP[1] - BUTT[1]);
/** 손잡이 끝에서 쥐는 데까지의 거리 */
const GRIP = 24;
const along = (out: number) => BUTT.map((from, i) => from + ((ROD_TIP[i]! - from) * out) / ROD_LONG) as [number, number];
/** 쥐는 자리와 물 쪽으로 기운 각(rad). butt은 쥔 데서 손잡이 끝까지다 */
export const RACK = { x: along(GRIP)[0], y: along(GRIP)[1], lean: Math.atan2(BUTT[0] - ROD_TIP[0], BUTT[1] - ROD_TIP[1]), butt: GRIP };
export const ROD_BUTT = BUTT;
/** 물에 떠 있는 찌 */
export const FLOAT = { x: -70, y: -50 } as const;
/** 물고기를 담는 양동이의 입구 */
export const BUCKET = { x: -32, y: -18 } as const;

/** 낚싯대를 쥔 안무가 프레임마다 넘기는 값(IMoves.tell). 길이는 모두 장소 좌표다 */
export type TFishingLine = {
  side: TRodSide;
  /** 낚은 물고기의 종류 */
  tint: number;
  /** 낚싯대 끝의 자리. 그릴 때 읽는다 */
  tip: () => IPoint;
  /** 물에 닿지 않은 줄이 늘어진 길이와 흔들리는 각(rad) */
  length: number;
  swing: number;
  /** 물에 있는 줄 끝의 자리와, 매달린 0에서 물에 뜬 1까지 */
  x: number;
  y: number;
  afloat: number;
  /** 날아가는 동안 떠오른 높이 */
  arc: number;
  /** 찌가 물속으로 들어간 깊이 */
  sink: number;
  slack: number;
  /** 1이면 낚아챈 뒤다 */
  struck: number;
  /** 1이면 물고기가 걸려 있다 */
  hooked: number;
  /** 물고기를 양동이에 놓은 뒤 지난 시간(초). 놓기 전에는 음수다 */
  poured: number;
};
