import { describe, expect, it } from "vitest";
import type { IGift, IPetItemGift, IPointGrant } from "./api";
import { seenIdsOf, unopenedOf } from "./unopened";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 23, 3, minute)).toISOString();
const gift = (id: string, minute: number): IGift => ({ id, kind: "candy", name: "사탕", fromMe: false, createdAt: at(minute), day: "2026-12-23", seenAt: null });
const grant = (id: string, minute: number): IPointGrant => ({ id, amount: 100, note: "", createdAt: at(minute) });
const petGift = (id: string, minute: number): IPetItemGift => ({ id, item: "hat:catears", createdAt: at(minute) });

describe("unopenedOf", () => {
  it("종류와 상관없이 먼저 받은 것부터 늘어놓고 연인 키우기 선물은 한 줄로 묶는다", () => {
    const unopened = unopenedOf({ gifts: [gift("g1", 3), gift("g2", 5)], grants: [grant("p1", 4)], petGifts: [petGift("w1", 1), petGift("w2", 9)] }, new Set());
    expect(unopened.map(({ type, item }) => `${type} ${item.id}`)).toEqual(["pet w1", "gift g1", "grant p1", "gift g2"]);
    expect(seenIdsOf(unopened)).toEqual({ giftIds: ["g1", "g2"], grantIds: ["p1"], petGiftIds: ["w1", "w2"] });
  });

  it("닫은 것은 다시 받아 온 목록에 남아 있어도 뺀다", () => {
    const data = { gifts: [gift("g1", 1), gift("g2", 2)], petGifts: [petGift("w1", 3), petGift("w2", 4)] };
    const unopened = unopenedOf(data, new Set(["g1", "w1"]));
    expect(seenIdsOf(unopened)).toEqual({ giftIds: ["g2"], grantIds: [], petGiftIds: ["w2"] });
    expect(unopenedOf(undefined, new Set())).toEqual([]);
  });
});
