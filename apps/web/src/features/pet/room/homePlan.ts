import { applyHomeItem, DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES, inDrawOrder, isSameHome, type IHome, type THomeSlot } from "@/features/pet/home";
import type { ISeat } from "@/features/pet/meet/venues";
import { SEATS } from "@/features/pet/stageRoom";
import { CENTER_X } from "@/features/pet/stageView";
import { artOf } from "./roomArt";
import { applyEdit, freeSpotOf, lookOf, placeOf, settle, type IPlacedItem, type IRoomEdit, type IRoomItem, type IRoomPlan } from "./roomPlan";

/**
 * 각자의 집의 도면과, 자리마다 가구를 하나씩 놓던 방(IHome.furniture)을 놓은 좌표와 서로 바꾸는 규칙.
 * 서버는 좌표를 모르는 예전 화면을 위해 furniture도 계속 저장한다(server/internal/pet/home_items.go). 자리와 좌표의 뜻은 여기만 안다
 */

/** 서버와 주고받는, 집에 놓은 가구 하나. 가구마다 하나씩만 놓아서 이름이 id다 */
export type THomeItem = Omit<IRoomItem, "id">;

const SILL = { y: 157, ground: 198 } as const;

/** 자리마다 하나씩 놓던 때 name을 그리던 데. 모르는 가구면 없다. 창틀의 물건은 밑변이 조금씩 달라서 창틀 높이로 본다 */
export const homeSpotOf = (name: string): { x: number; y: number } | undefined => {
  const box = artOf(name)?.box;
  const place = placeOf(name);
  return box && { x: Math.round((box.left + box.right) / 2), y: place === "small" ? SILL.y : Math.round(place === "wall" ? (box.top + box.bottom) / 2 : box.bottom) };
};

/** 캐릭터가 설 수 있는 바닥의 맨 뒤. 이보다 뒤에 놓은 가구는 캐릭터를 가리지 않는다 */
export const HOME_WALK = { left: -26, right: 512, back: 262, front: 378 } as const;
/** 앞으로 1만큼 끌어올 때마다 커지는 배율. 뒤쪽 자리의 가구는 작게 그려 두어서, 우리 방보다 가팔라야 소파 옆에 온 책장이 장난감처럼 보이지 않는다 */
const NEARER = 0.0025;
/** 창틀에 얹던 것은 그대로 키우면 바닥에서 캐릭터의 다리만 해진다 */
const NEARER_SMALL = 0.0015;

export const HOME_ROOM: IRoomPlan = {
  left: -96,
  right: 560,
  ceiling: -150,
  foot: 206,
  edge: 404,
  windows: [0],
  middle: CENTER_X,
  door: { x: 452, ground: 266 },
  doorWall: { left: 400, right: 504, top: 50 },
  // 드나드는 자리를 비워 둔다. 문은 뒤쪽 가구보다 나중에 그려서, 여기보다 뒤에 세우면 가구가 문에 잘려 보인다.
  doorstep: 300,
  // 책장과 화분처럼 뒤쪽 자리에 나란히 두던 것은 밑변이 206부터 214까지 조금씩 다르다. 앞쪽은 캐릭터가 걷는 데까지고, 더 앞은 돌보기 버튼에 가린다.
  floor: { back: 206, wallside: 214, front: HOME_WALK.front },
  sill: SILL,
  // 원래 자리에서는 그림 그대로라서, 좌표로 바꾼 집이 전과 같아 보인다.
  scaleOf: (name, ground) => {
    if (ground === undefined) return 1;
    return placeOf(name) === "small" ? 1 + (ground - SILL.ground) * NEARER_SMALL : 1 + (ground - (homeSpotOf(name)?.y ?? ground)) * NEARER;
  },
  spotOf: homeSpotOf,
  rows: { floor: [300, 350, 236], small: [SILL.y, 340, 370], rug: [314, 370, 270], wall: [88, 10, 140], ceiling: [56, 84] },
  layerOf: ({ name, place, ground }) => {
    if (place === "floor" || place === "small") return ground <= SILL.ground ? "wall" : ground < HOME_WALK.back ? "back" : "floor";
    // 가랜드와 전구는 벽에 걸지만 천장 장식처럼 앞에 늘어진다.
    return FURNITURE_ZONES[name] === "ceiling" ? "ceiling" : place;
  },
  finish: { anchorOf: homeSpotOf, bakes: [1, 1.5], shade: { flat: 0.96, gpu: 0.92, up: 1 }, landing: { drop: 90, swing: 3.4, squash: -0.5, fallsRug: true }, setback: 6 },
};

/** 서버가 준 집을 놓은 가구로 바꾼다. 겹쳤을 때 아래에 오는 것부터고, saved가 없으면 furniture를 모두 원래 자리에 놓는다 */
export const homeItemsFrom = ({ furniture }: IHome, saved: readonly THomeItem[] | null | undefined): IRoomItem[] => {
  const placed = (saved ?? []).map(item => ({ id: item.name, ...item }));
  // 좌표 없이 furniture에만 있는 것은 저장한 뒤에 예전 화면에서 놓은 것이다. 나중에 만진 것이라 맨 위에 둔다.
  const added = inDrawOrder(furniture.filter(name => !placed.some(item => item.name === name)));
  return [
    ...placed,
    ...added.flatMap(name => {
      const spot = homeSpotOf(name);
      return spot ? [{ id: name, name, ...spot, flip: false }] : [];
    }),
  ];
};

