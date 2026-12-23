import type { TTravelerId } from "@/features/map/travel";
import { Doodle, INK } from "@/features/pet/components/PetIcons";

export type TIcon = ({ className }: { className?: string }) => React.JSX.Element;

// 지도 위를 오른쪽으로 달려가게 모두 오른쪽을 보고 있다. 상대가 왼쪽에 있으면 지도 화면이 좌우로 뒤집는다.

/** 상대방 찾아가기. 오른쪽을 보고 선 빨간 운동화에 흰 밑창과 끈을 그렸다 */
export const SneakerIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M6.8 33c-.6-6.4.2-12.4 2.6-17.4 1-2 3.4-2.4 5-1l4 3.8c1.6 1.4 3.8 1.6 5.6.4l1.8-1.2c3.6 4 8.8 6.8 14 8 2.8.6 4.8 3.2 4.8 6Z" fill="#e8695a" />
    <path d="M5 33.2h38.8c1.6 0 2.6 1.2 2.6 2.8 0 2-1.4 3.8-3.4 3.8H7.4c-1.8 0-3.2-1.6-3.2-3.6 0-1.4.4-3 .8-3Z" fill="#fffdf8" />
    <path d="M16.8 22.4l3.6-2.8M20.6 25.4l3.6-2.8M24.6 27.8l3.2-2.6" stroke="#fffdf8" strokeWidth={2.6} />
    <path d="M37 26.6c-1.2 1.8-1.4 4-.8 6.2" />
    <path d="M9.4 15.6 8 11.4" />
  </Doodle>
);

/** 지도에서 운명의 실을 켜고 끄는 칩. 두 사람의 점을 빨간 실이 잇는다 */
export const ThreadIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M10.4 35.6c1-11.4 9.4-3.6 14-10.8 3.6-5.6 5.4-10.8 13-13" stroke="#d2453b" strokeWidth={4} />
    <circle cx="10" cy="36.6" r="5.4" fill="#f08fa4" />
    <circle cx="38" cy="11.4" r="5.4" fill="#8fb7ee" />
  </Doodle>
);

/** 지도에 꽂는 깃발. 천은 깃발 색으로 칠한다 */
export const FlagIcon = ({ className, color = "#e8695a" }: { className?: string; color?: string }) => (
  <Doodle className={className}>
    <path d="M13.2 9.4c4.6-2.6 8.6 1.4 13.4-.2 3.2-1 6.2-1.8 9.6-.6-.4 5.2-.4 10.2 0 15.4-3.4-1.2-6.4-.4-9.6.6-4.8 1.6-8.8-2.4-13.4.2Z" fill={color} />
    <path d="M13 6.4v36.4" strokeWidth={3} />
    <path d="M7.6 43h10.8" />
  </Doodle>
);

/** 지도 검색창 오른쪽의 깃발 색 정하기 버튼. 깃발 오른쪽 아래에 톱니바퀴를 겹쳐 그린다 */
export const FlagGearIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path d="M11.2 8.4c4.4-2.4 8.2 1.4 12.8-.2 3-1 6-1.8 9.2-.6-.4 5-.4 9.8 0 14.8-3.2-1.2-6.2-.4-9.2.6-4.6 1.6-8.4-2.2-12.8.2Z" fill="#e8695a" />
    <path d="M11 5.4v35.4" strokeWidth={3} />
    <path d="M6 41h10" />
    <path d="M33 23.6v18.8M23.6 33h18.8M26.4 26.4l13.2 13.2M39.6 26.4 26.4 39.6" strokeWidth={5} />
    <circle cx="33" cy="33" r="7" fill="#f6cf5f" />
    <circle cx="33" cy="33" r="2.2" fill="#fffdf8" strokeWidth={2} />
  </Doodle>
);

