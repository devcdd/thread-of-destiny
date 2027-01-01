import type { IWorld } from "@/features/pet/actor";
import { discard } from "@/features/pet/discard";
import type { IBox } from "@/features/pet/ink";
import type { IDrawable, IGlow } from "@/features/pet/meet/venuePieces";
import type { IStagePlaced } from "@/features/pet/painter";
import { cordsAbove, createRoom, drawItem, FLOOR_END, isItemLit, isPlayingMusic, lightItem, LIGHTS, pokeItem, sculptItem, shadeUnder, updateItem, type IItem, type IRoomOptions, type TLayer, type TMover, type TSky } from "@/features/pet/stageRoom";
import { artOf, bakeArt, linesOf } from "./roomArt";
import { frameOf, OUR_ROOM, settle, type IPlacedItem, type IRoom, type IRoomPlan } from "./roomPlan";

/** 가구를 원하는 데에 놓은 방을 canvas에 그린다. 벽과 바닥, 창문은 stageRoom의 것을 도면의 폭만큼 쓰고, 가구는 놓인 자리와 배율대로 따로 그린다. 만나기 장면과 꾸미기 화면이 같이 쓴다 */

interface IFigure {
  at: IPlacedItem;
  item: IItem;
  /** 그림에서 (at.x, at.y)에 맞출 점 */
  anchorX: number;
  anchorY: number;
  /** 캐릭터가 혼자 만지는 동안만 달라진 것. 프레임마다 다시 빌리지 않으면 원래대로 돌아간다 */
  loan?: { isFresh: boolean; isTaken: boolean; hasLight: boolean };
}

const HELD_LIFT = 10;

export type TRoomHit = { kind: "item"; item: IPlacedItem } | { kind: "window" };

interface IPainterOptions extends IRoomOptions {
  /** 천장에 매단 끈을 이 높이까지 이어 긋는다 */
  cordsTo?: number;
}

