import { describe, expect, it } from "vitest";
import { DEFAULT_HOME } from "@/features/pet/home";
import { FOOD, HELD } from "@/features/pet/parts.js";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import {
  approachOf,
  arrivalOf,
  besideOf,
  depthAt,
  detourOf,
  distanceOf,
  fitTo,
  freeSlotOf,
  handSpotOf,
  isPoolside,
  nearbyOf,
  pickedOf,
  poolAt,
  PORTAL_REACH,
  scaleAt,
  SEAT_REACH,
  VENUE_IDS,
  venueLabelOf,
  venueOf,
  type IHomes,
  type ISpotAt,
  type IVenue,
} from "./venues";

const homes: IHomes = { mine: { ...DEFAULT_HOME, furniture: ["sofa", "rug"] }, partner: DEFAULT_HOME, ours: { ...EMPTY_ROOM, items: [{ id: "7d5f0c1e-0000-4000-8000-000000000000", name: "sofa", x: 100, y: 300, flip: false }] } };
const venues = VENUE_IDS.map(id => venueOf(id, homes));

describe("장소", () => {
  it("문과 길목은 모두 반대쪽 장소의 문으로 이어지고, 그 문으로 되돌아올 수 있다", () => {
    for (const venue of venues) {
      for (const portal of venue.portals) {
        const back = venueOf(portal.to, homes).portals.find(each => each.id === portal.at);
        expect(back, `${venue.id}의 ${portal.id}`).toBeDefined();
        expect(back!.to).toBe(venue.id);
        expect(back!.at).toBe(portal.id);
      }
    }
  });

  it("동네에서 모든 장소를 걸어서 갈 수 있다", () => {
    const seen = new Set(["village"]);
    const queue = ["village"];
    while (queue.length > 0) {
      for (const portal of venueOf(queue.pop() as (typeof VENUE_IDS)[number], homes).portals) {
        if (seen.has(portal.to)) continue;
        seen.add(portal.to);
        queue.push(portal.to);
      }
    }
    expect([...seen].sort()).toEqual([...VENUE_IDS].sort());
  });

  it("처음 서는 자리, 문 앞, 앉는 자리 앞은 막혀 있지 않다", () => {
    for (const venue of venues) {
      const spots = [venue.spawn, ...venue.portals.map(portal => arrivalOf(venue, portal.id))];
      for (const spot of spots) expect(fitTo(venue, spot.x, spot.ground), `${venue.id} ${JSON.stringify(spot)}`).toEqual(spot);
    }
  });

  it("문에 들어와 선 자리에서 그 문이 손에 닿는다", () => {
    for (const venue of venues) {
      for (const portal of venue.portals) {
        const near = nearbyOf(venue, arrivalOf(venue, portal.id));
        expect(near, `${venue.id}의 ${portal.id}`).toMatchObject({ kind: "portal", portal: { id: portal.id } });
      }
    }
  });

  it("앉는 자리와 놀 것은 걸어서 닿을 수 있다", () => {
    for (const venue of venues) {
      for (const seat of venue.seats) {
        const front = fitTo(venue, seat.x, seat.ground + 26);
        expect(nearbyOf({ ...venue, portals: [], toys: [] }, front), `${venue.id}의 ${seat.id}`).toMatchObject({ kind: "seat" });
      }
      for (const toy of venue.toys) {
        const beside = fitTo(venue, toy.x, toy.ground);
        expect(distanceOf(beside, toy), `${venue.id}의 ${toy.id}`).toBeLessThanOrEqual(toy.reach);
      }
    }
  });
});

describe("handSpotOf", () => {
  const toys = venues.flatMap(({ toys }) => toys);
  const toyOf = (id: string) => toys.find(toy => toy.id === id)!;

  it("어느 쪽에서 써도 손은 놀 것의 내 쪽 절반에 간다", () => {
    for (const toy of toys) {
      if (!toy.box) continue;
      for (const side of [-1, 1] as const) {
        const { x, y } = handSpotOf(toy, toy, side);
        const inset = (toy.x - x) * side;
        expect(inset, toy.id).toBeGreaterThan(0);
        expect(inset, toy.id).toBeLessThanOrEqual(toy.box[0]);
        expect(y, toy.id).toBeLessThan(toy.ground);
      }
    }
  });

  it("불은 안에 손을 넣지 않고 가장자리에서 쬔다", () => {
    const fire = toyOf("fire");
    expect(fire.x - handSpotOf(fire, fire, 1).x).toBe(fire.box![0]);
  });

  it("움직인 놀 것은 지금 있는 자리로 손이 간다", () => {
    const cat = toyOf("cat");
    expect(handSpotOf(cat, { x: cat.x + 50, ground: cat.ground }, 1).x).toBe(handSpotOf(cat, cat, 1).x + 50);
  });
});

