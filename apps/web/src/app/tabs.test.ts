import { describe, expect, it } from "vitest";
import { parseRoute } from "./router";
import { appTabPathOf, tabEntryPathOf } from "./tabs";

const pathOf = (path: string) => appTabPathOf(parseRoute(path), path);

describe("appTabPathOf", () => {
  it("탭 주소 밑에 있는 화면은 주소를 그대로 보낸다", () => {
    expect(pathOf("/gifts/pet")).toBe("/gifts/pet");
    expect(pathOf("/gifts/foods")).toBe("/gifts/foods");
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

describe("tabEntryPathOf", () => {
  it("다른 탭에서 소곤소곤을 누르면 마지막에 본 쪽을 연다", () => {
    expect(tabEntryPathOf("/decide", parseRoute("/"), "balance")).toBe("/decide/balance");
    expect(tabEntryPathOf("/decide", parseRoute("/calendar"), "decide")).toBe("/decide");
  });

  it("소곤소곤 안에서 다시 누르면 보던 화면의 첫 화면으로 간다", () => {
    expect(tabEntryPathOf("/decide", parseRoute("/decide/balance"), "decide")).toBe("/decide/balance");
    expect(tabEntryPathOf("/decide", parseRoute("/decide/24450450-378a-47c6-b306-acc8e5479e03"), "balance")).toBe("/decide");
  });

  it("다른 탭은 그대로 연다", () => {
    expect(tabEntryPathOf("/calendar", parseRoute("/"), "balance")).toBe("/calendar");
  });
});
