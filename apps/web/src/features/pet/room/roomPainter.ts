import type { IWorld } from "@/features/pet/actor";
import type { IBox } from "@/features/pet/ink";
import type { IDrawable, IGlow } from "@/features/pet/meet/venuePieces";
import type { IStagePlaced } from "@/features/pet/painter";
import { createRoom, drawItem, FLOOR_END, isItemLit, isPlayingMusic, lightItem, LIGHTS, pokeItem, sculptItem, shadeUnder, updateItem, type IItem, type TMover, type TSky } from "@/features/pet/stageRoom";
import { artOf, bakeArt, linesOf } from "./roomArt";
import { OUR_ROOM, settle, type IPlacedItem, type IRoom, type IRoomPlan } from "./roomPlan";

/** 가구를 원하는 데에 놓은 방을 canvas에 그린다. 벽과 바닥, 창문은 stageRoom의 것을 도면의 폭만큼 쓰고, 가구는 놓인 자리와 배율대로 따로 그린다. 만나기 장면과 꾸미기 화면이 같이 쓴다 */

interface IFigure {
  at: IPlacedItem;
  item: IItem;
  /** 그림에서 (at.x, at.y)에 맞출 점 */
  anchorX: number;
  anchorY: number;
}

/** 가구를 굽는 배율. 자리마다 크기가 조금씩 달라도 이 그림 하나를 쓴다 */
const BAKED_SCALE = 1.5;
const HELD_LIFT = 10;

/** 놓인 가구가 방에서 차지하는 네모. 천장에 거는 것은 긴 줄을 빼고 잰다 */
export const frameOf = ({ place, x, y, k, width, height }: IPlacedItem): IBox => ({
  left: x - width / 2,
  right: x + width / 2,
  top: place === "wall" ? y - height / 2 : place === "ceiling" ? Math.max(y - height, y - 90 * k) : y - height,
  bottom: place === "wall" ? y + height / 2 : y,
});

export type TRoomHit = { kind: "item"; item: IPlacedItem } | { kind: "window" };