/** 지도에 두 사람이 등록한 곳. 벽은 흰색이고 지붕과 문만 그 사람 색으로 칠한다 */
export const HomeIcon = ({ className, color }: { className?: string; color: string }) => (
  <Doodle className={className}>
    <path d="M31.5 9.5v7.5l5 4.2V9.5Z" fill="#fffdf8" />
    <path d="M11 22.5V40c0 1.4.8 2.2 2.2 2.2h21.6c1.4 0 2.2-.8 2.2-2.2V22.5" fill="#fffdf8" />
    <path d="M5.4 24.4 24 8.2l18.6 16.2Z" fill={color} />
    <path d="M20.2 42.2v-8.4c0-2.2 1.6-3.6 3.8-3.6s3.8 1.4 3.8 3.6v8.4" fill={color} />
  </Doodle>
);

/** 지도 왼쪽 아래의 내 위치 버튼. 과녁처럼 가운데를 가리키는 표시 */
export const LocateIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <circle cx="24" cy="24" r="12.4" fill="#fffdf8" />
    <path d="M24 5.6v6M24 36.4v6M5.6 24h6M36.4 24h6" strokeWidth={3} />
    <circle cx="24" cy="24" r="4.6" fill="#3b82f6" />
  </Doodle>
);

/** 지도의 위치 공유 버튼. 공유하지 않을 때는 빨간 대각선을 긋는다 */
export const EyeIcon = ({ className, isSlashed }: { className?: string; isSlashed: boolean }) => (
  <Doodle className={className}>
    <path d="M5 24C11 14 17 11 24 11S37 14 43 24C37 34 31 37 24 37S11 34 5 24Z" fill="#fffdf8" />
    <circle cx="24" cy="24" r="6.4" fill={isSlashed ? "#8a857c" : "#3b82f6"} />
    {isSlashed && <path d="M9 40L39 8" stroke="#d2453b" strokeWidth={4.4} />}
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

// 조각을 움직이는 몸짓은 index.css의 traveler-*에 있다. 움직이지 않을 때의 모습이 위젯 그림과 동작 줄이기에서 보이는 모습이다.
const delay = (seconds: number) => ({ animationDelay: `${seconds}s` });
const beat = (seconds: number) => ({ animationDuration: `${seconds}s` });

/** 거북이. 초록 등딱지를 지고 엉금엉금 */
export const TurtleIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <g className="traveler-part traveler-peek">
      <path d="M35.6 28.6c1.4-3.6 3.4-6 6.4-6 2.6 0 4 2 3.8 4.2-.2 2.4-2.2 3.8-4.8 3.8h-5.4" fill="#c9e3a5" />
      <circle cx="41.8" cy="25.8" r="1.1" fill={INK} stroke="none" />
    </g>
    <path className="traveler-part traveler-step" d="M10.6 31.4v4.4c0 1 .8 1.6 1.8 1.6h2.4c1 0 1.6-.8 1.6-1.6v-4.2" fill="#c9e3a5" />
    <path className="traveler-part traveler-step" style={delay(-0.9)} d="M28.6 31.4v4.4c0 1 .8 1.6 1.8 1.6h2.4c1 0 1.6-.8 1.6-1.6v-4.2" fill="#c9e3a5" />
    <path d="M6.6 30.4l-3.4 1.8" />
    <path d="M6.8 31.4c-.4-9.4 7-17 16.6-17.2 9.6-.2 15.6 7.6 15 17.2Z" fill="#7fb069" />
    <path d="M14.2 31l2.4-7.6 6.6-3.8 6.8 3.6 2.6 7.8M16.6 23.4l13.4.2M23.2 19.6v-5" strokeWidth={2} opacity={0.55} />
  </Doodle>
);

// 흰 속살에 검은 테두리를 두른 다리 마디. 테두리를 먼저 다 그리고 속살을 덮어서, 마디가 이어지는 곳에는 선이 남지 않는다.
const OUTLINE = 5.2;
type TLegPass = "outline" | "fill";
const legStroke = (pass: TLegPass, width: number) => (pass === "outline" ? { stroke: INK, strokeWidth: width + OUTLINE } : { stroke: "#ffffff", strokeWidth: width });

