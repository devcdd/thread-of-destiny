import { describe, expect, it } from "vitest";
import { sanitizeCharacter, withGender } from "./components/Character";
import type { ICharacterSpec } from "./parts.js";
import { BASE_HEIGHT, HEIGHT_RANGE, sanitizeHeight, statureOf } from "./stature";

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };
const heightOf = (height: unknown, gender: "male" | "female" | null) => withGender(sanitizeCharacter({ ...SPEC, height }), gender).height;

describe("키", () => {
  it("숫자가 아니면 고르지 않은 것으로 보고, 범위 밖이면 끝으로 막고, 정수로 맞춘다", () => {
    for (const raw of [undefined, null, "180", NaN, Infinity, [170], {}]) expect(sanitizeHeight(raw)).toBeUndefined();
    expect(sanitizeHeight(20)).toBe(HEIGHT_RANGE.min);
    expect(sanitizeHeight(900)).toBe(HEIGHT_RANGE.max);
    expect(sanitizeHeight(171.6)).toBe(172);
  });

  it("고르지 않은 키는 성별의 평균 키로 채우고, 고른 키는 성별과 상관없이 그대로 둔다", () => {
    expect(heightOf(undefined, "male")).toBe(173);
    expect(heightOf("180", "female")).toBe(161);
    expect(heightOf(182, "female")).toBe(182);
    expect(heightOf(155, "male")).toBe(155);
    expect(heightOf(undefined, null)).toBeUndefined();
  });

  it("배율은 키에 비례하고, 키를 받지 못하면 그림판 크기 그대로다", () => {
    expect(statureOf(undefined)).toBe(1);
    expect(statureOf(BASE_HEIGHT)).toBe(1);
    expect(statureOf(160) / statureOf(200)).toBeCloseTo(0.8);
    expect(statureOf(1)).toBe(HEIGHT_RANGE.min / BASE_HEIGHT);
  });
});
