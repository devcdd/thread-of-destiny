import type { IInk } from "@/features/pet/ink";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { IFigure } from "@/features/pet/rig";
import { bakeInks, type ISheet } from "./bake";
import { cheekSheet, eyeSheet, faceSheet, plainSheet } from "./face";
import { FIGURE_LINE } from "./figureLook";

/** 캐릭터를 부위로 나눠 굽는 방법. GPU로 움직이는 캐릭터(figure)와 멈춰 있는 그림(portrait)이 같이 쓴다 */

export interface IPart {
  part: string;
  /** cover는 어깨선을 덮는 조각, shin은 정강이다. 자세에 따라 이것만 뺀다 */
  role?: "cover" | "shin";
  key: string;
  bake: () => ISheet;
}

/** 부위가 부푼 둥글기(그림 칸). 여기 없으면 옷감처럼 부푼다. 앞머리와 뒷머리는 같아야 이어져 보인다 */
const ROUNDNESS: Record<string, number> = { head: 46, "hair-front": 32, "hair-back": 32, "hood-front": 40, "hood-back": 40, hat: 34 };
const CLOTH_ROUNDNESS = 20;
const HAIR_PARTS = new Set(["hair-front", "hair-back", "hair-line"]);
/** 얼굴에 납작하게 붙은 부위. 머리와 같은 굴곡으로 빛을 받는다 */
export const ON_FACE = new Set(["cheek", "eye", "eye-line", "mouth"]);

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
  return (figure: IFigure, spec: ICharacterSpec): IPart[] => {
    const cached = figures.get(figure);
    if (cached) return cached;
    const parts: IPart[] = [];
    const [, hairColor] = spec.hair;
    const add = (part: string, inks: IInk[], role?: IPart["role"]) => {
      if (inks.length === 0) return;
      const isLashed = part === "eye" && !!spec.lashes;
      const merge = part === "hair-front" && figure.hidesSeam && figure.head ? { back: figure.hairBack, front: [figure.head, ...figure.groups.flatMap(group => (group.part === "ear" ? group.inks : []))] } : undefined;
      const bake = () => {
        if (part === "eye") return eyeSheet(inks, ratio * 1.4, isLashed);
        if (part === "cheek") return cheekSheet(inks, ratio);
        if (part === "eye-line" || part === "mouth") return faceSheet(inks, ratio * 1.4);
        if (role === "cover") return plainSheet(inks, ratio);
        return bakeInks(inks, {
          ratio,
          roundness: ROUNDNESS[part] ?? CLOTH_ROUNDNESS,
          line: FIGURE_LINE,
          isPlain: true,
          skin: spec.skin ?? "#ffe3cf",
          // 후드 안쪽 머리는 얼굴 구멍으로 잘라 둔 조각이다. 묶은 끈은 머리 부위에 있어도 천이다.
          isHair: ink => (HAIR_PARTS.has(part) || (part === "hood-front" && !!ink.clip)) && ink.fill !== undefined && (ink.fill !== spec.back?.[1] || ink.fill === hairColor),
          merge,
        });
      };
      // 굽는 데 쓰는 것은 모두 열쇠에 넣는다. 뒷머리만 바꿔도 앞머리의 이음매가 달라진다.
      const key = keyOf([part, role, isLashed, spec.skin].join(), merge ? [...inks, ...merge.back, ...merge.front] : inks);
      parts.push({ part, role, key, bake });
    };

    const isSeen = new Set<string>();
    for (const [index, { part, inks }] of figure.groups.entries()) {
      if (part === "eye") {
        // 왼눈과 오른눈 사이에 눈썹이 끼어 나뉘어 있어도 한 장에 굽는다.
        if (!isSeen.has(part)) add(part, figure.groups.filter(group => group.part === part).flatMap(group => group.inks));
        isSeen.add(part);
      } else if (part === "hair-line") {
        // 앞머리에 새긴 머릿결이라 앞머리와 같이 굽는다.
        if (figure.groups[index - 1]?.part !== "hair-front") add(part, inks);
      } else if (part === "hair-front") {
        const next = figure.groups[index + 1];
        add(part, next?.part === "hair-line" ? [...inks, ...next.inks] : inks);
      } else if (part.startsWith("arm")) {
        add(part, inks.filter(ink => ink.cap === "butt" && !ink.fill), "cover");
        add(part, inks.filter(ink => ink.cap !== "butt" || !!ink.fill));
      } else if (part.startsWith("leg")) {
        add(part, inks.slice(0, 1), "shin");
        add(part, inks.slice(1));
      } else add(part, inks);
    }
    for (const { part, inks } of figure.lifted) add(part, inks);
    if (figure.lids.length > 0) parts.push({ part: "lids", key: keyOf("lids", figure.lids), bake: () => faceSheet(figure.lids, ratio * 1.4) });
    figures.set(figure, parts);
    return parts;
  };
};
