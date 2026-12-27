import { describe, expect, it } from "vitest";
import { gradeKeyOf, gradeOf, isPlainGrade, LOOKS } from "./looks";

describe("gradeOf", () => {
  it("원본에 피부 보정이 없으면 셰이더를 건너뛴다", () => {
    expect(isPlainGrade(gradeOf({ look: "plain", strength: 1, smooth: 0 }))).toBe(true);
    expect(isPlainGrade(gradeOf({ look: "plain", strength: 1, smooth: 0.3 }))).toBe(false);
  });

  it("세기를 0으로 내리면 룩이 사라지지만 흑백 룩은 흑백으로 남는다", () => {
    expect(isPlainGrade(gradeOf({ look: "film", strength: 0, smooth: 0 }))).toBe(true);
    const mono = gradeOf({ look: "filmMono", strength: 0, smooth: 0 });
    expect(mono.gray).toBe(1);
    expect(mono.grain).toBe(0);
  });

  it("세기만큼 값이 줄어든다", () => {
    const full = gradeOf({ look: "bright", strength: 1, smooth: 0 });
    const half = gradeOf({ look: "bright", strength: 0.5, smooth: 0 });
    expect(half.glow).toBeCloseTo(full.glow / 2);
    expect(half.exposure).toBeCloseTo(full.exposure / 2);
  });

  it("흑백 프레임에서는 어떤 룩이든 흑백이 된다", () => {
    expect(gradeOf({ look: "peach", strength: 1, smooth: 0 }, true).gray).toBe(1);
  });

  it("룩 id와 이름이 겹치지 않는다", () => {
    expect(new Set(LOOKS.map(look => look.id)).size).toBe(LOOKS.length);
    expect(new Set(LOOKS.map(look => look.name)).size).toBe(LOOKS.length);
  });

  it("같은 값이면 같은 캐시 열쇠가 나온다", () => {
    expect(gradeKeyOf(gradeOf({ look: "cool", strength: 0.3, smooth: 0.2 }))).toBe(gradeKeyOf(gradeOf({ look: "cool", strength: 0.30000001, smooth: 0.2 })));
  });
});
