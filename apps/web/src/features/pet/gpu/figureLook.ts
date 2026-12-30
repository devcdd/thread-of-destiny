/** 캐릭터를 손그림처럼 비추는 값. 움직이는 캐릭터의 셰이더(figureShaders)와 멈춘 그림(figureLight)이 같이 써서 화면마다 그림체가 갈리지 않는다 */

/** 바깥선의 굵기(그림 칸) */
export const FIGURE_LINE = 1.8;

/** 면이 해를 보는 정도가 이 사이를 지나면 그늘에서 볕으로 바뀐다. 얼굴은 경계가 또렷하면 부풀린 굴곡의 모서리가 꺾여 보여서 넓게 푼다 */
export const TONES = { cloth: [0.22, 0.3], skin: [-0.05, 0.6] } as const;
/** 그늘에도 남는 볕 */
export const SHADE_SUN = 0.35;

/** 정수리에 긋는 윤기. 머리 가운데에서 반지름만큼 떨어진 호이고, 획마다 가운데 각과 양쪽으로 벌어지는 각(rad)을 적는다 */
export const SHINE = { x: 100, y: 86, radius: 55, half: 2, strokes: [[2.32, 0.4], [1.7, 0.04]] } as const;
export const SHINE_STRENGTH = 0.75;
