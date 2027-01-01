import { HOME_ROOM, HOME_WALK, homeSeatsOf, type IFurnishedHome } from "@/features/pet/room/homePlan";
import { OUR_ROOM, roomSeatsOf, settle, type IRoom } from "@/features/pet/room/roomPlan";
import type { TOutdoorId, TVenueId } from "./venueIds";
import { OUTDOORS } from "./venuePlans";

/**
 * 만나기에서 다니는 장소. 집 두 채와 우리 방은 방 그림(360 x 330) 좌표를 그대로 쓰고, 바깥 장소는 걷는 바닥이 y = 560부터 830 사이인 좌표를 쓴다.
 * 그림은 모르고 걸을 수 있는 곳과 할 수 있는 일만 적어서 canvas 없이 시험할 수 있다. 바깥 장소의 바닥은 venuePlans.ts에 있고, 그림은 venueLayouts가 같은 좌표로 그린다
 */
export { isVenueId, VENUE_IDS, type TOutdoorId, type TVenueId } from "./venueIds";

/** 바닥은 비스듬히 누워 보여서 앞뒤 거리는 이만큼 늘려서 잰다. actor.ts가 걸을 때 쓰는 값과 같다 */
export const DEPTH = 1.8;

export interface ISpotAt {
  x: number;
  ground: number;
}

/** 설 수 없는 곳. 바닥에 누운 타원이다 */
export interface IBlock extends ISpotAt {
  rx: number;
  ry: number;
}

/** 걸어 들어가는 물. 바닥에 누운 타원이고 물가에서 안으로 갈수록 깊어진다. depth는 가장 깊은 데서 발이 가라앉는 높이(캐릭터 좌표)다 */
export interface IPool extends IBlock {
  depth: number;
}

/** 다른 장소로 가는 문이나 길목. at은 건너가서 서는 자리의 문 id다 */
export interface IPortal extends ISpotAt {
  id: string;
  to: TVenueId;
  at: string;
  verb: string;
  /** 이름표를 띄울 자리. 없으면 문 위에 띄운다 */
  label?: { x: number; y: number };
}

/** float은 물에 뜬 배, ride는 회전목마, bath는 물속에 앉아 몸을 담그는 자리다. swing과 float, ride는 앉은 사람을 싣고 움직인다 */
export type TSeatKind = "bench" | "floor" | "swing" | "float" | "ride" | "bath";

const MOVING_SEATS: ReadonlySet<TSeatKind> = new Set(["swing", "float", "ride"]);
export const isMovingSeat = (seat: { kind: TSeatKind }) => MOVING_SEATS.has(seat.kind);

/** 앉는 자리. slots는 가운데에서 옆으로 벗어난 거리이고 한 칸에 한 명씩 앉는다 */
export interface ISeat extends ISpotAt {
  id: string;
  kind: TSeatKind;
  lift: number;
  slots: readonly number[];
}

/** 놀 것을 쓸 때 캐릭터가 하는 몸짓. ball은 차고, pet과 build는 쓰다듬고, pick과 look은 들여다보고, eat은 먹고, play는 신나 하고, touch는 손을 뻗는다. write와 garden은 몸짓 없이 시트를 연다 */
export type TToyKind = "ball" | "pet" | "build" | "pick" | "look" | "eat" | "play" | "touch" | "write" | "garden";

export type TTouchPart = "head" | "back";
/** 안무의 손이 따라가는, 움직이는 자리 */
export type THeldPart = TTouchPart | "reel";

/** 가까이 가서 만지는 것. 공은 걸어가서 부딪히기만 해도 굴러간다. 만졌을 때 벌어지는 일은 venueLayouts가 같은 id로 고른 prop이 정한다 */
export interface IToy extends ISpotAt {
  id: string;
  kind: TToyKind;
  verb: string;
  reach: number;
  /** 누르면 이 놀 것을 쓴 것으로 보는 범위. 서 있는 그림은 발밑보다 위쪽을 누르기 쉬워서 위로 넓다. 꽃밭처럼 걸어 들어가는 곳에는 두지 않는다 */
  box?: readonly [side: number, up: number, down: number];
  /** 동물을 쓰다듬을 자리. 놀 것의 자리에서 옆으로 얼마인지와 바닥에서 얼마나 위인지다. critters에 그린 머리와 등에 맞춘다 */
  touch?: Readonly<Record<TTouchPart, readonly [dx: number, up: number]>>;
  /** 먹는 놀 것에서 두 손으로 들어 입에 대는 음식. parts.js의 HELD나 FOOD의 이름이다 */
  food?: string;
}