export const createRoomPainter = (plan: IRoomPlan) => {
  const shell = createRoom();
  /** 화면 배율에 맞춰 구운 그림. 같은 가구를 여럿 놓아도 하나씩만 둔다 */
  const sprites = new Map<string, IItem["sprite"]>();
  /** 아직 입체로 굽지 못해 평평한 그림으로 그리는 가구의 이름 */
  const rough = new Set<string>();
  let figures: IFigure[] = [];
  let room: IRoom | undefined;
  let sky: TSky | null | undefined;
  let ratio = 0;
  let time = 0;
  let heldId: string | undefined;
  let isHeldFaint = false;

  const spriteOf = (name: string) => {
    const art = artOf(name);
    if (!sprites.has(name) && ratio > 0 && art) {
      sprites.set(name, bakeArt(art, ratio, BAKED_SCALE));
      if (art.still.length) rough.add(name);
    }
    return sprites.get(name);
  };

  /** 입체로 굽는 데는 오래 걸려서 한 프레임에 한 가지씩만 굽는다 */
  const sculptNext = () => {
    const [name] = rough;
    if (!name) return;
    rough.delete(name);
    const shown = figures.filter(({ at }) => at.name === name);
    const art = artOf(name);
    if (!art || shown.length === 0) return;
    const sprite = sculptItem(art, ratio * BAKED_SCALE);
    sprites.set(name, sprite);
    for (const { item } of shown) item.sprite = sprite;
  };

  const newFigure = (at: IPlacedItem): IFigure | undefined => {
    const art = artOf(at.name);
    if (!art) return undefined;
    const { box } = art;
    const isWall = at.place === "wall";
    return {
      at,
      item: { ...art, sprite: spriteOf(at.name), pivotX: (box.left + box.right) / 2, pivotY: isWall || at.place === "ceiling" ? box.top : box.bottom, isHung: isWall || at.place === "ceiling", swing: { p: 0, v: 0 }, squash: { p: 0, v: 0 }, drop: { p: 0, v: 0 } },
      anchorX: (box.left + box.right) / 2,
      anchorY: isWall ? (box.top + box.bottom) / 2 : box.bottom,
    };
  };

  const toRoom = ({ at, anchorX, anchorY }: IFigure, x: number, y: number) => ({ x: at.x + (x - anchorX) * at.k * (at.flip ? -1 : 1), y: at.y + (y - anchorY) * at.k });

  /** 가구 그림의 좌표로 적힌 표시를 방의 자리에 띄운다 */
  const worldAt = (figure: IFigure, world: IWorld): IWorld => ({
    ...world,
    emit: (mark, x, y, options) => {
      const at = toRoom(figure, x, y);
      world.emit(mark, at.x, at.y, options);
    },
  });

  const enter = (ctx: TMover, { at, anchorX, anchorY }: IFigure) => {
    ctx.translate(at.x, at.y - (at.id === heldId ? HELD_LIFT : 0));
    ctx.scale(at.flip ? -at.k : at.k, at.k);
    ctx.translate(-anchorX, -anchorY);
  };

  const drawFigure = (ctx: CanvasRenderingContext2D, figure: IFigure) => {
    const { at, item } = figure;
    ctx.save();
    if (at.id === heldId && isHeldFaint) ctx.globalAlpha = 0.4;
    if ((at.place === "floor" || at.place === "small") && at.on === undefined && at.y >= plan.foot) {
      shadeUnder(ctx, at.x, at.y, (at.width / 2) * 0.94, (at.id === heldId ? 1.4 : 1) / (1 + item.drop.p / 60));
    }
    ctx.save();
    enter(ctx, figure);
    drawItem(ctx, item, { time, isNight: shell.isNight, lines: linesOf(at.k), isFlipped: at.flip });
    ctx.restore();
    ctx.restore();
  };

  const refreshShell = (isAnimated: boolean) => {
    if (!room || ratio <= 0) return;
    const box: IBox = { left: plan.left - 30, right: plan.right + 30, top: plan.ceiling - 70, bottom: FLOOR_END };
    shell.set({ ratio, box }, { ...room.look, furniture: [] }, sky, isAnimated);
  };

  const byDepth = (a: IFigure, b: IFigure) => a.at.ground - b.at.ground;
  const placedIn = (...places: IPlacedItem["place"][]) => figures.filter(({ at }) => places.includes(at.place));

  return {
    /** 가구가 없는 빈 방. 벽과 창문, 바깥 날씨가 여기 있다 */
    shell,
    get isNight() {
      return shell.isNight;
    },
    get placed() {
      return figures.map(({ at }) => at);
    },
    get hasMusic() {
      return figures.some(({ item }) => isPlayingMusic(item));
    },
    /** 방에 놓인 것이 바뀌면 부른다. isAnimated면 새로 놓은 것이 위에서 떨어지거나 흔들린다 */
    set(next: IRoom, nextSky: TSky | null | undefined, isAnimated: boolean) {
      const kept = new Map(figures.map(figure => [figure.at.id, figure]));
      const isFirst = !room;
      room = next;
      sky = nextSky;
      refreshShell(isAnimated && !isFirst);
      figures = settle(plan, next.items).flatMap(at => {
        const old = kept.get(at.id);
        if (old && old.at.name === at.name) {
          old.at = at;
          return [old];
        }
        const figure = newFigure(at);
        if (!figure) return [];
        if (isAnimated && !isFirst) {
          if (figure.item.isHung) figure.item.swing.v = 2.4;
          else if (at.place !== "rug") figure.item.drop.p = 46;
        }
        return [figure];
      });
    },
    /** 화면 배율이 바뀌면 다시 굽는다 */
    resize(next: number) {
      if (next === ratio) return;
      ratio = next;
      sprites.clear();
      rough.clear();
      refreshShell(false);
      for (const { at, item } of figures) item.sprite = spriteOf(at.name);
    },
    /** 끌고 있는 가구는 살짝 들어 올려 그린다. 놓으면 내려앉는다. 놓으면 치워질 때는 흐리게 그린다 */
    hold(id: string | undefined, isFaint = false) {
      isHeldFaint = isFaint;
      if (heldId && heldId !== id) {
        const figure = figures.find(({ at }) => at.id === heldId);
        if (figure) figure.item[figure.item.isHung ? "swing" : "squash"].v -= 1.6;
      }
      heldId = id;
    },
    update(dt: number, world: IWorld) {
      time += dt;
      shell.update(dt, world);
      sculptNext();
      for (const figure of figures) updateItem(figure.item, dt, time, worldAt(figure, world));
    },
    drawBack(ctx: CanvasRenderingContext2D) {
      shell.drawBack(ctx, false, plan.windows);
      for (const figure of placedIn("wall")) drawFigure(ctx, figure);
      for (const figure of placedIn("rug")) drawFigure(ctx, figure);
    },
    /** GPU로 그릴 때 넘길 가구. 자리와 크기는 canvas 2D로 그릴 때와 같다 */
    placedOnGpu: (): IStagePlaced[] =>
      figures.map(figure => {
        const { at, item } = figure;
        return {
          key: [at.id, at.x, at.y, at.k, at.flip].join(),
          item,
          layer: at.place === "small" ? "floor" : at.place,
          ground: at.ground,
          isLit: isItemLit(item, shell.isNight),
          isFlipped: !!at.flip,
          place: pen => enter(pen, figure),
          shadow: (at.place === "floor" || at.place === "small") && at.on === undefined && at.y >= plan.foot ? [at.x + 2, at.y, (at.width / 2) * 0.94] : undefined,
        };
      }),
    /** 캐릭터와 앞뒤를 견줘 그릴 것 */
    drawables: (): IDrawable[] => placedIn("floor", "small").map(figure => ({ ground: figure.at.ground, draw: ctx => drawFigure(ctx, figure) })),
    drawFloor(ctx: CanvasRenderingContext2D) {
      for (const figure of placedIn("floor", "small").sort(byDepth)) drawFigure(ctx, figure);
    },
    drawCeiling(ctx: CanvasRenderingContext2D) {
      for (const figure of placedIn("ceiling")) drawFigure(ctx, figure);
    },
    glows: (darkness: number): IGlow[] =>
      figures.flatMap(figure =>
        isItemLit(figure.item, shell.isNight) ? LIGHTS[figure.item.name]!.map(({ x, y, r, tint = "255, 210, 126" }) => ({ ...toRoom(figure, x, y), r: r * figure.at.k, tint, strength: 0.3 + darkness * 0.62 })) : [],
      ),
    drawLights(ctx: CanvasRenderingContext2D, darkness: number, blend: GlobalCompositeOperation = "screen") {
      ctx.save();
      ctx.globalCompositeOperation = blend;
      for (const figure of figures) {
        if (!isItemLit(figure.item, shell.isNight)) continue;
        ctx.save();
        enter(ctx, figure);
        lightItem(ctx, figure.item, time, darkness);
        ctx.restore();
      }
      ctx.restore();
    },
    /** 누른 자리에 있는 것. 겹쳐 있으면 위에 보이는 것이다. reach는 작은 것을 누르기 쉽게 넓히는 여백이다 */
    hit(x: number, y: number, reach = 6): TRoomHit | undefined {
      const order = [...placedIn("ceiling").reverse(), ...placedIn("floor", "small").sort(byDepth).reverse(), ...placedIn("rug").reverse(), ...placedIn("wall").reverse()];
      const found = order.find(({ at }) => {
        const box = frameOf(at);
        return x > box.left - reach && x < box.right + reach && y > box.top - reach && y < box.bottom + reach;
      });
      if (found) return { kind: "item", item: found.at };
      return plan.windows.some(dx => x > 18 + dx && x < 146 + dx) && y > 52 && y < 160 ? { kind: "window" } : undefined;
    },
    poke(id: string, world: IWorld) {
      const figure = figures.find(({ at }) => at.id === id);
      if (figure) pokeItem(figure.item, shell.isNight, worldAt(figure, world));
    },
    pokeWindow: (world: IWorld) => shell.poke({ kind: "window" }, world),
  };
};

export const createOurRoom = () => createRoomPainter(OUR_ROOM);
