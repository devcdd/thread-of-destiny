import { describe, expect, it } from "vitest";
import { clusterCenter, clusterPlaces, expansionLevel, layoutPlaces, metersPerPixel, nudgeFromPeople, partSpots, spreadSpots, tailOf } from "./mapClusters";
import { metersBetween } from "./mapPlaces";
import type { IMapPlace } from "./mapPlaces";

const place = (key: string, lat: number, lng: number, hasFlag = false): IMapPlace => ({
  key,
  lat,
  lng,
  ...(hasFlag && { flag: { id: key, name: key, address: "", lat, lng, mine: true } }),
  foods: [],
  plays: [],
  schedules: [],
  buckets: [],
});

/** 좁은 동네에 몰려 있는 자리들 */
const crowd = Array.from({ length: 40 }, (_, index) => place(`p${index}`, 37.5 + ((index * 37) % 40) * 0.0003, 127 + ((index * 17) % 40) * 0.0004, index % 2 === 0));

describe("clusterPlaces", () => {
  // 위도 0.001도는 111m쯤이다.
  const near = [place("food", 37.5, 127), place("flag", 37.501, 127, true), place("far", 37.6, 127)];

  it("멀리 보면 가까운 자리를 깃발이 있는 자리 아래로 묶는다", () => {
    const clusters = clusterPlaces(near, 6);
    expect(clusters.map(cluster => [cluster.lead.key, cluster.others.map(other => other.key)])).toEqual([
      ["flag", ["food"]],
      ["far", []],
    ]);
  });

  it("가까이 보면 따로 그린다", () => {
    expect(clusterPlaces(near, 2).every(cluster => cluster.others.length === 0)).toBe(true);
  });

  it("고른 자리는 묶지 않는다", () => {
    const clusters = clusterPlaces(near, 6, "food");
    expect(clusters.map(cluster => [cluster.lead.key, cluster.others.length])).toEqual([
      ["food", 0],
      ["flag", 0],
      ["far", 0],
    ]);
  });

  it("멀어질수록 합쳐지기만 해서 대표 자리와 묶인 자리가 뒤바뀌지 않는다", () => {
    for (let level = 1; level < 10; level++) {
      const near = clusterPlaces(crowd, level);
      for (const { lead, others } of clusterPlaces(crowd, level + 1)) {
        const keys = new Set([lead, ...others].map(({ key }) => key));
        const parts = near.filter(cluster => keys.has(cluster.lead.key));
        expect(parts.some(cluster => cluster.lead.key === lead.key)).toBe(true);
        expect(parts.flatMap(cluster => [cluster.lead, ...cluster.others]).length).toBe(keys.size);
      }
    }
  });

  it("단계가 하나 멀어질 때마다 1px의 거리가 두 배가 된다", () => {
    expect(metersPerPixel(4, 37.5) / metersPerPixel(3, 37.5)).toBeCloseTo(2);
    expect(metersPerPixel(3, 0)).toBeCloseTo(1.19, 1);
  });
});

describe("expansionLevel", () => {
  // 위도 0.001도는 111m쯤이라, 40px이 152m인 5단계에서는 묶이고 76m인 4단계에서 갈라진다.
  const pair = { lead: place("a", 37.5, 127, true), others: [place("b", 37.501, 127)] };

  it("묶음이 처음 갈라지는 단계까지만 확대한다", () => {
    expect(expansionLevel(pair, 5)).toBe(4);
    expect(expansionLevel(pair, 9)).toBe(4);
  });

  it("바짝 붙은 자리는 갈라질 때까지 여러 단계를 건너뛴다", () => {
    // 20m 떨어진 자리는 40px이 19m인 2단계에서야 갈라진다.
    expect(expansionLevel({ lead: place("a", 37.5, 127, true), others: [place("b", 37.50018, 127)] }, 6)).toBe(2);
  });

  it("좌표가 같으면 끝까지 확대해도 안 갈라진다", () => {
    expect(expansionLevel({ lead: place("a", 37.5, 127, true), others: [place("b", 37.5, 127, true)] }, 6)).toBeUndefined();
    expect(expansionLevel(pair, 1)).toBeUndefined();
  });
});

