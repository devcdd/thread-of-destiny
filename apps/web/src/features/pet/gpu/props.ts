import { BED_BACK, BED_FOOT, BED_FRONT, CHAIR, PARK, PARK_TILE, PAT_HAND } from "@/features/pet/components/stageArt";
import { furnitureArtOf, GLASS } from "@/features/pet/components/Scenery";
import { INK } from "@/features/pet/parts.js";
import { inkOfNode, inkOfSvg, type IInk } from "@/features/pet/ink";
import { LIGHTS, MOTIONS } from "@/features/pet/stageRoom";
import { surfaceUnder, type IBakeOptions } from "./bake";
import { isDarker, rgbOf } from "./tint";

/** 방 물건을 구울 때 쓰는 그림과 재질. 가구 그림은 그대로 읽고, 창틀과 커튼은 검은 선뿐이라 새로 그린다 */

export interface ILook extends Pick<IBakeOptions, "roundness"> {
  fabric?: number;
  gloss?: number;
}

const CREAM = "#fffaf1";
const ROD = "#c08a5e";
/** 테두리를 두른 막대. 바깥선과 속을 같은 길로 두 번 긋는다 */
const bar = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 2.8}"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const read = (svg: string) => inkOfSvg(svg, { stroke: INK, width: 2.8, wobble: 0 });

export const WINDOW_FRAME = read(
  bar("M81 65 V151", CREAM, 4.2) +
    bar("M35 108 H129", CREAM, 4.2) +
    bar(GLASS, CREAM, 6.6) +
    `<path d="M22 152.6 C60 151.4 104 151.4 141 152.6 C144 153.6 144 160.4 141 161.4 C104 162.4 60 162.4 22 161.4 C19 160.4 19 153.6 22 152.6 Z" fill="${CREAM}"/>`,
);

export const CURTAIN_ROD = read(bar("M16 55 H147", ROD, 4.2) + [13, 150].map(x => `<circle cx="${x}" cy="55" r="4.6" fill="${ROD}"/>`).join(""));

/** 묶어 둔 커튼 두 장. 옅은 선은 굽는 쪽에서 주름으로 판다 */
export const curtainInks = (color: string) => {
  const drape = `<path d="M20 55 C28 57 40 57 47 55 C47 76 47 98 42 118 C38 136 31 149 19 158 C16 126 17 88 20 55 Z" fill="${color}"/>
    <path d="M26 60 C28 90 27 124 22 148 M33 61 C35 88 34 116 28 140 M40 60 C42 82 41 104 37 122" fill="none" stroke-width="3" opacity="0.4"/>`;
  return read(`${drape}<g transform="translate(163 0) scale(-1 1)">${drape}</g>`);
};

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
