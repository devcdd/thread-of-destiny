import { whenOf, type TSky } from "@/features/pet/stageRoom";
import { createHomeShell } from "@/features/pet/meet/homeShell";
import { houseLookOf } from "@/features/pet/meet/venueLayout";
import { BAKE_RATIO } from "@/features/pet/meet/venuePieces";
import type { IScene } from "@/features/pet/meet/venueScene";
import type { IVenue } from "@/features/pet/meet/venues";
import { createOurRoom } from "./roomPainter";
import { EMPTY_ROOM, OUR_ROOM, roomSeatsOf, settle, shortIdOf, type IRoom } from "./roomPlan";

const WINDOW_ID = "window";

/** 만나기에서 들어가 노는 우리 방. 집처럼 잘라 본 단면이고, 가구를 옮기거나 새로 놓으면 그 자리에서 바뀐다 */
export const createOurHome = (first: IVenue, room: IRoom, sky: TSky | null | undefined, isStill: boolean): IScene => {
  const painter = createOurRoom();
  const newShell = () => createHomeShell({ span: first.span, doorX: OUR_ROOM.door.x, floorEdge: OUR_ROOM.edge, roof: houseLookOf(shown.look, false).roof, sky });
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
      return { home: { ...shown.look, furniture: [] }, extras: shell.extras, drawOutside: shell.drawOutside, windows: OUR_ROOM.windows, placed: painter.placedOnGpu };
    },
    frame: { top: OUR_ROOM.ceiling - 240, bottom: OUR_ROOM.edge + 132 },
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
      venue = { ...venue, seats: roomSeatsOf(settle(OUR_ROOM, next.items)) };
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
    glows: darkness => [...painter.glows(darkness), ...shell.glows(darkness)],
    toyAt: toy => toy,
    verbOf: toy => toy.verb,
    use: () => 0,
    apply: () => {},
    states: () => ({}),
    kick: () => {},
    seatShift: () => ({ dx: 0, lift: 0 }),
    poke(x, y, world) {
      if (x < OUR_ROOM.left || x > OUR_ROOM.right || y < OUR_ROOM.ceiling || y > OUR_ROOM.edge) return undefined;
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
    spots: () => [],
    get hasMusic() {
      return painter.hasMusic;
    },
  };
};
