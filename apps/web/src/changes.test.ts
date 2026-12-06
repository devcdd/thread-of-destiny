import { describe, expect, it } from "vitest";
import { changedAreas, keysOfAreas } from "./changes";

const revs = { me: 0, diary: 3, schedules: 0, decide: 1, gifts: 0, pet: 7, poke: 0 };

describe("changedAreas", () => {
  it("처음 받은 번호는 기준으로만 삼는다", () => {
    expect(changedAreas(undefined, { boot: 1, revs })).toEqual([]);
  });

  it("번호가 달라진 영역만 고른다", () => {
    expect(changedAreas({ boot: 1, revs }, { boot: 1, revs })).toEqual([]);
    expect(changedAreas({ boot: 1, revs }, { boot: 1, revs: { ...revs, diary: 4, pet: 9 } })).toEqual(["diary", "pet"]);
  });

  it("서버가 다시 켜지면 번호가 같아 보여도 모두 다시 받는다", () => {
    expect(changedAreas({ boot: 1, revs }, { boot: 2, revs })).toBe("all");
  });

  it("예전 서버에 없던 영역이 생기면 바뀐 것으로 본다", () => {
    expect(changedAreas({ boot: 1, revs }, { boot: 1, revs: { ...revs, album: 0 } })).toEqual(["album"]);
  });
});

describe("keysOfAreas", () => {
  it("글이 바뀌면 그날 글, 캘린더, 통계, 내 정보를 다시 받는다", () => {
    expect(keysOfAreas(["diary"])).toEqual([["day"], ["calendar"], ["stats"], ["me"]]);
  });

  it("모르는 영역은 건너뛴다", () => {
    expect(keysOfAreas(["album", "pet"])).toEqual([["pet"]]);
  });
});
