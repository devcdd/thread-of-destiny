/**
 * 같은 코드는 언제 찍어도 같은 그림이 나오게 시각과 난수를 붙들어 둔다.
 * performance.now가 멈춰 있으면 한 프레임에 굽는 시간(gpu/sprite.ts의 BAKE_MS)도 다 쓰지 않아서 그림을 한 번에 다 굽는다
 */

const FIXED = new Date("2026-12-31T10:09:00+09:00").getTime();
const RealDate = Date;

/** 움직임 보기는 실제 속도로 돌려야 해서 붙들기 전의 시계를 남겨 둔다 */
export const real = { now: performance.now.bind(performance), frame: window.requestAnimationFrame.bind(window) };

let now = 0;
let seed = 1;
let waiting = new Map<number, FrameRequestCallback>();
let lastId = 0;

performance.now = () => now;
Math.random = () => {
  seed = (Math.imul(seed ^ (seed >>> 15), seed | 1) + 0x6d2b79f5) | 0;
  let t = seed;
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
window.requestAnimationFrame = callback => {
  waiting.set(++lastId, callback);
  return lastId;
};
window.cancelAnimationFrame = id => void waiting.delete(id);
window.Date = class extends RealDate {
  constructor(...args: [] | [string | number | Date]) {
    super(...((args.length ? args : [FIXED]) as [number]));
  }
  static now = () => FIXED;
} as DateConstructor;

// 돌린 시각은 GPU가 실제로 그리는 데 든 시간이 아니라서, 그대로 두면 gpu/pace.ts가 늦은 줄 알고 해상도를 낮춘다.
WebGL2RenderingContext.prototype.getSyncParameter = () => WebGL2RenderingContext.SIGNALED;

/** 앞에 그린 것이 뒤에 그리는 것의 난수를 바꾸지 않게, 칸이나 줄을 시작할 때마다 부른다 */
export const reseed = () => {
  seed = 20261231;
};

const FRAME_MS = 1000 / 60;

/** 멈춰 둔 시각을 앞으로 돌리면서 그 사이의 프레임을 돌린다 */
export const passTime = (ms: number) => {
  for (let left = ms; left > 0.001; left -= FRAME_MS) {
    now += Math.min(left, FRAME_MS);
    const due = waiting;
    waiting = new Map();
    for (const callback of due.values()) callback(now);
  }
};

/** 다 그릴 때까지 화면이 굳어 있지 않게 한 칸마다 쉰다 */
export const rest = () => new Promise<void>(resolve => setTimeout(resolve));
