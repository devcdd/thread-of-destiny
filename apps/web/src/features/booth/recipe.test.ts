import { describe, expect, it } from "vitest";
import type { IBoothSheet } from "./api";
import { DEFAULT_CAPTION } from "./caption";
import { DEFAULT_FILTER } from "./looks";
import type { IBoothPhoto } from "./photos";
import { DEFAULT_PLACEMENT } from "./placement";
import { editStartOf, encodeRecipe, recipeOf, withoutMissing, type IBoothRecipe } from "./recipe";

const photo = (key: string): IBoothPhoto => ({ key, src: `/api/photos/${key}.jpg`, thumb: `/api/photos/${key}_thumb.jpg`, w: 1600, h: 1200 });

const base = { layout: "q4" as const, filter: { look: "film" as const, strength: 0.5, smooth: 0.2 }, frameId: "solid", tone: 1, caption: { ...DEFAULT_CAPTION, kind: "custom" as const, custom: "우리 둘" } };

const recipe: IBoothRecipe = {
  v: 1,
  ...base,
  cells: ["a", "b", "a", "c"].map(key => ({ photoId: key, w: 1600, h: 1200, place: { zoom: 1.4, x: 0.2, y: -0.1, flip: true } })),
};

const sheet: IBoothSheet = {
  id: "s",
  authorId: "me",
  url: "",
  thumbUrl: "",
  width: 2400,
  height: 1800,
  createdAt: "",
  recipe,
  recipePhotos: recipe.cells.map(cell => ({ id: cell.photoId, url: `/api/photos/${cell.photoId}.jpg`, thumbUrl: `/api/photos/${cell.photoId}_thumb.jpg`, width: cell.w, height: cell.h })),
};

describe("recipeOf", () => {
  it("칸마다 사진과 자리를 남긴다", () => {
    const made = recipeOf({ ...base, cells: [photo("a"), photo("b")], places: [DEFAULT_PLACEMENT] });
    expect(made?.cells).toEqual([
      { photoId: "a", w: 1600, h: 1200, place: DEFAULT_PLACEMENT },
      { photoId: "b", w: 1600, h: 1200, place: DEFAULT_PLACEMENT },
    ]);
  });

  it("기기에서 가져온 사진이 들어가면 남기지 않는다", () => {
    expect(recipeOf({ ...base, cells: [photo("a"), photo("local:1")], places: [] })).toBeUndefined();
  });
});

describe("editStartOf", () => {
  it("자리 맞추기부터 열고, 담은 사진은 겹치지 않게 모은다", () => {
    const start = editStartOf(sheet)!;
    expect(start.step).toBe("place");
    expect(start.picks.map(each => each.key)).toEqual(["a", "b", "c"]);
    expect(start.cells.map(each => each?.key)).toEqual(["a", "b", "a", "c"]);
    expect(start.places[0]).toEqual({ zoom: 1.4, x: 0.2, y: -0.1, flip: true });
    expect(start.caption.custom).toBe("우리 둘");
  });

  it("앱이 바뀌어 없어진 값은 기본값으로 돌리고, 읽을 수 없으면 열지 않는다", () => {
    const old = { ...sheet, recipe: { ...recipe, frameId: "gone", filter: { look: "gone" }, caption: { kind: "gone" } } as unknown as IBoothRecipe };
    const start = editStartOf(old)!;
    expect(start.frameId).toBe("solid");
    expect(start.filter).toEqual(DEFAULT_FILTER);
    expect(start.caption.kind).toBe(DEFAULT_CAPTION.kind);
    expect(editStartOf({ ...sheet, recipe: undefined })).toBeUndefined();
    expect(editStartOf({ ...sheet, recipe: { ...recipe, layout: "x" as never } })).toBeUndefined();
  });
});

describe("withoutMissing", () => {
  it("지운 사진은 칸을 비우고 담은 사진에서 뺀다", async () => {
    const { start, missing } = await withoutMissing(editStartOf(sheet)!, async each => each.key !== "a");
    expect(missing).toBe(1);
    expect(start.picks.map(each => each.key)).toEqual(["b", "c"]);
    expect(start.cells.map(each => each?.key ?? null)).toEqual([null, "b", null, "c"]);
  });
});

describe("encodeRecipe", () => {
  it("한글이 든 JSON을 base64url로 싼다", () => {
    const encoded = encodeRecipe(recipe);
    expect(encoded).not.toMatch(/[+/=]/);
    const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
    const text = new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
    expect(JSON.parse(text)).toEqual(recipe);
  });
});
