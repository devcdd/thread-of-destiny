import { expect, it } from "vitest";
import { holdLevelUp, takeLevelUp } from "./levelUps";

it("축하하기 전에 또 오르면 높은 레벨 하나만 남고, 한 번 꺼내면 비워진다", () => {
  holdLevelUp(4);
  holdLevelUp(5);
  expect(takeLevelUp()).toBe(5);
  expect(takeLevelUp()).toBeUndefined();
});
