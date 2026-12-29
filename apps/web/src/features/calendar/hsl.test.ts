import { expect, it } from "vitest";
import { FILL_COLORS, TAPE_COLORS } from "./decos";
import { hexToHsl, hslToHex } from "./hsl";

it("색을 슬라이더 값으로 바꿨다가 되돌려도 같은 색이다", () => {
  for (const hex of ["#000000", "#ffffff", "#808080", "#ff0000", "#010203", "#fefdff", ...[...TAPE_COLORS, ...FILL_COLORS].map(({ color }) => color)]) {
    expect(hslToHex(hexToHsl(hex))).toBe(hex);
  }
});

it("슬라이더의 양 끝 값도 색이 된다", () => {
  expect(hslToHex({ hue: 360, saturation: 100, lightness: 50 })).toBe("#ff0000");
  expect(hslToHex({ hue: 120, saturation: 100, lightness: 50 })).toBe("#00ff00");
  expect(hslToHex({ hue: 200, saturation: 100, lightness: 0 })).toBe("#000000");
});