/** 토끼 뒷다리의 무릎 아래. 정강이는 무릎에서, 길고 납작한 발은 발꿈치에서 접힌다 */
const RabbitShin = ({ pass, style }: { pass: TLegPass; style?: React.CSSProperties }) => (
  <g transform="translate(0 6)">
    <g className="traveler-joint traveler-rabbit-shin" style={style} transform="rotate(15)">
      <path d="M0 0v6" {...legStroke(pass, 2.6)} />
      <g transform="translate(0 6)">
        <path className="traveler-joint traveler-rabbit-foot" style={style} transform="rotate(-10)" d="M0 0v6" {...legStroke(pass, 2.2)} />
      </g>
    </g>
  </g>
);

/** 토끼 뒷다리. 앉으면 허벅지는 앞으로, 정강이는 뒤로, 발은 다시 앞으로 접혀 Z 모양이 되고, 뛰면 뒤로 쭉 펴진다 */
const RabbitHindLeg = ({ at, hasHaunch, style }: { at: string; hasHaunch?: boolean; style?: React.CSSProperties }) => (
  <g transform={`translate(${at})`}>
    <g className="traveler-joint traveler-rabbit-thigh" style={style} transform="rotate(40)">
      <RabbitShin pass="outline" style={style} />
      <RabbitShin pass="fill" style={style} />
      {/* 허벅지는 엉덩이 쪽이 몸통에 녹아들게 위를 열어 둔 둥근 살덩이로 그린다. */}
      {hasHaunch && <path d="M-4.6.4c-.6 4.6 1.4 8.4 4.6 8.6 3.2-.2 5.2-4 4.6-8.6" fill="#ffffff" />}
    </g>
  </g>
);

/** 토끼 앞다리. 어깨와 팔꿈치에서 접힌다 */
const RabbitForeLeg = ({ at, style }: { at: string; style?: React.CSSProperties }) => (
  <g transform={`translate(${at})`}>
    {(["outline", "fill"] as const).map(pass => (
      <g key={pass} className="traveler-joint traveler-rabbit-arm" style={style} transform="rotate(-50)">
        <path d="M0 0v4.6" {...legStroke(pass, 2.4)} />
        <g transform="translate(0 4.6)">
          <path className="traveler-joint traveler-rabbit-paw" style={style} transform="rotate(-5)" d="M0 0v5.2" {...legStroke(pass, 2.2)} />
        </g>
      </g>
    ))}
  </g>
);

/** 토끼. 뒷다리로 땅을 밀어 몸을 쭉 펴고 날았다가, 앞발로 딛고 뒷발을 앞으로 당겨 웅크리는 흰 토끼 */
export const RabbitIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <g className="traveler-part traveler-hop">
      {/* 뒷다리를 뒤로 뻗어도 그림 밖으로 나가지 않게 몸을 오른쪽에 둔다. */}
      <g transform="translate(2.6 0)">
        <RabbitHindLeg at="16 25.8" style={delay(-0.04)} />
        <RabbitForeLeg at="29 27.8" style={delay(-0.04)} />
        <circle cx="6.6" cy="24.6" r="2.8" fill="#ffffff" />
        <RabbitForeLeg at="27.6 28.6" />
        <path className="traveler-part traveler-stretch" d="M8.2 26.4c.6-5 6.2-8.2 13-8.2 4 0 7.2 1.2 9.2 3.4 1.4 2.6 1.2 5.6-.4 8-2 2.8-5.8 4.2-10.6 4.2-6.6 0-12-2.2-11.2-7.4Z" fill="#ffffff" />
        <RabbitHindLeg at="14.5 26.5" hasHaunch />
        <g className="traveler-part traveler-ear">
          <path d="M35.6 16c-.2-4.6 1.2-8.6 3.6-10 1.8 2 1.4 6.4-.4 10.4" fill="#ffffff" />
          <path d="M31.6 17.2c-2.2-4.4-2.6-9.6-.6-12.4 2.8 1.2 4.4 5.6 4.2 11" fill="#ffffff" />
          <path d="M32 13.6c-.8-2.2-1-4-.6-5.6" stroke="#ffb3b8" strokeWidth={1.8} />
        </g>
        <path d="M29.2 23c-.4-4 2.4-7 6.4-7.2 3.8-.2 7 2.2 7.6 5.4.4 3-1.8 5.4-5.2 6.2-4 1-8.4-.6-8.8-4.4Z" fill="#ffffff" />
        <circle cx="37.4" cy="20.2" r="1.2" fill={INK} stroke="none" />
        <ellipse cx="35.4" cy="24.2" rx="1.8" ry="1.1" fill="#ffb3b8" stroke="none" />
        <ellipse cx="41.4" cy="21.4" rx="1.1" ry="0.9" fill="#f08fa4" stroke="none" />
        <path d="M41 23.4c-.6.8-1.6 1.2-2.6 1" strokeWidth={1.6} />
      </g>
    </g>
  </Doodle>
);

