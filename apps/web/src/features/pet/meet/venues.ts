import type { IHome } from "@/features/pet/home";
import { SEATS } from "@/features/pet/stageRoom";
import type { TVenueId } from "./venueIds";

/**
 * 만나기에서 다니는 장소. 집 두 채는 방 그림(360 x 330) 좌표를 그대로 쓰고, 바깥 세 곳은 걷는 바닥이 y = 560부터 830 사이인 좌표를 쓴다.
 * 그림은 모르고 걸을 수 있는 곳과 할 수 있는 일만 적어서 canvas 없이 시험할 수 있다. 그림은 venueArt.tsx가 같은 좌표로 그린다
 */
export { isVenueId, VENUE_IDS, type TVenueId } from "./venueIds";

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

/** 다른 장소로 가는 문이나 길목. at은 건너가서 서는 자리의 문 id다 */
export interface IPortal extends ISpotAt {
  id: string;
  to: TVenueId;
  at: string;
  verb: string;
  /** 이름표를 띄울 자리. 없으면 문 위에 띄운다 */
  label?: { x: number; y: number };
}

export type TSeatKind = "bench" | "floor" | "swing";

/** 앉는 자리. slots는 가운데에서 옆으로 벗어난 거리이고 한 칸에 한 명씩 앉는다 */
export interface ISeat extends ISpotAt {
  id: string;
  kind: TSeatKind;
  lift: number;
  slots: readonly number[];
}

export type TToyKind = "flowers" | "pond" | "castle" | "fire" | "shell" | "cat" | "mailbox" | "ball" | "fountain";

/** 가까이 가서 만지는 것. 공은 걸어가서 부딪히기만 해도 굴러간다 */
export interface IToy extends ISpotAt {
  id: string;
  kind: TToyKind;
  verb: string;
  reach: number;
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
  portals: IPortal[];
  seats: ISeat[];
  toys: IToy[];
  /** 장소를 골라 바로 왔을 때 서는 자리 */
  spawn: ISpotAt;
  /** 상대가 접속해 있지 않을 때 상대 캐릭터가 머무는 자리. 상대의 집에만 있다 */
  rest?: ISpotAt;
}

const HOME_FLOOR = { left: -26, right: 512, back: 262, front: 378 };
/** 방 오른쪽 벽에 난 문 앞 */
export const HOME_DOOR: ISpotAt = { x: 452, ground: 266 };

/** 방에 놓인 가구 가운데 앉을 수 있는 것. 러그가 깔려 있으면 그 위에 둘이 앉는다 */
export const homeSeatsOf = (home: IHome): ISeat[] => {
  const seats: ISeat[] = [];
  for (const name of home.furniture) {
    const seat = SEATS[name];
    if (seat) seats.push({ id: name, kind: "bench", x: seat.x, ground: seat.ground, lift: seat.seat ?? 0, slots: name === "sofa" ? [-21, 21] : [0] });
  }
  if (home.furniture.some(name => name.endsWith("rug"))) seats.push({ id: "rug", kind: "floor", x: 180, ground: 294, lift: -9, slots: [-36, 36] });
  return seats;
};

const homeOf = (id: "myHome" | "partnerHome", home: IHome): IVenue => ({
  id,
  isHome: true,
  floor: HOME_FLOOR,
  span: [-96, 560],
  scale: [0.75, 0.92],
  pace: 150,
  blocks: [],
  portals: [{ id: "door", ...HOME_DOOR, to: "village", at: id === "myHome" ? "myDoor" : "partnerDoor", verb: "동네로 나가기", label: { x: HOME_DOOR.x, y: 44 } }],
  seats: homeSeatsOf(home),
  toys: [],
  spawn: { x: 400, ground: 300 },
  rest: id === "partnerHome" ? { x: 190, ground: 300 } : undefined,
});

const OUT_SCALE = [0.5, 0.63] as const;
const OUT_PACE = 210;

