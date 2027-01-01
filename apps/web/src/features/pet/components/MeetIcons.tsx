import { Doodle, INK } from "./PetIcons";

interface IIconProps {
  className?: string;
}

const SKIN = "#ffe3cf";
const HAND =
  "M17.2 43 14.6 33c-1.6-2.8-4.6-6-6.6-8.6-1.6-2.2.8-4.6 3-3.2 1.6 1 3 2.6 4 4L14.4 14c0-3.6 5.6-3.6 5.6 0l.2 8 .2-11c0-3.6 5.8-3.6 5.8 0v11l.4-9c.2-3.4 5.6-3.2 5.4.2l-.2 9.8.6-5.4c.2-3.2 5-3 4.8.2L36.4 31c-.4 5-1.6 8.8-3.4 12Z";

/** 만나기. 나란히 선 두 얼굴과 그 사이의 하트 */
export const MeetIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M6.4 41.2c.6-5.4 3.8-8.6 8.4-8.6s7.8 3.2 8.4 8.6" fill="#8fb4e3" />
    <path d="M24.8 41.2c.6-5.4 3.8-8.6 8.4-8.6s7.8 3.2 8.4 8.6" fill="#f7b2c4" />
    <circle cx="14.8" cy="23.4" r="7.2" fill={SKIN} />
    <circle cx="33.2" cy="23.4" r="7.2" fill={SKIN} />
    <path d="M24 13c-2.4-1.7-4.2-3.3-4.2-5.3 0-1.3 1-2.3 2.2-2.3.9 0 1.6.5 2 1.5.4-1 1.1-1.5 2-1.5 1.2 0 2.2 1 2.2 2.3 0 2-1.8 3.6-4.2 5.3Z" fill="#e8695a" strokeWidth={2} />
  </Doodle>
);

/** 사진첩. 겹쳐 놓은 사진 두 장과 하트 */
export const AlbumIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M17.6 9.4 38 6.6c1-.1 1.8.5 2 1.5l3.2 22.6c.1 1-.5 1.8-1.5 2L21.4 35.4Z" fill="#f7b2c4" />
    <path d="M6.8 12.8c6.8-.6 13.8-.6 20.8 0 1 .1 1.6.7 1.7 1.7.6 8.2.6 16.4 0 24.6-.1 1-.7 1.6-1.7 1.7-7 .6-14 .6-20.8 0-1-.1-1.6-.7-1.7-1.7-.6-8.2-.6-16.4 0-24.6.1-1 .7-1.6 1.7-1.7Z" fill="#fffdf4" />
    <path d="M9 17.2h16.4v15.4H9Z" fill="#cfe6f7" strokeWidth={2} />
    <path d="M17.2 29.6c-3-2-5.2-3.9-5.2-6.4 0-1.6 1.1-2.7 2.5-2.7 1.2 0 2.2.7 2.7 2 .5-1.3 1.5-2 2.7-2 1.4 0 2.5 1.1 2.5 2.7 0 2.5-2.2 4.4-5.2 6.4Z" fill="#e8695a" strokeWidth={1.8} />
  </Doodle>
);

/** 말하기. 점 세 개가 든 말풍선 */
export const TalkIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M24 8.2c9.8-.2 17.2 5.4 17.2 12.8 0 7.2-7.2 12.8-16.6 13-1.6 0-3.2-.2-4.6-.4l-6.6 5c-.8.6-1.8 0-1.6-1l1-5.6C8.6 29.6 6.8 25.6 6.8 21 7 13.8 14.2 8.4 24 8.2Z" fill="#ffffff" />
    <circle cx="16.8" cy="21.2" r="1.9" fill={INK} stroke="none" />
    <circle cx="24" cy="21.2" r="1.9" fill={INK} stroke="none" />
    <circle cx="31.2" cy="21.2" r="1.9" fill={INK} stroke="none" />
  </Doodle>
);

