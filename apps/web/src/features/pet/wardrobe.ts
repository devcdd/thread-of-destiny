import { FURNITURE_TAB_ZONES, FURNITURE_ZONES, HOME_LABELS, HOME_SLOTS, OBJET_TAB_ZONES, type TFurnitureZone, type THomeSlot } from "./home";
import {
  BOTTOM_LABELS,
  CLOTH_COLOR_HEX,
  CLOTH_COLOR_LABELS,
  FRONT_LABELS,
  GLASSES_LABELS,
  HAIR_COLOR_HEX,
  HAIR_COLOR_LABELS,
  HAT_LABELS,
  HELD_LABELS,
  TOP_LABELS,
  TOPS_WITHOUT_ACCENT,
  TOPS_WITHOUT_BOTTOM,
} from "./options";
import type { ICharacterSpec } from "./parts.js";

/** 색 칸. 상품 id는 "칸:색 이름"(예: shoes:red)이고, 칸마다 기본색 하나만 처음부터 쓸 수 있다. 나머지는 외형에서 연다 */
export type TColorSlot = "haircolor" | "hatcolor" | "glassescolor" | "topcolor" | "accent" | "bottomcolor" | "shoes";

/** 상점 칸. 상품 id는 "칸:파츠"(예: top:hoodie, wall:pink)이고 서버 server/internal/pet/wardrobe.go와 같다. 방 칸은 home.ts의 THomeSlot이다 */
export type TSlot = "hat" | "glasses" | "top" | "bottom" | "held" | TColorSlot | THomeSlot;

const COLOR_SLOTS: TColorSlot[] = ["haircolor", "hatcolor", "glassescolor", "topcolor", "accent", "bottomcolor", "shoes"];
const COLOR_SLOT_LABELS: Record<TColorSlot, string> = {
  haircolor: "머리",
  hatcolor: "모자",
  glassescolor: "안경",
  topcolor: "상의",
  accent: "포인트",
  bottomcolor: "하의",
  shoes: "신발",
};
// 한 번 연 색을 쓸 수 있는 곳
const COLOR_SCOPES: Record<TColorSlot, string> = {
  haircolor: "모든 머리 모양에",
  hatcolor: "모든 모자에",
  glassescolor: "모든 안경에",
  topcolor: "모든 상의에",
  accent: "모든 상의의 포인트에",
  bottomcolor: "모든 하의에",
  shoes: "신발에 계속",
};
const paletteOf = (slot: TColorSlot) => (slot === "haircolor" ? HAIR_COLOR_HEX : CLOTH_COLOR_HEX);

/** 색 칸과 색 값으로 색 상품 id를 만든다. 팔레트에 없는 색은 살 수 없는 id가 된다 */
export const colorItemId = (slot: TColorSlot, hex: string) => {
  const palette = paletteOf(slot);
  const name = Object.keys(palette).find(key => palette[key]!.toLowerCase() === hex.toLowerCase());
  return itemId(slot, name ?? hex);
};

/** 색 상품의 색 값과, 열면 어디에 쓸 수 있는지 */
export const colorInfoOf = (id: string) => {
  const { slot, part } = splitItem(id);
  return { hex: paletteOf(slot as TColorSlot)[part], scope: COLOR_SCOPES[slot as TColorSlot] };
};

export const isHomeSlot = (slot: TSlot): slot is THomeSlot => (HOME_SLOTS as TSlot[]).includes(slot);

export interface IShopTab {
  label: string;
  slots: TSlot[];
  /** 있으면 그 자리에 놓는 가구만 자리별로 묶어 보여 준다 */
  zones?: TFurnitureZone[];
}

/** 상점과 꾸미기 화면의 분류. 벽지 분류는 벽지 색과 무늬를 같이 보여 준다 */
export const WEAR_TABS: IShopTab[] = [
  { label: "모자", slots: ["hat"] },
  { label: "안경", slots: ["glasses"] },
  { label: "상의", slots: ["top"] },
  { label: "하의", slots: ["bottom"] },
  { label: "소품", slots: ["held"] },
];

