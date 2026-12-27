import { describe, expect, it } from "vitest";
import type { IBoothJam } from "./api";
import { jamProgressOf, jamStartOf } from "./jam";

const photo = (id: string) => ({ id, url: `/api/photos/${id}.jpg`, thumbUrl: `/api/photos/${id}_thumb.jpg`, width: 1200, height: 900 });

const jam: IBoothJam = {
  id: "j",
  authorId: "me",
  layout: "s4",
  createdAt: "2026-12-27T00:00:00Z",
  slots: [
    { slot: 0, ownerId: "me", photo: photo("a") },
    { slot: 1, ownerId: "you", photo: null },
    { slot: 2, ownerId: "me", photo: null },
    { slot: 3, ownerId: "you", photo: photo("d") },
  ],
};

describe("booth jam", () => {
  it("두 사람이 채운 칸과 남은 내 칸을 센다", () => {
    expect(jamProgressOf(jam, "me")).toEqual({ mine: { filled: 1, total: 2 }, partner: { filled: 1, total: 2 }, isFull: false, myEmptySlots: [2] });
    expect(jamProgressOf(jam, "you").myEmptySlots).toEqual([1]);
  });

  it("다 차야 칸 순서대로 꾸미기를 시작한다", () => {
    expect(jamStartOf(jam)).toBeUndefined();
    const full = { ...jam, slots: jam.slots.map(slot => ({ ...slot, photo: slot.photo ?? photo(`x${slot.slot}`) })) };
    const start = jamStartOf(full)!;
    expect(start.step).toBe("place");
    expect(start.cells.map(cell => cell?.key)).toEqual(["a", "x1", "x2", "d"]);
    expect(start.places).toHaveLength(4);
    expect(jamProgressOf(full, "me").isFull).toBe(true);
  });
});
