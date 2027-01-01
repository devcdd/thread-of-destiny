import { describe, expect, it } from "vitest";
import { DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES, inDrawOrder, ZONE_ORDER, type IHome } from "@/features/pet/home";
import { SEATS } from "@/features/pet/stageRoom";
import { CENTER_X } from "@/features/pet/stageView";
import { editHome, furnishedOf, furnitureOf, HOME_ROOM, HOME_WALK, homeItemsFrom, homeOrderOf, homeSeatsOf, inOldSpots, isSameFurnished, itemsIn, withHomeItem, type IFurnishedHome, type THomeItem } from "./homePlan";
import { homeSpotsOf } from "./homeSpots";
import { artOf } from "./roomArt";
import { applyEdit, EMPTY_ROOM, lookOf, movedTo, OUR_ROOM, placeOf, removalOf, settle } from "./roomPlan";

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

  it("만나기에서 앉는 자리는 가구 가운데이고 둘이 나란히 앉을 만큼 벌어진다", () => {
    expect(homeSeatsOf(homeWith("rug", "beanbag", "sofa"))).toEqual([
      { id: "beanbag", kind: "bench", x: 56, ground: 303, lift: 5, slots: [0] },
      { id: "sofa", kind: "bench", x: 292, ground: 303, lift: 4, slots: [-24, 24] },
      { id: "rug", kind: "floor", x: 180, ground: 294, lift: -9, slots: [-36, 36] },
    ]);
    for (const name of NAMES.filter(each => FURNITURE_ZONES[each] === "rug")) expect(homeSeatsOf(homeWith(name))[0], name).toMatchObject({ id: "rug", x: 180, ground: 294 });
  });

  it("뒤집어 놓은 소파는 앉는 자리도 뒤집히고, 두 번째 러그는 id가 겹치지 않는다", () => {
    const seats = homeSeatsOf(furnishedOf(homeWith("sofa"), [{ ...at("sofa", 294, 301), flip: true }, at("heartrug", 180, 314), at("rug", 420, 330)]));
    expect(seats.find(seat => seat.id === "sofa")).toMatchObject({ x: 296, ground: 303 });
    expect(seats.filter(seat => seat.kind === "floor").map(seat => seat.id)).toEqual(["rug", "rug-rug"]);
  });

  it("가구에 앉거나 바로 옆에서 구경하고, 뒤쪽 가구에는 가지 않는다", () => {
    const world = { back: 264, front: 330 } as Parameters<typeof homeSpotsOf>[1];
    const spotsOf = (...furniture: string[]) => homeSpotsOf({ placed: settle(HOME_ROOM, homeItemsFrom(homeWith(...furniture), null)), press: () => {}, poke: () => {} }, world);
    expect(spotsOf("rug", "shelf", "lamp", "sofa")).toMatchObject([
      { x: CENTER_X, ground: 290, seat: -9, act: "sit" },
      { ...SEATS.sofa, act: "sit" },
      { x: 108, ground: 267, act: "admire" },
    ]);
    const [left] = spotsOf("turntable");
    const [right] = spotsOf("piano");
    expect(Math.abs(left!.x - 108)).toBeLessThan(5);
    expect(Math.abs(right!.x - 252)).toBeLessThan(5);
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

});

/** 서버가 저장하기 전에 보는 것(server/internal/pet/home_items.go의 homeLayoutOf, decorationOf) */
const refusalOf = ({ home, homeItems = [] }: ReturnType<typeof homeOrderOf>) => {
  const names = homeItems.map(item => item.name);
  if (homeItems.length > 200) return "많음";
  if (new Set(names).size !== names.length) return "이름 겹침";
  if (homeItems.some(({ x, y }) => ![x, y].every(value => Number.isInteger(value) && Math.abs(value) <= 2000))) return "좌표";
  if (home.furniture.some(name => !names.includes(name))) return "좌표 없는 가구";
  if (JSON.stringify(home).length > 2048) return "home이 큼";
  return undefined;
};

