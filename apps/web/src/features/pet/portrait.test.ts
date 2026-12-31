import { describe, expect, it } from "vitest";
import { createPartsOf } from "./gpu/figureParts";
import type { ICharacterSpec } from "./parts.js";
import { restPartsOf } from "./portrait";
import { figureOf } from "./rig";

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], back: ["pony", "#e8695a"], top: ["raincoat", "#ffffff"], bottom: ["none"] };
const partsOf = (spec: ICharacterSpec) => createPartsOf(1)(figureOf(spec, 0), spec);
const namesOf = (spec: ICharacterSpec, isShut = false) => restPartsOf(partsOf(spec), isShut).map(({ part }) => part);

describe("portrait", () => {
  it("쉬는 자세의 그림에 높이 든 팔 조각을 겹쳐 그리지 않는다", () => {
    expect(partsOf(SPEC).filter(({ part }) => part.startsWith("lift"))).toHaveLength(2);
    const names = namesOf(SPEC);
    expect(names.filter(part => part.startsWith("lift"))).toEqual([]);
    expect(names).toEqual(expect.arrayContaining(["arm-l", "arm-r"]));
  });

  it("눈을 감은 그림은 눈동자 자리에만 감은 눈 선을 넣는다", () => {
    expect(namesOf(SPEC)).not.toContain("lids");
    const shut = namesOf(SPEC, true);
    expect(shut.filter(part => part === "lids")).toHaveLength(1);
    expect(shut).not.toContain("eye");
    expect(shut.indexOf("lids")).toBe(namesOf(SPEC).indexOf("eye"));
  });
});
