import { describe, expect, it } from "vitest";
import type { IGiftItem } from "./api";
import { groupGifts } from "./giftGroups";

const item = (kind: IGiftItem["kind"], group?: string): IGiftItem => ({ kind, name: kind, price: 300, group });

describe("groupGifts", () => {
  it("목록 순서를 지키며 갈래별로 묶는다", () => {
    const groups = groupGifts([item("candy", "달콤한 간식"), item("cookie", "달콤한 간식"), item("moon", "하늘")]);
    expect(groups.map(group => [group.name, group.items.map(gift => gift.kind)])).toEqual([
      ["달콤한 간식", ["candy", "cookie"]],
      ["하늘", ["moon"]],
    ]);
  });

  it("갈래가 없는 목록은 이름 없는 한 묶음이 된다", () => {
    expect(groupGifts([item("candy"), item("cookie")])).toEqual([{ name: "", items: [item("candy"), item("cookie")] }]);
  });

  it("빈 목록은 묶음이 없다", () => {
    expect(groupGifts([])).toEqual([]);
  });
});
