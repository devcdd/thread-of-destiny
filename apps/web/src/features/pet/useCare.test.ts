import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/client";
import type { IPet, TPetAction } from "./api";
import { ACTIONS } from "./careActions";
import { useCare } from "./useCare";

const mocks = vi.hoisted(() => ({ send: vi.fn(), toast: vi.fn(), onXp: (_action: string, _xp: number) => undefined as void }));
vi.mock("./mutations", () => ({
  useCarePetMutation: ({ onXp }: { onXp: typeof mocks.onXp }) => {
    mocks.onXp = onXp;
    return { mutateAsync: mocks.send };
  },
}));
vi.mock("./sound/player", () => ({ petSound: { play: () => undefined } }));
vi.mock("@/app/screenStack", () => ({ useIsScreenActive: () => true }));
vi.mock("@/shared/ui/Toast", () => ({ useToast: () => mocks.toast }));
vi.mock("@/shared/lib/haptics", () => ({ haptic: () => undefined }));

const infoOf = (action: TPetAction) => ACTIONS.find(each => each.action === action)!;
const pet = { stats: { fullness: 10, energy: 10, happiness: 10 }, waitSeconds: {}, devMode: true } as unknown as IPet;
const noop = () => undefined;

/** DOM이 없는 테스트라, 아무것도 그리지 않는 컴포넌트를 붙일 만큼만 흉내 낸다 */
const mount = async () => {
  const ownerDocument = { nodeType: 9, addEventListener: noop, removeEventListener: noop, activeElement: null };
  const root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener: noop, removeEventListener: noop, ownerDocument } as unknown as HTMLElement);
  let care!: ReturnType<typeof useCare>;
  const Probe = () => {
    care = useCare({ pet, loadedAt: 0, onLevelUp: noop });
    return null;
  };
  await act(async () => root.render(createElement(Probe)));
  return { now: () => care, unmount: () => act(async () => root.unmount()) };
};

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", { HTMLIFrameElement: class {}, matchMedia: () => ({ matches: false }), addEventListener: noop, removeEventListener: noop, getSelection: () => null, setInterval, clearInterval, setTimeout, clearTimeout });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: noop, removeEventListener: noop });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("앞서 한 돌보기가 늦게 실패했을 때", () => {
  const failLate = async (error: Error) => {
    let fail!: (error: Error) => void;
    mocks.send.mockReturnValueOnce(new Promise((_, reject) => (fail = reject))).mockResolvedValue({});
    const { now, unmount } = await mount();
    await act(async () => void now().care(infoOf("feed")));
    await pass(infoOf("feed").ms + 50);
    expect(now().reaction).toBeUndefined();
    await act(async () => void now().care(infoOf("hug")));
    await act(async () => fail(error));
    return { now, unmount };
  };

  it("지금 하는 돌보기의 반응과 수치를 끊지 않는다", async () => {
    const { now, unmount } = await failLate(new Error("연결하지 못했어요"));
    expect(now().reaction?.info.action).toBe("hug");
    expect(now().gain?.action).toBe("hug");
    expect(mocks.toast).toHaveBeenCalledWith("연결하지 못했어요", "error");
    await unmount();
  });

  it("거절하는 말 때문에 지금 반응이 끝나지 않고 남지 않는다", async () => {
    const { now, unmount } = await failLate(new ApiError(409, "아직 배불러요"));
    expect(now().reaction?.info.action).toBe("hug");
    await pass(infoOf("hug").ms + 50);
    expect(now().reaction).toBeUndefined();
    await unmount();
  });
});

describe("방금 한 돌보기가 거절당했을 때", () => {
  it("반응을 거두고 캐릭터가 까닭을 말한다", async () => {
    mocks.send.mockRejectedValueOnce(new ApiError(409, "아직 배불러요"));
    const { now, unmount } = await mount();
    await act(async () => void now().care(infoOf("feed")));
    expect(now().reaction).toBeUndefined();
    expect(now().busyLine).toBe("아직 배불러요");
    await unmount();
  });
});

describe("돌보기를 누르자마자 다른 화면으로 옮겼을 때", () => {
  it("늦게 온 애정 수치를 옮긴 화면의 캐릭터 위에 띄우지 않는다", async () => {
    mocks.send.mockReturnValue(new Promise(() => undefined));
    const { now, unmount } = await mount();
    await act(async () => void now().care(infoOf("feed")));
    await act(async () => now().clear());
    await act(async () => mocks.onXp("feed", 10));
    expect(now().gain).toBeUndefined();
    await unmount();
  });

  it("돌아와서 다시 돌보면 수치를 띄운다", async () => {
    mocks.send.mockReturnValue(new Promise(() => undefined));
    const { now, unmount } = await mount();
    await act(async () => now().clear());
    await act(async () => void now().care(infoOf("hug")));
    await act(async () => mocks.onXp("hug", 10));
    expect(now().gain).toMatchObject({ action: "hug", xp: 10 });
    await unmount();
  });
});
