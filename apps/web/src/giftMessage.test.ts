import { describe, expect, it } from "vitest";
import { giftMessage } from "./giftMessage";

describe("giftMessage", () => {
  it("선물 하나는 서버 푸시와 같은 문장이다", () => {
    expect(giftMessage("도윤", [{ name: "막대사탕" }])).toBe("도윤님이 막대사탕 선물을 보냈어요");
  });

  it("여럿이면 받은 순서대로 모으고 같은 선물은 개수를 붙인다", () => {
    expect(giftMessage("서연", [{ name: "마카롱" }, { name: "사탕" }, { name: "마카롱" }])).toBe("서연님이 마카롱 2개, 사탕 선물을 보냈어요");
  });
});
