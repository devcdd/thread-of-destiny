import { heldArt, heldNode, type IHeldArt } from "@/features/pet/heldProp";
import { furnitureArtOf } from "@/features/pet/components/Scenery";

/** 집에서 혼자 지낼 때 손에 드는 물건. 좌표는 캐릭터 그림판의 크기고 손이 쥔 데가 (0, 0)이다 */

const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const plain = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const line = (d: string, width = 0.6) => `<path d="${d}" fill="none" stroke-width="${width}"/>`;

type TFacing = Record<"left" | "right", IHeldArt>;
/** svg는 왼쪽을 보고 그린다. 손에 든 그림은 선 쪽에 따라 뒤집히지 않아서 오른쪽을 볼 것도 따로 둔다 */
const facing = (name: string, svg: string): TFacing => ({ left: heldArt(name, svg), right: heldArt(`${name}-right`, `<g transform="scale(-1 1)">${svg}</g>`) });
/** 가구가 있는 쪽을 보는 그림 */
export const toward = (side: -1 | 1, { left, right }: TFacing) => (side > 0 ? right : left);

const COVER = "#8fae8b";
const COVER_DARK = "#7c9c79";
const PAGE = "#fff8ea";

/** 덮은 책. 아래쪽 모서리를 쥔다 */
export const CLOSED_BOOK = heldArt("home-book-closed", shape("M-9 -22 L9 -22 L9 3 L-9 3 Z", COVER) + shape("M-9 -22 L-6 -22 L-6 3 L-9 3 Z", COVER_DARK) + plain("M-2 -16 L6 -16 L6 -12 L-2 -12 Z", PAGE));

/** 읽는 사람 쪽으로 펼친 책이라 이쪽에서는 표지가 보인다. 두 손 사이 가운데가 (0, 0)이다. lift는 넘기는 장이 선 정도다 */
const openBook = (name: string, lift: number | undefined) =>
  heldArt(
    `home-book-${name}`,
    shape("M0 -13 C-6 -16.5 -14 -16 -18 -14.5 L-18 -13 L0 -10 L18 -13 L18 -14.5 C14 -16 6 -16.5 0 -13 Z", PAGE) +
      (lift === undefined ? "" : shape(`M0 -12 C${lift * 5} -20 ${lift * 11} -23 ${lift * 15} ${-24 + Math.abs(lift) * 5} L${lift * 15} -12 L0 -9 Z`, PAGE)) +
      shape("M0 -11 L-19 -14 L-19 9 L0 12 Z", COVER) +
      shape("M0 -11 L19 -14 L19 9 L0 12 Z", COVER) +
      shape("M-1.6 -11.2 L1.6 -11.2 L1.6 12 L-1.6 12 Z", COVER_DARK) +
      plain("M6 -6 L14 -7.3 L14 -3.6 L6 -2.3 Z", PAGE),
  );
export const OPEN_BOOK = openBook("open", undefined);
/** 오른쪽 장이 왼쪽으로 넘어가는 차례 */
export const TURNING_BOOK: readonly IHeldArt[] = [0.9, 0.35, -0.35, -0.9].map((lift, i) => openBook(`turn-${i}`, lift));

const CAN = shape("M5 4 C15 2 15 18 6 17", "none") + shape("M-7 9 C-12 8 -16 3 -19 -2 L-23 1 C-19 7 -13 14 -7 15 Z", "#c9dcec") + shape("M-24.5 2.5 L-18 -4 L-16.6 -2.4 L-23 4 Z", "#a9c4dc") + shape("M-8 5 L8 5 L7 20 L-7 20 Z", "#b7cfe3") + line("M-5 5 C-5 -2 5 -2 5 5", 1.6);
/** 물뿌리개를 기울이는 각(rad). 물방울은 이만큼 되돌려 그려서 곧게 떨어진다 */
export const CAN_TIP = 0.62;
const dropsAt = (step: number) =>
  [0, 1, 2]
    .flatMap(hole =>
      [0, 1, 2, 3].map(age => {
        const u = (age * 2 + ((step + hole) % 2)) / 8;
        const [aside, down] = [-3 * u - hole * 1.2, 40 * u * u + 3];
        const [cos, sin] = [Math.cos(CAN_TIP), Math.sin(CAN_TIP)];
        const [x, y] = [-23 + hole * 2.4 + aside * cos - down * sin, -hole * 2.2 + aside * sin + down * cos];
        return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="1.1" ry="2.1" transform="rotate(${((CAN_TIP * 180) / Math.PI).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="#9fcdea" stroke-width="0.4"/>`;
      }),
    )
    .join("");
export const WATERING_CAN = facing("home-can", CAN);
export const POURING_CAN: readonly TFacing[] = [0, 1].map(step => facing(`home-can-pour-${step}`, dropsAt(step) + CAN));

