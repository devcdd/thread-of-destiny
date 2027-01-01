import { applyHomeItem, DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES, sanitizeHome, type IHome, type TFurnitureZone } from "@/features/pet/home";
import type { IBox } from "@/features/pet/ink";
import type { ISeat } from "@/features/pet/meet/venues";
import { SEATS, type TLayer } from "@/features/pet/stageRoom";
import { artOf } from "./roomArt";

/**
 * 가구를 원하는 데(x, y)에 놓는 방의 자리 규칙. 방마다 다른 크기와 창문, 문은 도면(IRoomPlan)으로 받는다. 가구 그림은 자리가 정해진 방(stageRoom)과 같은 것을 쓴다.
 * 좌표는 방 그림의 것을 그대로 이어서 왼쪽 창문이 제자리에 있다. y는 바닥에 놓는 것과 천장에 거는 것은 밑변, 벽에 거는 것은 가운데다.
 * 서버는 좌표의 뜻을 모르고, 처음 놓아 두는 기본 가구의 자리(server/internal/pet/shared_room.go)만 이 규칙에 맞춰 적어 두었다
 */

/** 놓는 방식. small은 바닥뿐 아니라 책장 위나 창틀에도 얹고, rug는 바닥에 깔려서 다른 것에 깔린다 */
export type TPlace = "floor" | "small" | "rug" | "wall" | "ceiling";

/** 방의 도면 */
export interface IRoomPlan {
  left: number;
  right: number;
  ceiling: number;
  /** 벽과 바닥이 만나는 높이 */
  foot: number;
  /** 바닥이 끝나는 높이 */
  edge: number;
  /** 창문의 자리. 방 그림의 창에서 옆으로 벗어난 거리다 */
  windows: readonly number[];
  door: { x: number; ground: number };
  /** 벽에서 문이 차지하는 자리. 벽 장식이 여기 걸리면 문 뒤로 가려진다 */
  doorWall: { left: number; right: number; top: number };
  /** 문 앞에 세우는 것이 물러날 수 있는 맨 뒤. 이보다 뒤로 끌면 문을 막아서 옆이나 앞으로 민다. 없으면 막지 않는다 */
  doorstep?: number;
  /** 꾸미기를 열 때 화면 가운데에 두는 x. 없으면 방의 한가운데다 */
  middle?: number;
  /** 가구를 놓을 수 있는 바닥의 앞뒤. wallside보다 뒤에 놓은 것은 모두 벽에 붙인 것이라, 앞뒤를 가리지 않고 놓은 순서로 겹친다 */
  floor: { back: number; wallside: number; front: number };
  /** 작은 것을 얹는 창틀의 높이와, 거기 얹은 것의 깊이 */
  sill: { y: number; ground: number };
  /** 그림에 곱하는 배율. ground는 놓은 깊이고, 벽과 천장에 거는 것은 깊이가 없다 */
  scaleOf: (name: string, ground?: number) => number;
  /** 칸을 눌러서 놓을 때 먼저 보는 자리. 다른 것이 막고 있거나 없으면 rows에서 찾는다 */
  spotOf?: (name: string) => { x: number; y: number } | undefined;
  /** 칸을 눌러서 놓을 때 빈자리를 찾아보는 높이 */
  rows: Record<TPlace, readonly number[]>;
  /** 가구를 찍는 순서. back과 wall은 캐릭터보다 늘 뒤에 있고, floor만 캐릭터와 앞뒤를 견준다 */
  layerOf: (item: Pick<IPlacedItem, "name" | "place" | "ground">) => TLayer;
  finish: IRoomFinish;
}

/** 가구를 찍는 방법. 각자의 집은 자리마다 하나씩 놓던 때와 같아 보여야 해서 우리 방과 조금씩 다르다 */
export interface IRoomFinish {
  /** 그림에서 놓은 자리(x, y)에 맞출 점. 없으면 벽에 거는 것은 한가운데, 나머지는 밑변의 가운데다 */
  anchorOf?: (name: string) => { x: number; y: number } | undefined;
  /** 가구를 구워 두는 배율. 놓은 크기를 덮는 가장 작은 것으로 굽고, 다 작으면 마지막 것을 늘려 쓴다 */
  bakes: readonly number[];
  /** 바닥 그림자의 폭에 곱하는 값과, canvas 2D에서 밑변보다 올려 그리는 높이 */
  shade: { flat: number; gpu: number; up: number };
  /** 새로 놓은 것이 떨어지는 높이와, 걸린 것이 흔들리고 펴지는 정도. 러그는 fallsRug일 때만 떨어진다 */
  landing: { drop: number; swing: number; squash: number; fallsRug: boolean };
  /** 캐릭터와 앞뒤를 견줄 때 밑변에서 뒤로 물리는 깊이. 의자에 걸터앉은 캐릭터가 의자에 가리지 않게 한다 */
  setback: number;
}

