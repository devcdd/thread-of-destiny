/** 가만히 있을 때의 실. 움직임 줄이기를 켠 사람에게는 이 곡선만 보여 준다 */
export const THREAD_PATH = "M12 20 C 40 4, 60 36, 80 20 S 120 4, 148 20";

interface IPoint {
  x: number;
  y: number;
}

// THREAD_PATH를 3차 베지어 둘로 푼 것. S의 첫 제어점은 앞 곡선의 둘째 제어점(60,36)을 (80,20)에 대칭한 (100,4)다.
const CURVES: readonly (readonly [IPoint, IPoint, IPoint, IPoint])[] = [
  [
    { x: 12, y: 20 },
    { x: 40, y: 4 },
    { x: 60, y: 36 },
    { x: 80, y: 20 },
  ],
  [
    { x: 80, y: 20 },
    { x: 100, y: 4 },
    { x: 120, y: 4 },
    { x: 148, y: 20 },
  ],
];
const SAMPLES_PER_CURVE = 16;

const bezier = ([p0, p1, p2, p3]: readonly [IPoint, IPoint, IPoint, IPoint], t: number): IPoint => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
};

/** 실 위의 점들. 양 끝 점은 두 사람 동그라미에 묶여 움직이지 않는다 */
export const REST_POINTS: readonly IPoint[] = [
  CURVES[0]![0],
  ...CURVES.flatMap(curve => Array.from({ length: SAMPLES_PER_CURVE }, (_, index) => bezier(curve, (index + 1) / SAMPLES_PER_CURVE))),
];
const COUNT = REST_POINTS.length;

// 살랑거림의 크기(viewBox 단위)와 물결 길이. 1px 남짓이라 가만히 보면 겨우 알아챌 정도다.
export const SWAY_AMPLITUDE = 0.6;
const SWAY_WAVE = 0.12;
export const SWAY_PERIOD_S = 6;
const SWAY_FRAMES = 24;

const round = (value: number) => Math.round(value * 100) / 100;

/** 물결이 phase(라디안)만큼 흘렀을 때 각 점이 위아래로 벗어난 정도 */
export const swayOffsets = (phase: number) =>
  REST_POINTS.map((_, index) => SWAY_AMPLITUDE * Math.sin(phase - index * SWAY_WAVE) * Math.sin((Math.PI * index) / (COUNT - 1)));

/** 점들을 지나는 매끈한 곡선. Catmull-Rom을 3차 베지어로 바꿔 그린다 */
export const swayPath = (phase: number) => {
  const offsets = swayOffsets(phase);
  const at = (index: number): IPoint => {
    const clamped = Math.min(COUNT - 1, Math.max(0, index));
    const rest = REST_POINTS[clamped]!;
    return { x: rest.x, y: rest.y + offsets[clamped]! };
  };
  let d = `M${round(at(0).x)} ${round(at(0).y)}`;
  for (let index = 0; index < COUNT - 1; index++) {
    const p0 = at(index - 1);
    const p1 = at(index);
    const p2 = at(index + 1);
    const p3 = at(index + 2);
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(p2.x)} ${round(p2.y)}`;
  }
  return d;
};

/**
 * 한 바퀴 동안의 곡선들을 SVG animate의 values 꼴(;로 이음)로 미리 만든다. 처음과 끝이 같아서 이어 돌려도 끊기지 않는다.
 * 브라우저가 프레임 사이를 이어 그려서 JS가 매 프레임 계산하지 않는다
 */
export const SWAY_VALUES = Array.from({ length: SWAY_FRAMES + 1 }, (_, frame) => swayPath((frame / SWAY_FRAMES) * Math.PI * 2)).join(";");
