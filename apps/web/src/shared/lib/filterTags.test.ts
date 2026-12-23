import { describe, expect, it } from "vitest";
import { readFilterTags, toggleFilterTag } from "./filterTags";

const IDS = ["movie", "series", "show", "exhibition"] as const;

describe("toggleFilterTag", () => {
  it("태그를 여러 개 켜고 끄며, 모두 켜지면 전체로 돌아간다", () => {
    expect(toggleFilterTag(IDS, ["show"], "movie")).toEqual(["movie", "show"]);
    expect(toggleFilterTag(IDS, ["movie", "show"], "movie")).toEqual(["show"]);
    expect(toggleFilterTag(IDS, ["movie", "series", "show"], "exhibition")).toEqual([]);
  });
});

describe("readFilterTags", () => {
  it("저장해 둔 태그 가운데 지금도 있는 것만 되살린다", () => {
    expect(readFilterTags("show,concert,movie", IDS)).toEqual(["movie", "show"]);
    expect(readFilterTags("", IDS)).toEqual([]);
    expect(readFilterTags(null, IDS)).toEqual([]);
  });
});
