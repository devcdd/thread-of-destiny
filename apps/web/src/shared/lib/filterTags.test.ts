import { describe, expect, it } from "vitest";
import { toggleFilterTag } from "./filterTags";

const IDS = ["movie", "series", "show", "exhibition"] as const;

describe("toggleFilterTag", () => {
  it("태그를 여러 개 켜고 끄며, 모두 켜지면 전체로 돌아간다", () => {
    expect(toggleFilterTag(IDS, ["show"], "movie")).toEqual(["movie", "show"]);
    expect(toggleFilterTag(IDS, ["movie", "show"], "movie")).toEqual(["show"]);
    expect(toggleFilterTag(IDS, ["movie", "series", "show"], "exhibition")).toEqual([]);
  });
});
