import { createContext, useContext } from "react";

/**
 * 뒤로 갈 화면을 지우지 않고 숨겨 두는 화면 스택. 뒤로 가면 숨김만 풀어서 다시 그리는 사이 빈 화면이 보이지 않는다.
 * depth는 router의 history.state.depth와 같다. 맨 끝이 지금 화면이다
 */
export interface IScreenEntry {
  id: number;
  /** 쿼리스트링까지 붙은 주소 */
  path: string;
  depth: number;
  /** 이 화면을 떠날 때의 스크롤. 다시 보일 때 되돌린다. 새로 만든 화면은 처음 보일 때 이 스크롤에서 시작한다 */
  scrollY: number;
}

/** 쌓아 두는 화면 수. 숨겨 둔 화면도 쿼리와 이펙트가 살아 있어서 너무 많이 두지 않는다 */
export const MAX_SCREENS = 6;

const pathnameOf = (path: string) => path.split("?")[0] ?? "";

/**
 * 주소가 바뀐 뒤의 스택. 앞으로 가면 지금 화면을 숨겨 쌓고, 쌓아 둔 화면으로 돌아오면 그 위를 버린다.
 * 같은 화면 안에서 쿼리스트링만 바뀌면 화면을 새로 만들지 않는다. 예전처럼 같은 화면이 새 주소를 받는다.
 * keep이 false인 화면은 숨겨 둘 수 없어서 떠날 때 버린다
 */
export const nextScreens = (
  stack: IScreenEntry[],
  { path, depth, leavingScrollY, newId, keep }: { path: string; depth: number; leavingScrollY: number; newId: number; keep: (path: string) => boolean },
): IScreenEntry[] => {
  const active = stack.at(-1);
  if (!active) return [{ id: newId, path, depth, scrollY: 0 }];
  if (active.path === path && active.depth === depth) return stack;
  const index = stack.findIndex(entry => entry.depth === depth && entry.path === path);
  if (index >= 0) return stack.slice(0, index + 1);
  const below = stack.slice(0, -1).filter(entry => entry.depth < depth);
  if (pathnameOf(active.path) === pathnameOf(path)) return [...below, { ...active, path, depth }];
  if (depth > active.depth && keep(active.path)) below.push({ ...active, scrollY: leavingScrollY });
  return [...below, { id: newId, path, depth, scrollY: 0 }].slice(-MAX_SCREENS);
};

/** 바로 앞 화면이 쌓여 있어서 밀어서 그 화면을 보여 줄 수 있는지 */
export const underScreenOf = (stack: IScreenEntry[]) => {
  const active = stack.at(-1);
  const under = stack.at(-2);
  return active && under && under.depth === active.depth - 1 ? under : undefined;
};

/** 숨겨 둔 화면이면 false다. 창 스크롤을 보는 머리 같은 것이 남의 스크롤에 반응하지 않게 한다 */
export const ScreenActiveContext = createContext(true);
export const useIsScreenActive = () => useContext(ScreenActiveContext);

let held = false;

/** 화면을 밀거나 미끄러뜨리느라 붙잡아 둔 동안인지. 그동안은 창 스크롤이 0으로 읽힌다 */
export const isScreenHeld = () => held;
export const setScreenHeld = (value: boolean) => {
  held = value;
};

interface IStackHandle {
  /** 지금 화면을 오른쪽으로 빼면서 돌아갈 수 있으면 그렇게 하고 true를 돌려준다 */
  slideBack: () => boolean;
  underPath: () => string | undefined;
}

let handle: IStackHandle | undefined;

/** ScreenStack이 화면을 쌓아 그리는 동안 건다 */
export const setStackHandle = (next: IStackHandle | undefined) => {
  handle = next;
};

/** 앞 화면으로 돌아간다. 앱에서 앞 화면이 쌓여 있으면 밀어서 뒤로 갈 때처럼 지금 화면이 오른쪽으로 빠진다 */
export const goBack = () => {
  if (!handle?.slideBack()) history.back();
};

/** 뒤로 가면 나올 바로 앞 화면의 주소. 쌓아 둔 화면이 없으면 undefined다 */
export const underPath = () => handle?.underPath();

let upwardPath: string | undefined;

/** 지금 화면을 path로 바꿔치기해서 윗 단계로 올라간다고 알린다. 바뀐 화면은 앞으로 들어오지 않고 뒤로 갈 때처럼 왼쪽에서 나온다 */
export const markUpward = (path: string) => {
  upwardPath = path;
};

/** 방금 보이게 된 path가 markUpward로 알린 화면인지. 화면이 바뀔 때마다 한 번 보고 지워서, 옮기지 못한 알림이 다음 화면에 남지 않는다 */
export const takeUpward = (path: string) => {
  const isUpward = upwardPath === path;
  upwardPath = undefined;
  return isUpward;
};

