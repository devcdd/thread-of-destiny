import { describe, expect, it } from "vitest";
import { photosByDay, withoutPhoto, withPhoto, type IMeetPhoto, type TMeetPhotoPages } from "./photos";

const photo = (id: string, createdAt = "2027-01-02T03:00:00Z"): IMeetPhoto => ({ id, seq: 1, mine: true, venue: "park", width: 960, height: 1280, createdAt, url: "", thumbUrl: "" });
const pagesOf = (...pages: string[][]): TMeetPhotoPages => ({
  pages: pages.map(ids => ({ items: ids.map(id => photo(id)), hasMore: false, total: pages.flat().length })),
  pageParams: pages.map(() => undefined),
});
const idsOf = ({ pages }: TMeetPhotoPages) => pages.map(({ items }) => items.map(({ id }) => id));

describe("사진첩 목록", () => {
  it("남긴 사진을 맨 앞에 넣고, 이미 있으면 두 번 넣지 않는다", () => {
    const next = withPhoto(pagesOf(["b"], ["a"]), photo("c"));
    expect(idsOf(next)).toEqual([["c", "b"], ["a"]]);
    expect(next.pages.map(({ total }) => total)).toEqual([3, 3]);
    expect(withPhoto(next, photo("a"))).toBe(next);
  });

  it("지운 사진을 어느 쪽에서든 빼고, 없는 사진이면 그대로 둔다", () => {
    const data = pagesOf(["b"], ["a"]);
    const next = withoutPhoto(data, "a");
    expect(idsOf(next)).toEqual([["b"], []]);
    expect(next.pages[0]!.total).toBe(1);
    expect(withoutPhoto(data, "x")).toBe(data);
  });

  it("한국 날짜로 묶는다", () => {
    const days = photosByDay([photo("c", "2027-01-01T15:30:00Z"), photo("b", "2027-01-01T14:30:00Z"), photo("a", "2026-12-31T16:00:00Z")]);
    expect(days.map(({ day, photos }) => [day, photos.map(({ id }) => id)])).toEqual([
      ["2027-01-02", ["c"]],
      ["2027-01-01", ["b", "a"]],
    ]);
  });
});
