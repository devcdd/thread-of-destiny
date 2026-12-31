import { createElement } from "react";
import { bakeLater, fitCanvas, whenSeen } from "./bakeQueue";
import { Floor, ROOM_LIFT, Wall } from "./components/Scenery";
import { CURTAINS, FLOORS, WALLS, type IHome } from "./home";
import { drawInks, inkOfNode } from "./ink";
import type { THomeItems } from "./api";
import { furnishedOf, HOME_ROOM, homeSpotOf, itemsIn } from "./room/homePlan";
import { artOf, linesOf } from "./room/roomArt";
import { settle } from "./room/roomPlan";
import { drawItem, sculptItem, shadeUnder, type IItem, type TLayer } from "./stageRoom";
import { drawSunPatch, drawWindow, hasWindowArt, windowArtOf } from "./windowArt";

/** 상점과 집 꾸미기 칸에 넣는 방 그림. 살아 움직이는 방과 같은 조각을 굽고 같은 쪽에서 빛을 비춘다 */

const PIECE_LIMIT = 60;
/** 뒤에서부터 그리는 순서 */
const LAYERS: readonly TLayer[] = ["wall", "rug", "back", "floor", "ceiling"];
const FLOOR_TOP = 224 - ROOM_LIFT;
const WINDOW = { x: 81, y: 108 };
const pieces = new Map<string, ReturnType<typeof sculptItem>>();

const drawShell = (ctx: CanvasRenderingContext2D, home: IHome, [left, top, width, height]: readonly number[]) => {
  ctx.fillStyle = WALLS[home.wall].color;
  ctx.fillRect(left!, top!, width!, height!);
  drawInks(ctx, inkOfNode(createElement(Wall, { home }), { width: 3, wobble: 0.6 }));
  const light = ctx.createRadialGradient(WINDOW.x, WINDOW.y, 0, WINDOW.x, WINDOW.y, 300);
  light.addColorStop(0, "rgba(255, 243, 206, 0.36)");
  light.addColorStop(0.5, "rgba(255, 243, 206, 0.1)");
  light.addColorStop(1, "rgba(92, 58, 96, 0.14)");
  ctx.fillStyle = light;
  ctx.fillRect(left!, top!, width!, FLOOR_TOP - top!);
  const floor = inkOfNode(createElement(Floor, { y: FLOOR_TOP, ...FLOORS[home.floor] }), { width: 3, wobble: 0.8 });
  drawInks(ctx, floor);
  const under = ctx.createLinearGradient(0, FLOOR_TOP, 0, FLOOR_TOP + 130);
  under.addColorStop(0, "rgba(72, 46, 86, 0.2)");
  under.addColorStop(0.3, "rgba(72, 46, 86, 0.03)");
  under.addColorStop(1, "rgba(255, 240, 210, 0.16)");
  ctx.fillStyle = under;
  ctx.fillRect(left!, FLOOR_TOP, width!, Math.max(0, top! + height! - FLOOR_TOP));
};

/** 굽는 일을 조각마다 나눈다. step을 부를 때마다 한 조각을 굽고, 다 구우면 그리고 false를 준다 */
const homeArtJob = (canvas: HTMLCanvasElement, home: IHome, view: readonly number[], saved: THomeItems | undefined) => {
  const scale = canvas.width / view[2]!;
  const ratio = [1, 1.6, 2.4, 3.4].find(step => step >= scale * 0.94) ?? 4.4;
  const { color } = CURTAINS[home.curtain];
  const placed = settle(HOME_ROOM, itemsIn(furnishedOf(home, saved)))
    .map(at => ({ at, item: artOf(at.name)!, layer: HOME_ROOM.layerOf(at) }))
    .sort((a, b) => LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) || (a.layer === "back" || a.layer === "floor" ? a.at.ground - b.at.ground : 0));
  // 창문은 왼쪽에만 있어서 오른쪽을 비추는 칸에서는 굽지 않는다.
  const hasWindow = view[0]! < 140;
  const keyOf = (item: IItem) => `item ${item.name} ${ratio}`;

  const draw = () => {
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(scale, 0, 0, scale, -view[0]! * scale, -view[1]! * scale);
    ctx.imageSmoothingQuality = "high";
    drawShell(ctx, home, view);
    if (hasWindow) {
      drawWindow(ctx, windowArtOf(color, ratio), { kind: "clear", isNight: false, time: 0 });
      drawSunPatch(ctx);
    }
    for (const { at, item, layer } of placed) {
      if ((layer === "floor" || layer === "back") && at.on === undefined) shadeUnder(ctx, at.x, at.y - 2, at.width / 2, 0.8);
      const spot = homeSpotOf(at.name)!;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.scale(at.flip ? -at.k : at.k, at.k);
      ctx.translate(-spot.x, -spot.y);
      drawItem(ctx, { ...item, sprite: pieces.get(keyOf(item)) }, { time: 0, isNight: false, lines: linesOf(at.k), isFlipped: at.flip });
      ctx.restore();
    }
  };

  return {
    step: () => {
      if (hasWindow && !hasWindowArt(color, ratio)) {
        windowArtOf(color, ratio);
        return true;
      }
      const next = placed.find(({ item }) => !pieces.has(keyOf(item)))?.item;
      if (next) {
        pieces.set(keyOf(next), sculptItem(next, ratio));
        return true;
      }
      // 쓴 순서대로 다시 넣어서 오래 안 쓴 것부터 버린다.
      for (const { item } of placed) {
        const piece = pieces.get(keyOf(item))!;
        pieces.delete(keyOf(item));
        pieces.set(keyOf(item), piece);
      }
      draw();
      for (const [key, { image }] of pieces) {
        if (pieces.size <= PIECE_LIMIT) break;
        image.width = image.height = 0;
        pieces.delete(key);
      }
      return false;
    },
  };
};

/** 보이기 시작하면 방 그림을 굽는다. view는 방 그림에서 잘라 보일 자리(left, top, width, height)고, saved는 서버가 준 가구의 좌표다 */
export const mountHomeArt = (canvas: HTMLCanvasElement, home: IHome, view: readonly number[], saved?: THomeItems) =>
  whenSeen(canvas, () => {
    fitCanvas(canvas, 120, view);
    return [bakeLater(homeArtJob(canvas, home, view, saved).step)];
  });
