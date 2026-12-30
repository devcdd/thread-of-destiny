import { createElement } from "react";
import { bakeLater, fitCanvas, whenSeen } from "./bakeQueue";
import { Floor, GLASS, ROOM_LIFT, Wall } from "./components/Scenery";
import { FROM_WINDOW } from "./gpu/light";
import { CURTAIN_ROD, curtainInks, WINDOW_FRAME } from "./gpu/props";
import { CURTAINS, FLOORS, WALLS, type IHome } from "./home";
import { drawInks, inkOfNode, type IInk } from "./ink";
import { sculpt } from "./meet/sculpt";
import { paintCloud, paintSky, paintSun } from "./meet/skyPainter";
import { artOf } from "./room/roomArt";
import { drawItem, sculptItem, shadeUnder, type IItem } from "./stageRoom";

/** 상점과 집 꾸미기 칸에 넣는 방 그림. 살아 움직이는 방과 같은 조각을 굽고 같은 쪽에서 빛을 비춘다 */

interface IPiece {
  left: number;
  top: number;
  width: number;
  height: number;
  image: HTMLCanvasElement;
}

const PIECE_LIMIT = 60;
const FLOOR_TOP = 224 - ROOM_LIFT;
const WINDOW = { x: 81, y: 108 };
const pieces = new Map<string, IPiece>();

const pieceOf = (inks: IInk[], ratio: number, roundness: number): IPiece => {
  const { box, image } = sculpt(inks, ratio, { sunFrom: FROM_WINDOW, roundness, isPlain: true });
  return { image, left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top };
};

const stamp = (ctx: CanvasRenderingContext2D, { image, left, top, width, height }: IPiece) => ctx.drawImage(image, left, top, width, height);

/** 창밖 하늘. 유리 모양으로 잘라 그린다 */
const drawGlass = (ctx: CanvasRenderingContext2D) => {
  ctx.save();
  ctx.clip(new Path2D(GLASS));
  ctx.translate(34, 62);
  ctx.scale(0.24, 0.24);
  const view = { left: -20, right: 420, top: -20, bottom: 420 };
  paintSky(ctx, view, 380, "day");
  paintSun(ctx, 318, 88, 0, false);
  paintCloud(ctx, 96, 250, 0.72, 1, "day");
  paintCloud(ctx, 300, 330, 0.6, 2, "day");
  ctx.restore();
};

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
const homeArtJob = (canvas: HTMLCanvasElement, home: IHome, view: readonly number[]) => {
  const scale = canvas.width / view[2]!;
  const ratio = [1, 1.6, 2.4, 3.4].find(step => step >= scale * 0.94) ?? 4.4;
  const { color } = CURTAINS[home.curtain];
  const placed = home.furniture.flatMap(name => artOf(name) ?? []);
  const needs = new Map<string, () => IPiece>();
  // 창문은 왼쪽에만 있어서 오른쪽을 비추는 칸에서는 굽지 않는다.
  if (view[0]! < 140) {
    needs.set(`frame ${ratio}`, () => pieceOf(WINDOW_FRAME, ratio, 6));
    needs.set(`curtain ${color} ${ratio}`, () => pieceOf(curtainInks(color), ratio, 9));
    needs.set(`rod ${ratio}`, () => pieceOf(CURTAIN_ROD, ratio, 5));
  }
  const windowKeys = [...needs.keys()];
  const keyOf = (item: IItem) => `item ${item.name} ${ratio}`;
  for (const item of placed) needs.set(keyOf(item), () => sculptItem(item, ratio));

  const draw = () => {
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(scale, 0, 0, scale, -view[0]! * scale, -view[1]! * scale);
    ctx.imageSmoothingQuality = "high";
    drawShell(ctx, home, view);
    if (windowKeys.length > 0) {
      drawGlass(ctx);
      for (const key of windowKeys) {
        ctx.save();
        ctx.shadowColor = "rgba(70, 40, 84, 0.34)";
        ctx.shadowBlur = 4 * scale;
        ctx.shadowOffsetX = 1.6 * scale;
        ctx.shadowOffsetY = 3 * scale;
        stamp(ctx, pieces.get(key)!);
        ctx.restore();
      }
    }
    for (const item of placed) {
      if (item.layer === "floor" || item.layer === "back") shadeUnder(ctx, (item.box.left + item.box.right) / 2, item.box.bottom - 2, (item.box.right - item.box.left) / 2, 0.8);
      drawItem(ctx, { ...item, sprite: pieces.get(keyOf(item)) }, { time: 0, isNight: false });
    }
  };

  return {
    step: () => {
      for (const [key, make] of needs)
        if (!pieces.has(key)) {
          pieces.set(key, make());
          return true;
        }
      // 쓴 순서대로 다시 넣어서 오래 안 쓴 것부터 버린다.
      for (const key of needs.keys()) {
        const piece = pieces.get(key)!;
        pieces.delete(key);
        pieces.set(key, piece);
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

/** 보이기 시작하면 방 그림을 굽는다. view는 방 그림에서 잘라 보일 자리(left, top, width, height)다 */
export const mountHomeArt = (canvas: HTMLCanvasElement, home: IHome, view: readonly number[]) =>
  whenSeen(canvas, () => {
    fitCanvas(canvas, 120, view);
    return [bakeLater(homeArtJob(canvas, home, view).step)];
  });
