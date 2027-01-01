import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { TSky } from "@/features/pet/stageRoom";
import type { IMeetGpu } from "@/features/pet/meet/meetPainter";
import type { TMeetStage } from "@/features/pet/meet/meetStage";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import { keepsakeKindOf, type IKeepsakeCounts } from "@/features/pet/meet/keepsakes";
import { GARDEN, type IGarden } from "@/features/pet/meet/garden";
import { statureOf } from "@/features/pet/stature";
import { PER_ROW, type IClip } from "./acts";
import { cellWidth, type IBoard } from "./board";
import { passTime, reseed, rest } from "./clock";
import { PLAIN, wornLooks, type TLooks, type TWho } from "./looks";
import { withFrames, type TStudio } from "./studio";

/** 만나기의 무대(meetStage)를 그대로 돌려서 캐릭터가 놀 것을 쓰고, 우산을 쓰고, 물에 들어가는 모습을 시간 순서로 늘어놓는 판 */

/** 한 칸의 크기(CSS px). 화면이 낮아서 미니게임을 할 때처럼 캐릭터를 당겨 비춘다 */
const COLUMNS = 5;
const CELL = { width: cellWidth(COLUMNS), height: 360 };
const TICK_MS = 1000 / 60;
/** 걸어가서 쓰기까지 기다리는 상한(초) */
const WAIT_SECONDS = 8;

interface ISpot {
  x: number;
  ground: number;
}

interface IMeetRow {
  id: string;
  label: string;
  venue: TVenueId;
  /** 내가 처음 서는 자리. 집과 우리 방은 들어갈 때마다 새로 만들어져서 늘 그곳의 spawn에 선다 */
  at: ISpot;
  sky?: TSky;
  me?: ICharacterSpec;
  /** 만나기에 들어와 있는 상대가 선 자리 */
  mate?: ISpot & { look?: ICharacterSpec };
  /** 화면이 열리면 할 일. 놀 것을 쓰면 쓴 때부터, 아니면 이것을 부른 때부터 시간을 잰다 */
  start: (stage: TMeetStage) => void;
  isUse?: boolean;
  /** 도중에 할 일. 때는 times처럼 잰다 */
  then?: { at: number; act: (stage: TMeetStage) => void };
  /** 시작하기 전에 같은 놀 것을 몇 번 써 둔다. seconds는 한 번에 기다릴 시간이다 */
  before?: { uses: number; toy: string; seconds: number };
  /** 찍을 때(초) */
  times: readonly number[];
}

const loadMeet = async (draft: string | undefined) => {
  const from = <T>(file: string) => import(/* @vite-ignore */ `/src/features/pet/meet/${file}${draft ? `?draft=${draft}` : ""}`) as Promise<T>;
  const [stage, gpu, plans, venues, routines, farm, seatLife] = await Promise.all([
    from<typeof import("@/features/pet/meet/meetStage")>("meetStage.ts"),
    from<typeof import("@/features/pet/meet/meetGpu")>("meetGpu.ts"),
    from<typeof import("@/features/pet/meet/venuePlans")>("venuePlans.ts"),
    from<typeof import("@/features/pet/meet/venues")>("venues.ts"),
    from<typeof import("@/features/pet/meet/routines")>("routines/index.ts"),
    from<typeof import("@/features/pet/meet/routines/farm")>("routines/farm.ts"),
    from<typeof import("@/features/pet/meet/seatLife")>("seatLife.ts"),
  ]);
  return { ...seatLife, ...stage, ...gpu, ...plans, ...venues, ...routines, ...farm };
};
type TMeet = Awaited<ReturnType<typeof loadMeet>>;

/** 물을 한 번 주면 새싹에서 자란 모습으로 넘어가는 텃밭 */
const SEEDLING: IGarden = { day: "2027-01-01", round: 1, plant: "tomato", growth: 4, watered: { mine: false, partner: false }, bonus: 1, plants: [{ id: "tomato", goal: 9, reward: 80, opensAt: 0, count: 0 }] };

const CLEAR: TSky = { kind: "clear", night: false };
const RAIN: TSky = { kind: "rain", night: false };

/** 이미 몇 개 달려 있는 쪽지와 자물쇠, 그리고 방금 하나 더 남긴 뒤 */
const hungIds = (count: number) => Array.from({ length: count }, (_, index) => `0000000${(index * 7 + 3) % 10}`);
const keepsakesOf = (extra: number, isMine: boolean): IKeepsakeCounts => ({ wish: { count: 4 + extra, hung: hungIds(4 + extra).reverse() }, lock: { count: 4 + extra, hung: hungIds(4 + extra).reverse() }, letter: { count: 1 + extra, unread: isMine ? 0 : extra } });
const leaveOne = (stage: TMeetStage, toyId: string) => stage.setKeepsakes(keepsakesOf(1, true), keepsakeKindOf(toyId));

/** 놀 것마다 한 줄. 앞쪽 옆에서 걸어가서 쓴다 */
const toyRows = ({ OUTDOORS, fitTo }: TMeet): IMeetRow[] =>
  Object.values(OUTDOORS).flatMap(venue =>
    venue.toys.map(toy => ({
      id: `${venue.id}-${toy.id}`,
      label: `${toy.verb} (${toy.kind})`,
      venue: venue.id,
      at: fitTo(venue, toy.x - toy.reach - 20, toy.ground + 30),
      start: stage => stage.goTo(toy.id),
      isUse: true,
      times: USES,
    })),
  );

const USES = [0.25, 0.5, 0.8, 1.1, 1.9];
const SHOTS = [0.4, 0.8, 1.2, 1.6, 2.2];
const DUOS = [0.5, 0.8, 1.1, 1.6, 2.2];
const still = () => {};
const plain = (extra: Partial<ICharacterSpec>, who: keyof typeof PLAIN = "female"): ICharacterSpec => ({ ...PLAIN[who], ...extra });

