import type { ReactNode } from "react";
import type { TPetAction } from "@/features/pet/api";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { TScene } from "@/features/pet/petStage";
import { cx } from "@/shared/ui/ui";
import { CookieIcon, HugIcon, LoveIcon, MoonIcon, PatIcon, RiceBallIcon, SingIcon, WalkIcon } from "./PetIcons";

export interface IActionInfo {
  action: TPetAction;
  label: string;
  icon: ReactNode;
  /** 돌보는 동안 잠깐 바꿔 입히는 얼굴과 손. 여럿이면 그중 하나를 고른다 */
  poses: Partial<ICharacterSpec>[];
  lines: string[];
  ms: number;
  scene?: TScene;
  /** 쿨다운 중에 누르면 하는 말. 서버 petBusyMessages와 같다 */
  busy: string;
  /** 이 돌보기가 올리는 게이지. 서버 petStatsOf와 같다 */
  raises: TGaugeKey;
}

const EMPTY_HANDS = { left: undefined, right: undefined, both: undefined };

export const ACTIONS: IActionInfo[] = [
  {
    action: "feed",
    raises: "fullness",
    label: "밥 주기",
    icon: <RiceBallIcon />,
    poses: ["onigiri", "gimbap", "ricebowl", "burger", "pizza", "sandwich", "drumstick", "dumpling", "noodles", "tteok"].map(food => ({
      ...EMPTY_HANDS,
      right: [food],
      mouth: "open",
      eyes: "smile",
    })),
    lines: ["냠냠, 맛있다!", "배불러~", "이거 최고!", "밥 먹으니 힘난다!", "잘 먹겠습니다!"],
    ms: 2200,
    busy: "아직 배불러요",
  },
  {
    action: "snack",
    raises: "fullness",
    label: "간식 주기",
    icon: <CookieIcon />,
    poses: ["donut", "lollipop", "fishbread", "cookie", "cupcake", "candy", "strawberry", "chocolate", "pudding", "icepop"].map(food => ({
      ...EMPTY_HANDS,
      right: [food],
      mouth: "open",
      eyes: "big",
    })),
    lines: ["와, 간식이다!", "달콤해~", "하나 더 없어?", "바삭바삭!", "이건 비밀 간식이야"],
    ms: 2000,
    busy: "간식은 조금 있다가요",
  },
  {
    action: "sleep",
    raises: "energy",
    label: "재우기",
    icon: <MoonIcon />,
    // 잘 때는 모자와 안경을 벗기고 늘 같은 줄무늬 잠옷으로 갈아입혀 침대에 눕힌다.
    poses: [
      {
        ...EMPTY_HANDS,
        hat: undefined,
        glasses: undefined,
        top: ["stripe", "#a9c8ef", "#ffffff"],
        bottom: ["pants", "#a9c8ef"],
        eyes: "asleep",
        mouth: "cat",
      },
    ],
    lines: ["쿨쿨…", "음냐음냐…", "잘 자…", "꿈에서 만나…", "드르렁…"],
    ms: 4200,
    scene: "night",
    busy: "아직 졸리지 않아요",
  },
  {
    action: "walk",
    raises: "happiness",
    label: "산책가기",
    icon: <WalkIcon />,
    poses: [{ ...EMPTY_HANDS, eyes: "smile", mouth: "open" }],
    lines: ["바람 시원하다!", "같이 걸으니까 좋아", "저기 꽃 핀 것 좀 봐", "날씨 최고야!", "손 잡고 걷자"],
    ms: 3800,
    scene: "park",
    busy: "방금 다녀왔어요",
  },
  {
    action: "hug",
    raises: "happiness",
    label: "안아주기",
    icon: <HugIcon />,
    poses: [{ ...EMPTY_HANDS, both: ["heart"], eyes: "smile", mouth: "open" }],
    lines: ["따뜻해!", "나도 꼭!", "보고 싶었어", "조금만 더 안아 줘", "포근해~"],
    ms: 2200,
    busy: "조금만 천천히요",
  },
  {
    action: "pat",
    raises: "happiness",
    label: "쓰다듬기",
    icon: <PatIcon />,
    poses: [{ eyes: "smile", mouth: "cat" }],
    lines: ["헤헤, 좋아", "더 해 줘!", "기분 좋아~", "간지러워!", "스르르 졸려…"],
    ms: 2000,
    busy: "조금만 천천히요",
  },
  {
    action: "sing",
    raises: "happiness",
    label: "노래 불러주기",
    icon: <SingIcon />,
    // 노래는 내가 부르고 캐릭터는 의자에 앉아 듣는다. 음표는 화면 아래, 부르는 사람 쪽에서 올라온다.
    poses: [{ ...EMPTY_HANDS, eyes: "smile", mouth: "smile" }],
    lines: ["노래 좋다~", "목소리 예뻐!", "한 곡 더 불러 줘!", "앙코르! 앙코르!", "이 노래 내 최애야"],
    ms: 3000,
    scene: "stage",
    busy: "목이 조금 쉬었어요",
  },
  {
    action: "love",
    raises: "happiness",
    label: "사랑해",
    icon: <LoveIcon />,
    poses: [{ ...EMPTY_HANDS, both: ["heart"], eyes: "smile", mouth: "cat" }],
    lines: ["나도 사랑해!", "헤헤, 알아~", "나도 나도!", "더 많이 사랑해!", "부끄러워…"],
    ms: 2400,
    scene: "love",
    busy: "조금만 천천히요",
  },
];

