/** 동작의 완급을 적는 도구. 동작마다 예비 동작과 본 동작, 여운의 길이를 다르게 적을 때 쓴다 */

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 0에서 1까지 가는 길의 완급. 0과 1에서는 그 값 그대로다 */
export type TEase = (v: number) => number;

/** 천천히 떠나서 천천히 멎는다 */
export const ease: TEase = v => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
/** 힘을 모았다가 나가듯 천천히 떠나서 빨라진다 */
export const easeIn: TEase = v => v * v * v;
/** 빠르게 떠나서 천천히 멎는다 */
export const easeOut: TEase = v => 1 - (1 - v) ** 3;
/** 조금 지나쳤다가 돌아온다 */
export const easeBack: TEase = v => 1 + 2.7 * (v - 1) ** 3 + 1.7 * (v - 1) ** 2;

export type TKey = readonly [at: number, value: number, easing?: TEase];

/** [때(초), 값, 그 값까지 가는 완급]을 때의 순서로 적은 열에서 t초의 값. 첫 때 전에는 첫 값, 마지막 때 뒤에는 마지막 값이다 */
export const track = (t: number, keys: readonly TKey[]) => {
  let [at, value] = keys[0]!;
  for (const [nextAt, nextValue, easing = ease] of keys) {
    if (t < nextAt) return value + (nextValue - value) * easing(clamp((t - at) / (nextAt - at || 1), 0, 1));
    [at, value] = [nextAt, nextValue];
  }
  return value;
};

/** from초부터 seconds 동안 한 번 올라왔다 내려가는 힘. 가운데에서 1이다 */
export const pulse = (t: number, from: number, seconds: number) => Math.sin(clamp((t - from) / seconds, 0, 1) * Math.PI) ** 2;

export interface ISpring {
  p: number;
  v: number;
}

/** hz만큼 빠르게 target으로 간다. zeta가 1보다 작으면 지나쳤다 돌아오며 출렁인다 */
export const springTo = (s: ISpring, target: number, hz: number, zeta: number, dt: number) => {
  const w = hz * Math.PI * 2;
  // 반만 앞질러 계산해서 프레임이 끊겨 dt가 커져도 튀지 않는다.
  const f = 1 + 2 * dt * zeta * w;
  const det = 1 / (f + dt * dt * w * w);
  const p = (f * s.p + dt * s.v + dt * dt * w * w * target) * det;
  s.v = (s.v + dt * w * w * (target - s.p)) * det;
  s.p = p;
};
