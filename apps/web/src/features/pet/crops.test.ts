import { describe, expect, it } from "vitest";
import { BUST_VIEW, COLLAPSED_VIEW, spotCrop, type TSpot } from "./crops";
import { boxOf, type IBox } from "./ink";
import { BOTTOM_LABELS, FRONT_LABELS, HAIR_BACK_LABELS, HAIR_FRONT_LABELS, HAT_LABELS, HELD_LABELS } from "./options";
import type { ICharacterSpec } from "./parts.js";
import { figureOf } from "./rig";
import { applyItem } from "./wardrobe";

const GIRL: ICharacterSpec = { hair: ["fringe", "#7a5238"], back: ["bob"], top: ["tee", "#f7b2c4"], bottom: ["skirt", "#7f9ccb"], lashes: true };
const SHOWN = ["hat", "held-l", "held-r", "front", "hair-back", "hair-tie", "hair-front"];

/** 그 부위가 그려진 자리. 베지어의 조절점까지 재서 실제 그림보다 조금 넓다 */
const boxOfPart = (spec: ICharacterSpec, parts: string[]) => boxOf(figureOf(spec, 0).groups.filter(({ part }) => parts.includes(part)).flatMap(({ inks }) => inks));

const expectInside = (box: IBox, view: readonly number[], name: string, slack = 1) => {
  const [left, top, width, height] = view as [number, number, number, number];
  expect(box.left, `${name} 왼쪽`).toBeGreaterThan(left - slack);
  expect(box.top, `${name} 위`).toBeGreaterThan(top - slack);
  expect(box.right, `${name} 오른쪽`).toBeLessThan(left + width + slack);
  expect(box.bottom, `${name} 아래`).toBeLessThan(top + height + slack);
};
const viewOf = (spot: TSpot) => spotCrop(spot).split(" ").map(Number);
const worn = (labels: Record<string, string>) => Object.keys(labels).filter(name => name !== "none");

describe("캐릭터를 자르는 칸", () => {
  it("모자가 제 칸 안에 들어온다", () => {
    // 곰돌이 후드는 어깨까지 내려와서 아래가 잘린다.
    for (const hat of worn(HAT_LABELS)) if (hat !== "bearhood") expectInside(boxOfPart(applyItem(GIRL, `hat:${hat}`), ["hat"]), viewOf("hat"), hat);
  });

  it("뒷머리가 제 칸 안에 들어온다", () => {
    for (const back of worn(HAIR_BACK_LABELS)) expectInside(boxOfPart({ ...GIRL, back: [back, "#e8695a"] }, ["hair-back", "hair-tie"]), viewOf("back"), back);
  });

  it("손에 들거나 안은 것이 제 칸 안에 들어온다", () => {
    for (const held of worn(HELD_LABELS)) expectInside(boxOfPart(applyItem(GIRL, `held:${held}`), ["held-r"]), viewOf("hand"), held);
    for (const held of worn(FRONT_LABELS)) expectInside(boxOfPart(applyItem(GIRL, `held:${held}`), ["front"]), viewOf("front"), held);
  });

  it("앞머리 칸은 솟은 머리카락까지 담는다", () => {
    for (const hair of worn(HAIR_FRONT_LABELS)) expect(boxOfPart({ ...GIRL, back: undefined, hair: [hair, "#7a5238"] }, ["hair-front"]).top, hair).toBeGreaterThan(viewOf("hair")[1]! - 1);
  });

  const check = (spec: ICharacterSpec, name: string) => {
    const { left, top, right } = boxOfPart(spec, SHOWN);
    expectInside({ left, top, right, bottom: 0 }, BUST_VIEW, name);
  };
  it("지도 핀과 위젯의 머리와 어깨 그림에 모자가 위와 옆으로 잘리지 않는다", () => {
    for (const hat of worn(HAT_LABELS)) check(applyItem(GIRL, `hat:${hat}`), hat);
  });

  // 뒷머리는 얹는 모자, 덮는 모자, 후드에 따라서만 달라진다.
  it.each(["ribbon", "cap", "bearhood"])("지도 핀과 위젯의 머리와 어깨 그림에 %s를 쓴 뒷머리가 위와 옆으로 잘리지 않는다", hat => {
    for (const back of worn(HAIR_BACK_LABELS)) check({ ...applyItem(GIRL, `hat:${hat}`), back: [back, "#e8695a"] }, `${hat}, ${back}`);
  });

  it("하의 칸에 신발 바닥까지 들어오고, 엎어진 몸은 통째로 들어온다", () => {
    for (const bottom of worn(BOTTOM_LABELS)) expect(boxOfPart(applyItem(GIRL, `bottom:${bottom}`), ["bottom", "leg-l", "leg-r"]).bottom, bottom).toBeLessThan(viewOf("bottom")[1]! + viewOf("bottom")[3]!);
    expectInside(boxOf(figureOf({ ...GIRL, collapsed: true }, 0).groups.flatMap(({ inks }) => inks)), COLLAPSED_VIEW, "엎어진 몸");
  });
});
