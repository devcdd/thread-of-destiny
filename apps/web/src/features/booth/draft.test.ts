import { describe, expect, it } from "vitest";
import { DEFAULT_CAPTION } from "./caption";
import { fromStoredDraft, toStoredDraft, type IBoothDraftState } from "./draft";
import { DEFAULT_FILTER } from "./looks";
import { DEFAULT_PLACEMENT } from "./placement";

const server = { key: "a", src: "/api/photos/a.jpg", thumb: "/api/photos/a_thumb.jpg", w: 1600, h: 1200 };
const blob = new Blob(["jpeg"], { type: "image/jpeg" });
const local = { key: "local:x-1", src: "blob:old", thumb: "blob:old", w: 2048, h: 1536, blob };

const state: IBoothDraftState = {
  step: "done",
  picks: [server, local],
  localPhotos: [local],
  layout: "s4",
  cells: [local, server, null, null],
  places: [DEFAULT_PLACEMENT, { ...DEFAULT_PLACEMENT, zoom: 2 }],
  filter: DEFAULT_FILTER,
  frameId: "solid",
  tone: 2,
  caption: DEFAULT_CAPTION,
  seed: "sheet",
  jam: "jam",
  day: "2026-11-30",
};

describe("booth draft", () => {
  it("가져온 사진은 Blob으로 남기고 되돌릴 때 주소를 새로 만든다", () => {
    const stored = toStoredDraft(state, 1000);
    expect(stored.photos).toHaveLength(2);
    expect(stored.photos.find(each => each.key === local.key)).toEqual({ key: local.key, w: 2048, h: 1536, blob });
    const restored = fromStoredDraft(stored, 2000, () => "blob:new")!;
    expect(restored.seed).toBe("sheet");
    expect(restored.jam).toBe("jam");
    expect(restored.start.day).toBe("2026-11-30");
    expect(restored.start.picks.map(each => each.src)).toEqual([server.src, "blob:new"]);
    expect(restored.start.cells.map(each => each?.key ?? null)).toEqual([local.key, "a", null, null]);
    expect(restored.start.localPhotos?.[0]?.blob).toBe(blob);
    expect(restored.start.places[1]?.zoom).toBe(2);
  });

  it("임시 저장한 것은 사흘이 지나도 이어 만든다", () => {
    const stored = toStoredDraft({ ...state, savedId: "saved" }, 0);
    expect(fromStoredDraft(stored, 90 * 24 * 60 * 60 * 1000, () => "", Infinity)?.savedId).toBe("saved");
  });

  it("완성 화면에서 꺼졌으면 프레임 고르기부터 다시 연다", () => {
    expect(toStoredDraft(state, 0).step).toBe("frame");
  });

  it("사흘이 지났거나 담은 사진이 없으면 이어 만들지 않는다", () => {
    expect(fromStoredDraft(toStoredDraft(state, 0), 4 * 24 * 60 * 60 * 1000, () => "")).toBeUndefined();
    expect(fromStoredDraft(toStoredDraft({ ...state, picks: [] }, 0), 0, () => "")).toBeUndefined();
    expect(fromStoredDraft(undefined, 0, () => "")).toBeUndefined();
  });
});
