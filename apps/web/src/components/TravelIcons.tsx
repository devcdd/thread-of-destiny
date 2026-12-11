import type { TTravelerId } from "../travel";
import { Doodle, INK } from "./character/PetIcons";

type TIcon = ({ className }: { className?: string }) => React.JSX.Element;

// 지도 위를 오른쪽으로 달려가게 모두 오른쪽을 보고 있다. 상대가 왼쪽에 있으면 지도 화면이 좌우로 뒤집는다.

/** 지도의 물음표 버튼. 노란 동그라미 위의 물음표 */
export const QuestionIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M24 4.6c10.6-.4 19 7.8 19.2 18.8.2 11-8 19.8-18.8 20-11 .2-19.6-8-19.8-18.8C4.4 13.8 12.8 5 24 4.6Z" fill="#f6cf5f" />
    <path d="M17.4 18.2c-.2-4.6 3-7.6 7.2-7.6 4.2 0 7 2.8 7 6.2 0 3-1.8 4.6-4.2 6-2 1.2-3.2 2.6-3.2 5v1.4" strokeWidth={3} />
    <circle cx="24.2" cy="35.4" r="2" fill={INK} stroke="none" />
  </Doodle>
);

/** 이것저것 탭의 지도 보기 버튼. 세 겹으로 접힌 종이 지도 위에 두 사람의 점을 빨간 실이 잇는다 */
export const MapIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M5 11.4l12.4-4.2 13.2 4.4 12.4-4.2v29.4l-12.4 4.2-13.2-4.4L5 40.8Z" fill="#f4ead8" />
    <path d="M17.4 7.2v29.4M30.6 11.6V41" strokeWidth={2} opacity={0.5} />
    <path d="M12.4 31.2c3.4-6 8.2-3.2 11.6-8.8 3-5 6.6-6.4 11.4-8.6" stroke="#d2453b" strokeWidth={2.6} strokeDasharray="0.1 4.4" />
    <circle cx="11.8" cy="31.8" r="3" fill="#f08fa4" />
    <circle cx="36" cy="13.6" r="3" fill="#7fb6e0" />
  </Doodle>
);

/** 거북이. 초록 등딱지를 지고 엉금엉금 */
export const TurtleIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M35.6 28.6c1.4-3.6 3.4-6 6.4-6 2.6 0 4 2 3.8 4.2-.2 2.4-2.2 3.8-4.8 3.8h-5.4" fill="#c9e3a5" />
    <circle cx="41.8" cy="25.8" r="1.1" fill={INK} stroke="none" />
    <path d="M10.6 31.4v4.4c0 1 .8 1.6 1.8 1.6h2.4c1 0 1.6-.8 1.6-1.6v-4.2M28.6 31.4v4.4c0 1 .8 1.6 1.8 1.6h2.4c1 0 1.6-.8 1.6-1.6v-4.2" fill="#c9e3a5" />
    <path d="M6.6 30.4l-3.4 1.8" />
    <path d="M6.8 31.4c-.4-9.4 7-17 16.6-17.2 9.6-.2 15.6 7.6 15 17.2Z" fill="#7fb069" />
    <path d="M14.2 31l2.4-7.6 6.6-3.8 6.8 3.6 2.6 7.8M16.6 23.4l13.4.2M23.2 19.6v-5" strokeWidth={2} opacity={0.55} />
  </Doodle>
);

/** 토끼. 귀를 세우고 깡충 뛰는 흰 토끼 */
export const RabbitIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M32.4 19.6c-1.6-5.4-1.2-10.6 1.2-12.2 2.4.8 3 6 2.2 11.6M36.8 19.6c.6-5.4 2.8-9.6 5.4-10 1.6 1.8 0 6.6-3 11" fill="#ffffff" />
    <path d="M34.6 16.4c-.6-2.6-.6-4.8 0-6.4" stroke="#ffb3b8" strokeWidth={1.8} />
    <path d="M8.6 30.2c0-6.6 6-11 13.4-11 4 0 6.4 1 8.4 2.6l3-.8c4.6-1.4 9.4 1.4 9.6 5.2.2 3.6-2.8 5.4-6.4 5.6-1.6 2.6-4.6 4.8-9.4 5.4-8.4 1-18.6-.4-18.6-7Z" fill="#ffffff" />
    <circle cx="38.6" cy="24.6" r="1.2" fill={INK} stroke="none" />
    <ellipse cx="36.8" cy="28.6" rx="1.8" ry="1.1" fill="#ffb3b8" stroke="none" />
    <path d="M42.6 26.8l.6.4" strokeWidth={2.2} />
    <circle cx="7.4" cy="27.4" r="3" fill="#ffffff" />
    <path d="M13.6 36.4c-2 1.8-4.4 3-7 3.2M27 37.4c1 1.6 2.6 2.4 4.6 2.4" />
  </Doodle>
);

