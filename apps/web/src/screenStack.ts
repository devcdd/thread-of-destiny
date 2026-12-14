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
  /** 이 화면을 떠날 때의 스크롤. 다시 보일 때 되돌린다 */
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

let swiping = false;

/** 밀어서 뒤로 가는 중인지. 그동안 화면을 붙잡아 창 스크롤이 0으로 읽힌다 */
export const isSwipingBack = () => swiping;
export const setSwipingBack = (value: boolean) => {
  swiping = value;
};
