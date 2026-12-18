import { describe, expect, it } from "vitest";
import { fillQuestion } from "./dailyQuestion";

describe("fillQuestion", () => {
  it("이름만 넣는 자리와 받침에 맞춰 조사를 고르는 자리를 채운다", () => {
    expect(fillQuestion("{상대}한테 고마웠던 일은?", "도윤")).toBe("도윤한테 고마웠던 일은?");
    expect(fillQuestion("{상대:이/가} 좋아하는 노래는?", "도윤")).toBe("도윤이 좋아하는 노래는?");
    expect(fillQuestion("{상대:이/가} 좋아하는 노래는?", "서아")).toBe("서아가 좋아하는 노래는?");
    expect(fillQuestion("{상대:이랑/랑} 가고 싶은 곳은?", "서아")).toBe("서아랑 가고 싶은 곳은?");
    expect(fillQuestion("{상대:은/는} 알까, {상대:을/를} 생각하면?", "도윤")).toBe("도윤은 알까, 도윤을 생각하면?");
  });

  it("한글이 아닌 이름은 받침이 없는 것으로 본다", () => {
    expect(fillQuestion("{상대:과/와} 하고 싶은 일은?", "Leo")).toBe("Leo와 하고 싶은 일은?");
  });

  it("자리가 없는 질문은 그대로 둔다", () => {
    expect(fillQuestion("요즘 제일 웃긴 순간은?", "도윤")).toBe("요즘 제일 웃긴 순간은?");
  });
});
