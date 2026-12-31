import { describe, expect, it } from "vitest";
import { DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES, inDrawOrder, ZONE_ORDER, type IHome } from "@/features/pet/home";
import { SEATS } from "@/features/pet/stageRoom";
import { CENTER_X } from "@/features/pet/stageView";
import { furnishedOf, furnitureOf, HOME_ROOM, HOME_WALK, homeItemsFrom, homeSeatsOf, savedAfter, type THomeItem } from "./homePlan";
import { homeSpotsOf } from "./homeSpots";
import { artOf } from "./roomArt";
import { applyEdit, EMPTY_ROOM, movedTo, OUR_ROOM, placeOf, settle } from "./roomPlan";

const NAMES = Object.keys(FURNITURE_LABELS);
const homeWith = (...furniture: string[]): IHome => ({ ...DEFAULT_HOME, furniture });
const at = (name: string, x: number, y: number): THomeItem => ({ name, x, y, flip: false });

/** 자리마다 하나씩 다 채운 집들. 모든 가구가 한 번 이상 나온다 */
const FULL_HOMES = Array.from({ length: 12 }, (_, i) =>
  homeWith(
    ...ZONE_ORDER.map(zone => {
      const names = NAMES.filter(name => FURNITURE_ZONES[name] === zone);
      return names[i % names.length]!;
    }),
  ),
);

describe("각자의 집의 도면", () => {
  it("자리마다 놓던 가구는 좌표로 바꿔도 크기가 같고 3칸 안에서만 움직인다", () => {
    expect(new Set(FULL_HOMES.flatMap(home => home.furniture)).size).toBe(NAMES.length);
    for (const home of [...FULL_HOMES, ...NAMES.map(name => homeWith(name))]) {
      const placed = settle(HOME_ROOM, homeItemsFrom(home, null));
      expect(placed.map(item => item.name).sort()).toEqual([...home.furniture].sort());
      for (const item of placed) {
        const { box } = artOf(item.name)!;
        const y = item.place === "wall" ? (box.top + box.bottom) / 2 : box.bottom;
        expect(item.k, item.name).toBe(1);
        expect(Math.abs(item.x - (box.left + box.right) / 2), item.name).toBeLessThan(3);
        expect(Math.abs(item.y - y), item.name).toBeLessThan(3);
      }
    }
  });

  it("겹쳐 보이는 가구는 전과 같은 순서로 겹친다", () => {
    const standing = NAMES.filter(name => ["floor", "small"].includes(placeOf(name)));
    const pairs = standing.flatMap(a => standing.filter(b => a < b && FURNITURE_ZONES[a] !== FURNITURE_ZONES[b]).map(b => [a, b] as const));
    const isOverlapping = ([a, b]: readonly [string, string]) => {
      const [p, q] = [artOf(a)!.box, artOf(b)!.box];
      return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
    };
    const overlapping = pairs.filter(isOverlapping);
    expect(overlapping.length).toBeGreaterThan(0);
    for (const pair of overlapping) {
      const byDepth = settle(HOME_ROOM, homeItemsFrom(homeWith(...pair), null)).sort((p, q) => p.ground - q.ground);
      expect(byDepth.map(item => item.name)).toEqual(inDrawOrder([...pair]));
    }
  });

  it("앞으로 끌어올수록 우리 방보다 가파르게 커진다", () => {
    for (const name of NAMES.filter(each => !["wall", "ceiling"].includes(placeOf(each)))) {
      const growthIn = (plan: typeof HOME_ROOM) => plan.scaleOf(name, 370) / plan.scaleOf(name, 220);
      expect(growthIn(HOME_ROOM), name).toBeGreaterThan(growthIn(OUR_ROOM));
    }
  });
});