// 달리기 한 바퀴(두 걸음)에 걸리는 시간(초). index.css의 traveler-leg-*, traveler-arm-*, traveler-stride와 맞춘다.
const RUN = 0.5;

interface ILimbProps {
  /** 엉덩이나 어깨의 자리 */
  at: string;
  motion: "leg" | "arm";
  /** 위 마디와 아래 마디의 길이 */
  upper: number;
  lower: number;
  foot?: number;
  /** 움직이지 않을 때 두 관절의 각도. 위젯 그림과 동작 줄이기에서 이 자세로 보인다 */
  rest: [number, number];
  /** 반 바퀴 늦게 움직이는 반대쪽 팔다리 */
  isLate?: boolean;
}

/** 관절 둘로 접히는 팔다리. 관절이 좌표의 원점에 오게 옮겨 놓고 아래로 뻗게 그려서, 돌리기만 하면 그 관절에서 돈다 */
const Limb = ({ at, motion, upper, lower, foot, rest, isLate }: ILimbProps) => {
  const style = isLate ? delay(-RUN / 2) : undefined;
  return (
    <g transform={`translate(${at})`}>
      <g className={`traveler-joint traveler-${motion}-upper`} style={style} transform={`rotate(${rest[0]})`}>
        <path d={`M0 0v${upper}`} />
        <g transform={`translate(0 ${upper})`}>
          <path className={`traveler-joint traveler-${motion}-lower`} style={style} transform={`rotate(${rest[1]})`} d={`M0 0v${lower}${foot ? `h${foot}` : ""}`} />
        </g>
      </g>
    </g>
  );
};

const HIP = "23.2 27.8";
const SHOULDER = "28.4 17.6";

/** 우사인 볼트. 노란 운동복을 입고 번개처럼 달리는 사람. 팔다리가 관절에서 접히며 달리기 한 바퀴를 돈다 */
export const SprinterIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path className="traveler-part traveler-streak" d="M3 17.6h7" strokeWidth={2.2} opacity={0.45} />
    <path className="traveler-part traveler-streak" style={delay(-0.17)} d="M1.8 23.6h8.6" strokeWidth={2.2} opacity={0.45} />
    <path className="traveler-part traveler-streak" style={delay(-0.34)} d="M4 29.6h6" strokeWidth={2.2} opacity={0.45} />
    <g className="traveler-part traveler-stride">
      <Limb at={SHOULDER} motion="arm" upper={6.2} lower={5.6} rest={[47, -81]} isLate />
      <Limb at={HIP} motion="leg" upper={8.4} lower={8.4} foot={3} rest={[-62, 30]} isLate />
      <path d="M29.6 15.4l-6.4 12.4" />
      <Limb at={HIP} motion="leg" upper={8.4} lower={8.4} foot={3} rest={[48, 8]} />
      <path d="M27.6 14.2l4.4 1.8-6.2 12.4-4.4-1.8Z" fill="#f6cf5f" />
      <Limb at={SHOULDER} motion="arm" upper={6.2} lower={5.6} rest={[-42, -95]} />
      <circle cx="32.4" cy="9.6" r="4.4" fill="#8a5a3c" />
    </g>
    <path className="traveler-part traveler-flicker" d="M45 19.6l-3.8 6h3.8l-3 6.4" stroke="#e0a400" strokeWidth={2.4} />
  </Doodle>
);

