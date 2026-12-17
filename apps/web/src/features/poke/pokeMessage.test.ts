import { describe, expect, it } from "vitest";
import { pokeMessage } from "./pokeMessage";

describe("pokeMessage", () => {
  it("한 번이면 콕 찔렀다고 한다", () => {
    expect(pokeMessage("민지", 1)).toBe("민지님이 콕 찔렀어요!");
  });

  it("여러 번이면 횟수를 붙인다", () => {
    expect(pokeMessage("민지", 12)).toBe("민지님이 12번 찔렀어요!");
  });
});
