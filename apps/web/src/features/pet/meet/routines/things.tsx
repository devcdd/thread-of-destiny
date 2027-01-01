import { heldNode, type IHeldArt } from "@/features/pet/heldProp";
import { CastleFlag, Shell } from "@/features/pet/meet/venueArt";
import { ROD_LONG, RACK } from "@/features/pet/meet/rod";
import { Apple, Rod } from "@/features/pet/meet/venueArtField";
import { SkipStone } from "@/features/pet/meet/venueArtBits";
import { Acorn, Dipper, SnowmanHat } from "@/features/pet/meet/venueArtHill";
import { CAIRN_BASE, CAIRN_STONES, CairnStone, Raspberry, BubbleWand, WAND } from "@/features/pet/meet/venueArtShore";

/** 안무에서 손에 쥐는 것 가운데 장소에 놓인 그림을 그대로 쓰는 것. 쥐는 자리가 (0, 0)이고 크기는 장소의 좌표 그대로다 */

const shell = (name: string, color?: string) => heldNode(`shell-${name}`, <g transform="translate(0 9)">{color ? <Shell color={color} /> : <Shell />}</g>);
/** 바닷가에 세워 둔 조개와 같은 색이다(venueLayoutsTown.tsx) */
export const SHELLS = { shellA: shell("pink"), shellB: shell("cream", "#fff6ec"), shellC: shell("lilac", "#b9a4e6") } satisfies Record<string, IHeldArt>;

export const ACORN = heldNode("acorn", <g transform="translate(0 7)"><Acorn /></g>);

/** 덤불에서 한꺼번에 딴 산딸기 세 알 */
export const BERRIES = heldNode(
  "berries",
  <g transform="translate(0 -4)">
    <Raspberry x={-6} y={-3} k={0.8} />
    <Raspberry x={6} y={-4} k={0.8} />
    <Raspberry x={0} y={1} k={0.74} color="#f08a7c" />
  </g>,
);
export const BERRY = heldNode("berry", <Raspberry x={0} y={-2} k={0.8} />);
export const BERRIES_LEFT = heldNode("berries-left", <g transform="translate(0 -4)"><Raspberry x={-5} y={-3} k={0.8} /><Raspberry x={5} y={-1} k={0.74} color="#f08a7c" /></g>);

export const SKIP_STONE = heldNode("skip-stone", <SkipStone />);

/** 놓여 있던 크기(venueArtShore의 BubbleKit, venueArtHill의 Bucket)로 줄인 막대와 바가지 */
const SMALL = 0.62;
export const WAND_LONG = WAND.long * SMALL;
export const BUBBLE_WAND = heldNode("bubble-wand", <g transform={`scale(${SMALL})`}><BubbleWand /></g>);
const dipper = (open: -1 | 1, isFull: boolean) => heldNode(`dipper${open}${isFull ? "-full" : ""}`, <g transform={`scale(${SMALL})`}><Dipper open={open} isFull={isFull} /></g>);
/** 놀 것이 있는 쪽마다 물이 담기는 쪽이 다르다 */
export const DIPPERS = { [-1]: { empty: dipper(1, false), full: dipper(1, true) }, 1: { empty: dipper(-1, false), full: dipper(-1, true) } } as const;

export const APPLE = heldNode("apple", <Apple />);

/** 양손에 퍼 담은 모래. 손이 밑을 받친다 */
export const SAND_LUMP = heldNode(
  "sand-lump",
  <g>
    <path d="M-15 1 C-16 -6 -9 -12 -1 -12.6 C8 -13 16 -7 15.4 1 C9 4.6 -9 4.6 -15 1 Z" fill="#f0d8a2" />
    <path d="M-7 -4 h.01 M3 -7 h.01 M8 -1 h.01" stroke="#c9a35f" strokeWidth={2} />
  </g>,
);
/** 깃대의 가운데를 쥔다. FLAG_UP은 모래성의 바닥에서 쥔 자리까지의 높이다 */
export const FLAG_UP = 46;
export const FLAG = heldNode("castle-flag", <g transform={`translate(0 ${FLAG_UP})`}><CastleFlag /></g>);

/** 눈사람 머리가 될 눈덩이. 반지름이 24이고 밑을 받쳐 든다 */
export const SNOW_HEAD = heldNode(
  "snow-head",
  <g>
    <circle cx="0" cy="-24" r="24" fill="#f7fafd" />
    <path d="M12 -6 C17 -10 20 -16 20.4 -23 M-13 -38 C-9 -42 -4 -44 1 -44" stroke="#d3e0ee" strokeWidth={2.2} />
  </g>,
);
/** 챙의 앞쪽을 쥔다 */
export const HAT_UP = 96;
export const HAT = heldNode("snowman-hat", <g transform={`translate(0 ${HAT_UP})`}><SnowmanHat /></g>);

/** 돌탑에 얹을 돌. 위를 덮어 쥔다 */
export const STONES = CAIRN_STONES.slice(CAIRN_BASE).map(({ ry }, index) => heldNode(`stone-${index}`, <g transform={`translate(0 ${ry - 1})`}><CairnStone index={index + CAIRN_BASE} /></g>));

/** 낚싯대가 휜 정도마다 미리 그린 그림. 한 칸이 0.5이고, 줄이 당기는 왼쪽으로 휘는 것이 양수다 */
const BENDS = { from: -2, to: 4, step: 0.5 } as const;
const RODS = Array.from({ length: (BENDS.to - BENDS.from) / BENDS.step + 1 }, (_, index) => {
  const bend = BENDS.from + index * BENDS.step;
  const tip = [-11 * bend, -ROD_LONG + 2.6 * bend * bend] as const;
  return {
    art: heldNode(`rod${bend}`, <g transform={`translate(0 ${RACK.butt})`}><Rod tip={tip} /></g>),
    tip: { x: tip[0], y: tip[1] + RACK.butt },
  };
});
/** 쥔 손바닥이 (0, 0)인 낚싯대와 그 끝. 물이 늘 왼쪽이라 뒤집지 않는다 */
export const rodOf = (bend: number) => RODS[Math.max(0, Math.min(RODS.length - 1, Math.round((bend - BENDS.from) / BENDS.step)))]!;