// 새는 옆모습이라 먼 쪽 날개를 몸보다 먼저, 가까운 쪽 날개를 맨 나중에 그려서 양쪽 날개가 몸 앞뒤로 겹쳐 보이게 한다.

/** 비둘기. 빨간 실에 편지를 매달고 날개를 파닥이는 회색 비둘기 */
export const PigeonIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <g className="traveler-part traveler-bob" style={beat(0.4)}>
      <path className="traveler-part traveler-flap" style={beat(0.4)} d="M19.8 22.6c-.4-6.6 2-12.4 6.8-17.2 3.8 3.8 5.6 8.6 5.2 13.8" fill="#76879b" />
      <path d="M4 25.4l4.6 1c3-3.6 8.6-5.6 14.6-5.6 2.6 0 4.8-1 6-3.2 1-4 3.6-6.6 7.2-6.6 3.4 0 6 2.6 6 6 0 2.6-1.4 4.6-3.6 5.4-.2 7.6-6 13.6-14.4 14-5.8.2-10.6-1.6-13.6-4.6L4.6 32l2-3.2Z" fill="#c3ccd6" />
      <path d="M41.8 14.8l5.2 2.8-5.4 2.2" fill="#f0a04b" strokeWidth={2.2} />
      <circle cx="38" cy="15.6" r="1.1" fill={INK} stroke="none" />
      <path d="M31.4 20.6c2 1.8 4.6 2.6 7.2 2" stroke="#7fb069" strokeWidth={2.4} />
      <g className="traveler-part traveler-swing">
        <path d="M29.6 35.6l1.6 3" stroke="#d2453b" strokeWidth={2} />
        <path d="M26.6 38.6h11v7h-11Z" fill="#ffffff" strokeWidth={2} />
        <path d="M26.6 38.6l5.5 3.8 5.5-3.8" strokeWidth={1.8} />
      </g>
      <g className="traveler-part traveler-flap-near" style={beat(0.4)}>
        <path d="M12.2 27.2c-1.4-7.4-.2-14.4 4-20.6 5.4 4.6 8.8 11.4 9.4 19-3.4 4-9.6 4.6-13.4 1.6Z" fill="#8fa0b3" />
        <path d="M17.2 13.4c1.6 3.6 2.2 7.4 1.8 11.2" strokeWidth={1.8} opacity={0.45} />
      </g>
    </g>
  </Doodle>
);

/** 독수리. 머리와 꽁지가 흰 흰머리수리가 큰 날개를 천천히 친다 */
export const EagleIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <g className="traveler-part traveler-bob" style={beat(1.1)}>
      <path d="M10.6 25.6l-7.2-1.6 1.2 4.6-1.6 4.4 7.6-.6" fill="#ffffff" />
      <path className="traveler-part traveler-flap" style={beat(1.1)} d="M20.6 23C18.6 16.6 19 10 22 4.6l2.8 4.2 2.6-4.6 2 5 3.4-3.6c2.4 4.6 3.2 9.6 2.2 14.6" fill="#553422" />
      <path d="M9.8 25.4c6.6-3 14.2-4.2 20.6-3.6l2 8.4c-6.4 4.4-16 5-22.8 2.2Z" fill="#8a5a3c" />
      <path d="M29.8 21.6c.2-4.4 3.4-7.6 7.4-7.6 3.4 0 6 2.4 6 5.8 0 4.4-3.4 8-8 8.6l-3.4 1.6Z" fill="#ffffff" />
      <path d="M42.4 17.4c3-.4 4.8 1.4 4.4 5.4-.8-1.2-2-1.8-3.6-1.6" fill="#f6cf5f" strokeWidth={2.2} />
      <circle cx="38.4" cy="19.4" r="1.1" fill={INK} stroke="none" />
      <path d="M36 16.8l4.2 1.4" strokeWidth={1.8} />
      <path d="M18.6 33.8l-1 3.4M24 34.2l.4 3.6" stroke="#e0a400" />
      <path className="traveler-part traveler-flap-near" style={beat(1.1)} d="M12.6 27.2C8.6 20.6 7.4 13 9 6l3.6 4 1.8-5 3 4.8 2.6-4.4c4.2 5.2 6.2 12 5.6 19-3.4 3.8-9.4 4.8-13 2.8Z" fill="#6f4630" />
    </g>
  </Doodle>
);

