import { heldArt, heldNode } from "@/features/pet/heldProp";
import { BareGuitar, GUITAR } from "@/features/pet/meet/venueArtHill";
import { KiteReel } from "@/features/pet/meet/venueArtShore";
import { Mallet, MALLET } from "@/features/pet/meet/venueArtTown";

/** 도구를 드는 안무에서 손에 쥐는 것. 장소에 놓인 것과 같은 그림은 크기도 장소의 좌표 그대로다 */

/** 망치 자루에서 뒷손이 쥐는 자리와 앞손이 미끄러지는 사이. 망치 머리의 가운데에서 잰 거리다 */
export const MALLET_GRIP = { end: MALLET.end - MALLET.head - 5, near: 20, far: 29 } as const;
export const MALLET_HELD = heldNode("mallet", <g transform={`translate(0 ${MALLET.head + MALLET_GRIP.end})`}><Mallet /></g>);

/** 기타 목에서 왼손이 잡는 자리. 울림구멍에서 잰 거리다 */
export const GUITAR_GRIP = 30;
export const GUITAR_HELD = heldNode("guitar", <g transform={`translate(0 ${GUITAR.hole + GUITAR_GRIP})`}><BareGuitar /></g>);

/** 얼레. 가운데를 쥔다 */
export const REEL_HELD = heldNode("reel", <KiteReel />);

const STICK = `<path d="M0 2 L0 -13" fill="none" stroke-width="3.2"/><path d="M0 2 L0 -13" fill="none" stroke="#ecd0a0" stroke-width="1.6"/>`;
/** 성냥. 쥔 데가 (0, 0)이고 머리가 위다. 불이 붙으면 두 모양을 번갈아 보인다 */
export const MATCH = heldArt("match", `${STICK}<circle cx="0" cy="-13.500" r="2" fill="#e8695a" stroke-width="0.9"/>`);
export const MATCH_LIT = [
  heldArt("match-lit-a", `${STICK}<path d="M0 -11 C-5 -14 -3.500 -19 0.500 -25 C1 -20.500 5 -17.500 3.600 -13.500 C3 -11.500 1.500 -11 0 -11 Z" fill="#f6b04a" stroke-width="1"/><path d="M0.200 -12 C-2 -13.500 -1.200 -16.500 0.600 -18.800 C1 -16.500 2.800 -15.500 2 -13.200 Z" fill="#fff2b8" stroke="none"/>`),
  heldArt("match-lit-b", `${STICK}<path d="M0 -11 C-5 -13.500 -4.500 -18 -1 -23.500 C0 -20 4 -18 3.800 -14 C3.200 -11.800 1.500 -11 0 -11 Z" fill="#f6b04a" stroke-width="1"/><path d="M0 -12 C-2.200 -13.500 -1.800 -16 -0.400 -18 C0.400 -16 2.400 -15.300 1.800 -13.200 Z" fill="#fff2b8" stroke="none"/>`),
];
export const MATCH_OUT = heldArt("match-out", `${STICK}<path d="M0 -8 L0.600 -14" fill="none" stroke="#4a4340" stroke-width="2.400"/>`);
export const MATCH_BOX = heldArt("match-box", `<path d="M-9 -6 H9 V6 H-9 Z" fill="#e8695a" stroke-width="1.300"/><path d="M-9 2.400 H9 V6 H-9 Z" fill="#8a5f41" stroke="none"/><path d="M-4 -2 a4 2.600 0 1 0 8 0 a4 2.600 0 1 0 -8 0 Z" fill="#fff2dd" stroke="none"/>`);

/** 두 손에 퍼 담은 모래와, 불에 뿌릴 때 흩어지는 덩이 */
export const SAND = heldArt("sand", `<path d="M-9 2 C-7 -5 -2 -8 1 -7 C5 -6 8 -2 9 2 C5 5 -5 5 -9 2 Z" fill="#d8b98c" stroke-width="1.100"/><path d="M-4 -2 v.1 M1 -4 v.1 M4 0 v.1" stroke="#b08f66" stroke-width="1.500"/>`);
export const SAND_BITS = [heldArt("sand-a", `<path d="M-4 0 C-3 -3 2 -4 4 -1 C4 2 -2 3 -4 0 Z" fill="#d8b98c" stroke-width="0.900"/>`), heldArt("sand-b", `<path d="M-2.500 0 C-2 -2 2 -2 2.500 0 C2 2 -2 2 -2.500 0 Z" fill="#c7a577" stroke-width="0.800"/>`)];
/** 줄을 쥔 손가락만 오므려 보이게 하는 빈 것. 줄은 연이 그린다 */
export const LINE_KNOT = heldArt("line-knot", `<path d="M-1 0 L1 0" fill="none" stroke-width="1"/>`);