export interface IVenue {
  id: TVenueId;
  isHome: boolean;
  floor: { left: number; right: number; back: number; front: number };
  /** 화면이 보여 주는 왼쪽 끝과 오른쪽 끝 */
  span: readonly [left: number, right: number];
  /** 바닥 맨 뒤와 맨 앞에 섰을 때의 캐릭터 배율 */
  scale: readonly [back: number, front: number];
  /** 조이스틱을 끝까지 밀었을 때의 빠르기 */
  pace: number;
  blocks: IBlock[];
  /** 탕처럼 걸어 들어가는 물. 막힌 곳이 아니라서 안에서도 걷는다 */
  pools?: readonly IPool[];
  portals: IPortal[];
  seats: ISeat[];
  toys: IToy[];
  /** 장소를 골라 바로 왔을 때 서는 자리 */
  spawn: ISpotAt;
  /** 상대가 접속해 있지 않을 때 상대 캐릭터가 머무는 자리. 상대의 집에만 있다 */
  rest?: ISpotAt;
}

const homeOf = (id: "myHome" | "partnerHome", home: IFurnishedHome): IVenue => ({
  id,
  isHome: true,
  floor: HOME_WALK,
  span: [HOME_ROOM.left, HOME_ROOM.right],
  scale: [0.75, 0.92],
  pace: 150,
  blocks: [],
  portals: [{ id: "door", ...HOME_ROOM.door, to: "village", at: id === "myHome" ? "myDoor" : "partnerDoor", verb: "동네로 나가기", label: { x: HOME_ROOM.door.x, y: 44 } }],
  seats: homeSeatsOf(home),
  toys: [],
  spawn: { x: 400, ground: 300 },
  rest: id === "partnerHome" ? { x: 190, ground: 300 } : undefined,
});

/** 둘이 함께 꾸미는 방. 두 사람의 집보다 넓고, 앉을 자리가 가구를 놓은 데를 따라간다 */
const ourRoomOf = ({ items }: IRoom): IVenue => ({
  id: "ourRoom",
  isHome: true,
  floor: { left: OUR_ROOM.left + 36, right: OUR_ROOM.right - 36, back: 240, front: OUR_ROOM.edge - 22 },
  span: [OUR_ROOM.left, OUR_ROOM.right],
  scale: [0.75, 1],
  pace: 170,
  blocks: [],
  portals: [{ id: "door", ...OUR_ROOM.door, to: "village", at: "ourDoor", verb: "동네로 나가기", label: { x: OUR_ROOM.door.x, y: 44 } }],
  seats: roomSeatsOf(settle(OUR_ROOM, items)),
  toys: [],
  spawn: { x: 600, ground: 400 },
});

export interface IHomes {
  mine: IFurnishedHome;
  partner: IFurnishedHome;
  ours: IRoom;
}

export const venueOf = (id: TVenueId, homes: IHomes): IVenue => 
  id === "myHome" ? homeOf(id, homes.mine) : id === "partnerHome" ? homeOf(id, homes.partner) : id === "ourRoom" ? ourRoomOf(homes.ours) : OUTDOORS[id];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 앞뒤를 늘려 잰 두 자리 사이의 거리 */
export const distanceOf = (a: ISpotAt, b: ISpotAt) => Math.hypot(a.x - b.x, (a.ground - b.ground) * DEPTH);

export const scaleAt = ({ floor, scale }: IVenue, ground: number) => scale[0] + (scale[1] - scale[0]) * clamp((ground - floor.back) / (floor.front - floor.back), 0, 1);

/** 길을 찾을 때 보는 것. 가구가 놓인 방처럼 장소가 아닌 바닥도 넘긴다 */
export type TGroundPlan = Pick<IVenue, "floor" | "blocks" | "pools">;

/** 바닥 안에서 가려는 자리와 가장 가까운 설 수 있는 자리. 막힌 곳 안이면 가운데에서 바깥쪽으로 밀어낸다 */
export const fitTo = ({ floor, blocks }: TGroundPlan, x: number, ground: number): ISpotAt => {
  const at = { x: clamp(x, floor.left, floor.right), ground: clamp(ground, floor.back, floor.front) };
  for (const block of blocks) {
    const dx = (at.x - block.x) / block.rx;
    const dy = (at.ground - block.ground) / block.ry;
    const inside = Math.hypot(dx, dy);
    if (inside >= 1) continue;
    // 한가운데면 밀어낼 방향이 없어서 앞쪽으로 뺀다.
    const [ux, uy] = inside < 0.001 ? [0, 1] : [dx / inside, dy / inside];
    at.x = clamp(block.x + ux * block.rx, floor.left, floor.right);
    at.ground = clamp(block.ground + uy * block.ry, floor.back, floor.front);
  }
  return at;
};

