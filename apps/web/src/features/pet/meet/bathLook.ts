import type { ICharacterSpec } from "@/features/pet/parts.js";

const TOWEL = "#fff7ea";
/** 온천의 수건 걸이에 걸린 두 수건의 색 */
const STRIPES = { female: "#f7a8bf", male: "#8fb4e3" };

/** 물에 들어갈 때의 차림. 여자는 수건을 가슴에 두르고 남자는 윗몸을 벗고 허리에 두른다. 신발과 모자, 손에 든 것은 내려놓고 머리에 접은 수건을 얹는다 */
export const bathLookOf = (spec: ICharacterSpec, isFemale: boolean): ICharacterSpec => {
  const stripe = STRIPES[isFemale ? "female" : "male"];
  return {
    ...spec,
    top: isFemale ? ["towelwrap", TOWEL, stripe] : ["bare"],
    bottom: isFemale ? ["none"] : ["towel", TOWEL, stripe],
    hat: ["towel", TOWEL, stripe],
    shoes: undefined,
    barefoot: true,
    left: undefined,
    right: undefined,
    both: undefined,
  };
};