/** 창 가운데와, 창틀에 얹을 수 있는 폭의 절반 */
const SILL = { x: 81, half: 46 } as const;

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

/** 우리 방에서 자리마다 키우는 배율. 그림은 뒤쪽 자리의 가구를 작게 그려 둔 것이라, 아무 데나 놓으면 소파 옆 책장이 장난감처럼 보인다 */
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

const OUR_FLOOR = { back: 214, wallside: 214, front: 466 } as const;
/** 바닥 앞쪽에 놓을수록 커지는 배율 */
const nearOf = (ground: number) => 0.92 + (clamp(ground, OUR_FLOOR.back, OUR_FLOOR.front) - OUR_FLOOR.back) * 0.001;

/** 둘이 함께 꾸미는 우리 방 */
export const OUR_ROOM: IRoomPlan = {
  left: -130,
  right: 790,
  ceiling: -150,
  foot: 206,
  edge: 480,
  windows: [0, 380],
  door: { x: 690, ground: 244 },
  doorWall: { left: 638, right: 742, top: 50 },
  floor: OUR_FLOOR,
  sill: { y: 153, ground: 206 },
  scaleOf: (name, ground) => sizeOf(name) * (ground === undefined ? 1 : nearOf(ground)),
  rows: { floor: [330, 400, 262], small: [153, 420, 360], rug: [390, 330, 450], wall: [40, -50, 120], ceiling: [20, -10] },
  layerOf: ({ place }) => (place === "small" ? "floor" : place),
  finish: { bakes: [1.5], shade: { flat: 0.94, gpu: 0.94, up: 0 }, landing: { drop: 46, swing: 2.4, squash: 0, fallsRug: false }, setback: 0 },
};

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

/** 놓인 가구가 방에서 차지하는 네모. 천장에 거는 것은 긴 줄을 빼고 잰다 */
export const frameOf = ({ place, x, y, k, width, height }: IPlacedItem): IBox => ({
  left: x - width / 2,
  right: x + width / 2,
  top: place === "wall" ? y - height / 2 : place === "ceiling" ? Math.max(y - height, y - 90 * k) : y - height,
  bottom: place === "wall" ? y + height / 2 : y,
});

interface ITop {
  id?: string;
  left: number;
  right: number;
  y: number;
  ground: number;
}

const topsOf = ({ windows, sill }: IRoomPlan, placed: readonly IPlacedItem[]): ITop[] => [
  ...windows.map(dx => ({ left: SILL.x + dx - SILL.half, right: SILL.x + dx + SILL.half, y: sill.y, ground: sill.ground })),
  ...placed.flatMap(item => {
    const top = TOPS[item.name];
    return top ? [{ id: item.id, left: item.x - top.half * item.k, right: item.x + top.half * item.k, y: item.y - top.up * item.k, ground: item.ground + 0.2 }] : [];
  }),
];

/** 끌어온 자리가 윗면에서 이만큼 안쪽이면 얹는다 */
const TOP_REACH = { x: 16, y: 40 };

/** 문 왼쪽과 오른쪽, 그리고 clear 가운데 (x, y)에서 가장 가까운 자리. 방 밖으로 나가는 자리는 뺀다 */
const besideDoor = ({ left, right, doorWall }: IRoomPlan, x: number, y: number, halfWidth: number, clear: { x: number; y: number } | undefined) => {
  if (x + halfWidth <= doorWall.left || x - halfWidth >= doorWall.right) return { x, y };
  const sides = [doorWall.left - halfWidth, doorWall.right + halfWidth].filter(at => at - halfWidth >= left && at + halfWidth <= right).map(at => ({ x: at, y }));
  return [...sides, ...(clear ? [clear] : [])].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] ?? { x, y };
};

