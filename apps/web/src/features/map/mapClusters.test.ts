import { describe, expect, it } from "vitest";
import { centerBelow, clusterPlaces, metersPerPixel } from "./mapClusters";
import type { IMapPlace } from "./mapPlaces";

const place = (key: string, lat: number, lng: number, hasFlag = false): IMapPlace => ({
  key,
  lat,
  lng,
  ...(hasFlag && { flag: { id: key, name: key, address: "", lat, lng, mine: true } }),
  foods: [],
  schedules: [],
  buckets: [],
});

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

  it("단계가 하나 멀어질 때마다 1px의 거리가 두 배가 된다", () => {
    expect(metersPerPixel(4, 37.5) / metersPerPixel(3, 37.5)).toBeCloseTo(2);
    expect(metersPerPixel(3, 0)).toBeCloseTo(1.19, 1);
  });
});

describe("centerBelow", () => {
  const at = { lat: 37.5, lng: 127 };

  it("북쪽이 위면 가운데를 남쪽으로 옮긴다", () => {
    const center = centerBelow(at, 5, 100);
    expect(center.lat).toBeLessThan(at.lat);
    expect(center.lng).toBeCloseTo(at.lng, 9);
  });

  it("동쪽이 위면 가운데를 서쪽으로 옮긴다", () => {
    const center = centerBelow(at, 5, 100, 90);
    expect(center.lng).toBeLessThan(at.lng);
    expect(center.lat).toBeCloseTo(at.lat, 9);
  });

  it("옮긴 거리는 화면 px에 그 축척의 m를 곱한 만큼이다", () => {
    const center = centerBelow(at, 5, 100);
    expect((at.lat - center.lat) * 111_320).toBeCloseTo(100 * metersPerPixel(5, at.lat), 3);
  });
});
