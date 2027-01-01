import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { TSky } from "@/features/pet/stageRoom";
import type { IMeetGpu } from "@/features/pet/meet/meetPainter";
import type { TMeetStage } from "@/features/pet/meet/meetStage";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import { cellWidth, type IBoard } from "./board";
import { passTime, reseed, rest } from "./clock";
import { PLAIN } from "./looks";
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
  /** 찍을 때(초) */
  times: readonly number[];
}

const loadMeet = async (draft: string | undefined) => {
  const from = <T>(file: string) => import(/* @vite-ignore */ `/src/features/pet/meet/${file}${draft ? `?draft=${draft}` : ""}`) as Promise<T>;
  const [stage, gpu, plans, venues] = await Promise.all([
    from<typeof import("@/features/pet/meet/meetStage")>("meetStage.ts"),
    from<typeof import("@/features/pet/meet/meetGpu")>("meetGpu.ts"),
    from<typeof import("@/features/pet/meet/venuePlans")>("venuePlans.ts"),
    from<typeof import("@/features/pet/meet/venues")>("venues.ts"),
  ]);
  return { ...stage, ...gpu, ...plans, ...venues };
};
type TMeet = Awaited<ReturnType<typeof loadMeet>>;

const CLEAR: TSky = { kind: "clear", night: false };
const RAIN: TSky = { kind: "rain", night: false };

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
  { id: "rain-meet", label: "다가온 상대와 우산을 같이 쓰기 시작할 때", venue: "park", at: { x: 740, ground: 740 }, sky: RAIN, mate: { x: 900, ground: 740 }, start: stage => stage.remote({ v: "park", x: 785, g: 740 }), times: SHOTS },
  { id: "hand-left", label: "왼쪽에 있는 고양이 쓰다듬기", venue: "village", at: { x: 1425, ground: 656 }, start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-front", label: "고양이 앞에 겹쳐 서서 쓰다듬기", venue: "village", at: { x: 1362, ground: 668 }, start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-held", label: "고양이 쪽 손에 든 채 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, me: plain({ right: ["icecream"] }), start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-both", label: "두 손에 든 채 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, me: plain({ both: ["camera"] }), start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-rain", label: "우산을 쓰고 쓰다듬기", venue: "village", at: { x: 1300, ground: 656 }, sky: RAIN, start: stage => stage.goTo("cat"), isUse: true, times: USES },
  { id: "hand-fire", label: "왼쪽에 있는 모닥불 피우기", venue: "camp", at: { x: 1215, ground: 730 }, me: PLAIN.male, start: stage => stage.goTo("fire"), isUse: true, times: USES },
  { id: "eat-held", label: "물건을 든 채 붕어빵 먹기", venue: "market", at: { x: 330, ground: 640 }, me: plain({ right: ["icecream"] }), start: stage => stage.goTo("bun"), isUse: true, times: USES },
  { id: "eat-rain", label: "우산을 쓰고 붕어빵 먹기", venue: "market", at: { x: 330, ground: 640 }, sky: RAIN, start: stage => stage.goTo("bun"), isUse: true, times: USES },
  { id: "ball-run", label: "공을 몰고 가기", venue: "park", at: { x: 760, ground: 690 }, start: stage => stage.steer(1, 0), times: [0.3, 0.45, 0.6, 0.8, 1.1] },
  { id: "ride-carousel", label: "회전목마 타기", venue: "fair", at: { x: 560, ground: 745 }, start: stage => stage.act(), times: [0.5, 1, 1.6, 2.4, 3.2] },
  { id: "ride-swan", label: "오리배 타기", venue: "lake", at: { x: 620, ground: 640 }, start: stage => stage.act(), times: [0.5, 1, 1.6, 2.4, 3.2] },
  { id: "ride-bike", label: "자전거 타기", venue: "river", at: { x: 1100, ground: 705 }, start: stage => stage.act(), times: [0.5, 1, 1.6, 2.4, 3.2] },
  { id: "snow-alone", label: "눈 오는 날", venue: "park", at: { x: 760, ground: 740 }, sky: { kind: "snow", night: false }, start: still, times: SHOTS },
  { id: "wade-in", label: "탕에 걸어 들어가기", venue: "spa", at: { x: 930, ground: 736 }, start: stage => stage.steer(1, 0), times: [0.3, 0.6, 0.9, 1.3, 1.8] },
  { id: "wade-stand", label: "탕 가운데에 서기", venue: "spa", at: { x: 1180, ground: 738 }, start: still, times: SHOTS },
  { id: "soak", label: "몸 담그기", venue: "spa", at: { x: 1180, ground: 738 }, start: stage => stage.act(), times: SHOTS },
  { id: "soak-male", label: "남자가 몸 담그기", venue: "spa", at: { x: 1180, ground: 738 }, me: PLAIN.male, start: stage => stage.act(), times: SHOTS },
  { id: "falls-stand", label: "폭포 못에 서기", venue: "falls", at: { x: 1100, ground: 690 }, me: PLAIN.male, start: still, times: SHOTS },
  ...(["wave", "hop", "dance", "love", "cheer"] as const).map((name): IMeetRow => ({ id: `emote-${name}`, label: `혼자 하는 ${name}`, venue: "park", at: { x: 760, ground: 740 }, start: stage => stage.emote(name), times: SHOTS })),
  { id: "say", label: "말하기", venue: "park", at: { x: 760, ground: 740 }, start: stage => stage.say("오늘 날씨가 참 좋다"), times: SHOTS },
  { id: "say-hat", label: "모자를 쓰고 말하기", venue: "park", at: { x: 760, ground: 740 }, me: plain({ hat: ["straw", "#f6cf5f"] }), start: stage => stage.say("모자 어때?"), times: SHOTS },
  { id: "say-pair", label: "둘이 말하기", venue: "park", at: { x: 740, ground: 740 }, mate: { x: 800, ground: 740 }, start: stage => (stage.say("안녕"), stage.remote({ v: "park", x: 800, g: 740 }, [{ k: "say", t: "반가워" }])), times: SHOTS },
  { id: "door-home", label: "집의 문 앞", venue: "myHome", at: { x: 520, ground: 262 }, start: still, times: SHOTS },
  { id: "door-near", label: "집의 문에 다가서기", venue: "myHome", at: { x: 520, ground: 262 }, start: stage => stage.steer(0.3, -1), times: SHOTS },
  { id: "home-behind", label: "집의 소파 뒤로 지나가기", venue: "myHome", at: { x: 520, ground: 262 }, start: stage => stage.steer(-1, -0.25), times: [0.3, 0.6, 0.9, 1.2, 1.5] },
  { id: "home-front", label: "집의 소파 앞으로 지나가기", venue: "myHome", at: { x: 520, ground: 262 }, start: stage => stage.steer(-1, 0.5), times: [0.3, 0.6, 0.9, 1.2, 1.5] },
  { id: "door-ours", label: "우리 방의 문 앞", venue: "ourRoom", at: { x: 720, ground: 256 }, start: still, times: SHOTS },
  { id: "door-village", label: "동네의 내 집 문 앞", venue: "village", at: { x: 500, ground: 600 }, start: still, times: SHOTS },
];

