import { describe, expect, it } from "vitest";
import { pointMoveLabel } from "./pointMove";

const move = (reason: string, amount: number, detail = "", count = 1) => ({ reason, amount, detail, count });

describe("pointMoveLabel", () => {
  it("받은 까닭을 쓴다", () => {
    expect(pointMoveLabel(move("entry", 100))).toBe("끄적끄적");
    expect(pointMoveLabel(move("level", 100, "애정 레벨 2 보상"))).toBe("애정 레벨 2 보상");
    expect(pointMoveLabel(move("level", 250, "애정 레벨 2 보상", 2))).toBe("애정 레벨 보상 2개");
    expect(pointMoveLabel(move("trip", 150, "토끼 완주"))).toBe("찾아가기 토끼 완주");
    expect(pointMoveLabel(move("find", 100, "pearlShell"))).toBe("줍도감 진주 조개");
    expect(pointMoveLabel(move("find", 10, "not-yet"))).toBe("줍도감");
    expect(pointMoveLabel(move("task", 45, "all", 2))).toBe("오늘의 할 일");
    expect(pointMoveLabel(move("badge", 50, "feed"))).toBe("배지 든든한 밥");
    expect(pointMoveLabel(move("badge", 250, "feed", 2))).toBe("배지 보상 2개");
    expect(pointMoveLabel(move("badge", 50, "not-yet"))).toBe("배지");
    expect(pointMoveLabel(move("garden", 60, "tulip"))).toBe("텃밭 튤립");
    expect(pointMoveLabel(move("garden", 60, "not-yet"))).toBe("텃밭");
    expect(pointMoveLabel(move("admin", 500, "이벤트 보상"))).toBe("운영자가 보냄: 이벤트 보상");
  });

  it("쓴 까닭을 쓴다", () => {
    expect(pointMoveLabel(move("gift", -300, "사탕"))).toBe("사탕 선물");
    expect(pointMoveLabel(move("gift", -300))).toBe("선물");
    expect(pointMoveLabel(move("pass", -1000, "이용권 2장"))).toBe("지난 날짜 쓰기 이용권 2장");
    expect(pointMoveLabel(move("item", -500, "hat:cap"))).toBe("야구 모자");
    expect(pointMoveLabel(move("item", -1500, "hat:cap", 3))).toBe("야구 모자 외 2개");
    expect(pointMoveLabel(move("booth", -1000))).toBe("네컷 만들기");
  });

  it("거둔 실타래는 운영자가 거뒀다고만 쓴다", () => {
    expect(pointMoveLabel(move("admin", -50))).toBe("운영자가 거둠");
  });

  it("모르는 까닭이면 받았는지 썼는지만 쓴다", () => {
    expect(pointMoveLabel(move("new-reason", 10))).toBe("받은 실타래");
    expect(pointMoveLabel(move("new-reason", -10))).toBe("쓴 실타래");
  });
});
