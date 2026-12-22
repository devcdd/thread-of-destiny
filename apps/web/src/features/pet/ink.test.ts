import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { boxOf, inkOfNode, inkOfSvg, traceOf } from "./ink";

/** 길이 지나는 끝점만 모은다 */
const endsOf = (d: string) => {
  const { ops, points } = traceOf(d);
  const ends: [number, number][] = [];
  let i = 0;
  for (const op of ops) {
    if (op === 2) continue;
    i += op === 0 ? 2 : 6;
    ends.push([Math.round(points[i - 2]! * 10) / 10, Math.round(points[i - 1]! * 10) / 10]);
  }
  return ends;
};

describe("ink", () => {
  it("상대 좌표와 가로세로 선을 절대 좌표로 읽는다", () => {
    expect(endsOf("M10 10 h5 v5 l-5 5 H0 V0 Z")).toEqual([[10, 10], [15, 10], [15, 15], [10, 20], [0, 20], [0, 0]]);
  });

  it("닫은 뒤의 상대 이동은 시작점에서 잰다", () => {
    expect(endsOf("M10 10 l5 0 l0 5 Z m1 1 l1 0").slice(-2)).toEqual([[11, 11], [12, 11]]);
  });

  it("호는 끝점에서 정확히 끝나고 반지름만큼 부푼다", () => {
    expect(endsOf("M0 0 A10 10 0 0 1 20 0").at(-1)).toEqual([20, 0]);
    const box = boxOf(inkOfSvg('<path d="M0 0 A10 10 0 0 1 20 0" fill="#000"/>', { wobble: 0 }));
    expect(box.top).toBeLessThan(-9);
    expect(box.bottom).toBeLessThan(3);
  });

  it("묶음의 이동과 배율, 색, 부위 이름을 물려받는다", () => {
    const [ink] = inkOfSvg('<g data-part="hat" fill="#ff0000" transform="translate(10 20) scale(2)"><circle cx="0" cy="0" r="5"/></g>', { wobble: 0 });
    expect(ink).toMatchObject({ part: "hat", fill: "#ff0000" });
    const xs = [...ink!.points].filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBeCloseTo(0, 1);
    expect(Math.max(...xs)).toBeCloseTo(20, 1);
  });

  it("React로 그린 그림도 같은 선으로 읽는다", () => {
    const Dot = ({ at }: { at: number }) => createElement("circle", { cx: at, cy: 0, r: 3, fill: "#00ff00" });
    const [ink] = inkOfNode(createElement("g", { "data-part": "dot" }, createElement(Dot, { at: 7 })), { wobble: 0 });
    expect(ink).toMatchObject({ part: "dot", fill: "#00ff00" });
    expect(ink!.points[0]).toBeGreaterThan(3);
  });
});
