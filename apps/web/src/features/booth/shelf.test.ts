import { describe, expect, it } from "vitest";
import type { IBoothPhoto } from "./photos";
import { shelfSections } from "./shelf";

const photo = (key: string): IBoothPhoto => ({ key, src: key, thumb: key, w: 10, h: 10 });

const shelf = {
  local: [photo("local:1")],
  diary: [
    { photo: photo("a"), day: "2026-12-24" },
    { photo: photo("b"), day: "2026-12-01" },
    { photo: photo("c"), day: "2026-11-30" },
  ],
  food: [photo("f"), photo("a")],
  bucket: [],
  hasMoreDiary: false,
};

describe("shelfSections", () => {
  it("전체에서는 가져온 사진, 끄적끄적 달마다, 먹도감 순서로 묶고 겹친 사진과 빈 묶음은 뺀다", () => {
    const sections = shelfSections("all", shelf);
    expect(sections.map(section => section.title)).toEqual(["가져온 사진", "2026년 12월", "2026년 11월", "먹도감"]);
    expect(sections[3]!.photos.map(each => each.photo.key)).toEqual(["f"]);
  });

  it("끄적끄적을 더 받을 수 있으면 먹도감과 버킷리스트를 아직 붙이지 않는다", () => {
    expect(shelfSections("all", { ...shelf, hasMoreDiary: true }).map(section => section.key)).toEqual(["mine", "2026-12", "2026-11"]);
  });

  it("묶음이 하나인 앨범은 제목이 없다", () => {
    expect(shelfSections("food", shelf)).toEqual([{ key: "food", photos: [{ photo: photo("f") }, { photo: photo("a") }] }]);
    expect(shelfSections("bucket", shelf)).toEqual([]);
  });
});