describe("clusterCenter", () => {
  it("대표 자리가 아니라 묶인 자리들의 한가운데를 준다", () => {
    const center = clusterCenter({ lead: place("a", 37.5, 127), others: [place("b", 37.502, 127.004), place("c", 37.501, 127.001)] });
    expect(center.lat).toBeCloseTo(37.501);
    expect(center.lng).toBeCloseTo(127.002);
  });
});

describe("spreadSpots", () => {
  const center = { lat: 37.5, lng: 127 };
  const pxBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }, level: number) => metersBetween(a, b) / metersPerPixel(level, center.lat);

  it("여섯까지는 가운데를 기준으로 가로 한 줄에 46px씩 띄워 놓는다", () => {
    const spots = spreadSpots(center, 3, 3);
    expect(spots.map(spot => spot.lat)).toEqual([center.lat, center.lat, center.lat]);
    expect(spots[0]!.lng).toBeLessThan(center.lng);
    expect(spots[1]!.lng).toBeCloseTo(center.lng, 9);
    expect(spots[2]!.lng).toBeGreaterThan(center.lng);
    expect(pxBetween(spots[0]!, spots[1]!, 3)).toBeCloseTo(46, 0);
  });

  it("일곱부터는 위에서 시작해 시계 방향으로 둥글게 놓고 이웃끼리 46px 띄운다", () => {
    const spots = spreadSpots(center, 8, 6);
    expect(spots[0]!.lat).toBeGreaterThan(center.lat);
    expect(spots[0]!.lng).toBeCloseTo(center.lng, 9);
    expect(spots[1]!.lng).toBeGreaterThan(center.lng);
    spots.forEach((spot, index) => expect(pxBetween(spot, spots[(index + 1) % spots.length]!, 6)).toBeCloseTo(46, 0));
  });
});

describe("partSpots", () => {
  const lead = { lat: 37.5, lng: 127 };
  const pxBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }, level: number) => metersBetween(a, b) / metersPerPixel(level, lead.lat);

  it("겹치는 자리만 실제 방향으로 40px까지 비켜 놓고, 확대해서 안 겹치면 실제 자리에 둔다", () => {
    // 위도 0.001도는 111m쯤이라 6단계에서 15px, 5단계에서 29px, 4단계에서 58px이다.
    const north = { lat: 37.501, lng: 127 };
    for (const level of [6, 5]) {
      const [first, second] = partSpots([lead, north], level)!;
      expect(first).toBe(lead);
      expect(second!.lng).toBeCloseTo(127, 9);
      expect(second!.lat).toBeGreaterThan(north.lat);
      expect(pxBetween(lead, second!, level)).toBeCloseTo(40, 0);
    }
    expect(partSpots([lead, north], 4)![1]).toBe(north);
  });

  it("좌표가 같은 자리는 대표를 가운데 두고 동, 서, 남쪽에 놓는다", () => {
    const [first, east, west, south] = partSpots([lead, { ...lead }, { ...lead }, { ...lead }], 3)!;
    expect(first).toBe(lead);
    expect(east!.lng).toBeGreaterThan(127);
    expect(west!.lng).toBeLessThan(127);
    expect(south!.lat).toBeLessThan(37.5);
  });
});