const VILLAGE: IVenue = {
  id: "village",
  isHome: false,
  floor: { left: 50, right: 1950, back: 582, front: 826 },
  span: [0, 2000],
  scale: OUT_SCALE,
  pace: OUT_PACE,
  blocks: [
    { x: 236, ground: 600, rx: 16, ry: 9 },
    { x: 1000, ground: 668, rx: 92, ry: 30 },
    { x: 1776, ground: 600, rx: 16, ry: 9 },
    { x: 790, ground: 596, rx: 22, ry: 10 },
    { x: 1212, ground: 604, rx: 70, ry: 10 },
  ],
  portals: [
    { id: "toPark", x: 74, ground: 704, to: "park", at: "toVillage", verb: "공원 가기", label: { x: 112, y: 476 } },
    { id: "myDoor", x: 500, ground: 586, to: "myHome", at: "door", verb: "내 집 들어가기" },
    { id: "partnerDoor", x: 1500, ground: 586, to: "partnerHome", at: "door", verb: "놀러 가기" },
    { id: "toBeach", x: 1926, ground: 704, to: "beach", at: "toVillage", verb: "바닷가 가기", label: { x: 1888, y: 476 } },
  ],
  seats: [{ id: "bench", kind: "bench", x: 1212, ground: 606, lift: 25, slots: [-30, 30] }],
  toys: [
    { id: "fountain", kind: "fountain", x: 1000, ground: 668, verb: "동전 던지기", reach: 150 },
    { id: "mailbox", kind: "mailbox", x: 790, ground: 598, verb: "편지 넣기", reach: 80 },
    { id: "cat", kind: "cat", x: 1360, ground: 640, verb: "쓰다듬기", reach: 70 },
  ],
  spawn: { x: 1000, ground: 760 },
};

const PARK: IVenue = {
  id: "park",
  isHome: false,
  floor: { left: 60, right: 2150, back: 584, front: 828 },
  span: [0, 2200],
  scale: OUT_SCALE,
  pace: OUT_PACE,
  blocks: [
    { x: 1450, ground: 716, rx: 222, ry: 60 },
    { x: 1450, ground: 604, rx: 72, ry: 10 },
    { x: 1020, ground: 606, rx: 150, ry: 9 },
    { x: 1900, ground: 598, rx: 34, ry: 12 },
    { x: 106, ground: 600, rx: 40, ry: 14 },
  ],
  portals: [{ id: "toVillage", x: 2126, ground: 704, to: "village", at: "toPark", verb: "동네로 가기", label: { x: 2106, y: 476 } }],
  seats: [
    { id: "bench", kind: "bench", x: 1450, ground: 606, lift: 25, slots: [-30, 30] },
    { id: "swing", kind: "swing", x: 1020, ground: 612, lift: 30, slots: [-66, 66] },
    { id: "mat", kind: "floor", x: 640, ground: 740, lift: -8, slots: [-48, 48] },
  ],
  toys: [
    { id: "pond", kind: "pond", x: 1450, ground: 716, verb: "돌 던지기", reach: 300 },
    { id: "flowers", kind: "flowers", x: 320, ground: 700, verb: "꽃 구경하기", reach: 150 },
    { id: "ball", kind: "ball", x: 840, ground: 690, verb: "공 차기", reach: 60 },
  ],
  spawn: { x: 1880, ground: 740 },
};