/** 기차. 굴뚝으로 연기를 뿜으며 철길 위를 달리는 빨간 기관차 */
export const TrainIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <circle className="traveler-part traveler-puff" cx="9.6" cy="6.4" r="2.8" fill="#ffffff" strokeWidth={1.6} />
    <circle className="traveler-part traveler-puff" style={delay(-0.5)} cx="9.6" cy="6.4" r="2.8" fill="#ffffff" strokeWidth={1.6} opacity={0} />
    <circle className="traveler-part traveler-puff" style={delay(-1)} cx="9.6" cy="6.4" r="2.8" fill="#ffffff" strokeWidth={1.6} opacity={0} />
    <g className="traveler-part traveler-rattle">
      <path d="M9.4 13.4v-3h4.8v3" fill="#5a524a" />
      <path d="M5.6 13.4h27.6c5.6 0 9.6 4.4 9.6 10.4v8.6H5.6Z" fill="#e8695a" />
      <path d="M9.4 17.6h6.4v5.6H9.4ZM19.2 17.6h6.4v5.6h-6.4Z" fill="#cde6f5" strokeWidth={2.2} />
      <path d="M29.4 17.6h3.8c2.8 0 4.8 2.2 5.4 5.6h-9.2Z" fill="#cde6f5" strokeWidth={2.2} />
      <path d="M6.4 27.4h35.6" stroke="#ffffff" strokeWidth={2} />
    </g>
    {[12, 22.4, 34.4].map(cx => (
      <g key={cx} className="traveler-part traveler-spin">
        <circle cx={cx} cy="35.2" r="3" fill="#fff6ec" />
        <path d={`M${cx} 33.6v3.2`} strokeWidth={1.4} />
      </g>
    ))}
    <path d="M3.4 40.2h41.2" strokeWidth={2.2} />
  </Doodle>
);

/** 비행기. 흰 여객기가 바람을 가르며 오른쪽으로 난다 */
export const PlaneIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path className="traveler-part traveler-streak" style={beat(0.7)} d="M1.6 15.4h5.4" strokeWidth={2} opacity={0} />
    <path className="traveler-part traveler-streak" style={{ ...beat(0.7), ...delay(-0.35) }} d="M2.4 33.2h5" strokeWidth={2} opacity={0} />
    <g className="traveler-part traveler-float">
      <path d="M20.6 21.6L15.8 8.4h4.6l11.4 13.2M20.6 26.8l-4.8 13.2h4.6l11.4-13.2" fill="#cde6f5" />
      <path d="M9.4 21.4L6.6 13.6h3.6l5.6 7.8" fill="#e8695a" />
      <path d="M5.4 24.2c0-1.8 1.6-2.8 3.6-2.8h27c4.6 0 8.6 1.2 8.6 2.8s-4 2.8-8.6 2.8H9c-2 0-3.6-1-3.6-2.8Z" fill="#ffffff" />
      <circle cx="24.6" cy="24" r="0.9" fill={INK} stroke="none" />
      <circle cx="28.2" cy="24" r="0.9" fill={INK} stroke="none" />
      <circle cx="31.8" cy="24" r="0.9" fill={INK} stroke="none" />
      <path d="M39.2 22.6c1.6.2 2.8.6 3.6 1.2" strokeWidth={1.8} />
    </g>
  </Doodle>
);