/** 예전 화면에 보여 줄 furniture. 같은 자리에 여럿이면 나중에 만진 것이 남는다 */
export const furnitureOf = (items: readonly IRoomItem[]): string[] => items.reduce((home, { name }) => applyHomeItem(home, "home", name), DEFAULT_HOME).furniture;

/** 놓은 자리까지 아는 집. items가 없으면 furniture를 모두 원래 자리에 놓은 집으로 본다 */
export interface IFurnishedHome extends IHome {
  /** 있으면 furniture에는 여기 놓인 것의 이름이 모두 들어 있다 */
  items?: IRoomItem[];
}

const withItems = (home: IHome, items: IRoomItem[]): IFurnishedHome => ({ ...home, furniture: items.map(({ name }) => name), items });

export const furnishedOf = (home: IHome, saved: readonly THomeItem[] | null | undefined): IFurnishedHome => withItems(home, homeItemsFrom(home, saved));

export const itemsIn = (home: IFurnishedHome): IRoomItem[] => home.items ?? homeItemsFrom(home, null);

export const isSameFurnished = (a: IFurnishedHome, b: IFurnishedHome) => {
  const [p, q] = [itemsIn(a), itemsIn(b)];
  return isSameHome(a, b) && p.every(({ name, x, y, flip }, index) => name === q[index]!.name && x === q[index]!.x && y === q[index]!.y && flip === q[index]!.flip);
};

/** 집 꾸미기에서 바꾼 것을 적용한다 */
export const editHome = (home: IFurnishedHome, change: IRoomEdit): IFurnishedHome => {
  const { look, items } = applyEdit({ look: lookOf(home), items: itemsIn(home) }, change);
  return withItems({ ...home, ...look }, items);
};

/** 상점에서 캐릭터가 서 있는 자리. 담은 가구가 캐릭터 뒤로 들어가면 놓아 본 모습이 안 보인다 */
const BUYER_SPOT = { place: "floor", x: CENTER_X, y: 296, width: 100 } as const;

/** 상점에서 담은 방 상품을 놓아 본다. 가구는 원래 자리가 비어 있으면 거기에, 아니면 빈 데에 놓는다 */
export const withHomeItem = (home: IFurnishedHome, slot: THomeSlot, part: string): IFurnishedHome => {
  if (slot !== "home") return { ...home, ...lookOf(applyHomeItem(home, slot, part)) };
  const items = itemsIn(home);
  if (!Object.hasOwn(FURNITURE_LABELS, part) || items.some(({ name }) => name === part)) return home;
  return withItems(home, [...items, { id: part, name: part, ...freeSpotOf(HOME_ROOM, items, part, CENTER_X, [BUYER_SPOT]), flip: false }]);
};

/** 좌표를 모르는 예전 서버에 저장될 모습. 자리마다 하나씩만 남고 모두 원래 자리로 돌아간다 */
export const inOldSpots = (home: IFurnishedHome): IFurnishedHome => furnishedOf({ ...home, furniture: furnitureOf(itemsIn(home)) }, null);

/** 서버에 저장할 집. 좌표를 모르는 예전 서버(knowsSpots가 false)에는 좌표를 보내지 않는다 */
export const homeOrderOf = (home: IFurnishedHome, knowsSpots: boolean): { home: IHome; homeItems?: THomeItem[] } => {
  const items = itemsIn(home);
  return { home: { ...lookOf(home), furniture: furnitureOf(items) }, ...(knowsSpots && { homeItems: items.map(({ name, x, y, flip }) => ({ name, x, y, flip })) }) };
};

/** 가구의 원래 자리를 기준으로 적은 점(x, ground)을 놓인 자리로 옮긴다 */
const besideOf = ({ name, x, y, k, flip }: IPlacedItem, at: { x: number; ground: number }) => {
  const spot = homeSpotOf(name)!;
  return { x: Math.round(x + (at.x - spot.x) * k * (flip ? -1 : 1)), ground: Math.round(y + (at.ground - spot.y) * k) };
};

/** 의자마다 앉는 자리와 높이, 보는 쪽 */
export const chairOf = (item: IPlacedItem) => {
  const seat = SEATS[item.name];
  return seat && { ...besideOf(item, seat), lift: Math.round((seat.seat ?? 0) * item.k), faces: item.flip ? (-seat.faces as -1 | 1) : seat.faces };
};

/** 러그에 앉는 자리. 러그마다 폭이 조금씩 달라도 원래 자리에서는 방 한가운데에 앉는다 */
export const rugSpotOf = (item: IPlacedItem, ground: number) => besideOf(item, { x: homeSpotOf(item.name)!.x, ground });

/** 만나기의 집에서 앉을 수 있는 가구와 러그. 앉은 사람을 상대에게 id로 알려서, 예전 화면도 아는 이름을 쓴다 */
export const homeSeatsOf = (home: IFurnishedHome): ISeat[] => {
  const placed = settle(HOME_ROOM, itemsIn(home));
  const chairs = placed.flatMap<ISeat>(item => {
    const chair = chairOf(item);
    const reach = Math.round(24 * item.k);
    return chair ? [{ id: item.name, kind: "bench", x: chair.x, ground: chair.ground, lift: chair.lift, slots: item.name === "sofa" ? [-reach, reach] : [0] }] : [];
  });
  const rugs = placed
    .filter(item => item.place === "rug")
    .map((item, index): ISeat => {
      const reach = Math.round(36 * item.k);
      return { id: index === 0 ? "rug" : `rug-${item.name}`, kind: "floor", ...rugSpotOf(item, 294), lift: -9, slots: [-reach, reach] };
    });
  return [...chairs, ...rugs];
};
