import { applyHomeItem, DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES, sanitizeHome, type IHome, type TFurnitureZone } from "@/features/pet/home";
import type { ISeat } from "@/features/pet/meet/venues";
import { SEATS } from "@/features/pet/stageRoom";
import { artOf } from "./roomArt";

/**
 * 둘이 함께 꾸미는 우리 방의 자리 규칙. 가구 그림은 각자의 방(stageRoom)과 같은 것을 쓰지만, 정해진 자리 대신 놓은 데(x, y)에 그린다.
 * 좌표는 방 그림의 것을 그대로 이어서 왼쪽 창문이 제자리에 있다. y는 바닥에 놓는 것과 천장에 거는 것은 밑변, 벽에 거는 것은 가운데다.
 * 서버는 좌표의 뜻을 모르고, 처음 놓아 두는 기본 가구의 자리(server/internal/pet/shared_room.go)만 이 규칙에 맞춰 적어 두었다
 */

export const ROOM = { left: -130, right: 790, ceiling: -150, foot: 206, edge: 480 } as const;
/** 두 창문의 자리. 방 그림의 창에서 옆으로 벗어난 거리다 */
export const ROOM_WINDOWS: readonly number[] = [0, 380];
export const ROOM_DOOR = { x: 690, ground: 244 } as const;
/** 벽에서 문이 차지하는 자리. 벽 장식이 여기 걸리면 문 뒤로 가려진다 */
const DOOR_WALL = { left: 638, right: 742, top: 50 } as const;
/** 가구를 놓을 수 있는 바닥의 앞뒤 */
const FLOOR = { back: 214, front: 466 } as const;
/** 화분을 얹는 창틀의 높이와 창 가운데에서의 폭 */
const SILL = { y: 153, x: 81, half: 46 } as const;

/** 놓는 방식. small은 바닥뿐 아니라 책장 위나 창틀에도 얹고, rug는 바닥에 깔려서 다른 것에 깔린다 */
export type TPlace = "floor" | "small" | "rug" | "wall" | "ceiling";

const PLACES: Record<TFurnitureZone, TPlace> = {
  wall: "wall",
  art: "wall",
  sill: "small",
  rug: "rug",
  stand: "floor",
  shelf: "floor",
  green: "floor",
  under: "floor",
  left: "floor",
  right: "floor",
  ceiling: "ceiling",
  corner: "ceiling",
};

/** 각자의 방에서는 뒤쪽 자리의 가구를 작게 그려 두었다. 아무 데나 놓으면 소파 옆 책장이 장난감처럼 보여서 자리마다 키우는 배율을 달리한다 */
const SIZES: Record<TFurnitureZone, number> = {
  wall: 1.2,
  art: 1.2,
  sill: 1.15,
  rug: 1.35,
  stand: 1.5,
  shelf: 1.6,
  green: 1.45,
  under: 1.3,
  left: 1.3,
  right: 1.3,
  ceiling: 1.15,
  corner: 1.15,
};

/** 방을 가로지르는 줄이라 천장 대신 벽에 건다 */
const STRUNG = new Set(["garland", "lights"]);

/** 작은 것을 얹을 수 있는 가구의 윗면. 그림 배율을 곱하기 전의 높이와 가운데에서의 폭이다 */
const TOPS: Record<string, { up: number; half: number }> = {
  shelf: { up: 85, half: 18 },
  cabinet: { up: 86, half: 18 },
  vending: { up: 88, half: 18 },
  fridge: { up: 81, half: 14 },
};

export const placeOf = (name: string): TPlace => (STRUNG.has(name) ? "wall" : PLACES[FURNITURE_ZONES[name] ?? "left"]);
const sizeOf = (name: string) => (STRUNG.has(name) ? 1 : SIZES[FURNITURE_ZONES[name] ?? "left"]);

const boxOf = (name: string) => {
  const box = artOf(name)?.box;
  return box ? { width: box.right - box.left, height: box.bottom - box.top } : { width: 0, height: 0 };
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, v));

/** 바닥 앞쪽에 놓을수록 커지는 배율 */
const nearOf = (ground: number) => 0.92 + (clamp(ground, FLOOR.back, FLOOR.front) - FLOOR.back) * 0.001;

