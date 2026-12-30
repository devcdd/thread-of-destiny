import { BED_BACK, BED_FOOT, BED_FRONT, CHAIR, PARK, PARK_TILE, PAT_HAND } from "@/features/pet/components/stageArt";
import { furnitureArtOf } from "@/features/pet/components/Scenery";
import { INK } from "@/features/pet/parts.js";
import { inkOfNode, inkOfSvg, type IInk } from "@/features/pet/ink";
import { LIGHTS, MOTIONS } from "@/features/pet/stageRoom";
import { surfaceUnder, type IBakeOptions } from "./bake";
import { isDarker, rgbOf } from "./tint";

/** 방 물건을 구울 때 쓰는 그림과 재질 */

export interface ILook extends Pick<IBakeOptions, "roundness"> {
  fabric?: number;
  gloss?: number;
}

const read = (svg: string) => inkOfSvg(svg, { stroke: INK, width: 2.8, wobble: 0 });

const STILL = { width: 3.4, wobble: 0 } as const;
export const BED = {
  back: inkOfNode(BED_BACK, STILL),
  front: inkOfNode(BED_FRONT, STILL),
  foot: inkOfNode(BED_FOOT, STILL).filter(ink => ink.stroke || ink.fillOpacity > 0.5),
};
export const CHAIR_INKS = inkOfNode(CHAIR, { width: 4, wobble: 0 });
export const HAND_INKS = inkOfNode(PAT_HAND, { width: 2.6, wobble: 0 });

const shifted = (ink: IInk, dx: number): IInk => ({ ...ink, points: ink.points.map((v, i) => (i % 2 ? v : v + dx)), clip: ink.clip?.map(clip => shifted(clip, dx)) });
const SHIFTS = [-PARK_TILE, 0, PARK_TILE];
/** 산책길 한 층. 이어 붙인 자리에서도 굴곡이 이어지게 양옆에 한 벌씩 더 둔다 */
export const parkInks = (layer: keyof typeof PARK) =>
  inkOfNode(PARK[layer], { width: 3, wobble: 0 }).flatMap(ink => {
    const copies = SHIFTS.map(dx => shifted(ink, dx));
    // 땅처럼 폭을 다 덮는 면은 셋을 한 조각으로 합쳐야 이은 자리에 그늘과 굴곡이 생기지 않는다.
    const isGround = !!ink.fill && !ink.stroke;
    return isGround ? [{ ...ink, ops: copies.flatMap(copy => copy.ops), points: Float32Array.from(copies.flatMap(copy => [...copy.points])) }] : copies;
  });

/** (0, 0)에서 위로 뻗은 시곗바늘 */
export const handInks = (length: number, width: number) => read(`<path d="M0 1.4 V${-length}" fill="none" stroke="#5b4644" stroke-width="${width}"/>`);

/** 가구 하나의 움직이지 않는 부분과 따로 움직이는 조각 */
export const furnitureInks = (name: string) => {
  const drawn = inkOfNode(furnitureArtOf(name), { width: 3, wobble: 0 });
  const filled = drawn.filter(ink => ink.fill);
  // 조명에 그려 둔 빛살과 노란 후광은 뺀다. 진짜 빛을 비추니 겹치면 노란 막대와 동그라미로 보인다.
  const isRay = (ink: IInk) => !ink.fill && !!ink.stroke && isDarker("#c8b060", ink.stroke) && !surfaceUnder(ink, filled);
  const isHalo = (ink: IInk) => !!ink.fill && !ink.stroke && ink.fillOpacity < 0.7 && rgbOf(ink.fill)[2] < 0.8;
  const inks = LIGHTS[name] ? drawn.filter(ink => !isRay(ink) && !isHalo(ink)) : drawn;
  return { still: inks.filter(ink => !MOTIONS[ink.part] && ink.part !== "glow"), partOf: (part: string) => inks.filter(ink => ink.part === part) };
};

const FURRY: ILook = { roundness: 7, fabric: 5 };
const CLOTH: ILook = { roundness: 15, fabric: 0 };
const KNIT: ILook = { roundness: 14, fabric: 1 };
const SHINY: ILook = { roundness: 12, gloss: 0.34 };
const LOOKS: Record<string, ILook> = {
  rug: FURRY, heartrug: FURRY, checkrug: FURRY, cloudrug: FURRY, flowerrug: FURRY, bearrug: FURRY,
  sofa: CLOTH, beanbag: CLOTH, armchair: CLOTH, quilt: { roundness: 9, fabric: 0 }, tent: { roundness: 12, fabric: 0 }, cat: { roundness: 14, fabric: 4 },
  teddy: { roundness: 16, fabric: 4 }, dachshund: { roundness: 14, fabric: 0 }, coatrack: KNIT,
  bigbear: SHINY, balloons: SHINY, balloondog: SHINY, fishbowl: SHINY, snowglobe: SHINY, goose: SHINY, luckycat: SHINY, gumball: SHINY, vending: SHINY, fridge: SHINY,
  arcade: SHINY, piano: SHINY, drums: SHINY, guitar: SHINY, telescope: SHINY, moon: SHINY, mushroom: SHINY, lava: SHINY, glassdome: SHINY, retrotv: SHINY, popcorn: SHINY,
  pampas: SHINY, giantflower: SHINY, disco: SHINY, longmirror: SHINY, mirror: SHINY, wavymirror: SHINY, sunmirror: SHINY, cassette: SHINY, turntable: SHINY,
};
const PLAIN: ILook = { roundness: 11, gloss: 0.1 };
export const lookOf = (name: string) => LOOKS[name] ?? PLAIN;