/** 물가에서 이만큼(타원 반지름에 견준 비율) 들어가면 가장 깊다 */
const POOL_SLOPE = 0.3;
/** 물가를 두른 돌까지 친 폭. 물의 타원에 견준 비율이다 */
const POOL_RIM = 1.16;

const insideOf = (pool: IBlock, at: ISpotAt) => 1 - Math.hypot((at.x - pool.x) / pool.rx, (at.ground - pool.ground) / pool.ry);

/** 그 자리가 들어 있는 물 */
export const poolAt = ({ pools = [] }: Pick<IVenue, "pools">, at: ISpotAt) => pools.find(pool => insideOf(pool, at) > 0);

/** 그 자리에 서면 발이 물에 가라앉는 높이(화면 좌표). 물 밖이면 0이다 */
export const depthAt = (venue: IVenue, at: ISpotAt) => {
  const pool = poolAt(venue, at);
  if (!pool) return 0;
  const t = Math.min(1, insideOf(pool, at) / POOL_SLOPE);
  return pool.depth * scaleAt(venue, at.ground) * t * t * (3 - 2 * t);
};

/** 물가에서 margin 안에 있는지. 물 안도 친다 */
export const isPoolside = ({ pools = [] }: Pick<IVenue, "pools">, at: ISpotAt, margin: number) =>
  pools.some(pool => insideOf({ ...pool, rx: pool.rx + margin, ry: pool.ry + margin / DEPTH }, at) > 0);

/** 문으로 건너왔을 때 서는 자리. 문이나 길목에서 한 걸음 안쪽이다 */
export const arrivalOf = (venue: IVenue, portalId: string | undefined): ISpotAt => {
  const portal = venue.portals.find(each => each.id === portalId);
  if (!portal) return venue.spawn;
  const { floor } = venue;
  const middle = (floor.left + floor.right) / 2;
  const isEdge = portal.x < floor.left + 60 || portal.x > floor.right - 60;
  return isEdge ? { x: portal.x + (portal.x < middle ? 70 : -70), ground: portal.ground } : { x: portal.x, ground: clamp(portal.ground + 26, floor.back, floor.front) };
};

/** 문과 길목에 닿는 거리 */
export const PORTAL_REACH = 78;
export const SEAT_REACH = 96;

export type TNearby = { kind: "portal"; portal: IPortal } | { kind: "seat"; seat: ISeat } | { kind: "toy"; toy: IToy };

/** 지금 자리에서 손이 닿는 것 가운데 가장 가까운 하나. toyAt은 공처럼 움직이는 것의 지금 자리다 */
export const nearbyOf = (venue: IVenue, at: ISpotAt, toyAt: (toy: IToy) => ISpotAt = toy => toy): TNearby | undefined => {
  const found: { thing: TNearby; distance: number }[] = [];
  const add = (thing: TNearby, where: ISpotAt, reach: number) => {
    const distance = distanceOf(at, where);
    // 닿는 거리가 서로 달라서, 닿는 거리에 견준 가까움으로 고른다.
    if (distance <= reach) found.push({ thing, distance: distance / reach });
  };
  for (const portal of venue.portals) add({ kind: "portal", portal }, portal, PORTAL_REACH);
  for (const seat of venue.seats) add({ kind: "seat", seat }, seat, SEAT_REACH + Math.max(...seat.slots.map(Math.abs)));
  for (const toy of venue.toys) add({ kind: "toy", toy }, toyAt(toy), toy.reach);
  return found.sort((a, b) => a.distance - b.distance)[0]?.thing;
};

const SEAT_BOX: Record<TSeatKind, readonly [side: number, up: number, down: number]> = {
  bench: [36, 70, 14],
  floor: [46, 26, 28],
  swing: [30, 130, 14],
  float: [44, 96, 14],
  ride: [44, 120, 24],
  bath: [46, 40, 30],
};

