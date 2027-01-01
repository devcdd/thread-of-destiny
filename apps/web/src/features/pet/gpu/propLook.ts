import { fade, FINE, LINE, PEN } from "@/features/pet/draw.js";
import type { IInk } from "@/features/pet/ink";

/** 가구와 집, 바깥 장소를 그리는 값. 캐릭터와 한 사람이 그린 것처럼 보이게 draw.js의 잉크 선과 바랜 색을 같이 쓴다 */

/** 캐릭터가 방에 서는 배율. 선 굵기를 방 그림의 좌표로 옮긴다 */
const FIGURE_SCALE = 0.83;
export const PROP_INK = fade(PEN);
export const PROP_LINE = LINE * FIGURE_SCALE;
/** 이음매와 주름, 홀로 그은 짧은 선의 굵기 */
export const PROP_FINE = FINE * FIGURE_SCALE;

/** 그늘 한 톤. 면이 해를 보는 정도가 edge 아래로 내려가면 color를 amount만큼 섞는다. 캐릭터의 shadeOf와 같은 보랏빛이다 */
export const PROP_SHADE = { edge: 0.24, color: fade("#5d587c"), amount: 0.24 } as const;

const fadedColors = new Map<string, string>();
/** #rgb나 #rrggbb를 바래게 한다. 다른 꼴로 적은 색은 그대로 둔다 */
export const faded = (color: string) => {
  const kept = fadedColors.get(color);
  if (kept) return kept;
  const full = /^#[0-9a-f]{3}$/i.test(color) ? `#${[...color.slice(1)].map(c => c + c).join("")}` : color;
  const made = fade(full);
  fadedColors.set(color, made);
  return made;
};

/** 손그림의 바깥선으로 알아보는 검은 선. 굽거나 그을 때 PROP_INK로 바뀌어서 여기서는 그대로 둔다 */
const OUTLINE = "#2d2b28";
const fadedInks = new WeakMap<IInk[], IInk[]>();
/** 면과 무늬의 색을 바래게 한 그림. 같은 그림은 한 번만 바꾼다 */
export const fadeInks = (inks: IInk[]): IInk[] => {
  const kept = fadedInks.get(inks);
  if (kept) return kept;
  const made = inks.map(ink => ({
    ...ink,
    fill: ink.fill && faded(ink.fill),
    stroke: ink.stroke && (ink.stroke === OUTLINE ? ink.stroke : faded(ink.stroke)),
  }));
  fadedInks.set(inks, made);
  return made;
};
