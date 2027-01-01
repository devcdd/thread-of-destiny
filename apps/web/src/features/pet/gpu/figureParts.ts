import type { IInk } from "@/features/pet/ink";
import type { IFigure } from "@/features/pet/rig";
import type { TSeatKind } from "@/features/pet/seated";
import { bakeFlat, type ISheet } from "./bake";

/** 캐릭터를 부위로 나눠 굽는 방법. GPU로 움직이는 캐릭터(figure)와 멈춰 있는 그림(portrait)이 같이 쓴다 */

export interface IPart {
  part: string;
  /** 그리는 묶음의 차례(IFigure의 groups). 앉은 하체는 자기가 대신하는 묶음의 차례다 */
  at?: number;
  key: string;
  bake: () => ISheet;
}

/** 늘 쓰지는 않아서 쓸 때 굽는 조각. 앉은 하체와, 돌아선 몸에서 앞뒤로 겹치는 바지다 */
export type TExtraParts = TSeatKind | "halves";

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

/** 인형을 따로 구울 조각으로 나누는 함수를 만든다. isLive면 움직일 때 쓰는 묶음(IFigure의 live)으로 나누고, 좌우를 뒤집어 쓰는 두 팔은 같은 그림을 나눠 쓴다. 같은 인형이면 다시 나누지 않는다. ratio는 그림 한 칸을 구울 화소 수고, extra를 주면 그 조각만 나눈다 */
export const createPartsOf = (ratio: number, isLive = false) => {
  const figures = { whole: new WeakMap<IFigure, IPart[]>(), sat: new WeakMap<IFigure, IPart[]>(), knelt: new WeakMap<IFigure, IPart[]>(), halves: new WeakMap<IFigure, IPart[]>() };
  return (figure: IFigure, extra?: TExtraParts): IPart[] => {
    const cached = figures[extra ?? "whole"].get(figure);
    if (cached) return cached;
    const parts: IPart[] = [];
    const add = (part: string, inks: IInk[], at?: number, name = part) => {
      if (inks.length === 0) return;
      const isFine = CASTLESS.has(part) || part === "glasses";
      parts.push({ part, at, key: keyOf(name, inks), bake: () => bakeFlat(inks, isFine ? ratio * FACE_DETAIL : ratio, !CASTLESS.has(part)) });
    };
    if (extra === "halves") for (const { part, inks } of figure.halves()) add(part, inks);
    else if (extra) for (const { part, inks, at } of figure.seated(extra)) add(part, inks, at);
    else {
      for (const [at, { part, inks }] of (isLive ? figure.live : figure.groups).entries()) add(part, inks, at, isLive && part.startsWith("arm-") ? "limb" : part);
      add("lids", figure.lids);
    }
    figures[extra ?? "whole"].set(figure, parts);
    return parts;
  };
};