/** 누른 자리에 있는 문, 앉을 자리, 놀 것. 겹쳐 있으면 앞에 있는 것이다 */
export const pickedOf = (venue: IVenue, x: number, y: number, toyAt: (toy: IToy) => ISpotAt = toy => toy): TNearby | undefined => {
  const found: { thing: TNearby; ground: number }[] = [];
  const add = (thing: TNearby, at: ISpotAt, [side, up, down]: readonly [number, number, number]) => {
    if (Math.abs(x - at.x) <= side && y >= at.ground - up && y <= at.ground + down) found.push({ thing, ground: at.ground });
  };
  for (const portal of venue.portals) {
    const isSign = !venue.isHome && !!portal.label;
    add({ kind: "portal", portal }, portal, isSign ? [50, 30, 24] : [44, venue.isHome ? 215 : 135, 24]);
    // 길목은 바닥의 고리뿐 아니라 표지판을 눌러도 간다.
    if (portal.label && isSign) add({ kind: "portal", portal }, { x: portal.label.x, ground: portal.label.y }, [60, 34, 70]);
  }
  for (const seat of venue.seats) {
    const [side, up, down] = SEAT_BOX[seat.kind];
    add({ kind: "seat", seat }, seat, [side + Math.max(...seat.slots.map(Math.abs)), up, down]);
  }
  for (const toy of venue.toys) if (toy.box) add({ kind: "toy", toy }, toyAt(toy), toy.box);
  return found.sort((a, b) => b.ground - a.ground)[0]?.thing;
};

/** 멀리서 누른 것을 쓰러 갈 때 설 자리. 오던 쪽에서 손이 닿는 만큼만 다가간다 */
export const approachOf = (venue: IVenue, from: ISpotAt, to: ISpotAt, reach: number): ISpotAt => {
  const distance = distanceOf(from, to);
  if (distance <= reach) return from;
  const share = (reach * 0.7) / distance;
  return fitTo(venue, to.x + (from.x - to.x) * share, to.ground + (from.ground - to.ground) * share);
};

/** 동물의 머리나 등에서 손이 닿을 자리. 쓰다듬는 안무는 이 자리를 골라 쓴다 */
export const petSpotOf = (touch: NonNullable<IToy["touch"]>, at: ISpotAt, part: TTouchPart) => ({ x: at.x + touch[part][0], y: at.ground - touch[part][1] });

/** 놀 것을 쓸 때 손을 뻗을 자리. at은 놀 것이 지금 있는 자리이고, side는 내가 볼 때 놀 것이 있는 쪽이다 */
export const handSpotOf = ({ id, kind, box = [0, 0, 0], touch }: IToy, at: ISpotAt, side: -1 | 1): { x: number; y: number } => {
  const [wide, tall] = box;
  // 동물은 얼굴을 가리지 않게 머리와 등 가운데 내 쪽에 가까운 데에 손을 얹는다.
  if (touch) {
    const part = touch.head[0] * side <= touch.back[0] * side ? "head" : "back";
    const { x, y } = petSpotOf(touch, at, part);
    return { x: at.x - side * Math.max(1, (at.x - x) * side), y };
  }
  // 쌓는 것은 처음에 box보다 훨씬 낮아서, 다 쌓은 높이가 아니라 아래쪽 옆면을 만진다.
  if (kind === "build") return { x: at.x - side * wide * 0.45, y: at.ground - Math.max(30, tall * 0.35) };
  // 불에는 손을 넣지 않고 앞에서 쬔다.
  if (id === "fire") return { x: at.x - side * wide, y: at.ground - tall };
  return { x: at.x - side * wide * 0.4, y: at.ground - clamp(tall * 0.5, 50, 78) };
};

/** a에서 b로 곧게 가면 막힌 곳을 가로지르는지. 둘레를 스치는 것은 가로지르는 것이 아니다 */
const crosses = (block: IBlock, a: ISpotAt, b: ISpotAt) => {
  const ax = (a.x - block.x) / block.rx;
  const ay = (a.ground - block.ground) / block.ry;
  const dx = (b.x - block.x) / block.rx - ax;
  const dy = (b.ground - block.ground) / block.ry - ay;
  const length = dx * dx + dy * dy;
  const t = length < 1e-9 ? 0 : clamp(-(ax * dx + ay * dy) / length, 0, 1);
  return Math.hypot(ax + dx * t, ay + dy * t) < 0.96;
};

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** 막힌 곳 하나를 돌아가는 가장 짧은 길. 막힌 곳을 감싼 네모의 모서리를 차례로 지난다 */
const aroundOf = ({ floor, blocks }: TGroundPlan, block: IBlock, from: ISpotAt, to: ISpotAt): ISpotAt[] => {
  const corners = CORNERS.map(([sx, sy]) => ({ x: block.x + sx * (block.rx * 1.08 + 6), ground: block.ground + sy * (block.ry * 1.08 + 3) }));
  const isOpen = corners.map(
    at => at.x >= floor.left && at.x <= floor.right && at.ground >= floor.back && at.ground <= floor.front && !blocks.some(each => Math.hypot((at.x - each.x) / each.rx, (at.ground - each.ground) / each.ry) < 1),
  );
  let best: ISpotAt[] = [];
  let shortest = Infinity;
  for (let start = 0; start < 4; start++) {
    for (const turn of [1, 3]) {
      const way: ISpotAt[] = [];
      for (let step = 0; step < 3; step++) {
        const index = (start + step * turn) % 4;
        if (!isOpen[index]) break;
        way.push(corners[index]!);
        if (crosses(block, from, way[0]!) || crosses(block, way.at(-1)!, to)) continue;
        const length = [from, ...way, to].reduce((sum, at, i, all) => (i ? sum + distanceOf(all[i - 1]!, at) : 0), 0);
        if (length < shortest) [best, shortest] = [[...way], length];
      }
    }
  }
  return best;
};

