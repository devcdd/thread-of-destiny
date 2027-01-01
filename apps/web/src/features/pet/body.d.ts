/** 그림판의 가운데 x와 발바닥 y, 머리카락을 뺀 정수리 y */
export const CX: number;
export const GROUND: number;
export const CROWN: number;

/** 몸 치수. 이름의 뜻은 body.js의 M에 적혀 있다 */
export const M: Readonly<
  Record<
    | "h" | "a" | "chin" | "round" | "nl" | "nw" | "ys" | "sw" | "torso" | "yw" | "yh" | "yc" | "ww" | "hw" | "L"
    | "ua" | "ea" | "wr" | "ease" | "ex" | "ye" | "wx" | "ywr" | "armL" | "hl" | "hd"
    | "hipX" | "th" | "kn" | "cf" | "an" | "kx" | "yk" | "ax" | "ya" | "footH" | "ew" | "eh" | "ecx" | "ecy",
    number
  >
>;

export const hy: (k: number) => number;
export const q: (dx: number, y: number) => string;

type TPoint = readonly [number, number];
export type TArmPose = "down" | "hold" | "front" | "nibble";

export const HEAD_CENTER: TPoint;
export const NECK: TPoint;
/** 왼쪽 어깨 관절과 팔꿈치. 오른쪽은 뒤집어 쓴다 */
export const SHOULDER: TPoint;
export const ELBOW: TPoint;
export const ARM_POSES: Readonly<Record<TArmPose, { elbow: TPoint; wrist: TPoint }>>;
/** 자세마다 왼손 가운데가 놓이는 자리 */
export const HANDS: Readonly<Record<TArmPose, TPoint>>;
export const HOLD_HAND: TPoint;
export const FRONT_HAND: TPoint;
export const NIBBLE_HAND: TPoint;
export const ITEM_SCALE: number;
export const FRONT_CENTER: TPoint;
export const NIBBLE_AT: TPoint;
/** 왼눈 가운데 */
export const EYE: TPoint;
export const BROW_Y: number;
export const NOSE_Y: number;
export const MOUTH_Y: number;
export const CHEEK: TPoint;
export const EAR: TPoint;
export const SEAT_FROM: number;
export const SEAT_FOLD: number;
export const SEAT_DROP: number;
export const KNEEL_DROP: number;
