import { describe, expect, it } from "vitest";
import type { IBoothJam } from "./api";
import { jamDraftStartOf, jamProgressOf, jamSlotIdsOf, jamStartOf, toJamDraft } from "./jam";
import { reopenStepOf } from "./recipe";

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

  it("임시 저장한 것을 상대가 이어 꾸미고, 그사이 바꾼 칸은 새 사진으로 갈아 끼운다", () => {
    const full = { ...jam, slots: jam.slots.map(slot => ({ ...slot, photo: slot.photo ?? photo(`x${slot.slot}`) })) };
    const start = jamStartOf(full)!;
    const zoomed = { zoom: 2, x: 0.1, y: 0, flip: true };
    const extra = { key: "extra", src: "", thumb: "", w: 800, h: 600 };
    const state = toJamDraft({ ...start, step: "done", picks: [...start.picks, extra], localPhotos: [], places: start.places.map(() => zoomed), tone: 1 }, jamSlotIdsOf(full));
    const saved: IBoothJam = {
      ...full,
      slots: full.slots.map(slot => (slot.slot === 1 ? { ...slot, photo: photo("new") } : slot)),
      draft: { state: JSON.parse(JSON.stringify(state)), photos: state.photos.map(each => photo(each.photoId)), savedBy: "me", savedAt: "2026-12-28T00:00:00Z" },
    };
    const resumed = jamDraftStartOf(saved)!;
    expect(resumed.step).toBe("frame");
    expect(resumed.tone).toBe(1);
    expect(resumed.cells.map(cell => cell?.key)).toEqual(["a", "new", "x2", "d"]);
    expect(resumed.picks.map(pick => pick.key)).toEqual(["a", "new", "x2", "d", "extra"]);
    expect(resumed.places[0]).toEqual(zoomed);
    expect(resumed.places[1]?.zoom).toBe(1);
    expect(jamDraftStartOf({ ...saved, draft: { ...saved.draft!, state: { layout: "gone" } } })).toBeUndefined();
  });

  it("지워진 사진으로 칸이 비면 자리 맞추기나 사진 담기에서 연다", () => {
    const full = { ...jam, slots: jam.slots.map(slot => ({ ...slot, photo: slot.photo ?? photo(`x${slot.slot}`) })) };
    const start = { ...jamStartOf(full)!, step: "frame" as const };
    expect(reopenStepOf(start)).toBe("frame");
    expect(reopenStepOf({ ...start, cells: [null, ...start.cells.slice(1)] })).toBe("place");
    expect(reopenStepOf({ ...start, picks: [] })).toBe("gather");
  });
});