/** path로 올라갈 때 바로 앞 화면이 그 주소면 뒤로 가고, 아니면 지금 기록을 그 주소로 바꾼다 */
export const upwardMoveOf = (path: string, under: string | undefined) => (under === path ? "back" : "replace");

/** to가 from의 윗 단계 주소인지. 머리의 뒤로 가기 버튼이 윗 단계를 새로 열 때는 화면이 앞으로 들어오는 것처럼 보이면 안 된다 */
export const isUpward = (from: string, to: string) => {
  const parent = pathnameOf(to).replace(/\/$/, "");
  return pathnameOf(from).startsWith(`${parent}/`);
};

export interface ISwipeSample {
  x: number;
  t: number;
}

/** 왼쪽 끝에서 이만큼(px) 안쪽에서 시작한 터치만 뒤로 가기로 본다 */
export const SWIPE_BACK_EDGE = 24;

/** 손을 떼기 직전 이 시간(ms) 안의 움직임만 속도로 친다 */
export const VELOCITY_WINDOW = 100;

/** 손을 뗄 때의 가로 속도(px/ms). 뗀 시각까지로 나눠서, 멈췄다가 떼면 0에 가깝다 */
export const swipeVelocity = (samples: ISwipeSample[], endTime: number) => {
  const recent = samples.filter(sample => endTime - sample.t <= VELOCITY_WINDOW);
  const first = recent[0];
  const last = recent.at(-1);
  if (!first || !last || endTime <= first.t) return 0;
  return (last.x - first.x) / (endTime - first.t);
};

/**
 * 화면이 옆으로 움직이는 빠르기와 손을 뗐을 때 뒤로 갈지 정하는 기준. 웹이 직접 옮길 때도 쓰고,
 * 앱(apps/ios의 ScreenSlide.swift)이 옮길 때도 같은 값으로 움직이게 state의 motion으로 보낸다. 여기만 고치면 앱도 따라온다
 */
export const SLIDE_MOTION = {
  /** 버튼으로 화면이 들어오고 나갈 때 걸리는 시간 */
  slideMs: 420,
  /** 손을 뗀 뒤 남은 거리를 가는 시간의 아래쪽 끝. 아무리 세게 밀어도 이보다 빨리 끝나지 않는다 */
  shortestMs: 160,
  /** 손을 뗀 자리가 끝에 닿아 있을 때 걸리는 시간. 멀수록 slideMs에 가까워진다 */
  settleBaseMs: 200,
  /** cubic-bezier의 네 값. iOS 화면 전환처럼 빠르게 출발해서 길게 멎는다 */
  easing: [0.32, 0.72, 0, 1],
  /** 밑에 깔린 앞 화면은 지금 화면보다 덜 움직여서 iOS처럼 뒤에서 따라 나온다 */
  underShift: 0.3,
  /** 속도는 오른쪽으로 잰 px/ms다. rejectVelocity보다 빠르게 왼쪽으로 튕기면 돌아가지 않고, flingVelocity보다 빠르게 밀면 flingDistance(px)만 넘어도 돌아간다. 그 밖에는 화면 너비의 distanceRatio를 넘겨야 돌아간다 */
  back: { rejectVelocity: -0.25, flingVelocity: 0.4, flingDistance: 20, distanceRatio: 0.35 },
};

/** 손을 뗐을 때 뒤로 갈지. 왼쪽으로 되돌려 튕기면 얼마나 밀었든 제자리로 돌아간다 */
export const decidesBack = (x: number, velocity: number, width: number) => {
  const { rejectVelocity, flingVelocity, flingDistance, distanceRatio } = SLIDE_MOTION.back;
  if (velocity < rejectVelocity) return false;
  if (velocity > flingVelocity) return x > flingDistance;
  return x > width * distanceRatio;
};

export const SLIDE_MS = SLIDE_MOTION.slideMs;
export const SLIDE_EASING = `cubic-bezier(${SLIDE_MOTION.easing.join(", ")})`;
// SLIDE_EASING이 출발할 때의 기울기. 걸리는 시간을 남은 거리의 이 배수를 속도로 나눈 값으로 주면 손을 뗀 속도 그대로 이어진다.
const EASING_START_SLOPE = SLIDE_MOTION.easing[1]! / SLIDE_MOTION.easing[0]!;

/** 손을 뗀 뒤 남은 거리(px)를 가는 시간(ms). speed는 가는 쪽으로 잰 손 속도(px/ms)이고, 반대쪽이면 0 이하다 */
export const settleMs = (distance: number, speed: number, width: number) => {
  const { slideMs, shortestMs, settleBaseMs } = SLIDE_MOTION;
  const longest = settleBaseMs + (slideMs - settleBaseMs) * Math.min(1, distance / width);
  if (speed <= 0) return Math.round(longest);
  return Math.round(Math.min(longest, Math.max(shortestMs, (EASING_START_SLOPE * distance) / speed)));
};
