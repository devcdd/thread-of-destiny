/** 화면 크기. 모두 CSS px이다 */
export interface IView {
  width: number;
  height: number;
  /** 키보드에 가리지 않은 높이. 볼거리는 이 안에 놓는다 */
  visible: number;
  /** CSS px 하나에 그리는 픽셀 수 */
  ratio: number;
}

/** 효과 하나. 지난 시간(초)만으로 그려서 프레임이 빠져도 움직임이 느려지거나 어긋나지 않는다 */
export interface IScene {
  /** 초 */
  duration: number;
  /** 움직임 줄이기를 켠 기기에 한 장만 보여 줄 때의 시각(초) */
  stillAt: number;
  resize: (view: IView) => void;
  /** shade는 채팅을 덮은 정도다. 0이면 채팅만 보이고 1이면 장면만 보인다 */
  render: (time: number, shade: number) => void;
}

export const TAU = Math.PI * 2;
export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const lerp = (from: number, to: number, ratio: number) => from + (to - from) * ratio;
export const smooth = (from: number, to: number, value: number) => {
  const x = clamp((value - from) / (to - from));
  return x * x * (3 - 2 * x);
};
export const easeOut = (ratio: number, power = 3) => 1 - (1 - clamp(ratio)) ** power;
export const random = (min: number, max: number) => min + Math.random() * (max - min);
export const times = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, index) => make(index));

export type TRgb = readonly [number, number, number];
/** 시각마다 정해 둔 색 사이를 잇는다 */
export const keyed = (time: number, keys: readonly (readonly [number, TRgb])[]): TRgb => {
  const next = keys.findIndex(([at]) => at >= time);
  if (next === 0) return keys[0]![1];
  if (next < 0) return keys.at(-1)![1];
  const [from, to] = [keys[next - 1]!, keys[next]!];
  const ratio = smooth(from[0], to[0], time);
  return [lerp(from[1][0], to[1][0], ratio), lerp(from[1][1], to[1][1], ratio), lerp(from[1][2], to[1][2], ratio)];
};