/** 방에 놓은 가구 하나. 같은 가구를 여럿 놓을 수 있어서 이름 대신 id로 가린다 */
export interface IRoomItem {
  id: string;
  name: string;
  x: number;
  y: number;
  flip: boolean;
}

/** 자리 규칙을 적용한 가구. k는 그림에 곱하는 배율이고 ground는 캐릭터와 앞뒤를 견줄 깊이다 */
export interface IPlacedItem extends IRoomItem {
  place: TPlace;
  k: number;
  ground: number;
  width: number;
  height: number;
  /** 다른 가구 위에 얹혀 있으면 그 가구의 id */
  on?: string;
}

interface ITop {
  id?: string;
  left: number;
  right: number;
  y: number;
  ground: number;
}

const SILLS: ITop[] = ROOM_WINDOWS.map(dx => ({ left: SILL.x + dx - SILL.half, right: SILL.x + dx + SILL.half, y: SILL.y, ground: FLOOR.back - 8 }));

const topsOf = (placed: readonly IPlacedItem[]): ITop[] => [
  ...SILLS,
  ...placed.flatMap(item => {
    const top = TOPS[item.name];
    return top ? [{ id: item.id, left: item.x - top.half * item.k, right: item.x + top.half * item.k, y: item.y - top.up * item.k, ground: item.ground + 0.2 }] : [];
  }),
];

/** 끌어온 자리가 윗면에서 이만큼 안쪽이면 얹는다 */
const TOP_REACH = { x: 16, y: 40 };

/** 문과 겹치는 벽 장식을 문 왼쪽, 오른쪽, 위 가운데 가장 가까운 빈자리로 민다 */
const besideDoor = (x: number, y: number, halfWidth: number, halfHeight: number) => {
  if (x + halfWidth <= DOOR_WALL.left || x - halfWidth >= DOOR_WALL.right || y + halfHeight <= DOOR_WALL.top) return { x, y };
  const spots = [
    { x: DOOR_WALL.left - halfWidth, y },
    { x: DOOR_WALL.right + halfWidth, y },
    { x, y: DOOR_WALL.top - halfHeight },
  ].filter(at => at.x - halfWidth >= ROOM.left && at.x + halfWidth <= ROOM.right && at.y - halfHeight >= ROOM.ceiling);
  return spots.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] ?? { x, y };
};

const settleOne = (item: IRoomItem, tops: readonly ITop[]): IPlacedItem => {
  const place = placeOf(item.name);
  const size = sizeOf(item.name);
  const box = boxOf(item.name);
  const at = (x: number, y: number, k: number, ground: number, on?: string): IPlacedItem => {
    const half = Math.min((box.width * k) / 2, (ROOM.right - ROOM.left) / 2);
    return { ...item, x: Math.round(clamp(x, ROOM.left + half, ROOM.right - half)), y: Math.round(y), place, k, ground, width: box.width * k, height: box.height * k, ...(on !== undefined && { on }) };
  };
  if (place === "wall") {
    const half = (box.height * size) / 2;
    const halfWidth = (box.width * size) / 2;
    const spot = besideDoor(clamp(item.x, ROOM.left + halfWidth, ROOM.right - halfWidth), clamp(item.y, ROOM.ceiling + half + 6, ROOM.foot - half - 8), halfWidth, half);
    return at(spot.x, spot.y, size, 0);
  }
  // 줄이 천장에 닿아 있어야 해서, 그림에 그려 둔 줄의 길이보다 낮게는 내리지 않는다.
  if (place === "ceiling") return at(item.x, clamp(item.y, ROOM.ceiling + 84 * size, ROOM.ceiling + box.height * size - 4), size, FLOOR.front);
  if (place === "small") {
    const near = tops
      .filter(top => item.x > top.left - TOP_REACH.x && item.x < top.right + TOP_REACH.x && Math.abs(item.y - top.y) < TOP_REACH.y)
      .sort((a, b) => Math.abs(item.y - a.y) - Math.abs(item.y - b.y))[0];
    if (near) return at(clamp(item.x, near.left, near.right), near.y, size * nearOf(near.ground), near.ground, near.id);
  }
  const y = clamp(item.y, place === "rug" ? FLOOR.back + box.height * size : FLOOR.back, place === "rug" ? ROOM.edge - 6 : FLOOR.front);
  return at(item.x, y, size * nearOf(y), y);
};