/** 우사인 볼트. 노란 운동복을 입고 번개처럼 달리는 사람 */
export const SprinterIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M3 17.6h7M1.8 23.6h8.6M4 29.6h6" strokeWidth={2.2} opacity={0.45} />
    <path d="M29.6 15.4l-6.4 12.4M24.8 18.6l-6.2 1.6-3 4.6M29 18l5.6 4.4 4.4-3" />
    <path d="M23.2 27.8l7 5.2-1.8 8.6h3M23.2 27.8l-5 6.6-6.8.6" />
    <path d="M27.6 14.2l4.4 1.8-6.2 12.4-4.4-1.8Z" fill="#f6cf5f" />
    <circle cx="32.4" cy="9.6" r="4.4" fill="#8a5a3c" />
    <path d="M42.6 26.6l-3.8 6h3.8l-3 6.4" stroke="#e0a400" strokeWidth={2.4} />
  </Doodle>
);

/** 비둘기. 빨간 실에 편지를 매달고 나는 회색 비둘기 */
export const PigeonIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M14.6 23.6c-.6-7 1.6-13.2 6.4-18.4 4.6 4 7 9.6 6.6 15.6" fill="#8fa0b3" />
    <path d="M20.6 11.6c.8 3 .8 6 .2 9" strokeWidth={1.8} opacity={0.45} />
    <path d="M4 25.4l4.6 1c3-3.6 8.6-5.6 14.6-5.6 2.6 0 4.8-1 6-3.2 1-4 3.6-6.6 7.2-6.6 3.4 0 6 2.6 6 6 0 2.6-1.4 4.6-3.6 5.4-.2 7.6-6 13.6-14.4 14-5.8.2-10.6-1.6-13.6-4.6L4.6 32l2-3.2Z" fill="#c3ccd6" />
    <path d="M41.8 14.8l5.2 2.8-5.4 2.2" fill="#f0a04b" strokeWidth={2.2} />
    <circle cx="38" cy="15.6" r="1.1" fill={INK} stroke="none" />
    <path d="M31.4 20.6c2 1.8 4.6 2.6 7.2 2" stroke="#7fb069" strokeWidth={2.4} />
    <path d="M29.6 35.6l1.6 3" stroke="#d2453b" strokeWidth={2} />
    <path d="M26.6 38.6h11v7h-11Z" fill="#ffffff" strokeWidth={2} />
    <path d="M26.6 38.6l5.5 3.8 5.5-3.8" strokeWidth={1.8} />
  </Doodle>
);

/** 독수리. 머리와 꽁지가 흰 흰머리수리가 날개를 치켜들고 난다 */
export const EagleIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M10.6 25.6l-7.2-1.6 1.2 4.6-1.6 4.4 7.6-.6" fill="#ffffff" />
    <path d="M9.8 25.4c6.6-3 14.2-4.2 20.6-3.6l2 8.4c-6.4 4.4-16 5-22.8 2.2Z" fill="#8a5a3c" />
    <path d="M14.6 24.8C11 18 10.4 11 12.6 4.6l3.4 4.2 2.2-4.6 2.6 5 3-4c3.6 5.2 5.4 11.2 4.6 17" fill="#6f4630" />
    <path d="M29.8 21.6c.2-4.4 3.4-7.6 7.4-7.6 3.4 0 6 2.4 6 5.8 0 4.4-3.4 8-8 8.6l-3.4 1.6Z" fill="#ffffff" />
    <path d="M42.4 17.4c3-.4 4.8 1.4 4.4 5.4-.8-1.2-2-1.8-3.6-1.6" fill="#f6cf5f" strokeWidth={2.2} />
    <circle cx="38.4" cy="19.4" r="1.1" fill={INK} stroke="none" />
    <path d="M36 16.8l4.2 1.4" strokeWidth={1.8} />
    <path d="M18.6 33.8l-1 3.4M24 34.2l.4 3.6" stroke="#e0a400" />
  </Doodle>
);

/** 기차. 빨간 기관차가 철길 위를 달린다 */
export const TrainIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M5.6 13.4h27.6c5.6 0 9.6 4.4 9.6 10.4v8.6H5.6Z" fill="#e8695a" />
    <path d="M9.4 17.6h6.4v5.6H9.4ZM19.2 17.6h6.4v5.6h-6.4Z" fill="#cde6f5" strokeWidth={2.2} />
    <path d="M29.4 17.6h3.8c2.8 0 4.8 2.2 5.4 5.6h-9.2Z" fill="#cde6f5" strokeWidth={2.2} />
    <path d="M6.4 27.4h35.6" stroke="#ffffff" strokeWidth={2} />
    <circle cx="12" cy="35.2" r="3" fill="#fff6ec" />
    <circle cx="22.4" cy="35.2" r="3" fill="#fff6ec" />
    <circle cx="34.4" cy="35.2" r="3" fill="#fff6ec" />
    <path d="M3.4 40.2h41.2" strokeWidth={2.2} />
  </Doodle>
);