it("먹는 놀 것마다 손에 들 음식의 그림이 있다", () => {
  for (const { id, kind, food } of venues.flatMap(({ toys }) => toys)) {
    if (kind === "eat") expect(food && (food in HELD || food in FOOD), id).toBe(true);
    else expect(food, id).toBeUndefined();
  }
});

describe("fitTo", () => {
  const park = venueOf("park", homes);

  it("바닥 밖은 바닥 가장자리로 당긴다", () => {
    expect(fitTo(park, -500, 0)).toEqual({ x: park.floor.left, ground: park.floor.back });
    expect(fitTo(park, 99999, 99999)).toEqual({ x: park.floor.right, ground: park.floor.front });
  });

  it("연못 안은 연못 가장자리로 밀어낸다", () => {
    const pond = park.blocks[0]!;
    const out = fitTo(park, pond.x + 20, pond.ground + 4);
    expect(Math.hypot((out.x - pond.x) / pond.rx, (out.ground - pond.ground) / pond.ry)).toBeCloseTo(1, 5);
    expect(fitTo(park, pond.x, pond.ground)).toEqual({ x: pond.x, ground: pond.ground + pond.ry });
  });
});

describe("scaleAt", () => {
  it("앞으로 올수록 커지고 바닥 밖에서는 더 변하지 않는다", () => {
    const beach = venueOf("beach", homes);
    expect(scaleAt(beach, beach.floor.back)).toBe(beach.scale[0]);
    expect(scaleAt(beach, beach.floor.front)).toBe(beach.scale[1]);
    expect(scaleAt(beach, beach.floor.front + 500)).toBe(beach.scale[1]);
    expect(scaleAt(beach, (beach.floor.back + beach.floor.front) / 2)).toBeCloseTo((beach.scale[0] + beach.scale[1]) / 2);
  });
});

describe("freeSlotOf", () => {
  const bench = venueOf("village", homes).seats[0]!;

  it("가까운 칸에 앉고, 상대가 앉은 칸은 피한다", () => {
    expect(freeSlotOf(bench, bench.x - 100, undefined)).toBe(0);
    expect(freeSlotOf(bench, bench.x + 100, undefined)).toBe(1);
    expect(freeSlotOf(bench, bench.x - 100, 0)).toBe(1);
  });

  it("한 칸짜리 자리에 상대가 앉아 있으면 앉지 못한다", () => {
    expect(freeSlotOf({ ...bench, slots: [0] }, bench.x, 0)).toBeUndefined();
  });
});

describe("pickedOf", () => {
  const village = venueOf("village", homes);
  const park = venueOf("park", homes);

  it("길목은 바닥의 고리를 눌러도, 표지판을 눌러도 고른다", () => {
    const toPark = village.portals.find(portal => portal.id === "toPark")!;
    expect(pickedOf(village, toPark.x, toPark.ground)).toMatchObject({ kind: "portal", portal: { id: "toPark" } });
    expect(pickedOf(village, toPark.label!.x, toPark.label!.y + 40)).toMatchObject({ kind: "portal", portal: { id: "toPark" } });
  });

  it("집의 문은 문짝을 눌러 고른다", () => {
    const home = venueOf("myHome", homes);
    const [door] = home.portals;
    expect(pickedOf(home, door!.x, door!.ground - 120)).toMatchObject({ kind: "portal", portal: { id: door!.id } });
  });

  it("걸어갈 바닥을 누르면 아무것도 고르지 않는다", () => {
    expect(pickedOf(village, village.spawn.x, village.floor.front)).toBeUndefined();
    expect(pickedOf(park, park.spawn.x, park.floor.front)).toBeUndefined();
  });

  it("굴러간 공은 지금 있는 자리에서 고른다", () => {
    const ball = park.toys.find(toy => toy.kind === "ball")!;
    const moved = { x: ball.x + 300, ground: ball.ground };
    const toyAt = (toy: typeof ball) => (toy.id === ball.id ? moved : toy);
    expect(pickedOf(park, moved.x, moved.ground - 10, toyAt)).toMatchObject({ kind: "toy", toy: { id: ball.id } });
    expect(pickedOf(park, ball.x, ball.ground - 10, toyAt)).not.toMatchObject({ kind: "toy", toy: { id: ball.id } });
  });
});