/** 저장된 자리를 자리 규칙에 맞춘다. 얹혀 있던 책장을 상대가 치웠으면 바닥으로 내려온다 */
export const settle = (items: readonly IRoomItem[]): IPlacedItem[] => {
  const known = items.filter(item => isFurniture(item.name));
  const tops = topsOf(known.filter(item => TOPS[item.name]).map(item => settleOne(item, [])));
  return known.map(item => settleOne(item, tops));
};

const plain = ({ id, name, x, y, flip }: IRoomItem): IRoomItem => ({ id, name, x, y, flip });

/** 가구를 (x, y)로 끌었을 때 자리가 바뀌는 것들. 위에 얹은 것도 같이 옮긴다 */
export const movedTo = (items: readonly IRoomItem[], id: string, x: number, y: number): IRoomItem[] => {
  const placed = settle(items);
  const item = placed.find(each => each.id === id);
  if (!item) return [];
  const others = placed.filter(each => each.id !== id);
  const next = settleOne({ ...plain(item), x, y }, topsOf(others));
  const [top] = topsOf([next]).filter(each => each.id === id);
  const riders = top ? others.filter(each => each.on === id).map(each => ({ ...plain(each), x: Math.round(each.x + next.x - item.x), y: Math.round(top.y) })) : [];
  return [plain(next), ...riders];
};

/** 우리 방에서 바꾼 것. 서버로 보내는 모양과 같다 */
export interface IRoomEdit {
  look?: IRoomLook;
  put?: IRoomItem[];
  remove?: string[];
}

export type IRoomLook = Pick<IHome, "wall" | "pattern" | "floor" | "curtain">;

export interface IRoom {
  look: IRoomLook;
  items: IRoomItem[];
  /** 두 사람이 가진 것과 기본 가구를 합친 수. 이미 놓은 것도 센다 */
  stock: Record<string, number>;
  /** 고를 수 있는 벽지, 무늬, 바닥, 커튼의 상품 id */
  looks: string[];
}

export const lookOf = ({ wall, pattern, floor, curtain }: IRoomLook): IRoomLook => ({ wall, pattern, floor, curtain });

/** 아직 받지 못했을 때의 빈 방 */
export const EMPTY_ROOM: IRoom = { look: lookOf(DEFAULT_HOME), items: [], stock: {}, looks: [] };

const isFurniture = (name: unknown): name is string => typeof name === "string" && Object.hasOwn(FURNITURE_LABELS, name);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** 서버 값을 거른다. 상대의 앱이 새 버전이면 모르는 가구가 올 수 있다 */
export const sanitizeRoom = (raw: unknown): IRoom => {
  if (!isRecord(raw)) return EMPTY_ROOM;
  const items = Array.isArray(raw.items)
    ? raw.items.flatMap((each: unknown) =>
        isRecord(each) && typeof each.id === "string" && isFurniture(each.name) && Number.isFinite(each.x) && Number.isFinite(each.y)
          ? [{ id: each.id, name: each.name, x: each.x as number, y: each.y as number, flip: each.flip === true }]
          : [],
      )
    : [];
  return {
    look: lookOf(sanitizeHome(raw)),
    items,
    stock: isRecord(raw.stock) ? Object.fromEntries(Object.entries(raw.stock).filter((entry): entry is [string, number] => isFurniture(entry[0]) && typeof entry[1] === "number")) : {},
    looks: Array.isArray(raw.looks) ? raw.looks.filter((id): id is string => typeof id === "string") : [],
  };
};

/** 바꾼 것을 방에 적용한다. 만진 가구는 겹친 것 가운데 맨 위로 온다 */
export const applyEdit = (room: IRoom, { look, put = [], remove = [] }: IRoomEdit): IRoom => {
  const touched = new Set([...remove, ...put.map(item => item.id)]);
  return { ...room, look: look ?? room.look, items: [...room.items.filter(item => !touched.has(item.id)), ...put] };
};

