import { describe, expect, it } from "vitest";
import { FURNITURE_LABELS } from "@/features/pet/home";
import { HOME_ROOM } from "./homePlan";
import { applyEdit, EMPTY_ROOM, freeSpotOf, isEmptyEdit, lastUndoOf, leftOf, lookEdit, movedTo, OUR_ROOM, placeOf, removalOf, roomSeatsOf, sanitizeRoom, settle, shortIdOf, undoOf, type IRoom, type IRoomEdit, type IRoomItem, type IRoomUndo } from "./roomPlan";

const item = (id: string, name: string, x: number, y: number): IRoomItem => ({ id, name, x, y, flip: false });
const roomOf = (...items: IRoomItem[]): IRoom => ({ ...EMPTY_ROOM, items, stock: { shelf: 2, tulips: 1, sofa: 1 } });

describe.each([
  ["우리 방", OUR_ROOM],
  ["각자의 집", HOME_ROOM],
])("%s의 자리 규칙", (_, plan) => {
  const names = Object.keys(FURNITURE_LABELS);

  it("어디로 끌어도 방 안에 놓인다", () => {
    for (const name of names) {
      for (const [x, y] of [[-9000, -9000], [9000, 9000], [300, 300]] as const) {
        const [at] = settle(plan, [item("a", name, x, y)]);
        expect(at, name).toBeDefined();
        expect(at!.width, name).toBeGreaterThan(0);
        expect(at!.x - at!.width / 2, name).toBeGreaterThanOrEqual(plan.left - 1);
        expect(at!.x + at!.width / 2, name).toBeLessThanOrEqual(plan.right + 1);
        expect(at!.y, name).toBeGreaterThan(plan.ceiling);
        expect(at!.y, name).toBeLessThanOrEqual(plan.edge);
      }
    }
  });

  it("놓인 자리를 다시 맞춰도 움직이지 않는다", () => {
    for (const name of names) {
      const first = settle(plan, [item("a", name, 320, 320)])[0]!;
      const again = settle(plan, [item("a", name, first.x, first.y)])[0]!;
      expect([again.x, again.y], name).toEqual([first.x, first.y]);
    }
  });

  it("벽 장식은 문에 가리지 않는 자리에 걸린다", () => {
    const { left, right, top } = plan.doorWall;
    for (const name of names.filter(each => placeOf(each) === "wall")) {
      const [at] = settle(plan, [item("a", name, plan.door.x + 10, 120)]);
      const isBeside = at!.x + at!.width / 2 <= left + 2 || at!.x - at!.width / 2 >= right - 2 || at!.y + at!.height / 2 <= top + 2;
      expect(isBeside, name).toBe(true);
      expect(settle(plan, [at!])[0], name).toMatchObject({ x: at!.x, y: at!.y });
    }
  });

  it("눌러서 놓으면 같은 자리에 겹쳐 놓지 않는다", () => {
    const items: IRoomItem[] = [];
    for (let i = 0; i < 4; i++) items.push({ ...item(String(i), "plant", 0, 0), ...freeSpotOf(plan, items, "plant", (plan.left + plan.right) / 2) });
    const placed = settle(plan, items);
    for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= 60).toBe(true);
  });
});

