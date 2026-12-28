import { describe, expect, it } from "vitest";
import { autoEffectOf } from "./chatEffects";

describe("autoEffectOf", () => {
  it.each([
    ["생일 축하해!!", "fireworks"],
    ["잘 자", "moon"],
    ["나 먼저 잘게 잘자요~", "moon"],
    ["좋은 아침 ☀️", "sun"],
    ["사랑해 ❤️", "hearts"],
  ])("%s에는 %s가 뜬다", (text, effect) => expect(autoEffectOf(text)).toBe(effect));

  it.each(["잘 자란 나무", "잘 자고 있어?", "사랑해서 그래", "오늘 뭐 먹지", ""])("%s에는 아무것도 뜨지 않는다", text => expect(autoEffectOf(text)).toBeUndefined());
});