/** edit을 room에 적용한 뒤 되돌리는 데 필요한 것 */
export const undoOf = (room: IRoom, { look, put = [], remove = [] }: IRoomEdit): IRoomEdit => {
  const before = (id: string) => room.items.find(item => item.id === id);
  const back = [...put.map(item => item.id), ...remove].flatMap(id => before(id) ?? []);
  const added = put.filter(item => !before(item.id)).map(item => item.id);
  return { ...(look && { look: room.look }), ...(back.length > 0 && { put: back }), ...(added.length > 0 && { remove: added }) };
};

export const isEmptyEdit = ({ look, put = [], remove = [] }: IRoomEdit) => !look && put.length === 0 && remove.length === 0;

/** 가구를 치운다. 위에 얹은 것은 그 앞 바닥으로 내린다 */
export const removalOf = (items: readonly IRoomItem[], id: string): IRoomEdit => {
  const placed = settle(items);
  const item = placed.find(each => each.id === id);
  const riders = placed.filter(each => each.on === id).map(each => ({ ...plain(each), y: item!.y }));
  return { remove: [id], ...(riders.length > 0 && { put: riders }) };
};

/** 아직 놓지 않고 남은 가구의 수 */
export const leftOf = ({ stock, items }: IRoom, name: string) => (stock[name] ?? 0) - items.filter(item => item.name === name).length;

export const withLook = (look: IRoomLook, slot: "wall" | "pattern" | "floor" | "curtain", part: string): IRoomLook => lookOf(applyHomeItem({ ...look, furniture: [] }, slot, part));

const STEPS = [0, -96, 96, -192, 192, -288, 288];
const ROWS: Record<TPlace, readonly number[]> = { floor: [330, 400, 262], small: [SILL.y, 420, 360], rug: [390, 330, 450], wall: [40, -50, 120], ceiling: [20, -10] };

/** 칸을 눌러서 놓을 때의 자리. 보고 있는 가운데부터 찾아서, 같은 방식으로 놓는 것과 겹치지 않는 첫 자리를 고른다 */
export const freeSpotOf = (items: readonly IRoomItem[], name: string, middle: number): { x: number; y: number } => {
  const placed = settle(items);
  const place = placeOf(name);
  const tops = topsOf(placed);
  const spots = ROWS[place].flatMap(y => STEPS.map(dx => settleOne({ id: "", name, x: middle + dx, y, flip: false }, tops)));
  const overlapOf = (at: IPlacedItem) =>
    placed.reduce((sum, each) => {
      if ((each.place === "rug") !== (place === "rug") || (each.place === "wall") !== (place === "wall")) return sum;
      const dx = Math.max(0, (each.width + at.width) / 2 - Math.abs(each.x - at.x));
      return sum + (Math.abs(each.y - at.y) < 60 ? dx : 0);
    }, 0);
  const best = spots.reduce<{ at: IPlacedItem; cost: number } | undefined>((found, at) => {
    const cost = overlapOf(at);
    return !found || cost < found.cost ? { at, cost } : found;
  }, undefined)!.at;
  return { x: best.x, y: best.y };
};

/** 만나기 소식에 싣는 이름은 24자까지라서 uuid의 앞부분만 쓴다 */
export const shortIdOf = (id: string) => id.replaceAll("-", "").slice(0, 16);

/** 놓인 자리에서 앉을 수 있는 가구와 러그 */
export const roomSeatsOf = (placed: readonly IPlacedItem[]): ISeat[] =>
  placed.flatMap<ISeat>(item => {
    const id = shortIdOf(item.id);
    if (item.place === "rug") return [{ id, kind: "floor", x: item.x, ground: item.y - Math.round(item.height * 0.32), lift: -9, slots: [-46, 46] }];
    const seat = SEATS[item.name];
    if (!seat) return [];
    return [{ id, kind: "bench", x: item.x, ground: item.y + 2, lift: Math.round((seat.seat ?? 0) * item.k), slots: item.name === "sofa" ? [-32, 32] : [0] }];
  });