const BEACH: IVenue = {
  id: "beach",
  isHome: false,
  floor: { left: 60, right: 2150, back: 606, front: 830 },
  span: [0, 2200],
  scale: OUT_SCALE,
  pace: OUT_PACE,
  blocks: [
    { x: 480, ground: 674, rx: 12, ry: 6 },
    { x: 1130, ground: 664, rx: 20, ry: 10 },
    { x: 1296, ground: 648, rx: 20, ry: 10 },
    { x: 1520, ground: 738, rx: 34, ry: 14 },
    { x: 900, ground: 716, rx: 46, ry: 16 },
    { x: 1890, ground: 676, rx: 116, ry: 16 },
  ],
  portals: [{ id: "toVillage", x: 80, ground: 716, to: "village", at: "toBeach", verb: "동네로 가기", label: { x: 236, y: 506 } }],
  seats: [
    { id: "mat", kind: "floor", x: 480, ground: 712, lift: -8, slots: [-46, 46] },
    { id: "logLeft", kind: "bench", x: 1432, ground: 744, lift: 13, slots: [0] },
    { id: "logRight", kind: "bench", x: 1608, ground: 744, lift: 13, slots: [0] },
    { id: "boat", kind: "bench", x: 1890, ground: 678, lift: 30, slots: [-40, 40] },
  ],
  toys: [
    { id: "castle", kind: "castle", x: 900, ground: 716, verb: "모래성 쌓기", reach: 90 },
    { id: "fire", kind: "fire", x: 1520, ground: 738, verb: "모닥불 피우기", reach: 90 },
    { id: "shellA", kind: "shell", x: 300, ground: 800, verb: "조개 줍기", reach: 56 },
    { id: "shellB", kind: "shell", x: 1060, ground: 796, verb: "조개 줍기", reach: 56 },
    { id: "shellC", kind: "shell", x: 1720, ground: 806, verb: "조개 줍기", reach: 56 },
    { id: "ball", kind: "ball", x: 700, ground: 770, verb: "공 차기", reach: 60 },
  ],
  spawn: { x: 260, ground: 740 },
};

export interface IHomes {
  mine: IHome;
  partner: IHome;
}

export const venueOf = (id: TVenueId, homes: IHomes): IVenue =>
  id === "myHome" ? homeOf(id, homes.mine) : id === "partnerHome" ? homeOf(id, homes.partner) : id === "village" ? VILLAGE : id === "park" ? PARK : BEACH;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 앞뒤를 늘려 잰 두 자리 사이의 거리 */
export const distanceOf = (a: ISpotAt, b: ISpotAt) => Math.hypot(a.x - b.x, (a.ground - b.ground) * DEPTH);

export const scaleAt = ({ floor, scale }: IVenue, ground: number) => scale[0] + (scale[1] - scale[0]) * clamp((ground - floor.back) / (floor.front - floor.back), 0, 1);

/** 바닥 안에서 가려는 자리와 가장 가까운 설 수 있는 자리. 막힌 곳 안이면 가운데에서 바깥쪽으로 밀어낸다 */
export const fitTo = ({ floor, blocks }: IVenue, x: number, ground: number): ISpotAt => {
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

/** 누르면 그 물건을 쓴 것으로 보는 범위. 서 있는 그림은 발밑보다 위쪽을 누르기 쉬워서 위로 넓다. 꽃밭은 걸어 들어가는 곳이라 뺀다 */
const TOY_BOX: Partial<Record<TToyKind, readonly [side: number, up: number, down: number]>> = {
  pond: [200, 46, 48],
  castle: [48, 84, 14],
  fire: [40, 60, 16],
  shell: [26, 30, 16],
  cat: [32, 64, 12],
  mailbox: [28, 130, 10],
  ball: [28, 46, 14],
  fountain: [90, 150, 36],
};
const SEAT_BOX: Record<TSeatKind, readonly [side: number, up: number, down: number]> = { bench: [36, 70, 14], floor: [46, 26, 28], swing: [30, 130, 14] };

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
  for (const toy of venue.toys) {
    const box = TOY_BOX[toy.kind];
    if (box) add({ kind: "toy", toy }, toyAt(toy), box);
  }
  return found.sort((a, b) => b.ground - a.ground)[0]?.thing;
};

/** 멀리서 누른 것을 쓰러 갈 때 설 자리. 오던 쪽에서 손이 닿는 만큼만 다가간다 */
export const approachOf = (venue: IVenue, from: ISpotAt, to: ISpotAt, reach: number): ISpotAt => {
  const distance = distanceOf(from, to);
  if (distance <= reach) return from;
  const share = (reach * 0.7) / distance;
  return fitTo(venue, to.x + (from.x - to.x) * share, to.ground + (from.ground - to.ground) * share);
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

/** 화면에 보일 장소 이름. 집은 사는 사람 이름을 붙인다 */
export const venueLabelOf = (id: TVenueId, partnerName: string) =>
  id === "myHome" ? "내 집" : id === "partnerHome" ? `${partnerName}네 집` : id === "village" ? "동네" : id === "park" ? "공원" : "바닷가";
