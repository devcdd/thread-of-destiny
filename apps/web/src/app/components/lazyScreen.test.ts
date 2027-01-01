import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lazyScreen } from "./lazyScreen";

// appVersion은 불러올 때 버전을 읽어 둬서 import보다 먼저 정한다.
vi.hoisted(() => vi.stubEnv("VITE_APP_VERSION", "old"));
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
const slowly = (Screen: () => null, ms: number) => () => new Promise<() => null>(done => setTimeout(() => done(Screen), ms));
const reload = vi.fn();
/** 서버에 배포된 버전 */
let latest: string;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  reload.mockReset();
  latest = "old";
  const saved = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("fetch", async () => Response.json({ version: latest }));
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
    const { open, query } = await mount(() => new Promise(noop));
    await open();
    await pass(10_000);
    expect(query().error).toBeUndefined();
    await pass(6_000);
    expect(query().error).toBeInstanceOf(Error);
    expect(query().isFetching).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    await act(() => query().refetch());
    expect(reload).toHaveBeenCalledOnce();
  });

  it("멈춘 화면에 다시 들어오면 기다리지 않고 새로 불러온다", async () => {
    const { open } = await mount(() => new Promise(noop));
    const leave = await open();
    await pass(16_000);
    await leave();
    expect(reload).not.toHaveBeenCalled();
    await open();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("느려서 늦게 받은 것이면 실패로 알린 뒤에도 화면을 보여 준다", async () => {
    const Screen = vi.fn(() => null);
    const { open, query } = await mount(slowly(Screen, 20_000));
    await open();
    await pass(16_000);
    expect(query().error).toBeInstanceOf(Error);
    await pass(5_000);
    expect(Screen).toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("다시 시도해서 새로 연 문서에서 또 멈춰도 저절로 새로 불러오지 않는다", async () => {
    const first = await mount(() => new Promise(noop));
    const leave = await first.open();
    await pass(16_000);
    await act(() => first.query().refetch());
    await leave();
    expect(reload).toHaveBeenCalledOnce();

    // 새 문서는 모듈의 상태가 처음으로 돌아가서 화면을 새로 만든 것과 같다.
    const second = await mount(() => new Promise(noop));
    await second.open();
    await pass(60_000);
    expect(reload).toHaveBeenCalledOnce();
    expect(second.query().error).toBeInstanceOf(Error);
    expect(second.query().isFetching).toBe(false);
  });

  it("배포로 파일이 사라졌으면 한 번만 저절로 새로 불러온다", async () => {
    latest = "new";
    const gone = () => Promise.reject(new TypeError("Failed to fetch dynamically imported module"));
    const first = await mount(gone);
    const leave = await first.open();
    await pass(0);
    expect(reload).toHaveBeenCalledOnce();
    expect(first.query().error).toBeUndefined();
    await leave();

    const second = await mount(gone);
    await second.open();
    await pass(0);
    expect(reload).toHaveBeenCalledOnce();
    expect(second.query().error).toBeInstanceOf(Error);
  });
});
