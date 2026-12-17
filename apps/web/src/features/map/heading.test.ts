import { describe, expect, it } from "vitest";
import { continueHeading } from "./heading";

describe("continueHeading", () => {
  it("처음에는 받은 방향 그대로다", () => {
    expect(continueHeading(undefined, 270)).toBe(270);
  });

  it("북쪽을 지나면 0으로 돌아가지 않고 이어서 돈다", () => {
    expect(continueHeading(350, 10)).toBe(370);
    expect(continueHeading(10, 350)).toBe(-10);
  });

  it("몇 바퀴 돈 뒤에도 가까운 쪽으로 간다", () => {
    expect(continueHeading(725, 0)).toBe(720);
    expect(continueHeading(-370, 30)).toBe(-330);
  });

  it("정반대 방향은 반 바퀴만 돈다", () => {
    expect(Math.abs(continueHeading(0, 180))).toBe(180);
  });
});