describe("approachOf", () => {
  it("멀리 있으면 손이 닿는 데까지 가고, 이미 닿으면 그대로 선다", () => {
    for (const venue of venues) {
      for (const portal of venue.portals) {
        const from = venue.spawn;
        expect(distanceOf(approachOf(venue, from, portal, PORTAL_REACH), portal), `${venue.id}의 ${portal.id}`).toBeLessThanOrEqual(PORTAL_REACH);
        const near = arrivalOf(venue, portal.id);
        expect(approachOf(venue, near, portal, PORTAL_REACH)).toEqual(near);
      }
    }
  });
});

describe("걸어 들어가는 물", () => {
  const spa = venueOf("spa", homes);
  const pool = spa.pools![0]!;

  it("물 밖은 잠기지 않고, 물가에서 안으로 갈수록 깊어지다가 가운데에서 가장 깊다", () => {
    expect(depthAt(spa, { x: pool.x - pool.rx - 40, ground: pool.ground })).toBe(0);
    const depths = [0.98, 0.9, 0.8, 0.5, 0].map(share => depthAt(spa, { x: pool.x - pool.rx * share, ground: pool.ground }));
    for (let i = 1; i < depths.length; i++) expect(depths[i]!).toBeGreaterThanOrEqual(depths[i - 1]!);
    expect(depths[0]).toBeGreaterThan(0);
    expect(depths.at(-1)).toBeCloseTo(pool.depth * scaleAt(spa, pool.ground));
  });

  it("물은 막힌 곳이 아니라서 안에 서고, 물속에 있는 것만 비켜선다", () => {
    const inside = { x: pool.x - 100, ground: pool.ground + 20 };
    expect(fitTo(spa, inside.x, inside.ground)).toEqual(inside);
    expect(poolAt(spa, inside)).toBe(pool);
    const capybara = spa.toys.find(toy => toy.id === "capybara")!;
    expect(fitTo(spa, capybara.x, capybara.ground)).not.toEqual({ x: capybara.x, ground: capybara.ground });
  });

  it("물가에서 벗어난 거리로 물가인지 가린다", () => {
    const beside = { x: pool.x - pool.rx - 60, ground: pool.ground };
    expect(poolAt(spa, beside)).toBeUndefined();
    expect(isPoolside(spa, beside, 100)).toBe(true);
    expect(isPoolside(spa, beside, 40)).toBe(false);
    expect(isPoolside(venueOf("village", homes), beside, 100)).toBe(false);
  });

  it("물이 있는 장소는 처음 서는 자리와 길목이 물 밖이다", () => {
    for (const venue of venues) {
      for (const spot of [venue.spawn, ...venue.portals.map(portal => arrivalOf(venue, portal.id))]) expect(isPoolside(venue, spot, 0), `${venue.id} ${JSON.stringify(spot)}`).toBe(false);
    }
  });
});

