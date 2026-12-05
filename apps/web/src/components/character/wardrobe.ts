import { FURNITURE_LABELS } from "./home";
import { BOTTOM_LABELS, FRONT_LABELS, HAT_LABELS, HELD_LABELS, TOP_LABELS } from "./options";
import type { ICharacterSpec } from "./parts.js";

/** 상점 칸. 옷 id는 "칸:파츠"(예: top:hoodie)이고 서버 server/wardrobe.go와 같다. home은 옷이 아니라 방에 놓는 가구다 */
export type TSlot = "hat" | "top" | "bottom" | "held" | "home";

export const SLOTS: { slot: TSlot; label: string }[] = [
  { slot: "hat", label: "모자" },
  { slot: "top", label: "상의" },
  { slot: "bottom", label: "하의" },
  { slot: "held", label: "소품" },
  { slot: "home", label: "가구" },
];

const LABELS: Record<TSlot, Record<string, string>> = {
  hat: HAT_LABELS,
  top: TOP_LABELS,
  bottom: BOTTOM_LABELS,
  held: { ...HELD_LABELS, ...FRONT_LABELS },
  home: FURNITURE_LABELS,
};

// 처음 사서 입힐 때 쓰는 색. 꾸미기에서 바꿀 수 있다.
const NEW_COLOR = "#e8695a";

export const itemId = (slot: TSlot, part: string) => `${slot}:${part}`;

export const splitItem = (id: string) => {
  const [slot, part = ""] = id.split(":");
  return { slot: slot as TSlot, part };
};

export const itemLabelOf = (id: string) => {
  const { slot, part } = splitItem(id);
  return LABELS[slot]?.[part] ?? part;
};

/** spec에 옷 하나를 입힌다. 원래 입던 옷의 색은 그대로 쓴다. 가구(home)는 캐릭터와 상관없어서 그대로 돌려준다 */
export const applyItem = (spec: ICharacterSpec, id: string): ICharacterSpec => {
  const { slot, part } = splitItem(id);
  switch (slot) {
    case "hat":
      return { ...spec, hat: [part, spec.hat?.[1] ?? NEW_COLOR, spec.hat?.[2]] };
    case "top":
      return { ...spec, top: [part, spec.top[1], spec.top[2] ?? NEW_COLOR] };
    case "bottom":
      return { ...spec, bottom: [part, spec.bottom[1] ?? "#7f9ccb"] };
    case "held": {
      const color = spec.both?.[1] ?? spec.right?.[1] ?? NEW_COLOR;
      return part in FRONT_LABELS
        ? { ...spec, left: undefined, right: undefined, both: [part, color] }
        : { ...spec, left: undefined, right: [part, color], both: undefined };
    }
    default:
      return spec;
  }
};

/** spec이 입은 상점 칸의 옷 id. 서버가 저장할 때 옷장에 있는지 같은 방식으로 본다 */
export const wornItemsOf = (spec: ICharacterSpec) =>
  [
    itemId("hat", spec.hat?.[0] ?? "none"),
    itemId("top", spec.top[0]),
    itemId("bottom", spec.bottom[0]),
    itemId("held", spec.both?.[0] ?? spec.right?.[0] ?? spec.left?.[0] ?? "none"),
  ];
