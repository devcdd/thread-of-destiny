import { josa } from "@/shared/lib/josa";
import { bottomSpotOf, spotCrop, type TSpot } from "./crops";
import {
  BOTTOM_LABELS,
  BOTTOMS_WITHOUT_COLOR,
  CLOTH_COLOR_HEX,
  CLOTH_COLOR_LABELS,
  EYES_LABELS,
  FRONT_LABELS,
  GLASSES_LABELS,
  HAIR_BACK_LABELS,
  HAIR_COLOR_HEX,
  HAIR_COLOR_LABELS,
  HAIR_FRONT_LABELS,
  HAIR_FRONT_LABELS_MALE,
  HAT_LABELS,
  HATS_WITHOUT_COLOR,
  HELD_LABELS,
  HELD_WITH_COLOR,
  MOUTH_LABELS,
  TOP_LABELS,
  TOPS_COVERING_HAIR,
  TOPS_WITHOUT_ACCENT,
  TOPS_WITHOUT_BOTTOM,
} from "./options";
import { COVERING_HATS, type ICharacterSpec } from "./parts.js";
import { applyItem, itemId, splitItem, wornColorsOf, wornItemsOf, type TColorSlot, type TSlot } from "./wardrobe";

/** 외형 고르개의 분류 */
export type TLookTab = "머리" | "얼굴" | "모자" | "안경" | "상의" | "하의" | "신발" | "소품";

/** 한 분류 안의 칸 묶음. 머리는 앞머리와 뒷머리처럼 둘이다 */
export interface ILookGroup {
  label: string;
  /** 고를 것과 보이는 이름. none이 있으면 고른 칸을 다시 눌러 벗을 수 있다 */
  items: Record<string, string>;
  value: string;
  /** 상점 칸. 갖고 있지 않은 것은 상점에서만 보여 준다. 없으면 모두 처음부터 고를 수 있다 */
  slot?: TSlot;
  /** 있으면 칸마다 이 색을 고른다. 잠긴 색도 보여 주고, 입혀 본 뒤 저장할 때 실타래로 연다 */
  color?: ILookColor;
  wear: (name: string) => ICharacterSpec;
  /** 칸에 그릴 모습. 그 칸에서 고르는 것을 가리는 옷과 소품은 뺀다 */
  previewOf: (name: string) => ICharacterSpec;
  /** 칸에서 보여 줄 부분(SVG viewBox) */
  cropOf: (name: string) => string;
}

/** 고른 것에 칠하는 색 하나. 상의는 옷 색과 포인트 색 둘이다 */
export interface ILookColor {
  label: string;
  /** 색 칸. 없으면 모든 색을 그냥 고를 수 있다 */
  slot?: TColorSlot;
  /** 색 이름마다 색 값 */
  hexes: Record<string, string>;
  /** 색 이름마다 읽어 줄 이름 */
  names: Record<string, string>;
  /** 지금 칠한 색 값 */
  value?: string | null;
  wear: (name: string) => ICharacterSpec;
}

export interface ILookView {
  /** 지금 고른 것의 이름 */
  name: string;
  groups: ILookGroup[];
  colors: ILookColor[];
  /** 있으면 지금은 고를 수 없는 까닭이고 groups와 colors가 비어 있다 */
  blocked?: string;
}

/** 칸을 눌렀을 때의 모습. 고른 칸을 다시 누르면 벗는다. 없음이 없는 묶음은 벗을 수 없어서 그대로 둔다 */
export const pressTile = (group: ILookGroup, name: string) => group.wear(name === group.value && "none" in group.items ? "none" : name);

/** 벗기 전에 입던 것. 다시 입힐 때 고른 색이 기본색으로 돌아가지 않게 따로 기억한다 */
export type TLastWorn = Partial<Pick<ICharacterSpec, "hat" | "glasses" | "bottom" | "right" | "both">>;