export const MUG = heldArt("home-mug", line("M6 -3 C12 -4 12 5 6 4.5", 2) + shape("M-7 -7 L7 -7 L6 8 L-6 8 Z", "#f3e3c8") + plain("M-2.6 -1.5 C-2.6 -3.6 0 -3.6 0 -1.6 C0 -3.6 2.6 -3.6 2.6 -1.5 C2.6 0.6 0.6 2 0 2.8 C-0.6 2 -2.6 0.6 -2.6 -1.5 Z", "#df8a8a"));
export const MILK = heldArt("home-milk", shape("M-5 -10 L5 -10 L6 -5 L6 10 L-6 10 L-6 -5 Z", "#fffaf0") + shape("M-4.4 -13.5 L4.4 -13.5 L4.4 -10 L-4.4 -10 Z", "#8fb9d8") + plain("M-5.5 -1 L5.5 -1 L5.5 5 L-5.5 5 Z", "#a9cbe2"));
export const SODA = heldArt("home-soda", shape("M-5.4 -9 L5.4 -9 L6 -7 L6 8 L5.2 10 L-5.2 10 L-6 8 L-6 -7 Z", "#e39a8c") + plain("M-5.6 -2 L5.6 -4 L5.6 2 L-5.6 4 Z", "#fff3e2"));
export const SNACK = heldArt("home-snack", shape("M-3 0 C-5 -3 -1 -5.5 0.6 -3.6 C4 -5 5 -0.5 2.8 0.6 C3 3.4 -1 4 -1.8 2 C-4 2.4 -4.4 0.6 -3 0 Z", "#fbe9b8"));
export const CANDY = heldArt("home-candy", shape("M-3.2 0 a3.2 3.2 0 1 1 6.4 0 a3.2 3.2 0 1 1 -6.4 0 Z", "#ef9db0") + plain("M-1.6 -1.4 a0.9 0.9 0 1 1 1.8 0 a0.9 0.9 0 1 1 -1.8 0 Z", "#fff"));

/** 먼지떨이. 손잡이를 쥐고 털은 손끝 쪽에 있다 */
export const DUSTER = heldArt("home-duster", shape("M-1.3 -5 L1.3 -5 L1.3 14 L-1.3 14 Z", "#b98b62") + shape("M0 12 C-7 13 -9 21 -6 27 C-4 25.5 -3.6 30 0 31 C3.6 30 4 25.5 6 27 C9 21 7 13 0 12 Z", "#f0c6cf") + line("M-3 17 C-4 20 -4 23 -3 25 M0 16 L0 27 M3 17 C4 20 4 23 3 25"));
export const CLOTH = heldArt("home-cloth", shape("M-7 -3 C-4 -5.5 4 -5.5 7 -3 C8.5 1 7.5 7 5.5 9 C2 7.6 -1 10.4 -5 8.6 C-7.4 6 -8.4 1 -7 -3 Z", "#cfe0ea") + line("M-3 -1 C-3.6 2 -3.4 4 -2.6 6 M2 -2 C2.6 1 2.4 4 3 6"));

export const BRUSH = heldArt("home-brush", shape("M-1 -12 L1 -12 L1.4 9 L-1.4 9 Z", "#c79a6c") + shape("M-1.8 9 L1.8 9 L1.8 12 L-1.8 12 Z", "#d9d6cf") + shape("M-2 12 L2 12 C2.4 15 1 18 0 20 C-1 18 -2.4 15 -2 12 Z", "#7fa6cf"));
export const PALETTE = heldArt("home-palette", shape("M-12 2 C-13 -7 -3 -11 6 -9 C15 -7 16 3 9 7 C5 9 4 4 0 5 C-3 6 -2 10 -6 9 C-10 8 -12 5 -12 2 Z", "#e2bd8f") + plain("M-7 -2 a2 2 0 1 1 4 0 a2 2 0 1 1 -4 0 Z", "#e48b8b") + plain("M0 -5 a2 2 0 1 1 4 0 a2 2 0 1 1 -4 0 Z", "#f3d27a") + plain("M7 -3 a2 2 0 1 1 4 0 a2 2 0 1 1 -4 0 Z", "#8fb98a"));
export const STICK = heldArt("home-stick", shape("M-1 -6 L1 -6 L0.8 24 L-0.8 24 Z", "#e0b887") + shape("M0 23 C-2.2 24 -2.2 28 0 28.6 C2.2 28 2.2 24 0 23 Z", "#e0b887"));
export const DART = facing("home-dart", shape("M-10 -0.5 L-2 -1.5 L5 -1 L5 1 L-2 1.5 L-10 0.5 Z", "#8c8f9a") + shape("M4 -0.8 L11 -4 L10 0 L11 4 L4 0.8 Z", "#e48b8b"));
export const RECORD = heldArt("home-record", shape("M-11 -19 L11 -19 L11 3 L-11 3 Z", "#b9a2d6") + plain("M-5.5 -8 a5.5 5.5 0 1 1 11 0 a5.5 5.5 0 1 1 -11 0 Z", "#5c5363") + plain("M-1.6 -8 a1.6 1.6 0 1 1 3.2 0 a1.6 1.6 0 1 1 -3.2 0 Z", "#f4cf86"));

/** 방에 놓인 가구를 그대로 들어 올린 그림. (x, y)는 가구 그림에서 쥘 자리다 */
const lifted = (name: string, x: number, y: number) => heldNode(`home-${name}`, <g transform={`translate(${-x} ${-y})`}>{furnitureArtOf(name)}</g>);
export const TEDDY = lifted("teddy", 300, 272);
export const SNOWGLOBE = lifted("snowglobe", 97, 134);
export const GUITAR = lifted("guitar", 302, 268);
