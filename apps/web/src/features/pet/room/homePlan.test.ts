import { describe, expect, it } from "vitest";
import { DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES, inDrawOrder, ZONE_ORDER, type IHome } from "@/features/pet/home";
import { HOME_DOOR, venueOf } from "@/features/pet/meet/venues";
import { furnitureOf, HOME_ROOM, homeItemsFrom, type THomeItem } from "./homePlan";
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
  it("만나기의 집과 크기와 문이 같다", () => {
    const home = venueOf("myHome", { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM });
    expect(home.span).toEqual([HOME_ROOM.left, HOME_ROOM.right]);
    expect(HOME_ROOM.door).toEqual(HOME_DOOR);
    expect(HOME_ROOM.floor.front).toBe(home.floor.front);
  });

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
