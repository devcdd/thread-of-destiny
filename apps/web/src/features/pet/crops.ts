import { CROWN, CX, EYE, FRONT_CENTER, GROUND, HOLD_HAND, M, MOUTH_Y } from "./body.js";

/** 멈춘 캐릭터 그림에서 잘라 보일 자리. 몸 치수(body.js)에서 셈해서 몸이 바뀌면 같이 따라간다 */

/** 그림판 좌표의 left, top, width, height */
export type TView = readonly [left: number, top: number, width: number, height: number];

const { h, chin, ys, yc } = M;
/** 모자와 솟은 머리카락이 정수리 위로 나오는 만큼 */
const HEADROOM = h * 0.6;

const rounded = (v: number) => Math.round(v * 10) / 10;
const between = (top: number, bottom: number) => ({ y: (top + bottom) / 2, size: bottom - top });
/** (x, y)를 가운데 둔 칸. size는 높이고 aspect는 폭을 높이로 나눈 값이다 */
const viewAt = (x: number, y: number, size: number, aspect = 1): TView => [rounded(x - (size * aspect) / 2), rounded(y - size / 2), rounded(size * aspect), rounded(size)];

/** SVG viewBox와 Character의 crop에 쓰는 글자 */
export const cropOf = (view: TView) => view.join(" ");

/** 입는 것과 얼굴의 부위마다 칸에 담을 가운데와 높이 */
const SPOTS = {
  hair: { x: CX, ...between(CROWN - h * 0.46, chin + h * 0.1) },
  // 가장 긴 뒷머리(긴 머리, 웨이브)가 허리께까지 내려와서 칸을 거기까지 잡는다
  back: { x: CX, ...between(CROWN - h * 0.46, chin + h * 1.08) },
  eyes: { x: CX, y: EYE[1], size: h * 0.84 },
  mouth: { x: CX, y: MOUTH_Y, size: h * 0.48 },
  hat: { x: CX, ...between(CROWN - HEADROOM, chin + h * 0.12) },
  glasses: { x: CX, y: EYE[1], size: h * 1.08 },
  top: { x: CX, ...between(ys - h * 0.18, yc + h * 0.42) },
  bottom: { x: CX, ...between(yc - h * 0.28, GROUND + 2) },
  shoes: { x: CX, ...between(GROUND + 3 - h, GROUND + 3) },
  // 가슴받이까지 보여야 바지와 가려진다.
  overall: { x: CX, ...between(ys + h * 0.2, GROUND + 2) },
  // 얼굴과 오른손 사이를 가운데 둔다. 손에 든 것은 손 위로 솟고 풍선이 가장 높다.
  hand: { x: CX + M.sw * 0.8, ...between(HOLD_HAND[1] - h * 1.06, HOLD_HAND[1] + h * 0.49) },
  front: { x: CX, y: FRONT_CENTER[1], size: h * 1.35 },
};
export type TSpot = keyof typeof SPOTS;

export const bottomSpotOf = (name: string): TSpot => (name === "overall" ? "overall" : "bottom");

/** 부위 하나가 차는 칸 */
export const spotCrop = (spot: TSpot, aspect = 1) => {
  const { x, y, size } = SPOTS[spot];
  return cropOf(viewAt(x, y, size, aspect));
};

/** 온몸. 엎어진 몸과 손에 든 것, 모자까지 들어온다 */
export const WHOLE_VIEW: TView = [-10, -44, 220, 264];
const ASPECT = WHOLE_VIEW[2] / WHOLE_VIEW[3];

const face = between(CROWN - h * 0.43, chin + h * 0.1);
/** 동그라미에 넣는 얼굴 */
export const FACE_VIEW = viewAt(CX, face.y, face.size);

const mood = between(CROWN - h * 0.38, chin + h * 0.16);
/** 기분 표정을 보여 주는 얼굴. 둘레에 뜨는 땀과 불꽃이 들어오게 옆이 넓다 */
export const MOOD_VIEW = viewAt(CX, mood.y, mood.size, 16 / 15);

// 옆으로 가장 부푼 글램펌이 잘리지 않는 폭이 나오는 높이다
const bust = between(CROWN - HEADROOM, ys + h * 0.48);
/** 머리와 어깨. 온몸을 넣으면 얼굴을 알아볼 수 없는 지도 핀과 위젯에 쓴다. 위젯이 온몸 그림의 자리에 그대로 넣어서 비율이 WHOLE_VIEW와 같다 */
export const BUST_VIEW = viewAt(CX, bust.y, bust.size, ASPECT);

/** 엎어진 몸. BUST_VIEW와 같은 자리에 바꿔 넣는다 */
export const COLLAPSED_VIEW = viewAt(CX, GROUND + h * 0.1 - h * 1.4, h * 2.8, ASPECT);