/** 비행기. 흰 여객기가 오른쪽으로 난다 */
export const PlaneIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M20.6 21.6L15.8 8.4h4.6l11.4 13.2M20.6 26.8l-4.8 13.2h4.6l11.4-13.2" fill="#cde6f5" />
    <path d="M9.4 21.4L6.6 13.6h3.6l5.6 7.8" fill="#e8695a" />
    <path d="M5.4 24.2c0-1.8 1.6-2.8 3.6-2.8h27c4.6 0 8.6 1.2 8.6 2.8s-4 2.8-8.6 2.8H9c-2 0-3.6-1-3.6-2.8Z" fill="#ffffff" />
    <circle cx="24.6" cy="24" r="0.9" fill={INK} stroke="none" />
    <circle cx="28.2" cy="24" r="0.9" fill={INK} stroke="none" />
    <circle cx="31.8" cy="24" r="0.9" fill={INK} stroke="none" />
    <path d="M39.2 22.6c1.6.2 2.8.6 3.6 1.2" strokeWidth={1.8} />
  </Doodle>
);

/** 로켓. 꽁무니에 불을 뿜으며 오른쪽으로 날아간다 */
export const RocketIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M9.6 20.6c-3.4.2-5.8 1.6-7 3.4 1.2 1.8 3.6 3.2 7 3.4" fill="#f6cf5f" stroke="#e0a400" />
    <path d="M15.4 18.4l-4.2-7.6h5.2l6.4 7.6M15.4 29.6l-4.2 7.6h5.2l6.4-7.6" fill="#e8695a" />
    <path d="M9 24c0-3.4 2.4-5.8 5.8-5.8h17.6c5 0 9.8 2.8 12.8 5.8-3 3-7.8 5.8-12.8 5.8H14.8C11.4 29.8 9 27.4 9 24Z" fill="#ffffff" />
    <path d="M32.4 18.2c5 0 9.8 2.8 12.8 5.8-3 3-7.8 5.8-12.8 5.8 1.2-1.8 1.8-3.8 1.8-5.8s-.6-4-1.8-5.8Z" fill="#e8695a" />
    <circle cx="25.4" cy="24" r="3" fill="#cde6f5" />
  </Doodle>
);

/** 빛. 반짝이는 빛 덩어리가 꼬리를 끌며 날아간다 */
export const LightIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M3 19.4h12M1.6 24h14M3.4 28.6h12" stroke="#e0a400" strokeWidth={2.2} opacity={0.6} />
    <path d="M30 6.4v5M30 36.6v5M14.4 24h-1M45.4 24h-4.6M19.2 13.2l3.4 3.4M40.8 34.8l-3.4-3.4M40.8 13.2l-3.4 3.4M19.2 34.8l3.4-3.4" stroke="#e0a400" strokeWidth={2.4} />
    <path d="M30 14.8c5.2-.2 9.4 4 9.4 9.2 0 5.2-4.2 9.4-9.4 9.4-5.2 0-9.4-4-9.4-9.2 0-5.4 4-9.2 9.4-9.4Z" fill="#f6cf5f" />
    <path d="M26.4 20.8c.8-1.2 2-2 3.4-2.2" stroke="#ffffff" strokeWidth={2} />
  </Doodle>
);

/** 부스터 불꽃. 오른쪽으로 가는 것의 꼬리에 붙게 왼쪽으로 뻗는다 */
export const BoostFlameIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M44 12C34 12 28 15 22 18c4 0 5 2 2 3-8 0-15 1-21 3 6 2 13 3 21 3 3 1 2 3-2 3 6 3 12 6 22 6 4-6 4-18 0-24Z" fill="#f08a3c" strokeWidth={2.2} />
    <path d="M44 18c-6 0-11 2-16 3.5-4 1-8 1.8-12 2.5 4 .7 8 1.5 12 2.5 5 1.5 10 3.5 16 3.5 2-4 2-8 0-12Z" fill="#f6cf5f" stroke="none" />
  </Doodle>
);

export const TRAVELER_ICONS: Record<TTravelerId, TIcon> = {
  turtle: TurtleIcon,
  rabbit: RabbitIcon,
  bolt: SprinterIcon,
  pigeon: PigeonIcon,
  eagle: EagleIcon,
  train: TrainIcon,
  plane: PlaneIcon,
  rocket: RocketIcon,
  light: LightIcon,
};
