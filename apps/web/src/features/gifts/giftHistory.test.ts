import { describe, expect, it } from "vitest";
import type { IGift, IPetGiftRecord } from "./api";
import { HISTORY_MAX, historyOf, rowIdsOf } from "./giftHistory";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 23, 3, minute)).toISOString();
const gift = (id: string, minute: number): IGift => ({ id, kind: "candy", name: "사탕", fromMe: false, createdAt: at(minute), day: "2026-12-23", seenAt: null });
const petGift = (id: string, minute: number, fromMe = false): IPetGiftRecord => ({ id, item: "hat:catears", fromMe, createdAt: at(minute), seenAt: null, thankedAt: null });

describe("historyOf", () => {
  it("선물과 연인 키우기 선물을 최근 것부터 섞는다", () => {
    const rows = historyOf([gift("g2", 5), gift("g1", 1)], [petGift("w1", 3)]);
    expect(rows.map(rowIdsOf)).toEqual([["g2"], ["w1"], ["g1"]]);
  });

  it("한꺼번에 선물한 물건은 한 줄로 묶고, 방향이나 때가 다르면 나눈다", () => {
    const rows = historyOf([], [petGift("w4", 9, true), petGift("w3", 9), petGift("w2", 9), petGift("w1", 2)]);
    expect(rows.map(rowIdsOf)).toEqual([["w4"], ["w3", "w2"], ["w1"]]);
  });

  it("소수점 아래 자리 수가 다른 서버 시각도 시간 순서로 놓는다", () => {
    const early = { ...gift("early", 0), createdAt: "2026-12-23T03:00:00.1Z" };
    const late = { ...petGift("late", 0), createdAt: "2026-12-23T03:00:00.12Z" };
    expect(historyOf([early], [late]).map(rowIdsOf)).toEqual([["late"], ["early"]]);
  });

  it("두 종류가 모두 꽉 차도 최근 것만 남긴다", () => {
    const gifts = Array.from({ length: HISTORY_MAX }, (_, i) => gift(`g${i}`, 2000 - i));
    const petGifts = Array.from({ length: HISTORY_MAX }, (_, i) => petGift(`w${i}`, 1000 - i));
    expect(historyOf(gifts, petGifts).every(({ type }) => type === "gift")).toBe(true);
  });

  it("예전 서버라 연인 키우기 선물이 없으면 선물만 보인다", () => {
    expect(historyOf([gift("g1", 1)], undefined).map(rowIdsOf)).toEqual([["g1"]]);
  });
});