const BODY_ROWS: IMeetRow[] = [
  { id: "rain-alone", label: "비 오는 날 혼자", venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, start: still, times: SHOTS },
  { id: "rain-held", label: "오른손에 든 채 우산", venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, me: plain({ right: ["icecream"] }), start: still, times: SHOTS },
  { id: "rain-both", label: "두 손에 든 채 우산", venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, me: plain({ both: ["camera"] }), start: still, times: SHOTS },
  { id: "rain-hat", label: "모자를 쓰고 우산", venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, me: plain({ hat: ["straw", "#f6cf5f"] }), start: still, times: SHOTS },
  { id: "rain-walk", label: "우산을 쓰고 걷기", venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, start: stage => stage.steer(1, 0), times: SHOTS },
  { id: "rain-wave", label: "우산을 쓰고 인사", venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, start: stage => stage.emote("wave"), times: SHOTS },
  { id: "rain-pair", label: "우산을 같이 쓰기", venue: "park", at: { x: 740, ground: 740 }, sky: RAIN, mate: { x: 785, ground: 740 }, start: still, times: SHOTS },
  ...(["cheer", "love", "dance"] as const).map((name): IMeetRow => ({ id: `rain-${name}`, label: `우산을 쓰고 ${name}`, venue: "park", at: { x: 760, ground: 740 }, sky: RAIN, start: stage => stage.emote(name), times: SHOTS })),
  { id: "rain-meet", label: "다가온 상대와 우산을 같이 쓰기 시작할 때", venue: "park", at: { x: 740, ground: 740 }, sky: RAIN, mate: { x: 900, ground: 740 }, start: stage => stage.remote({ v: "park", x: 785, g: 740 }), times: SHOTS },
  { id: "hand-left", label: "왼쪽에 있는 고양이 쓰다듬기", venue: "village", at: { x: 1425, ground: 656 }, start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-front", label: "고양이 앞에 겹쳐 서서 쓰다듬기", venue: "village", at: { x: 1362, ground: 668 }, start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-held", label: "고양이 쪽 손에 든 채 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, me: plain({ right: ["icecream"] }), start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-both", label: "두 손에 든 채 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, me: plain({ both: ["camera"] }), start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-rain", label: "우산을 쓰고 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, sky: RAIN, start: stage => stage.goTo("cat"), isUse: true, times: USES },
  {
    id: "pet-pair",
    label: "상대 옆에서 같은 고양이 쓰다듬기",
    venue: "village",
    at: { x: 1300, ground: 690 },
    mate: { x: 1324, ground: 662 },
    start: stage => {
      stage.remote({ v: "village", x: 1324, g: 662 }, [{ k: "toy", id: "cat", v: 2.4 }]);
      stage.goTo("cat");
    },
    isUse: true,
    times: [0.2, 0.7, 1.2, 1.7, 2.2],
  },
  { id: "pet-again", label: "쓰다듬다가 다시 눌러 이어서 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, start: stage => stage.goTo("cat"), then: { at: 2, act: stage => stage.act() }, isUse: true, times: [1.9, 3.3, 3.5, 3.9, 5.5] },
  { id: "hand-fire", label: "왼쪽에 있는 모닥불 피우기", venue: "camp", at: { x: 1215, ground: 730 }, me: PLAIN.male, start: stage => stage.goTo("fire"), isUse: true, times: USES },
  { id: "eat-held", label: "물건을 든 채 붕어빵 먹기", venue: "market", at: { x: 330, ground: 640 }, me: plain({ right: ["icecream"] }), start: stage => stage.goTo("bun"), isUse: true, times: USES },
  { id: "act-held", label: "물건을 들고 우산을 쓴 채 안무가 있는 놀 것 쓰기", venue: "park", at: { x: 1195, ground: 716 }, sky: RAIN, me: plain({ right: ["icecream"] }), start: stage => stage.goTo("pond"), isUse: true, times: [0.2, 0.5, 1.1, 2.4, 3.4] },
  { id: "act-stop", label: "안무를 하다가 걸어 나가기", venue: "spa", at: { x: 560, ground: 660 }, start: stage => stage.goTo("egg"), then: { at: 1.4, act: stage => stage.steer(-1, 0) }, isUse: true, times: [1, 1.3, 1.5, 1.7, 2] },
  { id: "eat-rain", label: "우산을 쓰고 붕어빵 먹기", venue: "market", at: { x: 330, ground: 640 }, sky: RAIN, start: stage => stage.goTo("bun"), isUse: true, times: USES },
  { id: "ball-run", label: "공을 몰고 가기", venue: "park", at: { x: 760, ground: 690 }, start: stage => stage.steer(1, 0), times: [0.3, 0.45, 0.6, 0.8, 1.1] },
  { id: "ride-carousel", label: "회전목마 타기", venue: "fair", at: { x: 560, ground: 745 }, start: stage => stage.act(), times: [0.5, 1, 1.6, 2.4, 3.2] },
  { id: "ride-swan", label: "오리배 타기", venue: "lake", at: { x: 620, ground: 640 }, start: stage => stage.act(), times: [0.5, 1, 1.6, 2.4, 3.2] },
  { id: "ride-bike", label: "자전거 타기", venue: "river", at: { x: 1100, ground: 705 }, start: stage => stage.act(), times: [0.5, 1, 1.6, 2.4, 3.2] },
  { id: "snow-alone", label: "눈 오는 날", venue: "park", at: { x: 760, ground: 740 }, sky: { kind: "snow", night: false }, start: still, times: SHOTS },
  { id: "print-side", label: "눈밭을 옆으로 걸어 남긴 발자국", venue: "snow", at: { x: 1250, ground: 800 }, start: stage => stage.steer(1, 0), times: SHOTS },
  { id: "print-front", label: "눈밭을 대각선으로 걸어 남긴 발자국", venue: "snow", at: { x: 1250, ground: 700 }, start: stage => stage.steer(0.7, 0.7), times: SHOTS },
  { id: "wade-in", label: "탕에 걸어 들어가기", venue: "spa", at: { x: 930, ground: 736 }, start: stage => stage.steer(1, 0), times: [0.3, 0.6, 0.9, 1.3, 1.8] },
  { id: "wade-stand", label: "탕 가운데에 서기", venue: "spa", at: { x: 1180, ground: 738 }, start: still, times: SHOTS },
  { id: "soak", label: "몸 담그기", venue: "spa", at: { x: 1180, ground: 738 }, start: stage => stage.act(), times: SHOTS },
  { id: "soak-male", label: "남자가 몸 담그기", venue: "spa", at: { x: 1180, ground: 738 }, me: PLAIN.male, start: stage => stage.act(), times: SHOTS },
  { id: "falls-stand", label: "폭포 못에 서기", venue: "falls", at: { x: 1100, ground: 690 }, me: PLAIN.male, start: still, times: SHOTS },
  ...(["wave", "hop", "dance", "love", "cheer"] as const).map((name): IMeetRow => ({ id: `emote-${name}`, label: `혼자 하는 ${name}`, venue: "park", at: { x: 760, ground: 740 }, start: stage => stage.emote(name), times: SHOTS })),
  { id: "say", label: "말하기", venue: "park", at: { x: 760, ground: 740 }, start: stage => stage.say("오늘 날씨가 참 좋다"), times: SHOTS },
  { id: "say-hat", label: "모자를 쓰고 말하기", venue: "park", at: { x: 760, ground: 740 }, me: plain({ hat: ["straw", "#f6cf5f"] }), start: stage => stage.say("모자 어때?"), times: SHOTS },
  { id: "say-pair", label: "둘이 말하기", venue: "park", at: { x: 740, ground: 740 }, mate: { x: 800, ground: 740 }, start: stage => (stage.say("안녕"), stage.remote({ v: "park", x: 800, g: 740 }, [{ k: "say", t: "반가워" }])), times: SHOTS },
  { id: "eyes-pair", label: "가까이 서서 눈 맞추기", venue: "park", at: { x: 740, ground: 740 }, mate: { x: 800, ground: 740 }, start: still, times: [0.8, 1.2, 1.5, 1.8, 2.2, 2.6, 3, 3.4] },
  { id: "eyes-ours", label: "우리 방에서 눈 맞추기", venue: "ourRoom", at: { x: 560, ground: 330 }, mate: { x: 625, ground: 330 }, start: still, times: [0.8, 1.2, 1.5, 1.8, 2.2, 2.6, 3, 3.4] },
  { id: "door-home", label: "집의 문 앞", venue: "myHome", at: { x: 520, ground: 262 }, start: still, times: SHOTS },
  { id: "door-near", label: "집의 문에 다가서기", venue: "myHome", at: { x: 520, ground: 262 }, start: stage => stage.steer(0.3, -1), times: SHOTS },
  { id: "home-behind", label: "집의 소파 뒤로 지나가기", venue: "myHome", at: { x: 520, ground: 262 }, start: stage => stage.steer(-1, -0.25), times: [0.3, 0.6, 0.9, 1.2, 1.5] },
  { id: "home-front", label: "집의 소파 앞으로 지나가기", venue: "myHome", at: { x: 520, ground: 262 }, start: stage => stage.steer(-1, 0.5), times: [0.3, 0.6, 0.9, 1.2, 1.5] },
  { id: "duo-five", label: "걸어가서 하이파이브", venue: "park", at: { x: 740, ground: 740 }, mate: { x: 900, ground: 740 }, start: stage => stage.duo("five"), times: DUOS },
  { id: "duo-stroke", label: "왼쪽에 있는 상대 쓰다듬기", venue: "park", at: { x: 820, ground: 740 }, mate: { x: 740, ground: 740 }, start: stage => stage.duo("stroke"), times: DUOS },
  { id: "duo-kiss", label: "물건을 든 채 뽀뽀", venue: "park", at: { x: 740, ground: 740 }, me: plain({ right: ["icecream"] }), mate: { x: 820, ground: 740 }, start: stage => stage.duo("kiss"), times: DUOS },
  { id: "duo-rain", label: "물건을 들고 우산을 쓴 채 안아주기", venue: "park", at: { x: 740, ground: 740 }, sky: RAIN, me: plain({ right: ["icecream"] }), mate: { x: 820, ground: 740 }, start: stage => stage.duo("embrace"), times: DUOS },
  { id: "duo-lifted", label: "왼쪽에서 온 상대가 안아 올리기", venue: "park", at: { x: 820, ground: 740 }, mate: { x: 740, ground: 740 }, start: stage => stage.remote({ v: "park", x: 740, g: 740 }, [{ k: "duo", a: "embrace", n: 1 }]), times: DUOS },
  { id: "duo-walk", label: "안고 있다가 걸어 나가기", venue: "park", at: { x: 740, ground: 740 }, mate: { x: 820, ground: 740 }, start: stage => stage.remote({ v: "park", x: 820, g: 740 }, [{ k: "duo", a: "embrace", n: 0 }]), then: { at: 1.4, act: stage => stage.steer(-1, 0) }, times: [1, 1.38, 1.48, 1.6, 1.8] },
  { id: "door-ours", label: "우리 방의 문 앞", venue: "ourRoom", at: { x: 720, ground: 256 }, start: still, times: SHOTS },
  { id: "door-village", label: "동네의 내 집 문 앞", venue: "village", at: { x: 500, ground: 600 }, start: still, times: SHOTS },
];

/** 조이스틱을 미는 쪽. 위가 화면 안쪽이다 */
const WAYS = [
  ["front", "앞으로", 0, 1],
  ["front-right", "오른쪽 앞으로", 0.7, 0.7],
  ["right", "오른쪽으로", 1, 0],
  ["back-right", "오른쪽 안으로", 0.7, -0.7],
  ["back", "안으로", 0, -1],
  ["back-left", "왼쪽 안으로", -0.7, -0.7],
  ["left", "왼쪽으로", -1, 0],
  ["front-left", "왼쪽 앞으로", -0.7, 0.7],
] as const;
const WAY_PACES = [["walk", "걷기", 0.5], ["run", "뛰기", 1]] as const;
/** 안으로도 앞으로도 한참 걸을 수 있는 풀밭 */
const WAY_AT = { x: 760, ground: 700 };
const STRIDES = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
const TURNING = [0.05, 0.12, 0.2, 0.28, 0.4, 0.6];
const AFTER = (from: number) => TURNING.map(time => from + time);
/** 걷는 쪽마다 보이는 모습과, 방향을 바꾸거나 멈추면서 돌아서는 모습 */
const wayRows = (who: TWho, looks: TLooks): IMeetRow[] => {
  const base = { venue: "park" as const, at: WAY_AT, me: looks[who], times: STRIDES };
  const back = (stage: TMeetStage) => stage.steer(0, -1);
  return [
    ...WAY_PACES.flatMap(([pace, name, push]) => WAYS.map(([id, label, x, y]): IMeetRow => ({ ...base, id: `${pace}-${id}`, label: `${label} ${name}`, start: stage => stage.steer(x * push, y * push) }))),
    { ...base, id: "stop-back", label: "안으로 걷다가 멈추기", start: back, then: { at: 0.8, act: stage => stage.steer(0, 0) }, times: AFTER(0.8).concat(1.6, 1.9) },
    { ...base, id: "start-back", label: "앞을 보다가 안으로 걷기", start: back, times: TURNING },
    { ...base, id: "turn-side-back", label: "오른쪽으로 걷다가 안으로", start: stage => stage.steer(1, 0), then: { at: 0.8, act: back }, times: AFTER(0.8) },
    { ...base, id: "turn-back-side", label: "안으로 걷다가 왼쪽으로", start: back, then: { at: 0.8, act: stage => stage.steer(-1, 0) }, times: AFTER(0.8) },
    { ...base, id: "turn-front-back", label: "앞으로 걷다가 안으로", start: stage => stage.steer(0, 1), then: { at: 0.8, act: back }, times: AFTER(0.8) },
    { ...base, id: "turn-back-front", label: "안으로 걷다가 앞으로", start: back, then: { at: 0.8, act: stage => stage.steer(0, 1) }, times: AFTER(0.8) },
    { ...base, id: "rain-back", label: "우산을 쓰고 안으로", sky: RAIN, start: back },
    { ...base, id: "rain-back-right", label: "우산을 쓰고 오른쪽 안으로", sky: RAIN, start: stage => stage.steer(0.7, -0.7) },
    { ...base, id: "rain-back-left", label: "우산을 쓰고 왼쪽 안으로", sky: RAIN, start: stage => stage.steer(-0.7, -0.7) },
    { ...base, id: "held-back", label: "오른손에 든 채 안으로", me: { ...looks[who], right: ["icecream"] }, start: back },
    { ...base, id: "held-back-right", label: "오른손에 든 채 오른쪽 안으로", me: { ...looks[who], right: ["icecream"] }, start: stage => stage.steer(0.7, -0.7) },
    { ...base, id: "both-back", label: "두 손에 든 채 안으로", me: { ...looks[who], both: ["camera"] }, start: back },
    ...(["back", "back-right", "back-left"] as const).map((id): IMeetRow => {
      const [, label, x, y] = WAYS.find(([way]) => way === id)!;
      return {
        ...base,
        id: `link-${id}`,
        label: `손잡고 ${label}`,
        mate: { x: WAY_AT.x + LINKED, ground: WAY_AT.ground, look: looks.mate },
        start: stage => {
          stage.link();
          stage.steer(x, y);
        },
      };
    }),
  ];
};
/** 손을 잡을 만큼 가까이 선 거리 */
const LINKED = 44;

interface IMeetView {
  width: number;
  height: number;
  /** 미니게임을 할 때처럼 당겨 비춘다. 이때는 안무가 카메라를 옮기지 않는다 */
  isClose: boolean;
  /** 아래에서 skips만큼 잘라내고 그 위로 keeps만큼(CSS px)만 남긴다 */
  keeps?: number;
  skips?: number;
}

/** 무대를 만들고 놀 것을 쓰기 시작할 때(안무가 있으면 안무가 시작할 때)까지 돌려 둔다 */
const openRow = (studio: TStudio, meet: TMeet, gpu: IMeetGpu | undefined, row: IMeetRow, { width, height, isClose, keeps = height, skips = 0 }: IMeetView) => {
  const { pet } = studio;
  const canvas = document.createElement("canvas");
  let isUsed = !row.isUse;
  const use = () => {
    isUsed = true;
  };
  const events = { onHud() {}, onSend: (event: { k: string }) => (event.k === "ball" || event.k === "toy") && use(), onFlush() {}, onCare() {}, onHaptic() {}, onUse: use, onMateFind() {}, onWrite: (toyId: string) => (toyId === GARDEN.toy ? water(true) : use()) };
  /** 텃밭은 서버의 답으로 자라서, 시트에서 물을 준 것처럼 자란 모습을 넘긴다 */
  const water = (isMine: boolean) => {
    use();
    stage.setGarden({ ...SEEDLING, growth: SEEDLING.growth + 1, watered: { mine: isMine, partner: !isMine } }, { did: "water", isMine });
  };
  const home = pet.furnishedOf({ ...pet.DEFAULT_HOME, furniture: ["clock", "frame", "tulips", "rug", "lamp", "shelf", "plant", "sofa"] }, null);
  const homes = { mine: home, partner: home, ours: pet.EMPTY_ROOM };
  const venue = meet.venueOf(row.venue, homes);
  // 무대는 들어온 사람을 spawn에 세운다.
  const { spawn } = venue;
  if (!venue.isHome) venue.spawn = row.at;
  const stage = meet.createMeetStage(canvas, events, row.venue, false, !!gpu);
  stage.setClose(isClose);
  stage.resize(width, height);
  stage.setGpu(gpu);
  const sky = row.sky ?? CLEAR;
  stage.set({ me: row.me ?? PLAIN.female, mate: row.mate?.look ?? PLAIN.male, names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: sky, partner: sky }, isLoaded: true });
  venue.spawn = spawn;
  if (!venue.isHome) stage.setGarden(SEEDLING);
  if (!venue.isHome) stage.setKeepsakes(keepsakesOf(0, true));
  const { mate } = row;
  if (mate) stage.remote({ v: row.venue, x: mate.x, g: mate.ground });
  // 화면이 동그랗게 열리기를 기다린다.
  passTime(1500);
  if (venue.isHome) {
    stage.tap(0, 0);
    passTime(100);
  }
  for (let used = 0; used < (row.before?.uses ?? 0); used += 1) {
    stage.goTo(row.before!.toy);
    passTime(row.before!.seconds * 1000);
  }
  isUsed = !row.isUse;
  row.start(stage);
  for (let waited = 0; !isUsed && waited < WAIT_SECONDS * 1000; waited += TICK_MS) passTime(TICK_MS);
  return {
    stage,
    shoot(shot = document.createElement("canvas")) {
      shot.width = canvas.width;
      shot.height = Math.round((canvas.height * keeps) / height);
      const ctx = shot.getContext("2d")!;
      for (const layer of [canvas, ...(gpu ? [gpu.canvas, gpu.top] : [])]) ctx.drawImage(layer, 0, shot.height - Math.round(canvas.height * (1 - skips / height)), canvas.width, canvas.height);
      return shot;
    },
    close: () => stage.destroy(),
  };
};

const shootRow = (studio: TStudio, meet: TMeet, gpu: IMeetGpu | undefined, row: IMeetRow, view: IMeetView) => {
  const opened = openRow(studio, meet, gpu, row, view);
  let time = 0;
  const shots = row.times.map(at => {
    if (row.then && time < row.then.at && at >= row.then.at) {
      passTime((row.then.at - time) * 1000);
      time = row.then.at;
      row.then.act(opened.stage);
    }
    passTime((at - time) * 1000);
    time = at;
    return opened.shoot();
  });
  opened.close();
  return shots;
};

const readyMeet = async (studio: TStudio) => {
  const meet = await loadMeet(studio.draft);
  const [middle, top] = [document.createElement("canvas"), document.createElement("canvas")];
  const gpu = studio.kind === "gpu" ? await withFrames(meet.createMeetGpu(middle, top, () => {
    throw new Error("그리다가 GPU를 잃었어요");
  })) : undefined;
  return { meet, gpu };
};
type TReadyMeet = Awaited<ReturnType<typeof readyMeet>>;

/** 안무가 있는 놀 것을 왼쪽, 오른쪽, 앞에서 쓰는 모습과 상대 캐릭터가 쓰는 모습. 안무가 없는 놀 것도 같은 이름으로 찍을 수 있다 */
const actRows = ({ OUTDOORS, fitTo, routineOf, besideCan, standBy }: TMeet, who: TWho, looks: TLooks, frames: number): (IMeetRow & { hasRoutine: boolean; seconds: number; isExtra?: boolean })[] =>
  Object.values(OUTDOORS).flatMap(venue =>
    venue.toys.flatMap(toy => {
      const routine = routineOf(venue.id, toy.id);
      // 쌓는 놀 것은 단계마다 길이가 다르다.
      const lengthOf = (value: number) => (routine?.by?.(value).seconds ?? routine?.seconds ?? 2.2) + 0.3;
      const timesOf = (length: number) => Array.from({ length: frames }, (_, i) => (length * (i + 0.5)) / frames);
      const seconds = lengthOf(1);
      const out = Math.min(toy.reach, 90);
      const from = (x: number, ground: number) => fitTo(venue, toy.x + x, toy.ground + ground);
      const spots = { left: from(-out, 20), right: from(out, 20), front: from(-12, 200), back: from(20, -200), far: from(-toy.reach, 60) };
      // 상대가 쓸 때는 안무에서 설 자리에 상대를 세우고, 나는 가리지 않게 그 뒤 옆에 선다.
      // 물뿌리개는 밭의 오른쪽에만 있다.
      const stand = toy.kind === "garden" ? besideCan(venue, toy, statureOf(looks.mate.height)) : routine?.stand ? standBy(venue, toy, routine.stand, { x: toy.x - 300, stature: statureOf(looks.mate.height), value: 1 }) : spots.left;
      const base = {
        venue: venue.id,
        isUse: true,
        hasRoutine: !!routine,
        seconds,
        me: looks[who],
        times: timesOf(seconds),
      };
      // 글은 시트에서 남긴 뒤에 안무를 한다.
      const isWrite = toy.kind === "write";
      const use = (stage: TMeetStage) => (isWrite ? leaveOne(stage, toy.id) : stage.goTo(toy.id));
      return [
        ...Object.entries(spots).map(([side, at]) => ({ ...base, id: `${venue.id}-${toy.id}-${side}`, label: `${toy.verb} (${SIDES[side]})`, at, start: use })),
        {
          ...base,
          id: `${venue.id}-${toy.id}-mate`,
          label: `${toy.verb} (상대가 쓸 때)`,
          at: fitTo(venue, stand.x - 46, stand.ground - 26),
          mate: { ...stand, look: looks.mate },
          // 상대 화면이 보낸 것처럼 자리와 사건을 같이 받는다.
          start: (stage: TMeetStage) => {
            if (isWrite) stage.setKeepsakes(keepsakesOf(1, false));
            stage.remote({ v: venue.id, x: stand.x, g: stand.ground }, [{ k: "toy", id: toy.id, v: 1 }]);
            if (toy.kind === "garden") stage.setGarden({ ...SEEDLING, growth: SEEDLING.growth + 1, watered: { mine: false, partner: true } }, { did: "water", isMine: false });
          },
          isUse: false,
        },
        ...(["left", "right"] as const).flatMap(side =>
          AFTERS.map(uses => ({ ...base, id: `${venue.id}-${toy.id}-${side}-after${uses}`, label: `${toy.verb} (${SIDES[side]}, ${uses}번 쓴 뒤)`, at: spots[side], isExtra: true, seconds: lengthOf((uses + 1) % 4), times: timesOf(lengthOf((uses + 1) % 4)), before: { uses, toy: toy.id, seconds: LONGEST }, start: (stage: TMeetStage) => stage.goTo(toy.id) })),
        ),
        { ...base, id: `${venue.id}-${toy.id}-rain`, label: `${toy.verb} (우산을 쓰고)`, at: spots.left, sky: RAIN, isExtra: true, start: use },
        {
          ...base,
          id: `${venue.id}-${toy.id}-near`,
          label: `${toy.verb} (상대가 쓰는 것을 건너편에서 볼 때)`,
          at: fitTo(venue, toy.x + Math.sign(toy.x - stand.x || 1) * Math.max(70, Math.abs(toy.x - stand.x)), stand.ground + 6),
          mate: { ...stand, look: looks.mate },
          isUse: false,
          isExtra: true,
          start: (stage: TMeetStage) => stage.remote({ v: venue.id, x: stand.x, g: stand.ground }, [{ k: "toy", id: toy.id, v: 1 }]),
        },
        {
          ...base,
          id: `${venue.id}-${toy.id}-both`,
          label: `${toy.verb} (둘이 함께)`,
          at: spots.right,
          mate: { ...stand, look: looks.mate },
          isExtra: true,
          start: (stage: TMeetStage) => {
            stage.remote({ v: venue.id, x: stand.x, g: stand.ground }, [{ k: "toy", id: toy.id, v: 1 }]);
            stage.goTo(toy.id);
          },
        },
        ...(routine?.join && routine.loop
          ? [
              // 상대가 이어 하는 데 끼어들었다가 상대가 마치는 모습과, 혼자 노는 상대 캐릭터가 나에게 끼어드는 모습.
              {
                ...base,
                id: `${venue.id}-${toy.id}-join`,
                label: `${toy.verb} (이어 하는 상대와 같이)`,
                at: fitTo(venue, stand.x + (toy.x - stand.x) * 2, stand.ground + 20),
                mate: { ...stand, look: looks.mate },
                isUse: false,
                isExtra: true,
                seconds: routine.loop.from + 8,
                times: timesOf(routine.loop.from + 8),
                start: (stage: TMeetStage) => stage.remote({ v: venue.id, x: stand.x, g: stand.ground }, [{ k: "toy", id: toy.id, v: 1 }]),
                then: { at: routine.loop.from + 0.3, act: (stage: TMeetStage) => stage.goTo(toy.id) },
              },
              {
                ...base,
                id: `${venue.id}-${toy.id}-solo`,
                label: `${toy.verb} (혼자 노는 상대 캐릭터가 끼어들 때)`,
                at: spots.left,
                isExtra: true,
                seconds: routine.hit + 8,
                times: timesOf(routine.hit + 8),
                start: (stage: TMeetStage) => {
                  // 집에 있는 상대 캐릭터를 불러 온다.
                  stage.setPlaymate(true);
                  passTime(1500);
                  stage.setPlaymate(false);
                  stage.goTo(toy.id);
                },
              },
            ]
          : []),
        ...(routine?.loop ? [{ ...base, id: `${venue.id}-${toy.id}-end`, label: `${toy.verb} (그만하기를 누른 뒤)`, at: spots.left, isExtra: true, start: (stage: TMeetStage) => stage.goTo(toy.id), then: { at: routine.loop.from + 0.8, act: (stage: TMeetStage) => stage.goTo(toy.id) } }] : []),
        { ...base, id: `${venue.id}-${toy.id}-stop`, label: `${toy.verb} (도중에 걸어 나가기)`, at: spots.left, isExtra: true, start: (stage: TMeetStage) => stage.goTo(toy.id), then: { at: (routine?.hit ?? 0) + 0.3, act: (stage: TMeetStage) => stage.steer(-1, 0.3) } },
      ];
    }),
  );
/** 쌓는 놀 것의 다음 단계와 남은 사과를 보려고 먼저 써 두는 횟수 */
const AFTERS = [1, 2, 3, 4, 5];
const LONGEST = 6;
const SIDES: Record<string, string> = { left: "놀 것의 왼쪽에서", right: "오른쪽에서", front: "앞에서", back: "뒤에서", far: "멀리서" };

/** 만나기는 화면을 다 덮어서 휴대폰과 같은 높이로 그려야 실제로 보이는 크기가 된다. 하늘과 발 아래는 잘라낸다 */
const PHONE = { height: 844, isClose: false, keeps: 500, skips: 120 };
/** film meet/<줄 이름>으로 찍는 동작. 만나기의 모듈과 GPU를 먼저 준비해야 해서 acts.ts의 clipOf와 따로 둔다 */
export const meetClip = async (studios: TStudio[], name: string): Promise<IClip> => {
  const ready = new Map<TStudio, TReadyMeet>();
  for (const studio of studios) ready.set(studio, await readyMeet(studio));
  const id = name.slice(MEET_CLIP.length);
  const rowOf = (meet: TMeet, who: TWho, looks: TLooks) => {
    const row = actRows(meet, who, looks, PER_ROW).find(each => each.id === id);
    if (!row) throw new Error(`없는 동작이에요: ${name}`);
    return row;
  };
  return {
    id,
    label: id,
    open(studio, who, cell, looks = wornLooks(who)) {
      reseed();
      const { meet, gpu } = ready.get(studio)!;
      const row = rowOf(meet, who, looks);
      const { shoot, close } = openRow(studio, meet, gpu, row, { width: cell, ...PHONE });
      let time = 0;
      return {
        timesFor: frames => Array.from({ length: frames }, (_, i) => (row.seconds * i) / (frames - 1)),
        seconds: row.seconds,
        get time() {
          return time;
        },
        // 무대가 requestAnimationFrame으로 돌아서 시계만 돌리면 된다.
        usesClock: true,
        step(dt) {
          time += dt;
        },
        shoot,
        close,
      };
    },
  };
};
export const MEET_CLIP = "meet/";

/** 앉는 자리마다 둘이 나란히 앉아 차례로 바뀌는 모습과, 혼자 앉아서 둘러보거나 다가온 상대에게 옆자리를 권하는 모습 */
const seatRows = ({ OUTDOORS, cozyBeatAt, COZY_FROM, isCozySeat, scaleAt, fitTo }: TMeet, who: TWho, looks: TLooks, frames: number): IMeetRow[] =>
  Object.values(OUTDOORS).flatMap(venue =>
    venue.seats.flatMap(seat => {
      const name = `${venue.id}-${seat.id}`;
      const at = fitTo(venue, seat.x + seat.slots[0]!, seat.ground + 12);
      const base = { venue: venue.id, at, me: looks[who] };
      const sit = (stage: TMeetStage) => stage.act();
      const join = { v: venue.id, x: seat.x + (seat.slots[1] ?? 0), g: seat.ground, s: seat.id, slot: 1 };
      const pair = (stage: TMeetStage) => (sit(stage), stage.remote(join));
      const isClose = isCozySeat(seat, scaleAt(venue, seat.ground));
      const times = [1.6];
      // 앉는 데 드는 1초쯤을 더해서, 모습마다 가운데를 찍는다.
      for (let t = COZY_FROM; times.length < frames; ) {
        const { seconds } = cozyBeatAt(t, `${venue.id}/${seat.id}`, isClose)!;
        times.push(t + 4 + 1);
        t += seconds + 0.01;
      }
      let freed = COZY_FROM;
      for (let isWrapped = false; isClose && !isWrapped; ) {
        const { kind, seconds } = cozyBeatAt(freed, `${venue.id}/${seat.id}`, isClose)!;
        isWrapped = kind === "wrap";
        freed += seconds + 0.001;
      }
      const night: TSky = { kind: "clear", night: true };
      const mate = { x: join.x, ground: seat.ground + 30, look: looks.mate };
      const alone = { ...base, id: `${name}-alone`, label: `${name}에 혼자 앉기`, start: sit, times: [2, 7, 8, 9.5, 12] };
      const stars = { ...alone, id: `${name}-stars`, label: `${name}에 혼자 앉아 별 가리키기`, sky: night, times: [6, 6.15, 6.3, 6.45, 6.6, 6.9, 9.6, 9.8, 10, 10.15, 10.3, 10.6] };
      if (seat.slots.length === 1) return [alone, stars];
      return [
        { ...base, id: name, label: `${name}에 나란히 앉기`, mate, start: pair, times },
        { ...base, id: `${name}-night`, label: `${name}에 밤에 앉기`, mate, sky: night, start: pair, times },
        { ...base, id: `${name}-rain`, label: `${name}에 비 오는 날 앉기`, mate, sky: RAIN, start: pair, times },
        { ...base, id: `${name}-rise`, label: `${name}에서 일어나기`, mate, start: pair, then: { at: 9, act: stage => stage.act() }, times: [8.9, 9.1, 9.25, 9.4, 9.8] },
        { ...base, id: `${name}-say`, label: `${name}에서 말하기`, mate, start: pair, then: { at: 9, act: stage => stage.say("오늘 참 좋다") }, times: [8.9, 9.5, 10.2, 12, 14] },
        { ...base, id: `${name}-hug`, label: `${name}에 앉아 있다가 안아주기`, mate, start: pair, then: { at: 9, act: stage => stage.duo("embrace") }, times: [9.35, 9.75, 10.3, 11.3, 12.1, 13] },
        { ...base, id: `${name}-rainhug`, label: `${name}에 비 오는 날 앉아 있다가 안아주기`, mate, sky: RAIN, start: pair, then: { at: 9, act: stage => stage.duo("embrace") }, times: [9.35, 9.75, 10.3, 11.3, 12.1, 13] },
        { ...base, id: `${name}-rainstroke`, label: `${name}에 비 오는 날 앉아 있다가 쓰다듬기`, mate, sky: RAIN, start: pair, then: { at: 9, act: stage => stage.duo("stroke") }, times: [9.35, 9.75, 10.3, 11.1, 11.6, 12.6] },
        { ...base, id: `${name}-kiss`, label: `${name}에 앉아 있다가 뽀뽀하기`, mate, start: pair, then: { at: 9, act: stage => stage.duo("kiss") }, times: [9.5, 9.85, 10.15, 10.6, 11.7, 13] },
        { ...base, id: `${name}-kissed`, label: `${name}에 앉아 있다가 뽀뽀받기`, mate, start: pair, then: { at: 9, act: stage => stage.remote(join, [{ k: "duo", a: "kiss", n: 1 }]) }, times: [9.5, 9.85, 10.15, 10.6, 11.7, 13] },
        { ...base, id: `${name}-stroke`, label: `${name}에 앉아 있다가 쓰다듬기`, mate, start: pair, then: { at: 9, act: stage => stage.duo("stroke") }, times: [9.35, 9.75, 10.3, 11.1, 11.6, 12.6] },
        { ...base, id: `${name}-stroked`, label: `${name}에 앉아 있다가 쓰다듬 받기`, mate, start: pair, then: { at: 9, act: stage => stage.remote(join, [{ k: "duo", a: "stroke", n: 1 }]) }, times: [9.35, 9.75, 10.3, 11.1, 11.6, 12.6] },
        { ...base, id: `${name}-wave`, label: `${name}에 앉은 채로 인사하기`, mate, start: pair, then: { at: 9, act: stage => stage.emote("wave") }, times: [9.2, 9.45, 9.7, 10, 10.7, 11.6] },
        { ...base, id: `${name}-love`, label: `${name}에 앉은 채로 하트 보내기`, mate, start: pair, then: { at: 9, act: stage => stage.emote("love") }, times: [9.3, 9.6, 10, 10.6, 11.3, 12.4] },
        { ...base, id: `${name}-sololove`, label: `${name}에 혼자 앉은 채로 하트 보내기`, start: sit, then: { at: 9, act: stage => stage.emote("love") }, times: [9.3, 9.6, 10, 10.6, 11.3, 12.4] },
        alone,
        stars,
        ...(isClose ? [{ ...base, id: `${name}-unwrap`, label: `${name}에서 감싼 팔 풀기`, mate, sky: night, start: pair, times: [-0.6, 0, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1, 1.3, 1.8].map(after => freed + after) }] : []),
        { ...base, id: `${name}-invite`, label: `${name}에서 다가온 상대에게 옆자리 권하기`, mate: { ...mate, x: seat.x + 130, ground: seat.ground + 40 }, start: sit, times: [1.2, 2.1, 2.3, 2.5, 4] },
      ];
    }),
  );

const paintRows = (title: string, rowsOf: (meet: TMeet, board: IBoard) => IMeetRow[], view: IMeetView = { ...CELL, isClose: true }) => async (board: IBoard) => {
  board.title(title);
  const ready = new Map<TStudio, TReadyMeet>();
  for (const studio of board.studios) ready.set(studio, await readyMeet(studio));
  const rows = rowsOf(ready.get(board.studios[0]!)!.meet, board).filter(({ id }) => !board.rows || board.rows.some(asked => id === asked || id.startsWith(`${asked}-`)));
  for (const row of rows) {
    board.section(`${row.label} · ${row.id}`);
    for (const studio of board.studios) {
      reseed();
      const { meet, gpu } = ready.get(studio)!;
      for (const [index, shot] of shootRow(studio, meet, gpu, row, view).entries()) board.add(studio, `${row.id}-${index}`, `${row.times[index]!.toFixed(2)}초`, shot);
      await rest();
    }
  }
};

export const paintMeetToys = paintRows("만나기의 놀 것", toyRows);
export const paintMeetBody = paintRows("만나기의 우산, 물, 말풍선, 문", () => BODY_ROWS);
/** 줄이 많아서 고르지 않으면 공원의 벤치와 돗자리만 그린다 */
export const paintMeetSeats = paintRows("만나기에서 앉아 있는 동안", (meet, { who, looks, frames, rows }) => seatRows(meet, who, looks, frames).filter(({ id }) => rows?.includes(id) ?? ["park-bench", "park-mat"].includes(id)), { width: cellWidth(6), height: 380, isClose: true, keeps: 262 });
/** 줄을 고르지 않으면 안무가 있는 놀 것만 그린다 */
export const paintMeetActs = paintRows(
  "놀 것을 쓰는 안무",
  (meet, { who, looks, frames, rows }) => actRows(meet, who, looks, frames).filter(({ id, hasRoutine, isExtra }) => (rows ? !isExtra || rows.includes(id) : hasRoutine && !isExtra)),
  { width: cellWidth(PER_ROW), height: 380, isClose: true, keeps: 225 },
);
/** 둘이 함께 나오는 줄은 칸이 넓어야 둘 다 보인다 */
export const paintMeetDuos = paintRows(
  "놀 것을 쓰는 상대 곁",
  (meet, { who, looks, frames, rows }) => actRows(meet, who, looks, frames).filter(({ id, hasRoutine }) => (rows ? rows.includes(id) : hasRoutine && id.endsWith("-near"))),
  { width: cellWidth(4), height: 380, isClose: true, keeps: 262 },
);
export const paintMeetWays = paintRows("걷는 쪽", (_, { who, looks }) => wayRows(who, looks));