const settleOne = (plan: IRoomPlan, item: IRoomItem, tops: readonly ITop[]): IPlacedItem => {
  const { left, right, ceiling, foot, edge, floor } = plan;
  const place = placeOf(item.name);
  const size = plan.scaleOf(item.name);
  const box = boxOf(item.name);
  const at = (x: number, y: number, k: number, ground: number, on?: string): IPlacedItem => {
    const half = Math.min((box.width * k) / 2, (right - left) / 2);
    return { ...item, x: Math.round(clamp(x, left + half, right - half)), y: Math.round(y), place, k, ground, width: box.width * k, height: box.height * k, ...(on !== undefined && { on }) };
  };
  if (place === "wall") {
    const half = (box.height * size) / 2;
    const halfWidth = (box.width * size) / 2;
    const spot = { x: clamp(item.x, left + halfWidth, right - halfWidth), y: clamp(item.y, ceiling + half + 6, foot - half - 8) };
    const above = plan.doorWall.top - half;
    const { x, y } = spot.y <= above ? spot : besideDoor(plan, spot.x, spot.y, halfWidth, above - half >= ceiling ? { x: spot.x, y: above } : undefined);
    return at(x, y, size, 0);
  }
  // 줄이 천장에 닿아 있어야 해서, 그림에 그려 둔 줄의 길이보다 낮게는 내리지 않는다.
  if (place === "ceiling") return at(item.x, clamp(item.y, ceiling + 84 * size, ceiling + box.height * size - 4), size, floor.front);
  if (place === "small") {
    const near = tops
      .filter(top => item.x > top.left - TOP_REACH.x && item.x < top.right + TOP_REACH.x && Math.abs(item.y - top.y) < TOP_REACH.y)
      .sort((a, b) => Math.abs(item.y - a.y) - Math.abs(item.y - b.y))[0];
    if (near) return at(clamp(item.x, near.left, near.right), near.y, plan.scaleOf(item.name, near.ground), near.ground, near.id);
  }
  const y = clamp(item.y, place === "rug" ? floor.back + box.height * size : floor.back, place === "rug" ? edge - 6 : floor.front);
  const k = plan.scaleOf(item.name, y);
  if (place !== "rug" && plan.doorstep !== undefined && y < plan.doorstep) {
    const halfWidth = (box.width * k) / 2;
    const spot = besideDoor(plan, clamp(item.x, left + halfWidth, right - halfWidth), y, halfWidth, { x: item.x, y: plan.doorstep });
    return at(spot.x, spot.y, plan.scaleOf(item.name, spot.y), Math.max(spot.y, floor.wallside));
  }
  return at(item.x, y, k, Math.max(y, floor.wallside));
};

/** 저장된 자리를 자리 규칙에 맞춘다. 얹혀 있던 책장을 상대가 치웠으면 바닥으로 내려온다 */
export const settle = (plan: IRoomPlan, items: readonly IRoomItem[]): IPlacedItem[] => {
  const known = items.filter(item => isFurniture(item.name));
  const tops = topsOf(plan, known.filter(item => TOPS[item.name]).map(item => settleOne(plan, item, [])));
  return known.map(item => settleOne(plan, item, tops));
};

const plain = ({ id, name, x, y, flip }: IRoomItem): IRoomItem => ({ id, name, x, y, flip });

/** 가구를 (x, y)로 끌었을 때 자리가 바뀌는 것들. 위에 얹은 것도 같이 옮긴다 */
export const movedTo = (plan: IRoomPlan, items: readonly IRoomItem[], id: string, x: number, y: number): IRoomItem[] => {
  const placed = settle(plan, items);
  const item = placed.find(each => each.id === id);
  if (!item) return [];
  const others = placed.filter(each => each.id !== id);
  const next = settleOne(plan, { ...plain(item), x, y }, topsOf(plan, others));
  const [top] = topsOf(plan, [next]).filter(each => each.id === id);
  const riders = top ? others.filter(each => each.on === id).map(each => ({ ...plain(each), x: Math.round(each.x + next.x - item.x), y: Math.round(top.y) })) : [];
  return [plain(next), ...riders];
};

