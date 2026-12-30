import { describe, expect, it } from "vitest";
import { DEFAULT_HOME } from "@/features/pet/home";
import { approachOf, arrivalOf, besideOf, distanceOf, fitTo, freeSlotOf, nearbyOf, pickedOf, PORTAL_REACH, scaleAt, VENUE_IDS, venueLabelOf, venueOf, type IHomes } from "./venues";

const homes: IHomes = { mine: { ...DEFAULT_HOME, furniture: ["sofa", "rug"] }, partner: DEFAULT_HOME };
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

  it("동네에서 다섯 곳을 모두 걸어서 갈 수 있다", () => {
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
    expect(venueLabelOf("beach", "서연")).toBe("바닷가");
  });
});
