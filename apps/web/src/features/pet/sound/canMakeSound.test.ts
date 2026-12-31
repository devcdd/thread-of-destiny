import { describe, expect, it } from "vitest";
import { canMakeSound } from "./canMakeSound";

const on = { isOn: true, isWorkMode: false, isQuiet: false, isShown: true };

describe("canMakeSound", () => {
  it("켜 두고 연인 키우기를 보고 있으면 낸다", () => {
    expect(canMakeSound(on)).toBe(true);
  });

  it.each([
    ["설정에서 껐으면", { isOn: false }],
    ["업무모드를 켰으면", { isWorkMode: true }],
    ["살금살금 모드를 켰으면", { isQuiet: true }],
    ["다른 화면이 위에 쌓였으면", { isShown: false }],
  ])("%s 내지 않는다", (_, change) => {
    expect(canMakeSound({ ...on, ...change })).toBe(false);
  });
});
