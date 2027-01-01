import { describe, expect, it } from "vitest";
import { floatSpotOf, pinFloat } from "./floatSpot";

const area = { left: 70, right: 320, top: 110, bottom: 640 };
const base = { anchor: { x: 195, bottom: 560 }, hudTop: 330, area, width: 90, height: 44, half: 60, gap: 6 };

describe("floatSpotOf", () => {
  it("말풍선 바로 위 가운데에 둔다", () => {
    expect(floatSpotOf(base)).toEqual({ x: 150, y: 280 });
  });

  it("캐릭터가 화면 옆으로 나가도 버튼에 가리지 않는 영역에 남는다", () => {
    expect(floatSpotOf({ ...base, anchor: { x: -80, bottom: 560 } }).x).toBe(area.left);
    expect(floatSpotOf({ ...base, anchor: { x: 600, bottom: 560 } }).x).toBe(area.right - base.width);
  });

  it("머리 위에 자리가 없으면 발밑으로 내린다", () => {
    expect(floatSpotOf({ ...base, hudTop: 130 }).y).toBe(566);
  });

  it("발밑도 버튼에 가리면 말풍선 옆에 두고, 오른쪽이 좁으면 왼쪽에 둔다", () => {
    const wide = { ...base, hudTop: 130, area: { ...area, right: 700 } };
    expect(floatSpotOf({ ...wide, anchor: { x: 195, bottom: 620 } })).toEqual({ x: 261, y: area.top });
    expect(floatSpotOf({ ...wide, anchor: { x: 600, bottom: 620 } })).toEqual({ x: 444, y: area.top });
  });

  it("옆에도 자리가 없으면 영역의 맨 위에 둔다", () => {
    expect(floatSpotOf({ ...base, hudTop: 130, anchor: { x: 195, bottom: 620 } })).toEqual({ x: 150, y: area.top });
  });
});

describe("pinFloat", () => {
  const pin = pinFloat(undefined, 150, 324);

  it("몸짓으로 조금 흔들리는 동안에는 띄운 자리에 그대로 둔다", () => {
    expect(pinFloat(pin, 158, 332)).toEqual(pin);
  });

  it("캐릭터가 멀리 가면 따라가서 멈춘다", () => {
    let now = pin;
    for (let i = 0; i < 40; i++) now = pinFloat(now, 150, 414);
    expect(now.isMoving).toBe(false);
    expect(now.bottom).toBeCloseTo(414, -0.3);
  });

  it("줄이 늘어 넓어진 글자가 말풍선을 덮으면 조금 벌어졌어도 바로 비킨다", () => {
    const bubble = { left: 362, right: 450, top: 39, bottom: 110 };
    const beside = pinFloat(undefined, 490, 60);
    expect(pinFloat(beside, 498, 60, { width: 60, height: 24 }, bubble)).toEqual(beside);
    expect(pinFloat(beside, 498, 60, { width: 90, height: 48 }, bubble)).toEqual({ x: 498, bottom: 60, isMoving: false });
  });
});
