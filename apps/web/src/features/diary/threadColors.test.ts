import { describe, expect, it } from "vitest";
import { threadNote, threadStops } from "./threadColors";

describe("threadStops", () => {
  it("쓴 사람에 따라 실을 칠한다", () => {
    expect(threadStops("blue", "pink", { left: true, right: true })).toEqual(["blue", "pink"]);
    expect(threadStops("blue", "pink", { left: true, right: false })).toEqual(["blue", "blue"]);
    expect(threadStops("blue", "pink", { left: false, right: true })).toEqual(["pink", "pink"]);
    expect(threadStops("blue", "pink", { left: false, right: false })).toEqual(["var(--color-line)", "var(--color-line)"]);
  });
});

describe("threadNote", () => {
  it("아직 안 쓴 사람이 쓰면 실이 어떻게 되는지 알린다", () => {
    expect(threadNote({ mine: false, partner: false }, "도윤")).toBe("글을 쓰면 실이 쓴 사람의 색으로 물들어요");
    expect(threadNote({ mine: true, partner: false }, "도윤")).toBe("도윤도 쓰면 두 사람의 색이 이어져요");
    expect(threadNote({ mine: false, partner: true }, "도윤")).toBe("나도 쓰면 두 사람의 색이 이어져요");
    expect(threadNote({ mine: true, partner: true }, "도윤")).toBe("둘 다 써서 두 사람의 색이 이어졌어요");
  });
});
