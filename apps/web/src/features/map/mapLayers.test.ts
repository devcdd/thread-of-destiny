import { describe, expect, it } from "vitest";
import { mapLayersOf } from "./mapLayers";

const all = { travel: true, flag: true, food: true, play: true, schedule: true };

describe("mapLayersOf", () => {
  it("지도를 처음 열면 모두 켠다", () => {
    expect(mapLayersOf({ layers: null, schedule: null, play: null, isPicked: false })).toEqual(all);
  });

  it("예전 기본값만 남은 기기는 고른 적이 없는 것으로 보고 모두 켠다", () => {
    expect(mapLayersOf({ layers: "travel", schedule: "on", play: null, isPicked: false })).toEqual(all);
    expect(mapLayersOf({ layers: "travel", schedule: null, play: null, isPicked: false })).toEqual(all);
  });

  it("예전에 고른 것이 남아 있으면 꺼 둔 것을 켜지 않는다", () => {
    expect(mapLayersOf({ layers: "travel,food", schedule: "on", play: "off", isPicked: false })).toEqual({ ...all, flag: false, play: false });
    expect(mapLayersOf({ layers: "flag", schedule: "on", play: "off", isPicked: false })).toEqual({ travel: false, flag: true, food: false, play: false, schedule: true });
    expect(mapLayersOf({ layers: "travel", schedule: "off", play: "off", isPicked: false })).toEqual({ travel: true, flag: false, food: false, play: false, schedule: false });
    expect(mapLayersOf({ layers: "", schedule: "on", play: "off", isPicked: false })).toEqual({ travel: false, flag: false, food: false, play: false, schedule: true });
  });

  it("모두 켜는 기본값으로 바뀐 뒤에 운명의 실과 일정만 남긴 것은 그대로 따른다", () => {
    expect(mapLayersOf({ layers: "travel", schedule: "on", play: "off", isPicked: true })).toEqual({ travel: true, flag: false, food: false, play: false, schedule: true });
  });

  it("놀도감을 고른 적이 없는 기기에서는 다른 것을 꺼 두었어도 놀도감을 켠다", () => {
    expect(mapLayersOf({ layers: "flag", schedule: "off", play: null, isPicked: true })).toEqual({ travel: false, flag: true, food: false, play: true, schedule: false });
  });

  it("켜 둔 것이 하나도 없으면 운명의 실을 켠다", () => {
    expect(mapLayersOf({ layers: "", schedule: "off", play: "off", isPicked: true })).toEqual({ travel: true, flag: false, food: false, play: false, schedule: false });
  });
});