export const HOME_TABS: IShopTab[] = [
  { label: "벽지", slots: ["wall", "pattern"] },
  { label: "바닥", slots: ["floor"] },
  { label: "커튼", slots: ["curtain"] },
  { label: "가구", slots: ["home"], zones: FURNITURE_TAB_ZONES },
  { label: "오브제", slots: ["home"], zones: OBJET_TAB_ZONES },
];

const LABELS: Record<TSlot, Record<string, string>> = {
  hat: HAT_LABELS,
  glasses: GLASSES_LABELS,
  top: TOP_LABELS,
  bottom: BOTTOM_LABELS,
  held: { ...HELD_LABELS, ...FRONT_LABELS },
  ...(Object.fromEntries(
    COLOR_SLOTS.map(slot => [
      slot,
      Object.fromEntries(
        Object.entries(slot === "haircolor" ? HAIR_COLOR_LABELS : CLOTH_COLOR_LABELS).map(([name, label]) => [name, `${COLOR_SLOT_LABELS[slot]} ${label}`]),
      ),
    ]),
  ) as Record<TColorSlot, Record<string, string>>),
  ...HOME_LABELS,
};

// 처음 사서 입힐 때 쓰는 색. 꾸미기에서 바꿀 수 있다.
const NEW_COLOR = "#e8695a";
/** 안경을 처음 쓸 때의 색. 안경 색 칸에서 처음부터 쓸 수 있는 색이다 */
export const NEW_GLASSES_COLOR = CLOTH_COLOR_HEX.black!;

export const itemId = (slot: TSlot, part: string) => `${slot}:${part}`;

export const splitItem = (id: string) => {
  const [slot, part = ""] = id.split(":");
  return { slot: slot as TSlot, part };
};

export const itemLabelOf = (id: string) => {
  const { slot, part } = splitItem(id);
  return LABELS[slot]?.[part] ?? part;
};

/** tabs 가운데 상품이 들어 있는 분류의 이름 */
export const tabLabelOf = (id: string, tabs: IShopTab[]) => {
  const { slot, part } = splitItem(id);
  return tabs.find(({ slots, zones }) => slots.includes(slot) && (!zones || zones.includes(FURNITURE_ZONES[part]!)))?.label;
};