/** 표현. 활짝 웃는 얼굴 */
export const EmoteIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <circle cx="24" cy="24" r="15.6" fill="#f6cf5f" />
    <path d="M18 19.8v2.8M30 19.8v2.8" strokeWidth={3} />
    <path d="M16.8 27.4c2 3.8 4.4 5.4 7.2 5.4s5.2-1.6 7.2-5.4Z" fill="#ffffff" />
  </Doodle>
);

/** 인사. 흔드는 손 */
export const WaveIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d={HAND} fill={SKIN} />
    <path d="M5.6 14.6c.4-2.6 1.6-4.8 3.6-6.4M42.6 15c-.2-2.4-1.2-4.6-3-6.4" strokeWidth={2} />
  </Doodle>
);

/** 폴짝. 뛰어오른 토끼와 바닥에 남은 그림자 */
export const HopIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <ellipse cx="24" cy="42.4" rx="10.4" ry="2.4" fill="#d9b48c" stroke="none" />
    <path d="M17.6 16.4c-3.4-5.6-4-11-1.4-12.4 2.6-1.2 5.8 3.2 6.6 10.4Z" fill="#fff7ee" />
    <path d="M30.4 16.4c3.4-5.6 4-11 1.4-12.4-2.6-1.2-5.8 3.2-6.6 10.4Z" fill="#fff7ee" />
    <path d="M18.6 13.4c-1.4-3-1.8-5.4-1-6.2M29.4 13.4c1.4-3 1.8-5.4 1-6.2" stroke="#f7a9bd" strokeWidth={2.4} />
    <ellipse cx="17.4" cy="35.2" rx="4" ry="2.8" fill="#fff7ee" />
    <ellipse cx="30.6" cy="35.2" rx="4" ry="2.8" fill="#fff7ee" />
    <path d="M24 13c7.6 0 13 5 13 11.8S31.6 36 24 36s-13-4.4-13-11.2S16.4 13 24 13Z" fill="#fff7ee" />
    <circle cx="19" cy="23.6" r="1.8" fill={INK} stroke="none" />
    <circle cx="29" cy="23.6" r="1.8" fill={INK} stroke="none" />
    <ellipse cx="15.4" cy="27.6" rx="2.4" ry="1.5" fill="#f7a9bd" stroke="none" />
    <ellipse cx="32.6" cy="27.6" rx="2.4" ry="1.5" fill="#f7a9bd" stroke="none" />
    <path d="M22.2 27.2c.6 1 1.2 1.2 1.8.2.6 1 1.2.8 1.8-.2" strokeWidth={1.8} />
  </Doodle>
);

/** 춤. 이어진 음표 둘 */
export const DanceIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M18.6 34V13.4l17-3.6v20.4M18.6 19.6l17-3.6" />
    <ellipse cx="14.4" cy="34.4" rx="4.4" ry="3.4" fill="#b7a3e3" />
    <ellipse cx="31.4" cy="30.6" rx="4.4" ry="3.4" fill="#b7a3e3" />
  </Doodle>
);

/** 하트 날리기 */
export const HeartEmoteIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M24 39c-8.2-5.6-14.2-10.8-14.2-17.6 0-4.4 3-7.4 6.8-7.4 3.2 0 5.8 2.2 7.4 5.6 1.6-3.4 4.2-5.6 7.4-5.6 3.8 0 6.8 3 6.8 7.4 0 6.8-6 12-14.2 17.6Z" fill="#e8695a" />
    <path d="M16.4 18.4c-1.2-.2-2.2.6-2.4 2" stroke="#ffffff" strokeWidth={2} />
    <path d="M39.4 6.4v4.4M37.2 8.6h4.4" strokeWidth={2} />
  </Doodle>
);

