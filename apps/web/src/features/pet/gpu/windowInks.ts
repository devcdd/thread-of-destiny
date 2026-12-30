import { GLASS } from "@/features/pet/components/Scenery";
import { inkOfSvg } from "@/features/pet/ink";
import { INK } from "@/features/pet/parts.js";

/** 방의 창틀과 커튼 그림. GPU로 그리는 방과 canvas 2D로 그리는 방이 같이 쓴다 */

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
