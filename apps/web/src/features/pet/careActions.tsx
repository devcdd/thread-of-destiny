import type { ReactNode } from "react";
import type { TPetAction } from "@/features/pet/api";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { TScene } from "@/features/pet/painter";
import type { TSound } from "@/features/pet/sound/recipes";
import { CookieIcon, HugIcon, LoveIcon, MoonIcon, PatIcon, RiceBallIcon, SingIcon, WalkIcon } from "./components/PetIcons";

/** 돌보기 하나의 이름과 그림, 돌볼 때 캐릭터가 보이는 반응 */
export interface IActionInfo {
  action: TPetAction;
  label: string;
  icon: ReactNode;
  /** 돌보는 동안 잠깐 바꿔 입히는 얼굴과 손. 여럿이면 그중 하나를 고른다 */
  poses: Partial<ICharacterSpec>[];
  lines: string[];
  ms: number;
  scene?: TScene;
  sound: TSound;
  /** 쿨다운 중에 누르면 하는 말. 서버 petBusyMessages와 같다 */
  busy: string;
  /** 게이지가 이미 가득 찼을 때 누르면 하는 말. 서버 petFullMessages와 같다. 없으면 가득 차도 반응한다 */
  full?: string;
}

const EMPTY_HANDS = { left: undefined, right: undefined, both: undefined };

export const ACTIONS: IActionInfo[] = [
  {
    action: "feed",
    label: "밥 주기",
    icon: <RiceBallIcon className="h-full max-w-full" />,
    poses: ["onigiri", "gimbap", "ricebowl", "burger", "pizza", "sandwich", "drumstick", "dumpling", "noodles", "tteok"].map(food => ({
      ...EMPTY_HANDS,
      right: [food],
      mouth: "open",
      eyes: "smile",
    })),
    lines: ["냠냠, 맛있다!", "배불러~", "이거 최고!", "밥 먹으니 힘난다!", "잘 먹겠습니다!"],
    ms: 2200,
    sound: "eat",
    busy: "아직 배불러요",
    full: "아직 배불러요",
  },
  {
    action: "snack",
    label: "간식 주기",
    icon: <CookieIcon className="h-full max-w-full" />,
    poses: ["donut", "lollipop", "fishbread", "cookie", "cupcake", "candy", "strawberry", "chocolate", "pudding", "icepop"].map(food => ({
      ...EMPTY_HANDS,
      right: [food],
      mouth: "open",
      eyes: "big",
    })),
    lines: ["와, 간식이다!", "달콤해~", "하나 더 없어?", "바삭바삭!", "이건 비밀 간식이야"],
    ms: 2000,
    sound: "eat",
    busy: "간식은 조금 있다가요",
    full: "배불러서 간식은 이따가요",
  },
  {
    action: "sleep",
    label: "재우기",
    icon: <MoonIcon className="h-full max-w-full" />,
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
    sound: "lull",
    scene: "night",
    busy: "아직 졸리지 않아요",
    full: "아직 졸리지 않아요",
  },
  {
    action: "walk",
    label: "산책가기",
    icon: <WalkIcon className="h-full max-w-full" />,
    poses: [{ ...EMPTY_HANDS, eyes: "smile", mouth: "open" }],
    lines: ["바람 시원하다!", "같이 걸으니까 좋아", "저기 꽃 핀 것 좀 봐", "날씨 최고야!", "손 잡고 걷자"],
    ms: 3800,
    sound: "outing",
    scene: "park",
    busy: "방금 다녀왔어요",
    full: "지금도 기분이 최고예요. 이따 가요",
  },
  {
    action: "hug",
    label: "안아주기",
    icon: <HugIcon className="h-full max-w-full" />,
    poses: [{ ...EMPTY_HANDS, both: ["heart"], eyes: "smile", mouth: "open" }],
    lines: ["따뜻해!", "나도 꼭!", "보고 싶었어", "조금만 더 안아 줘", "포근해~"],
    ms: 2200,
    sound: "cuddle",
    busy: "조금만 천천히요",
  },
  {
    action: "pat",
    label: "쓰다듬기",
    icon: <PatIcon className="h-full max-w-full" />,
    poses: [{ eyes: "smile", mouth: "cat" }],
    lines: ["헤헤, 좋아", "더 해 줘!", "기분 좋아~", "간지러워!", "스르르 졸려…"],
    ms: 2000,
    sound: "cuddle",
    busy: "조금만 천천히요",
  },
  {
    action: "sing",
    label: "노래 불러주기",
    icon: <SingIcon className="h-full max-w-full" />,
    // 노래는 내가 부르고 캐릭터는 의자에 앉아 듣는다. 음표는 화면 아래, 부르는 사람 쪽에서 올라온다.
    poses: [{ ...EMPTY_HANDS, eyes: "smile", mouth: "smile" }],
    lines: ["노래 좋다~", "목소리 예뻐!", "한 곡 더 불러 줘!", "앙코르! 앙코르!", "이 노래 내 최애야"],
    ms: 3000,
    sound: "outing",
    scene: "stage",
    busy: "목이 조금 쉬었어요",
    full: "지금도 기분이 최고예요. 이따 불러 주세요",
  },
  {
    action: "love",
    label: "사랑해",
    icon: <LoveIcon className="h-full max-w-full" />,
    poses: [{ ...EMPTY_HANDS, both: ["heart"], eyes: "smile", mouth: "cat" }],
    lines: ["나도 사랑해!", "헤헤, 알아~", "나도 나도!", "더 많이 사랑해!", "부끄러워…"],
    ms: 2400,
    sound: "cuddle",
    scene: "love",
    busy: "조금만 천천히요",
  },
];