/** 신나. 반짝이는 별 */
export const CheerIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M24 7.2l4.6 10.4 11.2 1.2-8.4 7.6 2.4 11.2L24 31.8l-9.8 5.8 2.4-11.2-8.4-7.6 11.2-1.2Z" fill="#f6cf5f" />
    <path d="M40.4 31.4v4M38.4 33.4h4M7.4 7.6v3.6M5.6 9.4h3.6" strokeWidth={2} />
  </Doodle>
);

/** 하이파이브. 마주친 두 손바닥 */
export const FiveIcon = ({ className }: IIconProps) => {
  const palm = "M6.6 42 9 30.2c.6-3-.4-7.2 0-10.6.3-2.6 3.8-2.4 4 .2l.4 5.4 1.4-12.6c.3-2.8 4.2-2.4 4 .4l-.6 12.2 3.2 1.2c1.8.7 2.4 2.4 1.9 4.4L20.8 42Z";
  return (
    <Doodle className={className}>
      <path d={palm} fill={SKIN} />
      <path d={palm} fill={SKIN} transform="translate(48 0) scale(-1 1)" />
      <path d="M24 5.6v4.8M18.2 7.2l1.4 3.6M29.8 7.2l-1.4 3.6" strokeWidth={2} />
    </Doodle>
  );
};

/** 손잡기. 맞잡은 두 손과 하트 */
export const HoldIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M4.8 34.8c5.2-.8 9.6-3.4 13-7.4 1.6-1.9 4.2-2.1 6.1-.6l6.4 5.1c1.5 1.2 1.5 3.3 0 4.5-1.2 1-3 1-4.2 0l-3.4-2.8" fill={SKIN} />
    <path d="M43.2 34.8c-5.2-.8-9.6-3.4-13-7.4-1.6-1.9-4.2-2.1-6.1-.6l-4.9 4.1c-1.5 1.2-1.3 3.2.2 4.2 1.2.8 2.8.6 3.8-.4l3-2.8" fill={SKIN} />
    <path d="M24 18.2c-2.8-1.9-4.8-3.8-4.8-6.1 0-1.5 1.1-2.6 2.5-2.6 1 0 1.9.6 2.3 1.7.4-1.1 1.3-1.7 2.3-1.7 1.4 0 2.5 1.1 2.5 2.6 0 2.3-2 4.2-4.8 6.1Z" fill="#e8695a" strokeWidth={2} />
  </Doodle>
);

/** 장소 목록. 접힌 지도와 핀 */
export const MapIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M6.8 13.2 17.6 9.4l12.8 4.2 10.8-3.8v25.4l-10.8 3.8-12.8-4.2L6.8 38.6Z" fill="#cfe9c0" />
    <path d="M17.6 9.4v25.4M30.4 13.6V39" strokeWidth={2} />
    <path d="M24 27.2c-3-3.6-4.6-6.1-4.6-8.4a4.6 4.6 0 0 1 9.2 0c0 2.3-1.6 4.8-4.6 8.4Z" fill="#e8695a" strokeWidth={2.2} />
  </Doodle>
);

/** 보러 가기. 상대가 있는 곳에 꽂힌 하트 핀과 그리로 난 길 */
export const FollowIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M7 40.6c5.4.6 8.6-.4 10.4-3.2" strokeDasharray="3.6 3.8" />
    <path d="M28 38.4c-7.2-8.4-11-14.2-11-19.6a11 11 0 0 1 22 0c0 5.4-3.8 11.2-11 19.6Z" fill="#e8695a" />
    <path d="M28 25.4c-3.8-2.7-6-4.8-6-7.6 0-1.9 1.4-3.3 3.1-3.3 1.3 0 2.3.7 2.9 2 .6-1.3 1.6-2 2.9-2 1.7 0 3.1 1.4 3.1 3.3 0 2.8-2.2 4.9-6 7.6Z" fill="#fffdf4" strokeWidth={2} />
  </Doodle>
);

