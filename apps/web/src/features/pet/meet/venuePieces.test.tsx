import { describe, expect, it } from "vitest";
import { FRONT_EDGE } from "./venueLayout";
import { grow, peekIn } from "./venuePieces";

describe("화면 앞에 놓인 풀숲", () => {
  const piece = grow(<path d="M0 0 h1" />, 300, FRONT_EDGE);
  const viewOf = (bottom: number, height: number) => ({ left: 0, right: 315, top: bottom - height, bottom });
  const riseOf = (tall: number, bottom: number, height: number) => bottom - (peekIn(piece, tall, viewOf(bottom, height)).y - tall * 1.3);

  it("어디에 서서 보든 화면 아래 끝에 같은 높이로 걸친다", () => {
    expect(riseOf(100, 910, 682)).toBeCloseTo(riseOf(100, 970, 682));
  });

  it("세로로 긴 화면에서도 눕힌 화면에서도 맨 앞에 선 발까지 올라오지 않는다", () => {
    for (const height of [350, 682, 900]) expect(riseOf(300, 970, height)).toBeLessThan(height * 0.12);
  });

  it("낮은 것은 밑동이 드러나지 않을 만큼만 올린다", () => {
    expect(riseOf(20, 970, 900)).toBeLessThan(26);
  });
});
