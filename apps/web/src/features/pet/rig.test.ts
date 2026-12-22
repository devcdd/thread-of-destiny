import { describe, expect, it } from "vitest";
import { figureOf, toRest, toStage, type IPlace } from "./rig";
import * as parts from "./parts.js";
import type { ICharacterSpec } from "./parts.js";

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], back: ["long", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };

describe("rig", () => {
  it("화면 좌표를 그림판 좌표로 되돌린다", () => {
    const place: IPlace = { anchorX: 100, anchorY: 211, x: 180, y: 290, angle: 0.7, scale: 0.83, stretchX: 1.1, stretchY: 0.9 };
    const { x, y } = toStage(place, 62, 88);
    const rest = toRest(place, x, y);
    expect(rest.x).toBeCloseTo(62);
    expect(rest.y).toBeCloseTo(88);
  });

  it("고를 수 있는 머리, 모자, 옷, 소품을 모두 부위 이름이 붙은 선으로 읽는다", () => {
    const specs: ICharacterSpec[] = [
      ...Object.keys(parts.HAIR_FRONT).map(name => ({ ...SPEC, hair: [name, "#3a312b"] as ICharacterSpec["hair"] })),
      ...Object.keys(parts.HAIR_BACK).map(name => ({ ...SPEC, back: [name, "#3a312b"] as ICharacterSpec["back"] })),
      ...Object.keys(parts.HAT).map(name => ({ ...SPEC, hat: [name, "#f6cf5f"] as ICharacterSpec["hat"] })),
      ...Object.keys(parts.TOP).map(name => ({ ...SPEC, top: [name, "#a9c8ef", "#ffffff"] as ICharacterSpec["top"] })),
      ...Object.keys(parts.BOTTOM).map(name => ({ ...SPEC, bottom: [name, "#5b6b8c"] as ICharacterSpec["bottom"] })),
      ...Object.keys(parts.HELD).map(name => ({ ...SPEC, left: [name, "#e8695a"] as ICharacterSpec["left"], right: [name, "#e8695a"] as ICharacterSpec["right"] })),
    ];
    for (const spec of specs) {
      const { groups } = figureOf(spec);
      expect(groups.filter(group => !group.part), JSON.stringify(spec)).toEqual([]);
      for (const part of ["head", "torso", "arm-l", "arm-r", "leg-l", "leg-r", "eye", "mouth"]) expect(groups.map(group => group.part), JSON.stringify(spec)).toContain(part);
      expect(groups.flatMap(group => group.inks).every(ink => ink.points.every(Number.isFinite))).toBe(true);
    }
  });

  it("뒷머리가 없으면 목덜미가 보이는 앞머리만 뒷머리를 그리고, 뒷머리를 고르면 그것만 그린다", () => {
    const backOf = (hair: string, back?: string) =>
      figureOf({ ...SPEC, hair: [hair, "#3a312b"], back: back ? [back, "#3a312b"] : undefined }).hairBack.map(ink => ink.points.join());
    for (const name of ["wolf", "mullet", "leaf", "longhair"]) {
      expect(backOf(name), name).toHaveLength(1);
      expect(backOf(name, "bob"), name).toEqual(backOf("bowl", "bob"));
    }
    expect(backOf("bowl")).toEqual([]);
  });

  it("덮는 모자를 쓰면 머릿결과 묶은 머리가 모자 밖으로 나오지 않는다", () => {
    for (const hat of parts.COVERING_HATS) {
      for (const back of Object.keys(parts.HAIR_BACK)) {
        const { groups } = figureOf({ ...SPEC, back: [back, "#3a312b"], hat: [hat, "#f6cf5f"] });
        expect(groups.map(group => group.part)).not.toContain("hair-line");
      }
      expect(figureOf({ ...SPEC, back: ["buns", "#3a312b"], hat: [hat, "#f6cf5f"] }).hairBack).toEqual([]);
    }
  });

  it("같은 차림은 다시 읽지 않는다", () => {
    expect(figureOf({ ...SPEC })).toBe(figureOf({ ...SPEC }));
  });

  it("반바지와 맨다리만 앉을 때 정강이가 드러난다", () => {
    expect(figureOf(SPEC).coversShins).toBe(true);
    expect(figureOf({ ...SPEC, bottom: ["shorts", "#f7b2c4"] })).toMatchObject({ coversShins: false, isSkirt: false });
    expect(figureOf({ ...SPEC, bottom: ["skirt", "#f7b2c4"] })).toMatchObject({ coversShins: true, isSkirt: true });
    expect(figureOf({ ...SPEC, top: ["trench", "#e0c9a6"], bottom: ["none"] })).toMatchObject({ coversShins: true, isSkirt: true });
  });
});
