import type { ICharacterSpec } from "@/features/pet/parts.js";

const TOWEL = "#fff7ea";
/** 온천의 수건 걸이에 걸린 두 수건의 색 */
const STRIPES = { female: "#f7a8bf", male: "#8fb4e3" };

/** 어깨 아래로 내려와 물에 닿는 뒷머리 */
const LONG_BACKS = new Set(["lob", "hush", "long", "layered", "wavy", "glam", "halfup", "twintail", "pony", "lowpony", "braids"]);

/** 물에 들어갈 때의 차림. 여자는 수건을 가슴에 두르고 남자는 윗몸을 벗고 골반에 두른다. 신발과 모자, 손에 든 것은 내려놓고 머리에 접은 수건을 얹는다. 긴 뒷머리는 물에 닿지 않게 낮게 올려 묶는다 */
export const bathLookOf = (spec: ICharacterSpec, isFemale: boolean): ICharacterSpec => {
  const stripe = STRIPES[isFemale ? "female" : "male"];
  return {
    ...spec,
    top: isFemale ? ["towelwrap", TOWEL, stripe] : ["bare"],
    bottom: isFemale ? ["none"] : ["towel", TOWEL, stripe],
    hat: ["towel", TOWEL, stripe],
    back: spec.back && LONG_BACKS.has(spec.back[0]) ? ["lowbun", spec.back[1]] : spec.back,
    shoes: undefined,
    barefoot: true,
    left: undefined,
    right: undefined,
    both: undefined,
  };
};