/** spec에서 벗겨질지도 모르는 것을 last에 겹쳐 적는다. 이미 벗은 칸은 전에 적어 둔 것을 남긴다 */
export const rememberWorn = (last: TLastWorn, spec: ICharacterSpec): TLastWorn => {
  const { right, both } = spec.right || spec.both ? spec : last;
  return { hat: spec.hat ?? last.hat, glasses: spec.glasses ?? last.glasses, bottom: spec.bottom[0] === "none" ? last.bottom : spec.bottom, right, both };
};

const EMPTY_HANDS: Partial<ICharacterSpec> = { left: undefined, right: undefined, both: undefined };
const TIE_COLOR = CLOTH_COLOR_HEX.red!;
const HELD_ITEMS: Record<string, string> = { none: "없음", ...HELD_LABELS, ...FRONT_LABELS };

const hexNameOf = (hexes: Record<string, string>, hex: string) => Object.keys(hexes).find(name => hexes[name]!.toLowerCase() === hex.toLowerCase()) ?? "";

const groupOf = (
  group: Pick<ILookGroup, "label" | "items" | "value" | "slot" | "color" | "wear"> & { crop: TSpot | ((name: string) => TSpot); hides?: Partial<ICharacterSpec> },
): ILookGroup => {
  const { crop, hides, ...rest } = group;
  return { ...rest, previewOf: name => ({ ...group.wear(name), ...EMPTY_HANDS, ...hides }), cropOf: name => spotCrop(typeof crop === "string" ? crop : crop(name)) };
};

const clothColor = (spec: ICharacterSpec, slot: TColorSlot, label: string, value: string | null | undefined): ILookColor => ({
  label,
  slot,
  hexes: CLOTH_COLOR_HEX,
  names: CLOTH_COLOR_LABELS,
  value,
  wear: name => applyItem(spec, itemId(slot, name)),
});

const hoodless = ({ top }: ICharacterSpec): ICharacterSpec["top"] => (TOPS_COVERING_HAIR.has(top[0]) ? ["long", top[1], top[2]] : top);

const isHairHat = (hat: ICharacterSpec["hat"]) => !!hat && (COVERING_HATS.has(hat[0]) || hat[0] === "beret" || hat[0] === "bearhood");

/** 모자나 모자 달린 옷이 머리를 덮어서, 머리를 바꿔도 미리 보기에서 잘 보이지 않는지 */
export const hidesHair = (spec: ICharacterSpec) => isHairHat(spec.hat) || TOPS_COVERING_HAIR.has(spec.top[0]);

/** 머리를 덮는 것만 뺀 모습. 리본이나 머리띠는 머리와 같이 보게 남긴다 */
export const withHairShown = (spec: ICharacterSpec): ICharacterSpec => ({ ...spec, hat: isHairHat(spec.hat) ? undefined : spec.hat, top: hoodless(spec) });