/** spec에 옷 하나를 입힌다. 원래 입던 옷의 색은 그대로 쓴다. 방 상품은 캐릭터와 상관없어서 그대로 돌려준다 */
export const applyItem = (spec: ICharacterSpec, id: string): ICharacterSpec => {
  const { slot, part } = splitItem(id);
  switch (slot) {
    case "hat":
      return { ...spec, hat: [part, spec.hat?.[1] ?? NEW_COLOR, spec.hat?.[2]] };
    case "glasses":
      return { ...spec, glasses: [part, spec.glasses?.[1] ?? NEW_GLASSES_COLOR] };
    case "top":
      return { ...spec, top: [part, spec.top[1], spec.top[2] ?? NEW_COLOR] };
    // 서버는 벗긴 하의에 남은 색을 쓰는 색으로 치지 않는다. 안 산 색이 남아 있으면 다시 입힐 때 막히니 기본색으로 입힌다.
    case "bottom":
      return { ...spec, bottom: [part, (spec.bottom[0] !== "none" && spec.bottom[1]) || CLOTH_COLOR_HEX.blue!] };
    case "haircolor":
      return { ...spec, hair: [spec.hair[0], HAIR_COLOR_HEX[part] ?? spec.hair[1]] };
    case "hatcolor":
      return spec.hat ? { ...spec, hat: [spec.hat[0], CLOTH_COLOR_HEX[part] ?? spec.hat[1], spec.hat[2]] } : spec;
    case "glassescolor":
      return spec.glasses ? { ...spec, glasses: [spec.glasses[0], CLOTH_COLOR_HEX[part] ?? spec.glasses[1]] } : spec;
    case "topcolor":
      return { ...spec, top: [spec.top[0], CLOTH_COLOR_HEX[part] ?? spec.top[1], spec.top[2]] };
    case "accent":
      return { ...spec, top: [spec.top[0], spec.top[1], CLOTH_COLOR_HEX[part] ?? spec.top[2]] };
    case "bottomcolor":
      return { ...spec, bottom: [spec.bottom[0], CLOTH_COLOR_HEX[part] ?? spec.bottom[1]] };
    case "shoes":
      return { ...spec, shoes: CLOTH_COLOR_HEX[part] ?? spec.shoes };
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

/** 상품 그림에 쓸 모습. 원피스와 우비는 하의를 덮어서, 하의는 반팔 티 차림에 입혀 보여 준다 */
export const thumbLookOf = (spec: ICharacterSpec, id: string) =>
  applyItem(splitItem(id).slot === "bottom" && TOPS_WITHOUT_BOTTOM.has(spec.top[0]) ? { ...spec, top: ["tee", spec.top[1]] } : spec, id);

/** spec이 입은 상점 칸의 옷 id. 서버가 저장할 때 옷장에 있는지 같은 방식으로 본다 */
export const wornItemsOf = (spec: ICharacterSpec) =>
  [
    itemId("hat", spec.hat?.[0] ?? "none"),
    itemId("glasses", spec.glasses?.[0] ?? "none"),
    itemId("top", spec.top[0]),
    itemId("bottom", spec.bottom[0]),
    itemId("held", spec.both?.[0] ?? spec.right?.[0] ?? spec.left?.[0] ?? "none"),
  ];

/** spec이 쓰는 머리, 모자, 안경, 옷 색의 색 상품 id. 서버 wornColorsOf와 같고, 신발 색이 없으면 흰색으로 본다 */
export const wornColorsOf = (spec: ICharacterSpec) => [
  ...(spec.hair[1] ? [colorItemId("haircolor", spec.hair[1])] : []),
  ...(spec.hat && spec.hat[0] !== "none" && spec.hat[1] ? [colorItemId("hatcolor", spec.hat[1])] : []),
  ...(spec.glasses && spec.glasses[0] !== "none" && spec.glasses[1] ? [colorItemId("glassescolor", spec.glasses[1])] : []),
  ...(spec.top[1] ? [colorItemId("topcolor", spec.top[1])] : []),
  ...(spec.top[2] ? [colorItemId("accent", spec.top[2])] : []),
  ...(spec.bottom[0] !== "none" && spec.bottom[1] ? [colorItemId("bottomcolor", spec.bottom[1])] : []),
  colorItemId("shoes", spec.shoes ?? "#ffffff"),
];

// 빈 칸을 지운 값과 빠진 값, 배열 끝에 남은 빈 색은 그림이 같아서 같은 것으로 본다.
const comparableOf = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    const items = value.map(comparableOf);
    while (items.length > 0 && items.at(-1) == null) items.pop();
    return items;
  }
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined && v !== null && v !== false)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k, comparableOf(v)]),
  );
};

// 빠진 값은 parts.js가 그리는 기본값으로 채우고, 그림에 안 나오는 색은 뺀다.
const drawnOf = (spec: ICharacterSpec) => ({
  ...spec,
  eyes: spec.eyes ?? "dot",
  mouth: spec.mouth ?? "smile",
  shoes: spec.shoes ?? "#ffffff",
  top: TOPS_WITHOUT_ACCENT.has(spec.top[0]) ? spec.top.slice(0, 2) : spec.top,
  bottom: spec.bottom[0] === "none" ? ["none"] : spec.bottom,
});

/** 두 모습이 화면에서 같은지. 외형에서 고친 것이 저장한 것과 다른지 볼 때 쓴다 */
export const isSameLook = (a: ICharacterSpec, b: ICharacterSpec) => JSON.stringify(comparableOf(drawnOf(a))) === JSON.stringify(comparableOf(drawnOf(b)));