describe("roomPlan", () => {

  it("작은 것은 책장 위에 얹히고, 책장을 옮기면 따라간다", () => {
    const items = [item("shelf", "shelf", 300, 260)];
    const top = settle(OUR_ROOM, items)[0]!;
    const [vase] = movedTo(OUR_ROOM, [...items, item("vase", "tulips", 0, 0)], "vase", 305, top.y - top.height + 10);
    const both = [...items, vase!];
    expect(settle(OUR_ROOM, both).find(each => each.id === "vase")?.on).toBe("shelf");
    const moved = applyEdit({ ...EMPTY_ROOM, items: both }, { put: movedTo(OUR_ROOM, both, "shelf", 500, 300) }).items;
    const placed = settle(OUR_ROOM, moved);
    expect(placed.find(each => each.id === "vase")?.on).toBe("shelf");
    expect(placed.find(each => each.id === "vase")!.x - 500).toBe(vase!.x - 300);
  });

  it("책장을 치우면 얹혀 있던 것은 바닥으로 내려온다", () => {
    const top = settle(OUR_ROOM, [item("shelf", "shelf", 300, 260)])[0]!;
    const room = roomOf(item("shelf", "shelf", 300, 260), item("vase", "tulips", 300, top.y - top.height + 6));
    const after = settle(OUR_ROOM, applyEdit(room, removalOf(OUR_ROOM, room.items, "shelf")).items);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: "vase", y: 260 });
    expect(after[0]!.on).toBeUndefined();
  });

  it("바꾼 것을 되돌리면 처음 방이 된다", () => {
    const room = roomOf(item("a", "sofa", 200, 300), item("b", "shelf", 400, 240));
    for (const edit of [{ put: [item("a", "sofa", 500, 400)] }, { put: [item("c", "shelf", 100, 240)] }, { remove: ["b"] }, { look: { ...room.look, wall: "sky" as const } }]) {
      const back = applyEdit(applyEdit(room, edit), undoOf(room, edit));
      expect(back.look).toEqual(room.look);
      expect([...back.items].sort((x, y) => x.id.localeCompare(y.id))).toEqual(room.items);
    }
    expect(isEmptyEdit({ put: [], remove: [] })).toBe(true);
  });

  it("내 벽지를 되돌려도 그사이 상대가 바꾼 바닥은 그대로다", () => {
    const room = roomOf();
    const mine = lookEdit("wall", "sky");
    const back = undoOf(room, mine);
    const both = applyEdit(applyEdit(room, mine), lookEdit("floor", "mint"));
    expect(both.look).toEqual({ ...room.look, wall: "sky", floor: "mint" });
    expect(applyEdit(both, back).look).toEqual({ ...room.look, floor: "mint" });
  });

  describe("상대가 나중에 한 일은 되돌리기가 덮지 않는다", () => {
    const start = (): IRoom => ({ ...roomOf(item("a", "sofa", 200, 300), item("b", "shelf", 400, 240)), stock: { sofa: 1, shelf: 1, lamp: 1 } });
    const edited = (room: IRoom, ...edits: IRoomEdit[]) => {
      const undos: IRoomUndo[] = [];
      for (const edit of edits) {
        undos.push({ edit, back: undoOf(room, edit) });
        room = applyEdit(room, edit);
      }
      return { room, undos };
    };
    const moved = { put: [item("a", "sofa", 500, 400)] };
    const at = (room: IRoom, id: string) => room.items.find(each => each.id === id);

    it("내가 옮긴 가구를 상대가 치웠으면 다시 놓지 않고 그 앞 단계를 되돌린다", () => {
      const { room, undos } = edited(start(), { put: [item("b", "shelf", 100, 240)] }, moved);
      const now = applyEdit(room, { remove: ["a"] });
      const last = lastUndoOf(now, undos)!;
      expect(last.rest).toEqual([]);
      const back = applyEdit(now, last.back);
      expect(at(back, "a")).toBeUndefined();
      expect(at(back, "b")!.x).toBe(400);
      expect(lastUndoOf(now, undos.slice(1))).toBeUndefined();
    });

    it("함께 옮긴 것 가운데 상대가 치운 것만 건너뛴다", () => {
      const { room, undos } = edited(start(), { put: [item("a", "sofa", 500, 400), item("b", "shelf", 100, 240)] });
      const now = applyEdit(room, { remove: ["a"] });
      expect(lastUndoOf(now, undos)!.back).toEqual({ put: [item("b", "shelf", 400, 240)] });
    });

    it("상대가 옮긴 가구는 상대가 놓은 자리에 둔다", () => {
      const { room, undos } = edited(start(), moved, { put: [item("c", "lamp", 0, 240)] });
      const now = applyEdit(room, { put: [item("a", "sofa", 50, 330), item("c", "lamp", 30, 240)] });
      expect(lastUndoOf(now, undos)).toBeUndefined();
    });

    it("상대가 다시 바꾼 벽지는 그대로 둔다", () => {
      const { room, undos } = edited(start(), lookEdit("wall", "sky"));
      expect(lastUndoOf(applyEdit(room, lookEdit("wall", "mint")), undos)).toBeUndefined();
      expect(lastUndoOf(applyEdit(room, lookEdit("floor", "mint")), undos)).toBeDefined();
    });

    it("내가 치운 것은 다시 놓고, 그사이 상대가 마지막 하나를 놓았으면 두고 지나간다", () => {
      const { room, undos } = edited(start(), { remove: ["a"] });
      expect(lastUndoOf(room, undos)!.back).toEqual({ put: [item("a", "sofa", 200, 300)] });
      expect(lastUndoOf(applyEdit(room, { put: [item("z", "sofa", 0, 300)] }), undos)).toBeUndefined();
    });

    it("같은 가구를 내가 거듭 옮긴 것은 하나씩 되돌아간다", () => {
      const { room, undos } = edited(start(), moved, { put: [item("a", "sofa", 600, 420)] });
      const last = lastUndoOf(room, undos)!;
      const once = applyEdit(room, last.back);
      expect(at(once, "a")!.x).toBe(500);
      expect(at(applyEdit(once, lastUndoOf(once, last.rest)!.back), "a")!.x).toBe(200);
    });
  });

  it("남은 수는 놓은 만큼 줄어든다", () => {
    const room = roomOf(item("a", "shelf", 0, 240));
    expect(leftOf(room, "shelf")).toBe(1);
    expect(leftOf(room, "sofa")).toBe(1);
    expect(leftOf(room, "piano")).toBe(0);
  });

  it("모르는 가구와 깨진 값은 버린다", () => {
    const room = sanitizeRoom({ wall: "nope", items: [item("a", "sofa", 1, 2), { ...item("b", "constructor", 1, 2) }, { id: "c", name: "sofa", x: "1", y: 2 }, null], stock: { sofa: 2, nope: 3, toString: 1 }, looks: ["wall:cream", 3] });
    expect(room.items.map(each => each.id)).toEqual(["a"]);
    expect(room.stock).toEqual({ sofa: 2 });
    expect(room.looks).toEqual(["wall:cream"]);
    expect(room.look).toEqual(EMPTY_ROOM.look);
    expect(sanitizeRoom(undefined)).toBe(EMPTY_ROOM);
  });

  it("소파와 러그는 앉을 자리가 된다", () => {
    const id = "7d5f0c1e-1111-4000-8000-000000000000";
    const seats = roomSeatsOf(settle(OUR_ROOM, [item(id, "sofa", 200, 300), item("b", "rug", 200, 400), item("c", "shelf", 600, 240)]));
    expect(seats.map(seat => seat.kind)).toEqual(["bench", "floor"]);
    expect(seats[0]!.id).toBe(shortIdOf(id));
    expect(seats[0]!.id.length).toBeLessThanOrEqual(24);
    expect(seats[0]!.slots).toHaveLength(2);
  });

  it("줄에 거는 장식은 벽에 놓는다", () => {
    expect(placeOf("garland")).toBe("wall");
    expect(placeOf("chandelier")).toBe("ceiling");
    expect(placeOf("rug")).toBe("rug");
  });
});
