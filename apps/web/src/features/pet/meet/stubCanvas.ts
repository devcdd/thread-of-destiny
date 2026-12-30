import { vi } from "vitest";

/** 테스트에서 쓰는 빈 canvas. 무엇을 그려도 아무 일도 하지 않는다 */
export const stubCanvas = (): HTMLCanvasElement => {
  const anything: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : anything), apply: () => anything });
  const ctx = new Proxy({} as Record<string | symbol, unknown>, { get: (kept, key) => (key in kept ? kept[key] : anything) });
  return { width: 0, height: 0, style: {}, getContext: () => ctx } as unknown as HTMLCanvasElement;
};

/** canvas를 만들고 글꼴을 묻는 코드가 브라우저 없이도 돌게 한다. vi.unstubAllGlobals로 되돌린다 */
export const stubPage = () => {
  vi.stubGlobal("document", { createElement: stubCanvas });
  vi.stubGlobal("getComputedStyle", () => ({ fontFamily: "sans-serif" }));
};
