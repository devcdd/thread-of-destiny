import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lazyScreen } from "./lazyScreen";

const mocks = vi.hoisted(() => ({ reload: vi.fn() }));
vi.mock("@/app/appVersion", () => ({ reloadForMissingFile: mocks.reload }));
vi.mock("@/app/router", () => ({ hasLeaveGuard: () => false }));
vi.mock("@/shared/lib/keyboard", () => ({ isTextField: () => false }));

const noop = () => undefined;
interface IQuery {
  error?: Error;
  isFetching: boolean;
  refetch: () => Promise<void>;
}

/** DOM이 없는 테스트라, 아무것도 그리지 않는 컴포넌트를 붙일 만큼만 흉내 낸다 */
const mount = async (load: () => Promise<() => null>) => {
  let query: IQuery | undefined;
  const Loaded = lazyScreen(load, loadState => {
    query = (loadState as ReactElement<{ query: IQuery }>).props.query;
    return null;
  });
  const ownerDocument = { nodeType: 9, addEventListener: noop, removeEventListener: noop, activeElement: null };
  const open = async () => {
    const root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener: noop, removeEventListener: noop, ownerDocument } as unknown as HTMLElement);
    await act(async () => root.render(createElement(Loaded)));
    return () => act(async () => root.unmount());
  };
  return { open, query: () => query! };
};
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  mocks.reload.mockReset().mockResolvedValue(false);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", { HTMLIFrameElement: class {}, addEventListener: noop, removeEventListener: noop, getSelection: () => null });
  vi.stubGlobal("document", { activeElement: null, addEventListener: noop, removeEventListener: noop });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("lazyScreen", () => {
  it("받기가 멈추면 실패로 알리고, 다시 시도하면 기다리지 않고 새로 불러온다", async () => {
    const load = vi.fn(() => new Promise<() => null>(noop));
    const { open, query } = await mount(load);
    await open();
    await pass(10_000);
    expect(query().error).toBeUndefined();
    await pass(6_000);
    expect(query().error).toBeInstanceOf(Error);
    expect(query().isFetching).toBe(false);
    mocks.reload.mockClear();
    await act(() => query().refetch());
    expect(mocks.reload).toHaveBeenCalledExactlyOnceWith({ isAsked: true });
  });

  it("멈춘 화면에 다시 들어오면 기다리지 않고 새로 불러온다", async () => {
    const { open } = await mount(() => new Promise(noop));
    const leave = await open();
    await pass(16_000);
    await leave();
    mocks.reload.mockClear();
    await open();
    expect(mocks.reload).toHaveBeenCalledExactlyOnceWith({ isAsked: true });
  });

  it("느려서 늦게 받은 것이면 실패로 알린 뒤에도 화면을 보여 준다", async () => {
    const Screen = vi.fn(() => null);
    const { open, query } = await mount(() => new Promise(done => setTimeout(() => done(Screen), 20_000)));
    await open();
    await pass(16_000);
    expect(query().error).toBeInstanceOf(Error);
    await pass(5_000);
    expect(Screen).toHaveBeenCalled();
  });
});
