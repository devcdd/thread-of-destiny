import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCanvasPainter } from "@/features/pet/canvasPainter";
import { DEFAULT_HOME } from "@/features/pet/home";
import { stubCanvas, stubPage } from "@/features/pet/meet/stubCanvas";
import { venueOf } from "@/features/pet/meet/venues";
import { furnishedOf, HOME_ROOM, itemsIn } from "./homePlan";
import { createRoomPainter } from "./roomPainter";
import { EMPTY_ROOM } from "./roomPlan";
import { createHome } from "./roomScene";

vi.mock("@/features/pet/meet/sculpt", async load => ({
  ...(await load<object>()),
  sculpt: () => {
    const image = document.createElement("canvas");
    image.width = image.height = 40;
    return { box: { left: 0, top: 0, right: 40, bottom: 40 }, image };
  },
}));

const made: HTMLCanvasElement[] = [];
/** 아직 메모리를 쥐고 있는 canvas의 수 */
const held = () => made.filter(({ width, height }) => width * height > 0).length;

const SKY = { kind: "clear", night: false } as const;
const WORLD = { emit() {} } as never;
const pen = stubCanvas().getContext("2d")!;
const homeOf = (wall: "cream" | "mint") => {
  const home = furnishedOf({ ...DEFAULT_HOME, wall, furniture: ["tv", "plant"] }, null);
  return { look: home, items: itemsIn(home) };
};

beforeEach(() => {
  stubPage();
  for (const name of ["Path2D", "DOMMatrix"])
    vi.stubGlobal(name, function () {
      return pen;
    });
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = stubCanvas();
      made.push(canvas);
      return canvas;
    },
  });
  // 커튼과 햇살은 방을 가리지 않고 한 번만 구워 같이 쓴다. 먼저 구워 두고 세지 않는다.
  for (const ratio of [1, 2]) {
    const room = enter(ratio);
    room.drawBack(pen);
    room.release();
  }
  made.length = 0;
});
afterEach(() => vi.unstubAllGlobals());

const enter = (ratio = 1) => {
  const room = createRoomPainter(HOME_ROOM);
  room.set(homeOf("cream"), SKY, false);
  room.resize(ratio);
  return room;
};

describe("방의 구운 그림", () => {
  it("방을 떠나면 구운 그림을 모두 비우고, 다시 그리면 같은 수만큼 굽는다", () => {
    const room = enter();
    const full = held();
    expect(full).toBeGreaterThan(2);
    room.release();
    expect(held()).toBe(0);
    room.drawBack(pen);
    expect(held()).toBe(full);
  });

  it("배율을 바꾸거나 입체로 다시 구워도 앞의 그림을 쥐고 있지 않는다", () => {
    const room = enter();
    const full = held();
    room.resize(2);
    expect(held()).toBe(full);
    for (let i = 0; i < 4; i++) room.update(0.02, WORLD);
    expect(held()).toBe(full);
  });

  it("벽지를 바꾸면 흐려지는 동안만 앞의 벽을 남긴다", () => {
    const room = enter();
    const full = held();
    room.set(homeOf("mint"), SKY, true);
    room.set(homeOf("cream"), SKY, true);
    expect(held()).toBe(full + 2);
    for (let i = 0; i < 30; i++) room.update(0.02, WORLD);
    expect(held()).toBe(full);
  });

  it("GPU로 그리는 동안에는 구운 그림이 없다", () => {
    const room = enter();
    room.setBaked(false);
    room.drawBack(pen);
    expect(held()).toBe(0);
  });
});

describe("만나기의 집", () => {
  it("떠나면 벽과 가구까지 비운다", () => {
    const { look } = homeOf("cream");
    const scene = createHome(venueOf("myHome", { mine: look, partner: look, ours: EMPTY_ROOM }), look, SKY, true);
    scene.resize(1);
    expect(held()).toBeGreaterThan(2);
    scene.release();
    expect(held()).toBe(0);
  });
});

describe("canvas 2D로 그리는 쪽", () => {
  it("끄면 화면과 떠 둔 앞 장면을 비운다", () => {
    const canvas = stubCanvas();
    const painter = createCanvasPainter(canvas);
    painter.resize(300, 400);
    painter.keepScene();
    painter.keepScene();
    expect(held()).toBe(1);
    painter.destroy();
    expect(held()).toBe(0);
    expect(canvas.width * canvas.height).toBe(0);
  });
});