describe("집 꾸미기의 저장", () => {
  /** 되풀이해도 같은 값이 나오는 0부터 1까지의 수 */
  const randomFrom = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  it("마구 놓고 끌고 뒤집고 치워도 서버가 받는 값만 보낸다", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const random = randomFrom(seed * 7919);
      const anyOf = (names: string[]) => names[Math.floor(random() * names.length)]!;
      let home = furnishedOf(FULL_HOMES[seed % FULL_HOMES.length]!, null);
      for (let step = 0; step < 120; step++) {
        const items = itemsIn(home);
        const name = anyOf(items.length > 0 ? items.map(item => item.name) : NAMES);
        const roll = random();
        if (roll < 0.4 || items.length === 0) home = withHomeItem(home, "home", anyOf(NAMES));
        else if (roll < 0.8) home = editHome(home, { put: movedTo(HOME_ROOM, items, name, random() * 3000 - 1200, random() * 1400 - 600) });
        else if (roll < 0.9) home = editHome(home, { put: items.filter(item => item.name === name).map(item => ({ ...item, flip: !item.flip })) });
        else home = editHome(home, removalOf(HOME_ROOM, items, name));
      }
      const order = homeOrderOf(home, true);
      expect(refusalOf(order)).toBeUndefined();
      expect(order.homeItems).toHaveLength(itemsIn(home).length);
      expect(isSameFurnished(furnishedOf(order.home, order.homeItems), home)).toBe(true);
    }
  });

  it("가구를 모두 놓아도 저장된다", () => {
    const home = NAMES.reduce<IFurnishedHome>((all, name) => withHomeItem(all, "home", name), furnishedOf(homeWith(), null));
    expect(itemsIn(home)).toHaveLength(NAMES.length);
    expect(refusalOf(homeOrderOf(home, true))).toBeUndefined();
  });

  it("아무것도 옮기지 않고 저장하면 원래 자리의 좌표가 남고, 빈 방은 빈 채로 남는다", () => {
    for (const home of FULL_HOMES) {
      const order = homeOrderOf(furnishedOf(home, null), true);
      expect(order.homeItems).toEqual(homeItemsFrom(home, null).map(({ name, x, y, flip }) => ({ name, x, y, flip })));
      expect(order.home.furniture).toEqual(inDrawOrder(home.furniture));
    }
    expect(homeOrderOf(furnishedOf(homeWith("sofa"), []), true).homeItems).toHaveLength(1);
    const bare = homeOrderOf(editHome(furnishedOf(homeWith("sofa"), null), { remove: ["sofa"] }), true);
    expect(bare).toMatchObject({ home: { furniture: [] }, homeItems: [] });
    expect(itemsIn(furnishedOf(bare.home, bare.homeItems))).toEqual([]);
  });

  it("좌표를 모르는 예전 서버에는 자리마다 하나씩만 보내고 좌표는 보내지 않는다", () => {
    const home = furnishedOf(homeWith(), [at("shelf", 420, 240), at("arcade", 100, 220), { ...at("sofa", 100, 340), flip: true }]);
    expect(homeOrderOf(home, false)).toEqual({ home: { ...homeWith(), ...lookOf(home), furniture: ["arcade", "sofa"] } });
    expect(isSameFurnished(inOldSpots(home), furnishedOf(homeWith("arcade", "sofa"), null))).toBe(true);
  });
});

describe("눌러서 놓기와 상점에서 담기", () => {
  it("원래 자리가 비어 있으면 거기에, 같은 자리에 놓던 것이 있으면 다른 데에 놓인다", () => {
    const spot = settle(HOME_ROOM, homeItemsFrom(homeWith("fridge"), null))[0]!;
    const itemOf = (home: IFurnishedHome, name: string) => itemsIn(home).find(item => item.name === name)!;
    expect(itemOf(withHomeItem(furnishedOf(homeWith("sofa"), null), "home", "fridge"), "fridge")).toMatchObject({ x: spot.x, y: spot.y });
    const beside = itemOf(withHomeItem(furnishedOf(homeWith("shelf"), null), "home", "fridge"), "fridge");
    expect([beside.x, beside.y]).not.toEqual([spot.x, spot.y]);
  });

  it("자리마다 하나씩 골라 담으면 모두 원래 자리에 놓인다", () => {
    for (const home of FULL_HOMES) {
      const filled = home.furniture.reduce<IFurnishedHome>((all, name) => withHomeItem(all, "home", name), furnishedOf(homeWith(), null));
      const spots = new Map(settle(HOME_ROOM, homeItemsFrom(home, null)).map(({ name, x, y }) => [name, [x, y]]));
      for (const { name, x, y } of itemsIn(filled)) expect([x, y], name).toEqual(spots.get(name));
    }
  });

  it("이미 놓은 가구와 모르는 가구는 더 놓지 않고, 벽지는 벽지만 바꾼다", () => {
    const home = furnishedOf(homeWith("sofa"), null);
    expect(withHomeItem(home, "home", "sofa")).toBe(home);
    expect(withHomeItem(home, "home", "hologram")).toBe(home);
    expect(withHomeItem(home, "wall", "sky")).toEqual({ ...home, wall: "sky" });
  });
});

describe("문 앞", () => {
  it("문 앞으로 끈 가구는 드나드는 자리를 비우고 놓이고, 다시 맞춰도 그대로다", () => {
    const { door, doorWall, doorstep } = HOME_ROOM;
    for (const name of NAMES.filter(each => ["floor", "small"].includes(placeOf(each))))
      for (const y of [206, 230, 262, 299]) {
        const [item] = settle(HOME_ROOM, homeItemsFrom(homeWith(), [at(name, door.x, y)]));
        const isClear = item!.y >= doorstep! || item!.x + item!.width / 2 <= doorWall.left + 2 || item!.x - item!.width / 2 >= doorWall.right - 2;
        expect(isClear, `${name} ${y}`).toBe(true);
        expect(settle(HOME_ROOM, [item!])[0], name).toMatchObject({ x: item!.x, y: item!.y });
      }
  });
});
