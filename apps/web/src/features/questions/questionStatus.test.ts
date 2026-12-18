import { describe, expect, it } from "vitest";
import { revealHintOf } from "./questionStatus";

describe("revealHintOf", () => {
  const each = { mode: "each" as const, revealed: false, mineAnswered: false, partnerAnswered: false };

  it("둘 다 아직이면 둘 다 답해야 열린다고 알린다", () => {
    expect(revealHintOf(each, "서연")).toBe("둘 다 답하면 서로의 답이 열려요.");
  });

  it("상대가 먼저 답했으면 내가 답하는 순간 열리고 잠긴다고 알린다", () => {
    expect(revealHintOf({ ...each, partnerAnswered: true }, "서연")).toBe("답하면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없어요.");
  });

  it("내가 먼저 답했으면 상대를 기다린다고 알린다", () => {
    expect(revealHintOf({ ...each, mineAnswered: true }, "서연")).toBe("서연이 답하면 서로의 답이 열려요.");
  });

  it("같이 정하기와 이미 열린 질문은 알리지 않는다", () => {
    expect(revealHintOf({ ...each, mode: "together" }, "서연")).toBeUndefined();
    expect(revealHintOf({ ...each, mineAnswered: true, partnerAnswered: true, revealed: true }, "서연")).toBeUndefined();
  });
});