const shootRow = (studio: TStudio, meet: TMeet, gpu: IMeetGpu | undefined, row: IMeetRow) => {
  const { pet } = studio;
  const canvas = document.createElement("canvas");
  let isUsed = !row.isUse;
  const use = () => {
    isUsed = true;
  };
  const events = { onHud() {}, onSend: (event: { k: string }) => event.k === "ball" && use(), onFlush() {}, onCare() {}, onHaptic() {}, onUse: use, onMateFind() {}, onWrite: use };
  const home = pet.furnishedOf({ ...pet.DEFAULT_HOME, furniture: ["clock", "frame", "tulips", "rug", "lamp", "shelf", "plant", "sofa"] }, null);
  const homes = { mine: home, partner: home, ours: pet.EMPTY_ROOM };
  const venue = meet.venueOf(row.venue, homes);
  // 무대는 들어온 사람을 spawn에 세운다.
  const { spawn } = venue;
  if (!venue.isHome) venue.spawn = row.at;
  const stage = meet.createMeetStage(canvas, events, row.venue, false, !!gpu);
  stage.setClose(true);
  stage.resize(CELL.width, CELL.height);
  stage.setGpu(gpu);
  const sky = row.sky ?? CLEAR;
  stage.set({ me: row.me ?? PLAIN.female, mate: row.mate?.look ?? PLAIN.male, names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: sky, partner: sky }, isLoaded: true });
  venue.spawn = spawn;
  const { mate } = row;
  if (mate) stage.remote({ v: row.venue, x: mate.x, g: mate.ground });
  // 화면이 동그랗게 열리기를 기다린다.
  passTime(1500);
  if (venue.isHome) {
    stage.tap(0, 0);
    passTime(100);
  }
  row.start(stage);
  for (let waited = 0; !isUsed && waited < WAIT_SECONDS * 1000; waited += TICK_MS) passTime(TICK_MS);
  let time = 0;
  const shots = row.times.map(at => {
    passTime((at - time) * 1000);
    time = at;
    const shot = document.createElement("canvas");
    shot.width = canvas.width;
    shot.height = canvas.height;
    const ctx = shot.getContext("2d")!;
    for (const layer of [canvas, ...(gpu ? [gpu.canvas, gpu.top] : [])]) ctx.drawImage(layer, 0, 0, shot.width, shot.height);
    return shot;
  });
  stage.destroy();
  return shots;
};

const paintRows = (title: string, rowsOf: (meet: TMeet) => IMeetRow[]) => async (board: IBoard) => {
  board.title(title);
  const meets = new Map<TStudio, { meet: TMeet; gpu: IMeetGpu | undefined }>();
  for (const studio of board.studios) {
    const meet = await loadMeet(studio.draft);
    const [middle, top] = [document.createElement("canvas"), document.createElement("canvas")];
    const gpu = studio.kind === "gpu" ? await withFrames(meet.createMeetGpu(middle, top, () => {
      throw new Error("그리다가 GPU를 잃었어요");
    })) : undefined;
    meets.set(studio, { meet, gpu });
  }
  const rows = rowsOf(meets.get(board.studios[0]!)!.meet).filter(({ id }) => !board.rows || board.rows.some(asked => id === asked || id.startsWith(`${asked}-`)));
  for (const row of rows) {
    board.section(`${row.label} · ${row.id}`);
    for (const studio of board.studios) {
      reseed();
      const { meet, gpu } = meets.get(studio)!;
      for (const [index, shot] of shootRow(studio, meet, gpu, row).entries()) board.add(studio, `${row.id}-${index}`, `${row.times[index]!.toFixed(2)}초`, shot);
      await rest();
    }
  }
};

export const paintMeetToys = paintRows("만나기의 놀 것", toyRows);
export const paintMeetBody = paintRows("만나기의 우산, 물, 말풍선, 문", () => BODY_ROWS);