describe("layoutPlaces", () => {
  const same = [place("a", 37.5, 127, true), place("b", 37.5, 127, true), place("far", 37.6, 127, true)];
  const spread = { keys: ["a", "b"], center: { lat: 37.5, lng: 127 } };

  it("멀리 보면 펼치지 않은 자리는 clusterPlaces와 같다", () => {
    expect(layoutPlaces(same, 7)).toEqual(clusterPlaces(same, 7));
  });

  it("500m 축척까지 확대하면 +3까지의 묶음은 대표 자리를 실제 좌표에 두고 펼친다", () => {
    const four = [place("east", 37.5, 127.0003, true), place("west", 37.5, 126.9997), place("mid", 37.5, 127), place("mid2", 37.5, 127.0001)];
    const clusters = layoutPlaces([...four, same[2]!], 6);
    expect(clusters.every(cluster => cluster.others.length === 0)).toBe(true);
    expect(clusters.filter(cluster => cluster.at === undefined).map(cluster => cluster.lead.key)).toEqual(["east", "far"]);
  });

  it("확대 단계를 바꿔도 이어서 보이는 마커는 실제 자리에서 40px 넘게 벗어나지 않고, 풀린 묶음이 확대하면 도로 묶이지 않는다", () => {
    for (let level = 1; level < 10; level++) {
      const near = new Map(layoutPlaces(crowd, level).map(cluster => [cluster.lead.key, cluster]));
      for (const { lead, others, at = lead } of layoutPlaces(crowd, level + 1)) {
        expect(metersBetween(at, lead) / metersPerPixel(level + 1, 37.5)).toBeLessThan(41);
        expect(near.has(lead.key)).toBe(true);
        if (others.length === 0) expect(near.get(lead.key)!.others).toEqual([]);
      }
    }
  });

  it("옆 마커를 피해서 펼치고, 피할 자리가 없으면 묶어 둔다", () => {
    // 6단계에서 1px은 7.5m쯤이라 경도 0.004도와 위도 0.0032도는 47px이다. 옆 마커까지 7px뿐이라 그쪽으로는 비켜날 수 없다.
    const east = place("east", 37.5, 127.004, true);
    const [, moved] = layoutPlaces([same[0]!, same[1]!, east], 6);
    expect(moved!.lead.key).toBe("b");
    expect(moved!.at!.lng).toBeLessThan(127);
    const walled = [same[0]!, same[1]!, east, place("west", 37.5, 126.996, true), place("north", 37.5032, 127, true), place("south", 37.4968, 127, true)];
    expect(layoutPlaces(walled, 6).map(cluster => [cluster.lead.key, cluster.others.length])).toEqual([
      ["a", 1],
      ["east", 0],
      ["west", 0],
      ["north", 0],
      ["south", 0],
    ]);
    expect(layoutPlaces(walled, 5).every(cluster => cluster.others.length === 0)).toBe(true);
  });

  it("몰려 있어도 따로 그린 마커끼리 겹치지 않는다", () => {
    for (const level of [3, 4, 5, 6]) {
      const spots = layoutPlaces(crowd, level).map(({ lead, at = lead }) => at);
      const gaps = spots.flatMap((spot, index) => spots.slice(index + 1).map(other => metersBetween(spot, other) / metersPerPixel(level, 37.5)));
      expect(Math.min(...gaps)).toBeGreaterThan(35);
    }
  });

  it("+4부터는 펼치지 않고 묶는다", () => {
    const five = ["a", "b", "c", "d", "e"].map((key, index) => place(key, 37.5, 127 + index * 0.0001));
    expect(layoutPlaces(five, 6).map(cluster => cluster.others.length)).toEqual([4]);
  });

  it("작은 묶음의 자리 하나를 골라도 펼친 자리에 그대로 둔다", () => {
    expect(layoutPlaces(same, 3, "b")).toEqual(layoutPlaces(same, 3));
  });

  it("펼친 자리는 묶지 않고 하나씩 떼어 놓는다", () => {
    const clusters = layoutPlaces(same, 7, undefined, spread);
    expect(clusters.map(cluster => [cluster.lead.key, cluster.others.length, cluster.at !== undefined])).toEqual([
      ["far", 0, false],
      ["a", 0, true],
      ["b", 0, true],
    ]);
  });

  it("펼친 자리 하나를 골라도 펼친 자리에 그대로 둔다", () => {
    const clusters = layoutPlaces(same, 3, "b", spread);
    expect(clusters.find(cluster => cluster.lead.key === "b")?.at).toEqual(layoutPlaces(same, 3, undefined, spread).find(cluster => cluster.lead.key === "b")?.at);
  });

  it("거르기로 펼친 자리가 하나만 남으면 제자리에 그린다", () => {
    const clusters = layoutPlaces([same[0]!, same[2]!], 7, undefined, spread);
    expect(clusters.every(cluster => cluster.at === undefined)).toBe(true);
  });
});