/** 우리 방에서 바꾼 것. 서버로 보내는 모양과 같다 */
export interface IRoomEdit {
  look?: Partial<IRoomLook>;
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
export const applyEdit = <T extends Pick<IRoom, "look" | "items">>(room: T, { look, put = [], remove = [] }: IRoomEdit): T => {
  const touched = new Set([...remove, ...put.map(item => item.id)]);
  return { ...room, look: { ...room.look, ...look }, items: [...room.items.filter(item => !touched.has(item.id)), ...put] };
};

/** edit을 room에 적용한 뒤 되돌리는 데 필요한 것 */
export const undoOf = (room: IRoom, { look, put = [], remove = [] }: IRoomEdit): IRoomEdit => {
  const before = (id: string) => room.items.find(item => item.id === id);
  const back = [...put.map(item => item.id), ...remove].flatMap(id => before(id) ?? []);
  const added = put.filter(item => !before(item.id)).map(item => item.id);
  const lookBefore = look && Object.fromEntries(Object.keys(look).map(slot => [slot, room.look[slot as keyof IRoomLook]]));
  return { ...(look && { look: lookBefore }), ...(back.length > 0 && { put: back }), ...(added.length > 0 && { remove: added }) };
};

/** 바꾼 것과, 그때의 방에서 셈해 둔 되돌릴 것 */
export interface IRoomUndo {
  edit: IRoomEdit;
  back: IRoomEdit;
}

const isSameItem = (a: IRoomItem | undefined, b: IRoomItem | undefined) => a === b || (!!a && !!b && a.name === b.name && a.x === b.x && a.y === b.y && a.flip === b.flip);

/** 되돌릴 것 가운데 지금 방에 해도 되는 것. 내가 바꾼 뒤로 상대가 치우거나 옮긴 가구와 상대가 바꾼 벽지는 상대가 한 대로 두고, 그사이 상대가 마지막 하나를 놓은 가구도 다시 놓지 않는다 */
const liveUndoOf = (room: IRoom, { edit, back }: IRoomUndo): IRoomEdit => {
  const now = (id: string) => room.items.find(item => item.id === id);
  const isMine = (id: string) => isSameItem(now(id), edit.put?.find(item => item.id === id));
  const put = (back.put ?? []).filter(item => isMine(item.id) && (!!now(item.id) || leftOf(room, item.name) > 0));
  const remove = (back.remove ?? []).filter(isMine);
  const look = Object.entries(back.look ?? {}).filter(([slot]) => room.look[slot as keyof IRoomLook] === edit.look?.[slot as keyof IRoomLook]);
  return { ...(look.length > 0 && { look: Object.fromEntries(look) }), ...(put.length > 0 && { put }), ...(remove.length > 0 && { remove }) };
};

/** 지금 되돌릴 것과 그 앞에 남는 단계. 상대가 한 일에 모두 밀린 단계는 지나간다 */
export const lastUndoOf = (room: IRoom, undos: readonly IRoomUndo[]): { back: IRoomEdit; rest: IRoomUndo[] } | undefined => {
  for (let i = undos.length - 1; i >= 0; i--) {
    const back = liveUndoOf(room, undos[i]!);
    if (!isEmptyEdit(back)) return { back, rest: undos.slice(0, i) };
  }
  return undefined;
};

export const isEmptyEdit = ({ look, put = [], remove = [] }: IRoomEdit) => !look && put.length === 0 && remove.length === 0;

/** 가구를 치운다. 위에 얹은 것은 그 앞 바닥으로 내린다 */
export const removalOf = (plan: IRoomPlan, items: readonly IRoomItem[], id: string): IRoomEdit => {
  const placed = settle(plan, items);
  const item = placed.find(each => each.id === id);
  const riders = placed.filter(each => each.on === id).map(each => ({ ...plain(each), y: item!.y }));
  return { remove: [id], ...(riders.length > 0 && { put: riders }) };
};

/** 아직 놓지 않고 남은 가구의 수 */
export const leftOf = ({ stock, items }: IRoom, name: string) => (stock[name] ?? 0) - items.filter(item => item.name === name).length;

/** 고른 칸만 보낸다. 나머지까지 보내면 그사이 상대가 바꾼 칸을 옛것으로 덮는다 */
export const lookEdit = (slot: keyof IRoomLook, part: string): IRoomEdit => ({ look: { [slot]: applyHomeItem(DEFAULT_HOME, slot, part)[slot] } });

const STEPS = [0, -96, 96, -192, 192, -288, 288];

/** 작은 쪽이 이만큼 가려지면 막힌 자리로 본다. 자리마다 하나씩 놓던 방에서 이웃한 자리끼리는 이보다 덜 겹치고, 같은 자리끼리는 더 겹친다 */
const BLOCKED = 0.54;

const isBlocked = (at: IPlacedItem, placed: readonly IPlacedItem[]) => {
  const a = frameOf(at);
  return placed.some(each => {
    if ((each.place === "rug") !== (at.place === "rug") || (each.place === "wall") !== (at.place === "wall")) return false;
    const b = frameOf(each);
    const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    const smaller = Math.min((a.right - a.left) * (a.bottom - a.top), (b.right - b.left) * (b.bottom - b.top));
    return width > 0 && height > 0 && width * height > smaller * BLOCKED;
  });
};

/** 칸을 눌러서 놓을 때의 자리. 도면이 정한 자리가 비어 있으면 거기고, 아니면 보고 있는 가운데부터 찾아서 같은 방식으로 놓는 것과 겹치지 않는 첫 자리를 고른다. taken은 가구가 아니어도 비워 둘 자리다 */
export const freeSpotOf = (plan: IRoomPlan, items: readonly IRoomItem[], name: string, middle: number, taken: readonly Pick<IPlacedItem, "place" | "x" | "y" | "width">[] = []): { x: number; y: number } => {
  const placed = settle(plan, items);
  const place = placeOf(name);
  const tops = topsOf(plan, placed);
  const spot = plan.spotOf?.(name);
  const first = spot && settleOne(plan, { id: "", name, ...spot, flip: false }, tops);
  if (first && !isBlocked(first, placed)) return { x: first.x, y: first.y };
  const spots = plan.rows[place].flatMap(y => STEPS.map(dx => settleOne(plan, { id: "", name, x: middle + dx, y, flip: false }, tops)));
  const overlapOf = (at: IPlacedItem) =>
    [...placed, ...taken].reduce((sum, each) => {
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
