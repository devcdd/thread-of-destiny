// 프레임 키트는 SVG 문자열을 만드는 JS라서, 화면이 쓰는 것만 타입을 적어 둔다.

export type TLayoutId = "s4" | "q4" | "g6" | "g9";

export interface ILayout {
  label: string;
  w: number;
  h: number;
  cols: number;
  rows: number;
}

/** 프레임에 찍히는 글. line이 null이면 프레임마다 정한 기본 글(대개 두 사람 이름), 빈 문자열이면 그 줄을 뺀다. sub가 빈 문자열이면 날짜 줄을 뺀다 */
export interface IFrameText {
  a: string;
  b: string;
  date: string;
  line: string | null;
  sub: string;
}

export interface IFrameTone {
  name: string;
  [key: string]: unknown;
}

export interface IFrame {
  id: string;
  name: string;
  group: string;
  fonts: string[];
  tones: IFrameTone[];
  about?: string;
}

/** 사진 한 칸. clip은 그 칸을 자르는 path 데이터고, rot은 칸 가운데를 축으로 돌리는 각도(도)다 */
export interface IFrameSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  clip: string;
}

/** back과 front 사이에 사진을 끼우면 한 장이 된다. photo가 "gray"면 사진을 흑백으로 넣는다 */
export interface IDrawnFrame {
  w: number;
  h: number;
  defs: string;
  back: string;
  front: string;
  slots: IFrameSlot[];
  photo?: "gray" | "";
}

export const LAYOUTS: Record<TLayoutId, ILayout>;
export const GROUPS: { id: string; name: string; note: string }[];
export const FRAMES: IFrame[];
/** uid는 한 화면에 여러 장을 그릴 때 defs의 id가 겹치지 않게 붙이는 접두사다 */
export function drawFrame(frame: IFrame, layoutId: TLayoutId, opts: { tone?: number; text: IFrameText; uid?: string }): IDrawnFrame;