describe("detourOf", () => {
  const spa = venueOf("spa", homes);
  const pool = spa.pools![0]!;

  /** a에서 b로 곧게 걷는 동안 막힌 곳 안으로 들어가지 않는지. isDry면 물에도 들어가지 않아야 한다 */
  const isClear = (venue: IVenue, a: ISpotAt, b: ISpotAt, isDry = false) =>
    Array.from({ length: 41 }, (_, i) => i / 40).every(t =>
      [...venue.blocks, ...(isDry ? (venue.pools ?? []) : [])].every(block => Math.hypot((a.x + (b.x - a.x) * t - block.x) / block.rx, (a.ground + (b.ground - a.ground) * t - block.ground) / block.ry) > 0.9),
    );

  it("곧게 갈 수 있으면 돌아가지 않는다", () => {
    expect(detourOf(spa, { x: 300, ground: spa.floor.front }, { x: 1700, ground: spa.floor.front })).toEqual([]);
  });

  it("탕 건너편으로 갈 때는 탕을 돌아서 간다", () => {
    const from = { x: pool.x - pool.rx - 60, ground: pool.ground + 10 };
    const to = { x: pool.x + pool.rx + 60, ground: pool.ground - 10 };
    const way = detourOf(spa, from, to);
    expect(way.length).toBeGreaterThan(0);
    const route = [from, ...way, to];
    for (let i = 1; i < route.length; i++) expect(isClear(spa, route[i - 1]!, route[i]!, true), JSON.stringify(route)).toBe(true);
  });

  it("탕 안으로 들어가거나 탕에서 나올 때는 곧게 간다", () => {
    const outside = { x: pool.x - pool.rx - 120, ground: pool.ground + 10 };
    const inside = { x: pool.x + 60, ground: pool.ground };
    expect(detourOf(spa, outside, inside)).toEqual([]);
    expect(detourOf(spa, inside, outside)).toEqual([]);
  });

  it("물가의 돌 위에 서 있어도 건너편으로는 돌아서 간다", () => {
    const from = { x: pool.x - pool.rx - 6, ground: pool.ground };
    const to = { x: pool.x + pool.rx + 90, ground: pool.ground };
    expect(poolAt(spa, from)).toBeUndefined();
    expect(detourOf(spa, from, to).length).toBeGreaterThan(0);
  });

  it("어느 장소에서든 처음 서는 자리에서 문과 앉는 자리, 놀 것 앞까지 막힌 곳을 가로지르지 않고 간다", () => {
    for (const venue of venues) {
      const targets = [
        ...venue.portals.map(portal => [portal.id, approachOf(venue, venue.spawn, portal, PORTAL_REACH)] as const),
        ...venue.seats.map(seat => [seat.id, approachOf(venue, venue.spawn, seat, SEAT_REACH)] as const),
        ...venue.toys.map(toy => [toy.id, approachOf(venue, venue.spawn, toy, toy.reach)] as const),
      ];
      for (const [id, to] of targets) {
        const route = [venue.spawn, ...detourOf(venue, venue.spawn, to), to];
        for (let i = 1; i < route.length; i++) expect(isClear(venue, route[i - 1]!, route[i]!), `${venue.id}의 ${id}`).toBe(true);
      }
    }
  });

  it("앉아 있던 자리에서 일어나 문과 다른 자리, 놀 것 앞까지 갈 때도 막힌 곳을 가로지르지 않는다", () => {
    const stuck: string[] = [];
    for (const venue of venues) {
      for (const seat of venue.seats) {
        for (const slot of seat.slots) {
          const seated = { x: seat.x + slot, ground: seat.ground };
          const start = fitTo(venue, seated.x, seated.ground);
          // 앉은 채로 손이 닿는 것은 걸어가지 않고 그 자리에서 쓴다.
          const things = [
            ...venue.portals.map(portal => [portal, PORTAL_REACH] as const),
            ...venue.seats.filter(each => each.id !== seat.id).map(each => [each, SEAT_REACH] as const),
            ...venue.toys.map(toy => [toy, toy.reach] as const),
          ].filter(([thing, reach]) => distanceOf(seated, thing) > reach);
          for (const [thing, reach] of things) {
            const { id } = thing;
            const to = approachOf(venue, seated, thing, reach);
            const route = [start, ...detourOf(venue, seated, to), to];
            if (route.some((at, i) => i > 0 && !isClear(venue, route[i - 1]!, at))) stuck.push(`${venue.id}의 ${seat.id}(${slot})에서 ${id}`);
          }
        }
      }
    }
    expect(stuck).toEqual([]);
  });
});

describe("besideOf", () => {
  const village = venueOf("village", homes);
  const middle = { x: 1000, ground: 800 };

  it("지금 있는 쪽으로 비키고, 똑같은 자리면 fallback 쪽으로 비킨다", () => {
    expect(besideOf(village, { x: 990, ground: 800 }, middle, 80, 1)).toEqual({ x: 920, ground: 800 });
    expect(besideOf(village, middle, middle, 80, 1)).toEqual({ x: 1080, ground: 800 });
  });

  it("벽에 막히면 반대쪽으로 비킨다", () => {
    const corner = { x: village.floor.left + 5, ground: 800 };
    expect(besideOf(village, { x: village.floor.left, ground: 800 }, corner, 80, -1)).toEqual({ x: corner.x + 80, ground: 800 });
  });
});

describe("집", () => {
  it("놓인 가구 가운데 앉을 수 있는 것만 앉는 자리가 된다", () => {
    expect(venueOf("myHome", homes).seats.map(seat => seat.id)).toEqual(["sofa", "rug"]);
    expect(venueOf("partnerHome", homes).seats).toEqual([]);
  });

  it("상대 캐릭터가 혼자 노는 자리는 상대 집에만 있다", () => {
    expect(venueOf("partnerHome", homes).rest).toBeDefined();
    expect(venueOf("myHome", homes).rest).toBeUndefined();
  });

  it("집 이름에는 사는 사람을 붙인다", () => {
    expect(venueLabelOf("myHome", "서연")).toBe("내 집");
    expect(venueLabelOf("partnerHome", "서연")).toBe("서연네 집");
    expect(venueLabelOf("ourRoom", "서연")).toBe("우리 방");
    expect(venueLabelOf("beach", "서연")).toBe("바닷가");
  });
});