/** 막힌 곳을 돌아서 가려면 거쳐야 하는 자리들. 곧게 갈 수 있거나 돌아갈 길이 없으면 비어 있다. 물에서 나오거나 물로 들어가는 길이 아니면 물도 돌아서 간다 */
export const detourOf = (venue: TGroundPlan, from: ISpotAt, to: ISpotAt): ISpotAt[] => {
  const shores = (venue.pools ?? []).filter(pool => insideOf(pool, from) <= 0 && insideOf(pool, to) <= 0).map(pool => ({ ...pool, rx: pool.rx * POOL_RIM, ry: pool.ry * POOL_RIM }));
  const fenced = shores.length ? { ...venue, blocks: [...venue.blocks, ...shores] } : venue;
  // 앉아 있던 자리나 물가의 돌처럼 막힌 곳 안에서 떠나면 돌아갈 길을 찾지 못해서, 밖으로 나온 자리에서부터 잰다.
  const route = [fitTo(fenced, from.x, from.ground), shores.length ? fitTo(fenced, to.x, to.ground) : to];
  for (let turn = 0; turn < 6; turn++) {
    const index = route.findIndex((at, i) => i > 0 && fenced.blocks.some(block => crosses(block, route[i - 1]!, at)));
    if (index < 0) break;
    const block = fenced.blocks.find(each => crosses(each, route[index - 1]!, route[index]!))!;
    const way = aroundOf(fenced, block, route[index - 1]!, route[index]!);
    if (!way.length) return [];
    route.splice(index, 0, ...way);
  }
  return route.slice(1, -1);
};

/** 둘이 포개져 섰을 때 비켜설 자리. 지금 있는 쪽으로 비키고, 벽이나 연못에 막히면 반대쪽으로 비킨다. fallback은 똑같은 자리에 섰을 때 비킬 쪽이다 */
export const besideOf = (venue: IVenue, at: ISpotAt, other: ISpotAt, gap: number, fallback: -1 | 1): ISpotAt => {
  const side = Math.abs(at.x - other.x) < 1 ? fallback : at.x < other.x ? -1 : 1;
  const near = fitTo(venue, other.x + side * gap, other.ground);
  return distanceOf(near, other) >= gap * 0.8 ? near : fitTo(venue, other.x - side * gap, other.ground);
};

/** 앉을 자리의 빈 칸 가운데 가까운 쪽. taken은 상대가 앉은 칸이다 */
export const freeSlotOf = (seat: ISeat, fromX: number, taken: number | undefined) => {
  const free = seat.slots.map((_, index) => index).filter(index => index !== taken);
  if (free.length === 0) return undefined;
  return free.reduce((best, index) => (Math.abs(seat.x + seat.slots[index]! - fromX) < Math.abs(seat.x + seat.slots[best]! - fromX) ? index : best));
};

const OUTDOOR_LABELS: Record<TOutdoorId, string> = {
  village: "동네",
  park: "공원",
  beach: "바닷가",
  market: "시장",
  fair: "놀이공원",
  blossom: "벚꽃길",
  farm: "목장",
  forest: "숲속",
  camp: "캠핑장",
  lake: "호숫가",
  lookout: "전망대",
  snow: "눈밭",
  spa: "온천",
  harbor: "항구",
  river: "강변",
  falls: "폭포",
};

/** 화면에 보일 장소 이름. 집은 사는 사람 이름을 붙인다 */
export const venueLabelOf = (id: TVenueId, partnerName: string) => 
  id === "myHome" ? "내 집" : id === "partnerHome" ? `${partnerName}네 집` : id === "ourRoom" ? "우리 방" : OUTDOOR_LABELS[id];