export const createRoomPainter = (plan: IRoomPlan, { cordsTo, ...options }: IPainterOptions = {}) => {
  const { finish, layerOf } = plan;
  const shell = createRoom(options);
  /** 화면 배율에 맞춰 구운 그림. 같은 가구를 여럿 놓아도 배율마다 하나씩만 둔다 */
  const sprites = new Map<string, IItem["sprite"]>();
  /** 아직 입체로 굽지 못해 평평한 그림으로 그리는 가구. sprites와 같은 열쇠를 쓴다 */
  const rough = new Map<string, { name: string; k: number }>();
  let figures: IFigure[] = [];
  let room: Pick<IRoom, "look" | "items"> | undefined;
  let sky: TSky | null | undefined;
  let ratio = 0;
  /** 벽과 바닥을 그려 둘 범위 */
  let area: IBox = { left: plan.left - 30, right: plan.right + 30, top: plan.ceiling - 70, bottom: FLOOR_END };
  let isBaked = true;
  let time = 0;
  let heldId: string | undefined;
  let isHeldFaint = false;
  let isReleased = false;

  /** 가구마다 구울 배율. 자리마다 크기가 조금씩 달라도 정해 둔 배율의 그림을 같이 쓴다 */
  const bakeOf = ({ k }: IPlacedItem) => finish.bakes.find(each => k <= each + 0.05) ?? finish.bakes.at(-1)!;
  const keyOf = (at: IPlacedItem) => `${at.name} ${bakeOf(at)}`;

  /** 천장에 매단 끈을 화면 맨 위까지 이은 그림 */
  const stillOf = (art: IItem): Pick<IItem, "still" | "box"> => {
    const cords = cordsTo === undefined ? [] : cordsAbove(art.still, cordsTo);
    return cords.length === 0 ? art : { still: [...art.still, ...cords], box: { ...art.box, top: Math.min(art.box.top, cordsTo!) } };
  };

  const spriteOf = (at: IPlacedItem) => {
    const key = keyOf(at);
    const art = artOf(at.name);
    if (!sprites.has(key) && isBaked && ratio > 0 && art) {
      sprites.set(key, bakeArt(stillOf(art), ratio, bakeOf(at)));
      if (art.still.length) rough.set(key, { name: at.name, k: bakeOf(at) });
    }
    return sprites.get(key);
  };

  const dropSprites = () => {
    discard(...sprites.values());
    sprites.clear();
    rough.clear();
    for (const { item } of figures) item.sprite = undefined;
  };

  const bakeSprites = () => {
    isReleased = false;
    for (const { at, item } of figures) item.sprite = spriteOf(at);
  };

  /** 입체로 굽는 데는 오래 걸려서 한 프레임에 한 가지씩만 굽는다 */
  const sculptNext = () => {
    const [next] = rough;
    if (!next) return;
    const [key, { name, k }] = next;
    rough.delete(key);
    const shown = figures.filter(({ at }) => keyOf(at) === key);
    const art = artOf(name);
    if (!art || shown.length === 0) return;
    const sprite = sculptItem(stillOf(art), ratio * k);
    discard(sprites.get(key));
    sprites.set(key, sprite);
    for (const { item } of shown) item.sprite = sprite;
  };

  const newFigure = (at: IPlacedItem): IFigure | undefined => {
    const art = artOf(at.name);
    if (!art) return undefined;
    const { box } = art;
    const isWall = at.place === "wall";
    const isHung = isWall || at.place === "ceiling";
    const spot = finish.anchorOf?.(at.name);
    const still = { sprite: spriteOf(at), swing: { p: 0, v: 0 }, squash: { p: 0, v: 0 }, drop: { p: 0, v: 0 } };
    // 원래 자리에 맞추는 방은 흔들리는 축도 그림에 적어 둔 것을 쓴다.
    if (spot) return { at, item: { ...art, ...still }, anchorX: spot.x, anchorY: spot.y };
    return {
      at,
      item: { ...art, ...still, pivotX: (box.left + box.right) / 2, pivotY: isHung ? box.top : box.bottom, isHung },
      anchorX: (box.left + box.right) / 2,
      anchorY: isWall ? (box.top + box.bottom) / 2 : box.bottom,
    };
  };

  const loanOf = (figure: IFigure) => {
    figure.loan ??= { isFresh: true, isTaken: false, hasLight: false };
    figure.loan.isFresh = true;
    return figure.loan;
  };
  const expireLoan = (figure: IFigure) => {
    if (!figure.loan) return;
    if (figure.loan.isFresh) return void (figure.loan.isFresh = false);
    if (figure.loan.hasLight) figure.item.isLit = undefined;
    figure.loan = undefined;
  };
  const find = (id: string) => figures.find(({ at }) => at.id === id);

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

  /** 바닥에 닿아서 그림자를 드리우는지 */
  const isGrounded = (at: IPlacedItem) => (at.place === "floor" || at.place === "small") && at.on === undefined && at.y >= plan.foot;

  const drawFigure = (ctx: CanvasRenderingContext2D, figure: IFigure) => {
    const { at, item } = figure;
    if (figure.loan?.isTaken) return;
    ctx.save();
    if (at.id === heldId && isHeldFaint) ctx.globalAlpha = 0.4;
    if (isGrounded(at)) shadeUnder(ctx, at.x, at.y - finish.shade.up, (at.width / 2) * finish.shade.flat, (at.id === heldId ? 1.4 : 1) / (1 + item.drop.p / 60));
    ctx.save();
    enter(ctx, figure);
    drawItem(ctx, item, { time, isNight: shell.isNight, lines: linesOf(at.k), isFlipped: at.flip });
    ctx.restore();
    ctx.restore();
  };

  const refreshShell = (isAnimated: boolean) => {
    if (!room || ratio <= 0) return;
    shell.set({ ratio, box: area }, room.look, sky, isAnimated);
  };

  const byDepth = (a: IFigure, b: IFigure) => a.at.ground - b.at.ground;
  const inLayer = (layer: TLayer) => {
    const found = figures.filter(({ at }) => layerOf(at) === layer);
    return layer === "back" || layer === "floor" ? found.sort(byDepth) : found;
  };
  const depthOf = ({ at }: IFigure) => at.ground - finish.setback;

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
    get isBusy() {
      return shell.isBusy || rough.size > 0 || figures.some(({ item: { playing, swing, squash, drop } }) => playing > 0 || Math.abs(swing.v) + Math.abs(squash.v) + Math.abs(drop.p) + Math.abs(swing.p) + Math.abs(squash.p) > 0.01);
    },
    /** 방에 놓인 것이 바뀌면 부른다. isAnimated면 새로 놓은 것이 위에서 떨어지거나 흔들린다 */
    set(next: Pick<IRoom, "look" | "items">, nextSky: TSky | null | undefined, isAnimated: boolean) {
      const kept = new Map(figures.map(figure => [figure.at.id, figure]));
      const isFirst = !room;
      room = next;
      sky = nextSky;
      refreshShell(isAnimated && !isFirst);
      figures = settle(plan, next.items).flatMap(at => {
        const old = kept.get(at.id);
        if (old && old.at.name === at.name) {
          old.at = at;
          old.item.sprite = spriteOf(at);
          return [old];
        }
        const figure = newFigure(at);
        if (!figure) return [];
        if (isAnimated && !isFirst) {
          const { drop, swing, squash, fallsRug } = finish.landing;
          if (figure.item.isHung) {
            figure.item.swing.v = swing;
            figure.item.squash.p = squash;
          } else if (fallsRug || at.place !== "rug") figure.item.drop.p = drop;
        }
        return [figure];
      });
    },
    /** 화면 배율이 바뀌면 다시 굽는다. box를 주면 벽과 바닥을 도면보다 넓게 그려 둔다 */
    resize(next: number, box = area) {
      const isSameRatio = next === ratio;
      if (isSameRatio && box === area) return;
      ratio = next;
      area = box;
      refreshShell(false);
      if (isSameRatio) return;
      dropSprites();
      bakeSprites();
    },
    /** 방을 GPU로 그리는 동안에는 canvas 2D용 그림을 굽지 않는다 */
    setBaked(next: boolean) {
      if (isBaked === next) return;
      isBaked = next;
      shell.setBaked(next);
      dropSprites();
      bakeSprites();
    },
    /** 구워 둔 그림을 버린다. 다시 그리면 그때 새로 굽는다 */
    release() {
      shell.release();
      dropSprites();
      isReleased = true;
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
      shell.update(dt);
      sculptNext();
      for (const figure of figures) {
        expireLoan(figure);
        updateItem(figure.item, dt, time, worldAt(figure, world));
      }
    },
    drawBack(ctx: CanvasRenderingContext2D, isLove = false) {
      if (isReleased) bakeSprites();
      shell.drawBack(ctx, isLove, plan.windows);
      for (const layer of ["wall", "rug", "back"] as const) for (const figure of inLayer(layer)) drawFigure(ctx, figure);
    },
    /** GPU로 그릴 때 넘길 가구. 자리와 크기는 canvas 2D로 그릴 때와 같다. 불빛을 lamps로 따로 넘기지 않는 방은 hasLights를 켠다 */
    placedOnGpu: (hasLights = false): IStagePlaced[] =>
      (["wall", "rug", "back", "floor", "ceiling"] as const).flatMap(inLayer).filter(({ loan }) => !loan?.isTaken).map(figure => {
        const { at, item } = figure;
        return {
          key: [at.id, at.x, at.y, at.k, at.flip].join(),
          item,
          layer: layerOf(at),
          ground: depthOf(figure),
          isLit: isItemLit(item, shell.isNight),
          lights: hasLights ? LIGHTS[item.name]?.map(({ x, y, r, tint }) => ({ ...toRoom(figure, x, y), r: r * at.k, tint })) : undefined,
          isFlipped: !!at.flip,
          place: pen => enter(pen, figure),
          shadow: isGrounded(at) ? [at.x + 2, at.y, (at.width / 2) * finish.shade.gpu] : undefined,
        };
      }),
    /** 캐릭터와 앞뒤를 견줘 그릴 것 */
    drawables: (): IDrawable[] => inLayer("floor").map(figure => ({ ground: depthOf(figure), draw: ctx => drawFigure(ctx, figure) })),
    drawFloor(ctx: CanvasRenderingContext2D) {
      for (const figure of inLayer("floor")) drawFigure(ctx, figure);
    },
    drawCeiling(ctx: CanvasRenderingContext2D) {
      for (const figure of inLayer("ceiling")) drawFigure(ctx, figure);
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
      const order = (["ceiling", "floor", "back", "rug", "wall"] as const).flatMap(layer => inLayer(layer).reverse());
      const found = order.find(({ at }) => {
        const box = frameOf(at);
        return x > box.left - reach && x < box.right + reach && y > box.top - reach && y < box.bottom + reach;
      });
      if (found) return { kind: "item", item: found.at };
      return plan.windows.some(dx => x > 18 + dx && x < 146 + dx) && y > 52 && y < 160 ? { kind: "window" } : undefined;
    },
    poke(id: string, world: IWorld) {
      const figure = find(id);
      if (!figure) return;
      // 캐릭터가 켜 본 조명을 누르면 그때부터는 누른 대로 둔다.
      if (figure.loan) figure.loan.hasLight = false;
      pokeItem(figure.item, shell.isNight, worldAt(figure, world));
    },
    /** 불이나 음악은 그대로 두고 흔들기만 한다 */
    nudge(id: string) {
      const figure = find(id);
      if (figure) figure.item[figure.item.isHung ? "swing" : "squash"].v -= 1.6;
    },
    /** 캐릭터가 집어 든 동안 방에서 감춘다. 들고 있는 동안 프레임마다 부른다 */
    take(id: string) {
      const figure = find(id);
      if (figure) loanOf(figure).isTaken = true;
    },
    /** 캐릭터가 켜거나 꺼 본 동안 프레임마다 부른다. 사용자가 켜고 끈 조명은 바꾸지 않는다 */
    light(id: string, isOn: boolean) {
      const figure = find(id);
      if (!figure || (figure.item.isLit !== undefined && !figure.loan?.hasLight)) return;
      loanOf(figure).hasLight = true;
      figure.item.isLit = isOn;
    },
    /** 불을 켜고 끄는 가구면 지금 켜져 있는지와, 사용자가 켜거나 끈 적이 있는지 */
    lightOf(id: string) {
      const figure = find(id);
      return figure && LIGHTS[figure.item.name] ? { isLit: isItemLit(figure.item, shell.isNight), isTouched: figure.item.isLit !== undefined && !figure.loan?.hasLight } : undefined;
    },
    pokeWindow: shell.pokeWindow,
    /** 캐릭터가 밟거나 앉으면 가구도 눌린다 */
    press(id: string) {
      const figure = find(id);
      if (figure) figure.item.squash.v -= 3.2;
    },
  };
};

export type TRoomPainter = ReturnType<typeof createRoomPainter>;

export const createOurRoom = () => createRoomPainter(OUR_ROOM);
