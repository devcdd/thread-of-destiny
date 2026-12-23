import { describe, expect, it } from "vitest";
import { pokeMessage, pokeResultMessage } from "./pokeMessage";
import { superPokeMessage } from "./superPoke";

describe("pokeMessage", () => {
  it("한 번이면 콕 찔렀다고 한다", () => {
    expect(pokeMessage("민지", 1)).toBe("민지님이 콕 찔렀어요!");
  });

  it("여러 번이면 횟수를 붙인다", () => {
    expect(pokeMessage("민지", 12)).toBe("민지님이 12번 찔렀어요!");
    expect(superPokeMessage("민지", 1000)).toBe("민지님이 슈퍼 찌르기로 1,000번 찔렀어요!");
  });
});

describe("pokeResultMessage", () => {
  it("알림이 갔으면 찔렀다고만 한다", () => {
    expect(pokeResultMessage("서연", { count: 3, delivered: true }, false)).toBe("서연을 3번 찔렀어요");
    expect(pokeResultMessage("민지", { count: 1, delivered: true }, false)).toBe("민지를 콕 찔렀어요");
  });

  it("알림이 가지 않았으면 까닭 대신 받은 소식에서 볼 수 있다고 한다", () => {
    expect(pokeResultMessage("서연", { count: 3, delivered: false }, false)).toBe("서연을 3번 찔렀어요. 받은 소식에서 볼 수 있어요");
  });

  it("살금살금 모드면 받은 소식에도 남지 않아서 알림을 보내지 않았다고 한다", () => {
    expect(pokeResultMessage("서연", { count: 1, delivered: false }, true)).toBe("서연을 콕 찔렀어요. 살금살금 모드라 알림은 보내지 않았어요");
  });
});
