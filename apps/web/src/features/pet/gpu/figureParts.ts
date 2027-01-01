import type { IInk } from "@/features/pet/ink";
import type { IFigure } from "@/features/pet/rig";
import { bakeFlat, type ISheet } from "./bake";

/** 캐릭터를 부위로 나눠 굽는 방법. GPU로 움직이는 캐릭터(figure)와 멈춰 있는 그림(portrait)이 같이 쓴다 */

export interface IPart {
  part: string;
  key: string;
  bake: () => ISheet;
}

/** 얼굴에 납작하게 붙은 부위. 아래 부위에 그늘을 드리우지 않고 앞머리의 그늘을 받는다 */
export const ON_FACE = new Set(["cheek", "eye", "eye-line", "mouth"]);
/** 눈과 입은 작아도 또렷해야 해서 이만큼 촘촘하게 굽는다 */
const FACE_DETAIL = 1.5;
/** 그늘을 드리우지 않는 부위. 얼굴에 붙었거나, 빛이거나, 앞머리 위로 비치는 눈썹이다 */
const CASTLESS = new Set([...ON_FACE, "lids", "brow", "effect", "back-effect"]);

/** 같은 이름으로 같은 선과 색을 구우면 같은 그림이다 */
export const keyOf = (name: string, inks: IInk[]) => {
  let hash = 2166136261;
  const mix = (v: number) => {
    hash = Math.imul(hash ^ v, 16777619);
  };
  const mixText = (text: string | undefined) => {
    for (const letter of text ?? "-") mix(letter.charCodeAt(0));
  };
  for (const { points, fill, stroke, width, fillOpacity, strokeOpacity, clip } of inks) {
    for (const v of points) mix(Math.round(v * 16));
    mixText(fill);
    mixText(stroke);
    for (const v of [width, fillOpacity, strokeOpacity]) mix(Math.round(v * 100));
    for (const { points: edge } of clip ?? []) for (const v of edge) mix(Math.round(v * 16));
  }
  return `${name}:${inks.length}:${hash >>> 0}`;
};

/** 인형을 따로 구울 조각으로 나누는 함수를 만든다. 같은 인형이면 다시 나누지 않는다. ratio는 그림 한 칸을 구울 화소 수다 */
export const createPartsOf = (ratio: number) => {
  const figures = new WeakMap<IFigure, IPart[]>();
  return (figure: IFigure): IPart[] => {
    const cached = figures.get(figure);
    if (cached) return cached;
    const parts: IPart[] = [];
    const add = (part: string, inks: IInk[]) => {
      if (inks.length === 0) return;
      const isFine = CASTLESS.has(part) || part === "glasses";
      parts.push({ part, key: keyOf(part, inks), bake: () => bakeFlat(inks, isFine ? ratio * FACE_DETAIL : ratio, !CASTLESS.has(part)) });
    };
    for (const { part, inks } of figure.groups) add(part, inks);
    for (const { part, inks } of figure.lifted) add(part, inks);
    add("lids", figure.lids);
    figures.set(figure, parts);
    return parts;
  };
};