/** 부르기. 울리는 종 */
export const BellIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M24 9c-6 0-10 4.4-10 10.4V26l-3.4 6.2c-.5 1 .1 2 1.2 2h24.4c1.1 0 1.7-1 1.2-2L34 26v-6.6C34 13.4 30 9 24 9Z" fill="#f6cf5f" />
    <path d="M20.4 37.8c.6 1.8 1.8 2.8 3.6 2.8s3-1 3.6-2.8M24 5.8V9" />
    <path d="M7 17c.4-3 1.6-5.4 3.6-7.4M41 17c-.4-3-1.6-5.4-3.6-7.4" strokeWidth={2} />
  </Doodle>
);

/** 미니게임. 점이 다섯 개인 주사위 */
export const MinigameIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M13.4 8.6c7-.6 14.2-.6 21.2 0 2.6.2 4.6 2.2 4.8 4.8.6 7 .6 14.2 0 21.2-.2 2.6-2.2 4.6-4.8 4.8-7 .6-14.2.6-21.2 0-2.6-.2-4.6-2.2-4.8-4.8-.6-7-.6-14.2 0-21.2.2-2.6 2.2-4.6 4.8-4.8Z" fill="#ffffff" />
    {[[17, 17], [31, 17], [17, 31], [31, 31]].map(([x, y]) => (
      <circle key={`${x},${y}`} cx={x} cy={y} r="2.6" fill={INK} stroke="none" />
    ))}
    <circle cx="24" cy="24" r="3" fill="#e8695a" stroke="none" />
  </Doodle>
);

/** 카드 뒤집기. 겹친 카드 두 장과 하트 */
export const CardsIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M10.6 12.4 25 8.6c1.4-.4 2.6.4 3 1.8l5.6 21c.4 1.4-.4 2.6-1.8 3l-14.4 3.8c-1.4.4-2.6-.4-3-1.8l-5.6-21c-.4-1.4.4-2.6 1.8-3Z" fill="#f7b2c4" />
    <path d="M23.4 14.6h14.8c1.4 0 2.4 1 2.4 2.4v21.6c0 1.4-1 2.4-2.4 2.4H23.4c-1.4 0-2.4-1-2.4-2.4V17c0-1.4 1-2.4 2.4-2.4Z" fill="#ffffff" />
    <path d="M30.8 33.4c-3.8-2.6-6-4.8-6-7.6 0-1.8 1.4-3.2 3-3.2 1.2 0 2.4.8 3 2.2.6-1.4 1.8-2.2 3-2.2 1.6 0 3 1.4 3 3.2 0 2.8-2.2 5-6 7.6Z" fill="#e8695a" strokeWidth={2} />
  </Doodle>
);

/** 오목. 줄 위에 놓인 검은 돌과 흰 돌 */
export const OmokIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M9 8.4h30c.6 0 .8.4.8 1v29c0 .6-.4 1-1 1H9.2c-.6 0-1-.4-1-1v-29c0-.6.2-1 .8-1Z" fill="#f0d3a2" />
    <path d="M8.4 17h31M8.4 31h31M17 8.6v30.6M31 8.6v30.6" strokeWidth={1.6} opacity={0.6} />
    <circle cx="17" cy="31" r="5.4" fill={INK} />
    <circle cx="24" cy="24" r="5.4" fill={INK} />
    <circle cx="31" cy="31" r="5.4" fill="#ffffff" />
    <circle cx="31" cy="17" r="5.4" fill={INK} />
  </Doodle>
);

