import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createActor } from "@/features/pet/actor";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { createMeetPainter, type IGpuShot, type IMeetFrame, type IShownActor } from "./meetPainter";
import type { ICover } from "./reliefLight";
import { stubCanvas, stubPage } from "./stubCanvas";

beforeEach(stubPage);
afterEach(() => vi.unstubAllGlobals());

const shownAt = (ground: number, isMine: boolean): IShownActor => ({ actor: createActor({ x: 200, ground }), spec: sanitizeCharacter(undefined), name: isMine ? "나" : "상대", isMine });

describe("createMeetPainter", () => {
  it("캐릭터 앞뒤에 놓인 것을 위 canvas에 겹쳐 그리지 않고, 뒤에 선 캐릭터만 가리게 한다", () => {
    const [canvas, top] = [stubCanvas(), stubCanvas()];
    const front = top.getContext("2d");
    const [behind, ahead] = [shownAt(600, false), shownAt(640, true)];
    const drawn: unknown[] = [];
    const between = (ctx: CanvasRenderingContext2D) => {
      drawn.push(ctx);
      ctx.stroke();
    };
    let covers: ReadonlyMap<IShownActor, ICover> | undefined;
    const shot: IGpuShot = { actors: new Set([behind, ahead]), hasRoom: false, hasCast: true, finish: (_, __, next) => (covers = next) };
    const painter = createMeetPainter(canvas);
    painter.setGpu({ canvas: stubCanvas(), top, resize() {}, draw: () => shot });
    const nothing = () => {};
    painter.draw({
      zoom: 1,
      ratio: 1,
      view: { left: 0, right: 400, top: 0, bottom: 800 },
      lean: 0,
      scene: {
        venue: { isHome: false, portals: [] },
        kiln: { follow: nothing },
        weather: "clear",
        when: "day",
        surface: "stone",
        drawBack: nothing,
        drawables: () => [{ ground: 620, draw: between }],
        drawFront: nothing,
        drawLights: nothing,
        glows: () => [],
      },
      actors: [ahead, behind],
      marks: { draw: nothing },
      footsteps: { draw: nothing },
      umbrellas: { drawables: () => [], keepDry: nothing, topOf: nothing },
      flights: { drawables: () => [] },
      time: 0,
      darkness: 0,
      title: "시장",
      partnerName: "상대",
      isStill: true,
    } as unknown as IMeetFrame);

    expect(drawn).toContain(canvas.getContext("2d"));
    expect(drawn).not.toContain(front);
    expect(covers?.get(behind)?.sketches).toEqual([between]);
    expect(covers?.get(ahead)?.sketches).toEqual([]);
  });

  it("사진으로 담을 때 화소 수가 다른 canvas도 같은 네모를 겹친다", () => {
    const sized = (width: number, height: number) => Object.assign(stubCanvas(), { width, height });
    const [canvas, webgl, top] = [sized(780, 1688), sized(390, 844), sized(780, 1688)];
    const painter = createMeetPainter(canvas);
    painter.setGpu({ canvas: webgl, top, resize() {}, draw: () => ({}) as IGpuShot });
    const drawImage = vi.fn();
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage }) }) });

    painter.capture({ left: 20, top: 200, width: 600, height: 800 }, 400);
    expect(drawImage.mock.calls).toEqual([
      [canvas, 20, 200, 600, 800, 0, 0, 300, 400],
      [webgl, 10, 100, 300, 400, 0, 0, 300, 400],
      [top, 20, 200, 600, 800, 0, 0, 300, 400],
    ]);
  });
});
