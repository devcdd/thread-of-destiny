import { CORAL, STONE, YELLOW } from "./venueArt";
import { KITE_PATH } from "./venueArtShore";

/** 만지면 생기거나 움직이는 작은 것들의 그림. 배치가 아니라 동작(venueProps*)이 그때그때 자리를 정해 그린다 */

/** 꼬리를 뺀 연 */
export const Kite = () => (
  <>
    <path d={KITE_PATH} fill={CORAL} />
    <path d="M0 -34 L24 0 L0 0 Z M0 0 L0 44 L-24 0 Z" fill={YELLOW} stroke="none" />
    <path d="M0 -33 V43 M-23 0 H23" strokeWidth={1.8} strokeOpacity={0.55} />
  </>
);

/** 소원 나무에 다는 쪽지. 매단 자리가 (0, 0)이다 */
export const WishNote = ({ color }: { color: string }) => (
  <>
    <path d="M0 0 V10" strokeWidth={1.6} strokeOpacity={0.7} />
    <path d="M-6 9 H6 V35 L0 31 L-6 35 Z" fill={color} strokeWidth={1.8} />
    <path d="M-2.600 15 v11 M2 15 v8" strokeWidth={1.3} strokeOpacity={0.4} />
    <circle cx="0" cy="11.500" r="1.5" fill="#ffffff" stroke="none" />
  </>
);

/** 난간에 거는 자물쇠. 고리가 걸린 자리가 (0, 0)이다 */
export const LoveLock = ({ color }: { color: string }) => (
  <>
    <path d="M-4.500 3 V-1 C-4.500 -7 4.500 -7 4.500 -1 V3" stroke={STONE} strokeWidth={2.8} />
    <path d="M-7.500 1.500 H7.500 V9 C7.500 14.500 -7.500 14.500 -7.500 9 Z" fill={color} strokeWidth={1.8} />
    <path d="M0 10.500 c-2.400 -1.700 -3.300 -2.700 -3.300 -4 c0 -2 2.500 -2.300 3.300 -.700 c.8 -1.600 3.300 -1.300 3.300 .700 c0 1.300 -.9 2.300 -3.300 4 Z" fill="#ffffff" stroke="none" />
  </>
);

/** 힘자랑 기둥을 타고 오르는 쇠추 */
export const Puck = () => (
  <>
    <path d="M-14 -3 C-14 -8 14 -8 14 -3 V3 C14 8 -14 8 -14 3 Z" fill={CORAL} strokeWidth={2.4} />
    <path d="M-8 -3 h16" stroke="#ffffff" strokeWidth={2} strokeOpacity={0.6} />
  </>
);

/** 낚싯줄 끝의 찌 */
export const Bobber = () => (
  <>
    <path d="M0 -12 V-5" stroke={CORAL} strokeWidth={2.6} />
    <circle cx="0" cy="0" r="6" fill="#fff6ec" strokeWidth={1.8} />
    <path d="M-6 0 A6 6 0 0 1 6 0 Z" fill={CORAL} strokeWidth={1.8} />
  </>
);

/** 물수제비 뜨는 납작한 돌 */
export const SkipStone = () => <path d="M-7 1 C-6 -4 5 -5 7 0 C6 4 -5 5 -7 1 Z" fill={STONE} strokeWidth={1.8} />;

/** 펼친 우산의 겉. (0, 0)이 우산살 끝을 이은 선의 가운데고, 반폭은 100이다 */
export const UmbrellaTop = ({ color }: { color: string }) => (
  <>
    <path d="M0 -76 V-92" strokeWidth={7} />
    <path d="M0 -76 V-91" stroke="#f3ead8" strokeWidth={4} />
    <path d="M-100 2 C-98 -46 -54 -78 0 -78 C54 -78 98 -46 100 2 Q83 -11 66 2 Q49 -10 33 4 Q16 -8 0 5 Q-16 -8 -33 4 Q-49 -10 -66 2 Q-83 -11 -100 2 Z" fill={color} />
    <path d="M0 -78 C-22 -62 -34 -28 -33 4 Q-16 -8 0 5 Q16 -8 33 4 C34 -28 22 -62 0 -78 Z" fill="#ffffff" stroke="none" opacity={0.3} />
    <path d="M0 -78 C-46 -66 -68 -32 -66 2 M0 -78 C-22 -62 -34 -28 -33 4 M0 -78 C22 -62 34 -28 33 4 M0 -78 C46 -66 68 -32 66 2" strokeWidth={2} strokeOpacity={0.35} />
    <path d="M-82 -26 C-74 -46 -56 -60 -38 -66" stroke="#ffffff" strokeWidth={5} opacity={0.6} />
  </>
);

/** 우산의 안쪽. 머리 뒤로 보이는 그늘진 천이다 */
export const UmbrellaInside = ({ color }: { color: string }) => (
  <>
    <path d="M-97 0 C-70 -26 70 -26 97 0 C70 17 -70 17 -97 0 Z" fill={color} />
    <path d="M-97 0 C-70 -26 70 -26 97 0 C70 17 -70 17 -97 0 Z" fill="#3b2f56" stroke="none" opacity={0.32} />
  </>
);