describe("nudgeFromPeople", () => {
  const level = 5;
  const pin = { lat: 37.5, lng: 127 };
  const pixelsBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => metersBetween(a, b) / metersPerPixel(level, pin.lat);

  it("사진과 좌표가 같은 자리는 사진 바로 위로 올려 그린다", () => {
    const [cluster] = nudgeFromPeople([{ lead: place("a", pin.lat, pin.lng, true), others: [] }], [pin], level);
    expect(cluster?.at?.lat).toBeGreaterThan(pin.lat);
    expect(cluster?.at?.lng).toBeCloseTo(pin.lng, 10);
    expect(pixelsBetween(cluster!.at!, pin)).toBeCloseTo(44, 0);
  });

  it("사진에 걸친 자리는 사진에서 멀어지는 쪽으로 민다", () => {
    const east = { lat: pin.lat, lng: pin.lng + (10 * metersPerPixel(level, pin.lat)) / (111_195 * Math.cos((pin.lat * Math.PI) / 180)) };
    const [cluster] = nudgeFromPeople([{ lead: place("a", east.lat, east.lng), others: [] }], [pin], level);
    expect(cluster?.at?.lng).toBeGreaterThan(east.lng);
    expect(cluster?.at?.lat).toBeCloseTo(pin.lat, 10);
    expect(pixelsBetween(cluster!.at!, pin)).toBeCloseTo(44, 0);
  });

  it("사진 한가운데에서 조금 어긋난 자리는 어느 쪽이든 위로 올린다", () => {
    const south = { lead: place("a", pin.lat - (5 * metersPerPixel(level, pin.lat)) / 111_195, pin.lng), others: [] };
    expect(nudgeFromPeople([south], [pin], level)[0]?.at?.lat).toBeGreaterThan(pin.lat);
  });

  it("같은 사진에 깔린 자리가 여럿이면 서로 겹치지 않게 둘레에 나눠 놓는다", () => {
    const same = ["a", "b", "c"].map(key => ({ lead: place(key, pin.lat, pin.lng), others: [] }));
    const spots = nudgeFromPeople(same, [pin], level).map(cluster => cluster.at!);
    for (const spot of spots) expect(pixelsBetween(spot, pin)).toBeCloseTo(44, 0);
    expect(pixelsBetween(spots[0]!, spots[1]!)).toBeGreaterThan(39);
    expect(pixelsBetween(spots[0]!, spots[2]!)).toBeGreaterThan(39);
    expect(pixelsBetween(spots[1]!, spots[2]!)).toBeGreaterThan(39);
  });

  it("등록 위치와 기기 위치가 같아도 깔린 자리들을 나눠 놓는다", () => {
    const same = ["a", "b"].map(key => ({ lead: place(key, pin.lat, pin.lng), others: [] }));
    const [a, b] = nudgeFromPeople(same, [pin, { ...pin }], level);
    expect(pixelsBetween(a!.at!, b!.at!)).toBeGreaterThan(35);
  });

  it("비켜난 자리가 다른 사람 사진 밑으로 들어가지 않는다", () => {
    const north = { lat: pin.lat + (50 * metersPerPixel(level, pin.lat)) / 111_195, lng: pin.lng };
    const [cluster] = nudgeFromPeople([{ lead: place("a", pin.lat, pin.lng), others: [] }], [pin, north], level);
    expect(pixelsBetween(cluster!.at!, pin)).toBeCloseTo(44, 0);
    expect(pixelsBetween(cluster!.at!, north)).toBeGreaterThan(43);
  });

  it("사진에서 떨어진 자리와 확대 단계를 모를 때는 그대로 둔다", () => {
    const far = { lead: place("far", pin.lat + 0.01, pin.lng), others: [] };
    expect(nudgeFromPeople([far], [pin], level)[0]).toBe(far);
    const near = { lead: place("near", pin.lat, pin.lng), others: [] };
    expect(nudgeFromPeople([near], [pin], undefined)[0]).toBe(near);
  });
});

describe("tailOf", () => {
  const level = 6;
  const pixel = metersPerPixel(level, 37.5);
  const lead = place("a", 37.5, 127);

  it("비켜 그린 자리에서 실제 자리까지의 거리를 화면 px로 준다", () => {
    const at = { lat: 37.5 + (30 * pixel) / 111_195, lng: 127 - (40 * pixel) / (111_195 * Math.cos((37.5 * Math.PI) / 180)) };
    expect(tailOf({ lead, others: [], at }, level)).toEqual({ x: 40, y: 30 });
  });

  it("실제 자리에 그렸거나 마커가 덮을 만큼 가까우면 없다", () => {
    expect(tailOf({ lead, others: [] }, level)).toBeUndefined();
    expect(tailOf({ lead, others: [], at: { lat: 37.5 + (20 * pixel) / 111_195, lng: 127 } }, level)).toBeUndefined();
    expect(tailOf({ lead, others: [], at: { lat: 38, lng: 127 } }, undefined)).toBeUndefined();
  });
});