/** 로켓. 꽁무니의 불꽃이 일렁이고 몸이 잘게 떨린다 */
export const RocketIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path className="traveler-part traveler-flame" d="M9.6 20.6c-3.4.2-5.8 1.6-7 3.4 1.2 1.8 3.6 3.2 7 3.4" fill="#f6cf5f" stroke="#e0a400" />
    <g className="traveler-part traveler-shake">
      <path d="M15.4 18.4l-4.2-7.6h5.2l6.4 7.6M15.4 29.6l-4.2 7.6h5.2l6.4-7.6" fill="#e8695a" />
      <path d="M9 24c0-3.4 2.4-5.8 5.8-5.8h17.6c5 0 9.8 2.8 12.8 5.8-3 3-7.8 5.8-12.8 5.8H14.8C11.4 29.8 9 27.4 9 24Z" fill="#ffffff" />
      <path d="M32.4 18.2c5 0 9.8 2.8 12.8 5.8-3 3-7.8 5.8-12.8 5.8 1.2-1.8 1.8-3.8 1.8-5.8s-.6-4-1.8-5.8Z" fill="#e8695a" />
      <circle cx="25.4" cy="24" r="3" fill="#cde6f5" />
    </g>
  </Doodle>
);

/** 빛. 반짝이는 빛 덩어리가 꼬리를 끌며 날아간다 */
export const LightIcon: TIcon = ({ className }) => (
  <Doodle className={className}>
    <path className="traveler-part traveler-streak" style={beat(0.36)} d="M3 19.4h12" stroke="#e0a400" strokeWidth={2.2} opacity={0.6} />
    <path className="traveler-part traveler-streak" style={{ ...beat(0.36), ...delay(-0.12) }} d="M1.6 24h14" stroke="#e0a400" strokeWidth={2.2} opacity={0.6} />
    <path className="traveler-part traveler-streak" style={{ ...beat(0.36), ...delay(-0.24) }} d="M3.4 28.6h12" stroke="#e0a400" strokeWidth={2.2} opacity={0.6} />
    <path className="traveler-part traveler-twinkle" d="M30 6.4v5M30 36.6v5M45.4 24h-4.6M19.2 13.2l3.4 3.4M40.8 34.8l-3.4-3.4M40.8 13.2l-3.4 3.4M19.2 34.8l3.4-3.4" stroke="#e0a400" strokeWidth={2.4} />
    <g className="traveler-part traveler-glow">
      <path d="M30 14.8c5.2-.2 9.4 4 9.4 9.2 0 5.2-4.2 9.4-9.4 9.4-5.2 0-9.4-4-9.4-9.2 0-5.4 4-9.2 9.4-9.4Z" fill="#f6cf5f" />
      <path d="M26.4 20.8c.8-1.2 2-2 3.4-2.2" stroke="#ffffff" strokeWidth={2} />
    </g>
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

/** 갔던 곳 표시. 삐뚤빼뚤한 초록 동그라미에 손으로 그은 체크다 */
export const VisitedMarkIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24.4 4.6c10.6-.2 19 8 18.8 19-.2 10.6-8.4 19.2-19.2 19C13.4 42.4 5 34 5.2 23.4 5.4 12.8 13.8 4.8 24.4 4.6Z" fill="#7cc576" strokeWidth={3.2} />
    <path d="M14.6 24.8l6.8 6.6 12.4-13.8" stroke="#ffffff" strokeWidth={5.4} />
  </Doodle>
);

/** 가보고 싶은 곳 표시. 지도 스위치가 켜졌을 때와 같은 노랑의 별이다 */
export const StarMarkIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 4.8l5.8 12 13 1.6-9.6 9.2 2.6 13L24 34.2l-11.8 6.4 2.6-13-9.6-9.2 13-1.6Z" fill="#f6cf5f" strokeWidth={3} />
  </Doodle>
);

/** 좋았던 곳 표시. 애정 레벨과 같은 분홍 하트다 */
export const HeartMarkIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 42c-9.4-6.2-17.6-12-17.6-20.4 0-5.4 3.8-9.2 8.6-9.2 4 0 7.2 2.6 9 6.6 1.8-4 5-6.6 9-6.6 4.8 0 8.6 3.8 8.6 9.2C41.6 30 33.4 35.8 24 42Z" fill="#f3a6b8" strokeWidth={3} />
  </Doodle>
);
