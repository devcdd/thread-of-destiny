import { HOME_LABELS, HOME_SLOTS, type THomeSlot } from "./home";
import { BOTTOM_LABELS, FRONT_LABELS, HAT_LABELS, HELD_LABELS, TOP_LABELS } from "./options";
import type { ICharacterSpec } from "./parts.js";

/** 상점 칸. 상품 id는 "칸:파츠"(예: top:hoodie, wall:pink)이고 서버 server/wardrobe.go와 같다. 방 칸은 home.ts의 THomeSlot이다 */
export type TSlot = "hat" | "top" | "bottom" | "held" | THomeSlot;

export const isHomeSlot = (slot: TSlot): slot is THomeSlot => (HOME_SLOTS as TSlot[]).includes(slot);

/** 상점과 꾸미기 화면의 분류. 벽지 분류는 벽지 색과 무늬를 같이 보여 준다 */
export const WEAR_TABS: { label: string; slots: TSlot[] }[] = [
  { label: "모자", slots: ["hat"] },
  { label: "상의", slots: ["top"] },
  { label: "하의", slots: ["bottom"] },
  { label: "소품", slots: ["held"] },
];

export const HOME_TABS: { label: string; slots: TSlot[] }[] = [
  { label: "벽지", slots: ["wall", "pattern"] },
  { label: "바닥", slots: ["floor"] },
  { label: "커튼", slots: ["curtain"] },
  { label: "가구", slots: ["home"] },
];

const LABELS: Record<TSlot, Record<string, string>> = {
  hat: HAT_LABELS,
  top: TOP_LABELS,
  bottom: BOTTOM_LABELS,
  held: { ...HELD_LABELS, ...FRONT_LABELS },
  ...HOME_LABELS,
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

/** spec에 옷 하나를 입힌다. 원래 입던 옷의 색은 그대로 쓴다. 방 상품은 캐릭터와 상관없어서 그대로 돌려준다 */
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
