import { describe, expect, it } from "vitest";
import { isEnterToHandle, nextFieldAfter } from "./keyboard";

describe("isEnterToHandle", () => {
  it("Enter만 받는다", () => {
    expect(isEnterToHandle({ key: "Enter", isComposing: false, keyCode: 13 })).toBe(true);
    expect(isEnterToHandle({ key: "Tab", isComposing: false, keyCode: 9 })).toBe(false);
  });

  it("한글을 조합하는 중에 누른 Enter는 건드리지 않는다", () => {
    expect(isEnterToHandle({ key: "Enter", isComposing: true, keyCode: 13 })).toBe(false);
    expect(isEnterToHandle({ key: "Enter", isComposing: false, keyCode: 229 })).toBe(false);
  });
});

describe("nextFieldAfter", () => {
  const title = { name: "제목", typable: true };
  const date = { name: "날짜", typable: false };
  const place = { name: "장소", typable: true };
  const memo = { name: "메모", typable: true };
  const fields = [title, date, place, memo];
  const typable = (field: (typeof fields)[number]) => field.typable;

  it("지금 칸 뒤에서 쓸 수 있는 첫 칸으로 간다", () => {
    expect(nextFieldAfter(fields, title, typable)).toBe(place);
    expect(nextFieldAfter(fields, place, typable)).toBe(memo);
  });

  it("마지막 칸이면 갈 곳이 없다", () => {
    expect(nextFieldAfter(fields, memo, typable)).toBeUndefined();
  });

  it("앞에 있는 칸으로는 돌아가지 않는다", () => {
    expect(nextFieldAfter(fields, memo, () => true)).toBeUndefined();
  });
});