/** 사목. 구멍 뚫린 판에 쌓인 빨강과 노랑 */
export const FourIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M9 12.4h30c1.4 0 2.4 1 2.4 2.4v22c0 1.4-1 2.4-2.4 2.4H9c-1.4 0-2.4-1-2.4-2.4v-22c0-1.4 1-2.4 2.4-2.4Z" fill="#8fb4e3" />
    <circle cx="14.6" cy="20.4" r="4" fill="#fffaf3" strokeWidth={2} />
    <circle cx="24" cy="20.4" r="4" fill="#f6cf5f" strokeWidth={2} />
    <circle cx="33.4" cy="20.4" r="4" fill="#fffaf3" strokeWidth={2} />
    <circle cx="14.6" cy="31.2" r="4" fill="#e8695a" strokeWidth={2} />
    <circle cx="24" cy="31.2" r="4" fill="#e8695a" strokeWidth={2} />
    <circle cx="33.4" cy="31.2" r="4" fill="#f6cf5f" strokeWidth={2} />
  </Doodle>
);

const FIST = "M12.2 27.4c-1.8-6.2-.8-12.4 3-13.8 1.8-.6 3.4 0 4.3 1.4.8-1.8 2.4-2.7 4.3-2.4 1.6.2 2.8 1.1 3.4 2.5 1-1.2 2.5-1.6 4-1.1 1.7.5 2.7 1.8 2.9 3.5 3.3.3 4.7 3.6 4.1 8.6-.6 5.2-2.8 9-5.6 11.2v5.7H17.6v-5.5c-2.6-2.2-4.3-5.8-5.4-10.1Z";
const SCISSORS = "M15.6 26.4 11.4 9.8c-.9-3.7 4.3-5.2 5.5-1.6l5.2 14 2.3-15c.6-3.8 6.2-3 5.8.9l-1.4 14.7c3.7-.5 6.5 1.3 6.8 4.6.5 5.3-1.4 9.4-4.2 11.9V43H17.6v-4.1c-3-2.6-4.4-8.2-2-12.5Z";

/** 가위바위보에서 낸 손. 번호는 pickGame.ts의 HANDS와 같다 */
const HANDS = [
  <>
    <path d={SCISSORS} fill={SKIN} />
    <path d="M28.8 22.8c-2.4.4-3.5 1.9-3.2 4M15.4 27.4c3.2-1.5 7.4-1.9 10.6-.7 2.6 1 2.2 4.4-.6 4.7-2.5.3-4.3 1-5.3 3" strokeWidth={2.2} />
  </>,
  <>
    <path d={FIST} fill={SKIN} />
    <path d="M19.5 15c.7 2.7.7 5.3.1 7.9M27.2 15.1c.6 2.6.6 5.2.1 7.7M34.1 17.5c.3 1.9.2 3.7-.2 5.4M12.5 27.6c4.2-3 9.4-4.1 14.2-3.2 2.9.6 2.9 4.5 0 5-2.9.5-5.5.9-7 2.9" strokeWidth={2.2} />
  </>,
  <path d={HAND} fill={SKIN} />,
];

export const HandIcon = ({ hand, className }: IIconProps & { hand: number }) => <Doodle className={className}>{HANDS[hand]}</Doodle>;

/** 가위바위보. 가위를 낸 손과 주먹 */
export const RpsIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <g transform="translate(-3.4 1.4) rotate(-10 24 24) scale(.74)" strokeWidth={3.4}>
      {HANDS[0]}
    </g>
    <g transform="translate(18.6 11.2) rotate(8 24 24) scale(.68)" strokeWidth={3.6}>
      {HANDS[1]}
    </g>
  </Doodle>
);

/** 이심전심. 반쪽씩 색이 다른 하트 */
export const SameIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M24 41C14.6 34.6 7.4 28.4 7.4 20.4c0-5 3.5-8.6 8-8.6 3.7 0 6.8 2.4 8.6 6.4Z" fill="#f7b2c4" />
    <path d="M24 41c9.4-6.4 16.6-12.6 16.6-20.6 0-5-3.5-8.6-8-8.6-3.7 0-6.8 2.4-8.6 6.4Z" fill="#8fb4e3" />
    <path d="M24 4.6v3.6M15.6 5.8l1.4 2.8M32.4 5.8 31 8.6" strokeWidth={2} />
  </Doodle>
);
