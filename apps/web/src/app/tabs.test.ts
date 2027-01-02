import { describe, expect, it } from "vitest";
import { parseRoute } from "./router";
import { appTabPathOf } from "./tabs";

const pathOf = (path: string) => appTabPathOf(parseRoute(path), path);

describe("appTabPathOf", () => {
  it("탭 주소 밑에 있는 화면은 주소를 그대로 보낸다", () => {
    expect(pathOf("/gifts/pet")).toBe("/gifts/pet");
    expect(pathOf("/gifts/foods")).toBe("/gifts/foods");
    expect(pathOf("/gifts/foods/0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f")).toBe("/gifts/foods/0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f");
    expect(pathOf("/gifts/booth/new")).toBe("/gifts/booth/new");
    expect(pathOf("/calendar")).toBe("/calendar");
    expect(pathOf("/decide/balance")).toBe("/decide/balance");
    expect(pathOf("/calendar/new?day=2026-12-24")).toBe("/calendar/new?day=2026-12-24");
    expect(pathOf("/")).toBe("/");
  });

  it("설정, 통계, 지도는 이것저것 탭 주소를 보낸다", () => {
    expect(pathOf("/settings")).toBe("/gifts");
    expect(pathOf("/settings/stats")).toBe("/gifts");
    expect(pathOf("/settings/stats/entries")).toBe("/gifts");
    expect(pathOf("/settings/stats/answers")).toBe("/gifts");
    expect(pathOf("/settings/stats/voices")).toBe("/gifts");
    expect(pathOf("/settings/map")).toBe("/gifts");
  });

  it("버킷리스트는 예전 소곤소곤 주소로 열어도 이것저것 탭 주소를 보낸다", () => {
    expect(pathOf("/gifts/bucket")).toBe("/gifts/bucket");
    expect(pathOf("/decide/bucket")).toBe("/gifts");
  });
});
