import { describe, expect, it } from "vitest";
import { CROWN, CX, M } from "./body.js";
import { inkOfSvg } from "./ink";
import { HAIR_BACK_LABELS, HAIR_COLOR_HEX, HAIR_FRONT_LABELS } from "./options";
import { character, type ICharacterSpec } from "./parts.js";

const COVERS: Partial<ICharacterSpec>[] = [{}, { hat: ["cap", "#8fb4e3"] }, { hat: ["beret", "#8fb4e3"] }, { top: ["hoodie", "#a9c8ef"] }];
const inksOf = (front: string, back: string, worn: Partial<ICharacterSpec> = {}, color = "#a57f66") =>
  inkOfSvg(character({ hair: [front, color], back: [back, "#3366cc"], top: ["tee", "#ffffff"], bottom: ["shorts", "#7f9ccb"], ...worn }), { wobble: 0 }).filter(({ part }) => /^(hair|hood-front)/.test(part));

describe("머리", () => {
  const PAIRS = { 앞머리: Object.keys(HAIR_FRONT_LABELS).flatMap(front => [[front, "none"], [front, "lob"]]), 뒷머리: Object.keys(HAIR_BACK_LABELS).flatMap(back => [["bang", back], ["bowl", back]]) };
  it.each(COVERS.flatMap(worn => Object.entries(PAIRS).map(([name, pairs]) => [name, worn, pairs] as const)))("어느 %s를 고르고 무엇을 써도 그려진다 %o", (_, worn, pairs) => {
    for (const [front, back] of pairs) {
      const inks = inksOf(front!, back!, worn);
      const name = `${front}, ${back}`;
      // 옆을 짧게 민 머리는 모자를 쓰면 보이는 머리가 없다.
      if (!worn.hat) expect(inks.length, name).toBeGreaterThan(0);
      expect(inks.every(ink => ink.points.length > 0 && ink.points.every(Number.isFinite)), name).toBe(true);
    }
  });

  it("머리뼈에 붙는 앞머리를 긴 뒷머리와 합치면 정수리에 보통 부피의 덩어리를 덧댄다", () => {
    const crownOf = (back: string) => Math.min(...inksOf("buzz", back).filter(({ part, fill, clip }) => part === "hair-front" && fill && !clip).flatMap(({ points }) => [...points].filter((_, i) => i % 2)));
    expect(crownOf("long")).toBeLessThan(crownOf("none"));
  });

  it("어깨 앞으로 내려온 머리와 앞머리를 한 덩어리로 그려서 사이에 선을 긋지 않는다", () => {
    expect(inksOf("bang", "lob").filter(({ part, fill, stroke }) => part === "hair-front" && fill && stroke)).toHaveLength(1);
  });

  it("덮는 모자보다 넓은 머리는 모자 밑에서 나오는 자리를 모자 폭 안으로 좁힌다", () => {
    for (const back of Object.keys(HAIR_BACK_LABELS)) {
      const points = inksOf("curly", back, { hat: ["cap", "#8fb4e3"] }).filter(({ fill }) => fill).flatMap(ink => Array.from({ length: ink.points.length / 2 }, (_, i) => [ink.points[i * 2]!, ink.points[i * 2 + 1]!] as const));
      const reach = Math.max(...points.filter(([, y]) => y < CROWN + M.h * 0.29).map(([x]) => Math.abs(x - CX)));
      expect(reach, back).toBeLessThan(M.a * 1.2);
    }
  });

  it("결 선은 머리카락 면 안에서만 보이고, 어두운 머리에서는 머리색보다 더 어둡다", () => {
    const lumaOf = (hex: string) => [1, 3, 5].reduce((sum, at, i) => sum + parseInt(hex.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][i]!, 0);
    for (const color of Object.values(HAIR_COLOR_HEX)) {
      const inks = inksOf("part", "none", {}, color);
      const grain = inks.filter(({ part, fill, strokeOpacity }) => part === "hair-front" && !fill && strokeOpacity < 0.8);
      const hair = inks.find(({ part, fill }) => part === "hair-front" && fill)!;
      expect(grain.length, color).toBeGreaterThan(0);
      for (const { clip, stroke } of grain) {
        expect(clip?.length, color).toBe(1);
        expect(lumaOf(hair.fill!) - lumaOf(stroke!), color).toBeGreaterThan(18);
      }
    }
  });

  it("고른 머리끈 색으로 장식을 칠한다", () => {
    const plain = inksOf("bang", "twintail").map(({ fill }) => fill);
    const other = inkOfSvg(character({ hair: ["bang", "#a57f66"], back: ["twintail", "#9ccf9a"], top: ["tee", "#ffffff"], bottom: ["shorts", "#7f9ccb"] })).map(({ fill }) => fill);
    const ties = plain.filter(fill => fill && !other.includes(fill));
    expect(ties.length).toBeGreaterThan(0);
  });
});