/** 분류 하나에서 보여 줄 이름, 색, 칸. hasBackHair가 false면 뒷머리를 뺀다. 남자 캐릭터는 뒷머리가 없다 */
export const lookViewOf = (tab: TLookTab, spec: ICharacterSpec, { hasBackHair, last = {} }: { hasBackHair: boolean; last?: TLastWorn }): ILookView => {
  switch (tab) {
    case "머리": {
      const fronts = hasBackHair ? HAIR_FRONT_LABELS : HAIR_FRONT_LABELS_MALE;
      const back = (hasBackHair && spec.back?.[0]) || "none";
      const hides: Partial<ICharacterSpec> = { hat: undefined, top: hoodless(spec) };
      return {
        name: [fronts[spec.hair[0]], back !== "none" && HAIR_BACK_LABELS[back]].filter(Boolean).join(", "),
        colors: [
          {
            label: "머리 색",
            slot: "haircolor",
            hexes: HAIR_COLOR_HEX,
            names: HAIR_COLOR_LABELS,
            value: spec.hair[1],
            wear: name => applyItem(spec, itemId("haircolor", name)),
          },
        ],
        groups: [
          groupOf({ label: "앞머리", items: fronts, value: spec.hair[0], wear: name => ({ ...spec, hair: [name, spec.hair[1]] }), crop: "hair", hides }),
          ...(hasBackHair
            ? [
                groupOf({
                  label: "뒷머리",
                  items: HAIR_BACK_LABELS,
                  value: back,
                  wear: name => ({ ...spec, back: name === "none" ? undefined : [name, spec.back?.[1] ?? TIE_COLOR] }),
                  crop: "back",
                  hides,
                }),
              ]
            : []),
        ],
      };
    }
    case "얼굴": {
      const eyes = spec.eyes ?? "dot";
      const mouth = spec.mouth ?? "smile";
      const hides = { glasses: undefined };
      return {
        name: [EYES_LABELS[eyes], MOUTH_LABELS[mouth]].filter(Boolean).join(", "),
        colors: [],
        groups: [
          groupOf({ label: "눈", items: EYES_LABELS, value: eyes, wear: name => ({ ...spec, eyes: name }), crop: "eyes", hides }),
          groupOf({ label: "입", items: MOUTH_LABELS, value: mouth, wear: name => ({ ...spec, mouth: name }), crop: "mouth", hides }),
        ],
      };
    }
    case "모자": {
      const hat = spec.hat?.[0] ?? "none";
      return {
        name: hat === "none" ? "모자 없음" : (HAT_LABELS[hat] ?? ""),
        colors: hat === "none" || HATS_WITHOUT_COLOR.has(hat) ? [] : [clothColor(spec, "hatcolor", "모자 색", spec.hat?.[1])],
        groups: [
          groupOf({
            label: "모자",
            items: HAT_LABELS,
            value: hat,
            slot: "hat",
            wear: name => (name === "none" ? { ...spec, hat: undefined } : applyItem({ ...spec, hat: spec.hat ?? last.hat }, itemId("hat", name))),
            crop: "hat",
          }),
        ],
      };
    }
    case "안경": {
      const glasses = spec.glasses?.[0] ?? "none";
      return {
        name: glasses === "none" ? "안경 없음" : (GLASSES_LABELS[glasses] ?? ""),
        colors: glasses === "none" ? [] : [clothColor(spec, "glassescolor", "안경 색", spec.glasses?.[1])],
        groups: [
          groupOf({
            label: "안경",
            items: GLASSES_LABELS,
            value: glasses,
            slot: "glasses",
            wear: name => (name === "none" ? { ...spec, glasses: undefined } : applyItem({ ...spec, glasses: spec.glasses ?? last.glasses }, itemId("glasses", name))),
            crop: "glasses",
          }),
        ],
      };
    }
    case "상의": {
      const [top, color, accent] = spec.top;
      return {
        name: TOP_LABELS[top] ?? "",
        colors: [clothColor(spec, "topcolor", "옷 색", color), ...(TOPS_WITHOUT_ACCENT.has(top) ? [] : [clothColor(spec, "accent", "포인트 색", accent)])],
        groups: [groupOf({ label: "상의", items: TOP_LABELS, value: top, slot: "top", wear: name => applyItem(spec, itemId("top", name)), crop: "top" })],
      };
    }
    case "하의": {
      const top = TOP_LABELS[spec.top[0]] ?? "";
      if (TOPS_WITHOUT_BOTTOM.has(spec.top[0]))
        return { name: `${top} 차림`, colors: [], groups: [], blocked: `${josa(top, "이", "가")} 하의를 덮고 있어요. 상의를 바꾸면 하의를 고를 수 있어요` };
      const [bottom, color] = spec.bottom;
      return {
        name: bottom === "none" ? "하의 없음" : (BOTTOM_LABELS[bottom] ?? ""),
        colors: bottom === "none" || BOTTOMS_WITHOUT_COLOR.has(bottom) ? [] : [clothColor(spec, "bottomcolor", "하의 색", color)],
        groups: [groupOf({ label: "하의", items: BOTTOM_LABELS, value: bottom, slot: "bottom", wear: name => applyItem({ ...spec, bottom: bottom === "none" ? (last.bottom ?? spec.bottom) : spec.bottom }, itemId("bottom", name)), crop: bottomSpotOf })],
      };
    }
    // 신발은 모양이 하나라 색을 칸으로 고른다. 그래서 색 견본을 따로 두지 않는다.
    case "신발": {
      const color = clothColor(spec, "shoes", "신발 색", spec.shoes ?? "#ffffff");
      const value = hexNameOf(color.hexes, color.value ?? "");
      return {
        name: `${color.names[value] ?? "다른 색"} 신발`,
        colors: [],
        groups: [groupOf({ label: color.label, items: color.names, value, color, wear: color.wear, crop: "shoes" })],
      };
    }
    case "소품": {
      const part = spec.both ?? spec.right;
      const held = part?.[0] ?? "none";
      const holding = part ? spec : { ...spec, right: last.right, both: last.both };
      return {
        name: held === "none" ? "소품 없음" : (HELD_ITEMS[held] ?? ""),
        colors: HELD_WITH_COLOR.has(held)
          ? [
              {
                label: "소품 색",
                hexes: CLOTH_COLOR_HEX,
                names: CLOTH_COLOR_LABELS,
                value: part?.[1],
                wear: name => ({ ...spec, [spec.both ? "both" : "right"]: [held, CLOTH_COLOR_HEX[name]] }),
              },
            ]
          : [],
        groups: [
          {
            label: "소품",
            items: HELD_ITEMS,
            value: held,
            slot: "held",
            wear: name => (name === "none" ? { ...spec, ...EMPTY_HANDS } : applyItem(holding, itemId("held", name))),
            previewOf: name => (name === "none" ? { ...spec, ...EMPTY_HANDS } : applyItem(holding, itemId("held", name))),
            cropOf: name => spotCrop(name in FRONT_LABELS ? "front" : "hand"),
          },
        ],
      };
    }
  }
};