const formatWait = (seconds: number) => (seconds >= 3600 ? `${Math.ceil(seconds / 3600)}시간 뒤` : `${Math.max(1, Math.ceil(seconds / 60))}분 뒤`);

/**
 * 돌보기 칸. 스크롤하지 않는다. 앱은 위아래 안전 영역만큼 패널이 낮아져서 남은 높이에 맞춰 두 줄을 늘이거나 줄이고, 큰 화면에서는 16rem까지만 늘린다.
 * 칸끼리 1px 선만 두고 붙인다. 선은 칸 사이 gap으로 비치는 배경색이다
 */
export const CarePanel = ({
  playing,
  waitOf,
  onCare,
}: {
  /** 지금 반응이 재생되는 돌보기 */
  playing?: TPetAction;
  waitOf: (action: TPetAction) => number;
  onCare: (info: IActionInfo) => void;
}) => (
  <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
    <ul className="grid max-h-[16rem] min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-px overflow-hidden border-b border-line bg-line">
      {ACTIONS.map(info => {
        const wait = waitOf(info.action);
        const isBlocked = playing !== undefined && playing !== info.action;
        return (
          <li key={info.action} className="min-h-0 bg-card">
            <button
              type="button"
              disabled={isBlocked}
              onClick={() => onCare(info)}
              className={cx(
                "relative flex size-full flex-col items-center justify-center px-1 pt-2 pb-1.5 transition-opacity hover:bg-paper active:bg-paper disabled:pointer-events-none disabled:opacity-35",
                wait > 0 && "opacity-55",
              )}
            >
              <GaugeHint gauge={info.raises} className="absolute top-1.5 right-2" />
              <span className="flex transition-transform [button:active_&]:scale-90">{info.icon}</span>
              {/* "노래 불러주기"처럼 긴 이름은 두 줄로 꺾여서, 모든 카드가 두 줄 높이를 잡는다. */}
              <span className="mt-1 flex h-[2.4em] items-center text-center text-[0.82rem] leading-tight font-bold break-keep">{info.label}</span>
              {/* 남은 시간이 없을 때도 줄 높이를 잡아 둬서 카드 높이가 바뀌지 않게 한다. */}
              <span className="h-4 text-[0.75rem] leading-4 text-muted tabular-nums">{wait > 0 ? formatWait(wait) : ""}</span>
            </button>
          </li>
        );
      })}
    </ul>
  </div>
);

/** 돌보기 칸에 게이지 막대와 같은 색 점과 이름을 달아, 어떤 돌보기가 어느 게이지를 올리는지 잇는다 */
const GaugeHint = ({ gauge, className }: { gauge: TGaugeKey; className?: string }) => {
  const { label, color } = GAUGES.find(each => each.key === gauge)!;
  return (
    <span className={cx("flex items-center gap-1 text-[0.75rem] leading-none font-bold text-muted", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span aria-hidden>{label}+</span>
      <span className="sr-only">, {label}이 올라요</span>
    </span>
  );
};
