import type { ISpot, IWorld } from "@/features/pet/actor";
import { whenOf, type TSky } from "@/features/pet/stageRoom";
import { createHomeShell } from "@/features/pet/meet/homeShell";
import { houseLookOf } from "@/features/pet/meet/venueLayout";
import { BAKE_RATIO } from "@/features/pet/meet/venuePieces";
import type { IScene } from "@/features/pet/meet/venueScene";
import type { ISeat, IVenue } from "@/features/pet/meet/venues";
import { HOME_ROOM, homeSeatsOf, itemsIn, type IFurnishedHome } from "./homePlan";
import { homeSpotsOf } from "./homeSpots";
import { createRoomPainter, type TRoomPainter } from "./roomPainter";
import { EMPTY_ROOM, OUR_ROOM, roomSeatsOf, settle, shortIdOf, type IRoom, type IRoomItem, type IRoomPlan } from "./roomPlan";

const WINDOW_ID = "window";

/** 방마다 다른 것 */
interface IRoomKind {
  /** 화면에 꼭 보여야 하는 아래 끝. 마당까지 보인다 */
  bottom: number;
  /** 조명을 자리마다 하나씩 놓던 때의 밝기로 켠다. 없으면 바깥 장소처럼 번지는 불빛으로 넘긴다 */
  hasLights: boolean;
  seatsOf: (items: IRoomItem[]) => ISeat[];
  /** 상대가 없을 때 상대 캐릭터가 혼자 찾아갈 만한 곳 */
  spotsOf?: (painter: TRoomPainter, world: IWorld) => ISpot[];
}

/** 만나기에서 들어가 노는 방. 집처럼 잘라 본 단면이고, setRoom으로 가구를 옮기거나 새로 놓으면 그 자리에서 바뀐다 */
export const createRoomScene = (plan: IRoomPlan, { bottom, hasLights, seatsOf, spotsOf = () => [] }: IRoomKind, first: IVenue, room: Pick<IRoom, "look" | "items">, sky: TSky | null | undefined, isStill: boolean): IScene => {
  const painter = createRoomPainter(plan);
  const newShell = () => createHomeShell({ span: first.span, doorX: plan.door.x, floorEdge: plan.edge, roof: houseLookOf(shown.look, false).roof, sky });
  let shown = room;
  let venue = first;
  let shell = newShell();
  let baked = 0;
  painter.set(room, sky, false);

  return {
    get venue() {
      return venue;
    },
    get isNight() {
      return painter.isNight;
    },
    when: whenOf(sky),
    weather: sky?.kind ?? "clear",
    room: painter.shell,
    get kiln() {
      return shell.kiln;
    },
    get inside() {
      return { home: { ...shown.look, furniture: [] }, extras: shell.extras, drawOutside: shell.drawOutside, windows: plan.windows, placed: () => painter.placedOnGpu(hasLights) };
    },
    frame: { top: plan.ceiling - 240, bottom },
    resize(ratio) {
      baked = Math.min(ratio, BAKE_RATIO);
      painter.resize(baked);
      shell.resize(baked);
    },
    release: () => shell.release(),
    setRoom(next) {
      if (next === shown) return;
      const hasNewRoof = next.look.curtain !== shown.look.curtain;
      // 방을 처음 받았을 때는 가구가 한꺼번에 떨어지지 않게 놓인 채로 보인다.
      painter.set(next, sky, shown !== EMPTY_ROOM);
      shown = next;
      venue = { ...venue, seats: seatsOf(next.items) };
      if (!hasNewRoof) return;
      shell.release();
      shell = newShell();
      shell.resize(baked);
    },
    update(dt, world) {
      if (!isStill) shell.update(dt);
      painter.update(dt, world);
    },
    drawBack(ctx) {
      painter.drawBack(ctx);
      shell.drawDoor(ctx);
    },
    drawables: () => painter.drawables(),
    drawFront(ctx, view) {
      painter.drawCeiling(ctx);
      shell.drawOutside(ctx, view);
    },
    drawLights(ctx, darkness, blend) {
      shell.drawLights(ctx, darkness, blend, () => painter.drawLights(ctx, darkness, blend));
    },
    glows: darkness => [...(hasLights ? [] : painter.glows(darkness)), ...shell.glows(darkness)],
    toyAt: toy => toy,
    verbOf: toy => toy.verb,
    use: () => 0,
    apply: () => {},
    states: () => ({}),
    kick: () => {},
    seatShift: () => ({ dx: 0, lift: 0 }),
    poke(x, y, world) {
      if (x < plan.left || x > plan.right || y < plan.ceiling || y > plan.edge) return undefined;
      const found = painter.hit(x, y);
      // 러그는 밟고 다니는 것이라 누르면 그리로 걸어가게 둔다.
      if (!found || (found.kind === "item" && found.item.place === "rug")) return undefined;
      if (found.kind === "window") painter.pokeWindow(world);
      else painter.poke(found.item.id, world);
      return found.kind === "window" ? WINDOW_ID : shortIdOf(found.item.id);
    },
    pokeNamed(name, world) {
      if (name === WINDOW_ID) return painter.pokeWindow(world);
      const item = painter.placed.find(each => shortIdOf(each.id) === name);
      if (item) painter.poke(item.id, world);
    },
    spots: world => spotsOf(painter, world),
    get hasMusic() {
      return painter.hasMusic;
    },
  };
};

/** 둘이 함께 꾸미는 우리 방 */
export const createOurHome = (venue: IVenue, room: IRoom, sky: TSky | null | undefined, isStill: boolean) =>
  createRoomScene(OUR_ROOM, { bottom: 612, hasLights: false, seatsOf: items => roomSeatsOf(settle(OUR_ROOM, items)) }, venue, room, sky, isStill);

/** 내 집과 상대 집 */
export const createHome = (venue: IVenue, home: IFurnishedHome, sky: TSky | null | undefined, isStill: boolean) =>
  createRoomScene(HOME_ROOM, { bottom: 560, hasLights: true, seatsOf: items => homeSeatsOf({ ...home, items }), spotsOf: homeSpotsOf }, venue, { look: home, items: itemsIn(home) }, sky, isStill);