const LOOK_TABS: TLookTab[] = ["머리", "얼굴", "모자", "안경", "상의", "하의", "신발", "소품"];

/** 입혀 보기만 하고 아직 사지 않은 옷의 상품 id. 원피스에 덮인 하의는 보이지 않아서 뺀다 */
export const triedClothesOf = (spec: ICharacterSpec, canWear: (id: string) => boolean) =>
  wornItemsOf(spec).filter(id => !canWear(id) && !(splitItem(id).slot === "bottom" && TOPS_WITHOUT_BOTTOM.has(spec.top[0])));

/** 입혀 보기만 하고 아직 열지 않은 색의 상품 id. 포인트가 없는 상의나 원피스에 덮인 하의처럼 보이지 않는 색은 뺀다 */
export const triedColorsOf = (spec: ICharacterSpec, canWear: (id: string) => boolean) => {
  const locked = wornColorsOf(spec).filter(id => !canWear(id));
  if (locked.length === 0) return locked;
  const shown = LOOK_TABS.flatMap(tab => {
    const { colors, groups } = lookViewOf(tab, spec, { hasBackHair: true });
    return [...colors, ...groups.flatMap(group => group.color ?? [])].map(color => color.slot);
  });
  return locked.filter(id => shown.includes(splitItem(id).slot as TColorSlot));
};

/** 저장할 모습. 보이지 않는 곳에 남은 안 산 하의와 잠긴 색은 쓸 수 있는 것으로 돌려서, 보이지 않는 것까지 사지 않고 저장한다 */
export const savableLookOf = (draft: ICharacterSpec, saved: ICharacterSpec, canWear: (id: string) => boolean) => {
  const isBottomHidden = TOPS_WITHOUT_BOTTOM.has(draft.top[0]) && !canWear(itemId("bottom", draft.bottom[0]));
  const spec = isBottomHidden ? { ...draft, bottom: saved.bottom } : draft;
  const tried = triedColorsOf(spec, canWear);
  return wornColorsOf(spec)
    .filter(id => !canWear(id) && !tried.includes(id))
    .reduce((look, id) => {
      const { slot } = splitItem(id);
      const usable = [...wornColorsOf(saved), ...Object.keys(CLOTH_COLOR_HEX).map(name => itemId(slot, name))].find(other => splitItem(other).slot === slot && canWear(other));
      return usable ? applyItem(look, usable) : look;
    }, spec);
};