describe("자리마다 놓던 때와 같은 모습", () => {
  /** 자리마다 하나씩 놓던 방에서 찍던 층 */
  const layerOf = (name: string) => ({ wall: "wall", art: "wall", sill: "wall", rug: "rug", stand: "back", shelf: "back", green: "back", under: "back", left: "floor", right: "floor", ceiling: "ceiling", corner: "ceiling" })[FURNITURE_ZONES[name]!];

  it("원래 자리에서는 전과 같은 층에 찍는다", () => {
    for (const name of NAMES) {
      const [item] = settle(HOME_ROOM, homeItemsFrom(homeWith(name), null));
      expect(HOME_ROOM.layerOf(item!), name).toBe(layerOf(name));
    }
  });

  it("앞으로 끌어온 책장과 바닥에 내려놓은 창틀 물건은 캐릭터와 앞뒤를 견준다", () => {
    const layersOf = (...items: THomeItem[]) => settle(HOME_ROOM, homeItemsFrom(homeWith(), items)).map(HOME_ROOM.layerOf);
    expect(layersOf(at("shelf", 200, 320), at("tulips", 330, 300))).toEqual(["floor", "floor"]);
    expect(layersOf(at("shelf", 200, 212), at("tulips", 200, 128))).toEqual(["back", "back"]);
  });

  it("만나기에서 앉는 자리와 폭이 전과 같다", () => {
    expect(homeSeatsOf(homeWith("rug", "beanbag", "sofa"))).toEqual([
      { id: "beanbag", kind: "bench", x: 56, ground: 303, lift: 5, slots: [0] },
      { id: "sofa", kind: "bench", x: 274, ground: 303, lift: 4, slots: [-21, 21] },
      { id: "rug", kind: "floor", x: 180, ground: 294, lift: -9, slots: [-36, 36] },
    ]);
    for (const name of NAMES.filter(each => FURNITURE_ZONES[each] === "rug")) expect(homeSeatsOf(homeWith(name))[0], name).toMatchObject({ id: "rug", x: 180, ground: 294 });
  });

  it("뒤집어 놓은 소파는 앉는 자리도 뒤집히고, 두 번째 러그는 id가 겹치지 않는다", () => {
    const seats = homeSeatsOf(furnishedOf(homeWith("sofa"), [{ ...at("sofa", 294, 301), flip: true }, at("heartrug", 180, 314), at("rug", 420, 330)]));
    expect(seats.find(seat => seat.id === "sofa")).toMatchObject({ x: 314, ground: 303 });
    expect(seats.filter(seat => seat.kind === "floor").map(seat => seat.id)).toEqual(["rug", "rug-rug"]);
  });

  it("혼자 찾아가는 곳이 전과 같고, 뒤쪽 가구에는 가지 않는다", () => {
    const world = { back: 264, front: 330 } as Parameters<typeof homeSpotsOf>[1];
    const spotsOf = (...furniture: string[]) => homeSpotsOf({ placed: settle(HOME_ROOM, homeItemsFrom(homeWith(...furniture), null)), press: () => {}, poke: () => {} }, world);
    expect(spotsOf("rug", "shelf", "lamp", "sofa")).toMatchObject([
      { x: CENTER_X, ground: 290, seat: -9, act: "sit" },
      { ...SEATS.sofa, act: "sit" },
      { x: 108, ground: 267, act: "admire" },
    ]);
    const [left] = spotsOf("turntable");
    const [right] = spotsOf("piano");
    expect(Math.abs(left!.x - 126)).toBeLessThan(5);
    expect(Math.abs(right!.x - 234)).toBeLessThan(5);
    expect([left!.faces, right!.faces]).toEqual([-1, 1]);
  });

  it("놓을 수 있는 앞쪽 끝은 캐릭터가 걷는 끝과 같다", () => {
    expect(HOME_ROOM.floor.front).toBe(HOME_WALK.front);
  });
});

describe("예전 자리와 좌표", () => {
  it("좌표로 바꿨다가 추리면 원래 가구가 나온다", () => {
    for (const home of [DEFAULT_HOME, ...FULL_HOMES, ...NAMES.map(name => homeWith(name))])
      for (const saved of [null, undefined]) expect(furnitureOf(homeItemsFrom(home, saved))).toEqual(inDrawOrder(home.furniture));
  });

  it("저장된 좌표가 있으면 그대로 쓰고, 가구가 없는 방은 비어 있다", () => {
    const saved = [at("shelf", 420, 240), { ...at("sofa", 100, 340), flip: true }];
    expect(homeItemsFrom(homeWith("sofa", "shelf"), saved)).toEqual([{ id: "shelf", ...saved[0] }, { id: "sofa", ...saved[1] }]);
    expect(homeItemsFrom(homeWith(), [])).toEqual([]);
  });

  it("예전 화면에서 새로 놓은 가구는 원래 자리에 놓이고, 같은 자리의 다른 가구 대신 추려진다", () => {
    const items = homeItemsFrom(homeWith("fridge"), [at("shelf", 420, 240)]);
    expect(items).toEqual([{ id: "shelf", ...at("shelf", 420, 240) }, { id: "fridge", ...at("fridge", 268, 213) }]);
    expect(furnitureOf(items)).toEqual(["fridge"]);
  });

  it("같은 자리에 여럿이면 나중에 만진 것만 추린다", () => {
    const items = homeItemsFrom(homeWith("arcade"), [at("shelf", 100, 220), at("sofa", 300, 320), at("arcade", 400, 220)]);
    expect(furnitureOf(items).sort()).toEqual(["arcade", "sofa"]);
    const moved = applyEdit({ ...EMPTY_ROOM, items }, { put: movedTo(HOME_ROOM, items, "shelf", 160, 230) }).items;
    expect(furnitureOf(moved).sort()).toEqual(["shelf", "sofa"]);
  });

  it("새 버전에서 놓은 모르는 가구는 그리지 않지만 좌표는 지우지 않는다", () => {
    const items = homeItemsFrom(homeWith("sofa"), [at("hologram", 10, 300), at("sofa", 300, 320)]);
    expect(items.map(item => item.name)).toEqual(["hologram", "sofa"]);
    expect(settle(HOME_ROOM, items).map(item => item.name)).toEqual(["sofa"]);
    expect(furnitureOf(items)).toEqual(["sofa"]);
  });

  it("자리로 고르는 화면에서 치운 가구는 좌표가 있어도 사라지고, 가려져 있던 것은 남는다", () => {
    const saved = [at("shelf", 420, 240), at("arcade", 100, 220), at("sofa", 100, 340)];
    const [home, next] = [homeWith("arcade", "sofa"), homeWith("fridge", "sofa")];
    expect(furnishedOf(next, savedAfter(saved, home, next)).items!.map(item => item.name)).toEqual(["shelf", "sofa", "fridge"]);
    expect(savedAfter(null, home, next)).toBeUndefined();
  });
});
