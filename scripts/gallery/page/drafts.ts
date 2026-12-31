import type { TActor } from "@/features/pet/actor";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { DUETS, paintDuets, paintSolo, soloRow, strideOf, type IRow } from "./acts";
import { cellWidth, type IBoard } from "./board";
import { passTime, reseed, rest } from "./clock";
import { frameBeside, standAt } from "./furniture";
import { FIRST, WHO_LABELS, type TWho } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 몸의 비율이나 동작을 바꾼 시안을 지금 그림과 견주는 판. 옷과 머리는 몇 가지만 입혀서 같은 차림끼리 나란히 본다 */

const WHOS: TWho[] = ["male", "female"];
const GROUND = 296;

/** 색이 있는 옷. 흰 티는 벽과 색이 비슷해서 팔이 움직이는 것이 잘 안 보인다 */
const WORN: Record<TWho, ICharacterSpec> = {
  male: { ...FIRST.male, top: ["stripe", "#8fb4e3", "#ffffff"], shoes: "#e8695a" },
  female: { ...FIRST.female, hair: ["fringe", "#7a5238"], top: ["sweater", "#f7b2c4", "#e8695a"] },
};

type TLook = readonly [id: string, label: string, spec: ICharacterSpec];

const LOOKS: { label: string; looks: TLook[] }[] = [
  { label: "처음 고른 모습", looks: WHOS.map(who => [`first-${who}`, WHO_LABELS[who], FIRST[who]]) },
  {
    label: "눈과 입",
    looks: [
      ["smile-male", "웃는 눈", { ...FIRST.male, eyes: "smile" }],
      ["smile-female", "웃는 눈", { ...FIRST.female, eyes: "smile" }],
      ["open-male", "벌린 입", { ...FIRST.male, mouth: "open" }],
      ["cat-female", "고양이 입", { ...FIRST.female, mouth: "cat" }],
      ["wink-female", "웃는 눈과 벌린 입", { ...FIRST.female, eyes: "smile", mouth: "open" }],
      ["flat-male", "일자 입", { ...FIRST.male, mouth: "flat" }],
    ],
  },
  {
    label: "머리와 옷",
    looks: [
      ["worn-male", "줄무늬 티와 반바지", WORN.male],
      ["worn-female", "니트와 치마", WORN.female],
      ["knit-male", "니트", { ...FIRST.male, hair: ["spiky", "#7a5238"], top: ["sweater", "#9ccf9a", "#fbf7f2"], bottom: ["shorts", "#5b6478"] }],
      ["tee-female", "색 있는 티", { ...FIRST.female, top: ["tee", "#f6cf5f"], bottom: ["skirt", "#e8695a"], shoes: "#8fb4e3" }],
    ],
  },
];

const stand = (studio: TStudio, x: number, spec: ICharacterSpec) => {
  const actor = studio.pet.createActor({ x, ground: GROUND });
  actor.setStill(true);
  actor.setHolding(studio.pet.holdingOf(spec));
  actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
  actor.update(0.1, WORLD);
  return actor;
};

const LOOK_CROP: ICrop = { left: 172, top: 112, width: 156, height: 196 };
const LOOK_COLUMNS = 8;

export const paintDraftLooks = async (board: IBoard) => {
  board.title("시안: 서 있는 모습");
  const ratio = (cellWidth(LOOK_COLUMNS) * devicePixelRatio) / LOOK_CROP.width;
  const rooms = board.studios.map(studio => ({ room: roomOf(studio, LOOK_CROP, ratio), marks: studio.pet.createMarks() }));
  for (const { label, looks } of LOOKS) {
    board.section(label);
    for (const [id, name, spec] of looks)
      for (const [i, studio] of board.studios.entries()) {
        reseed();
        board.add(studio, id, name, studio.shoot(LOOK_CROP, ratio, { actor: stand(studio, 250, spec), ...rooms[i]!, spec: { ...spec, name: "" } }));
        await rest();
      }
  }
};

const PAIR_CROP: ICrop = { left: 112, top: 108, width: 276, height: 204 };
const PAIR_COLUMNS = 4;
/** 나란히 선 두 사람의 가운데 사이. 머리 너비보다 조금 넓다 */
const PAIR_APART = 118;

/** 지금 것과 시안을 한 줄에 놓는다. 고를 때 보는 그림이다 */
export const paintDraftLineup = async (board: IBoard) => {
  board.title("지금 캐릭터와 시안");
  const ratio = (cellWidth(PAIR_COLUMNS) * devicePixelRatio) / PAIR_CROP.width;
  const rows: { id: string; label: string; looks: Record<TWho, ICharacterSpec> }[] = [
    { id: "first", label: "처음 고른 모습", looks: FIRST },
    { id: "worn", label: "다른 옷과 표정", looks: { male: { ...WORN.male, eyes: "smile" }, female: { ...WORN.female, mouth: "open" } } },
  ];
  for (const { id, label, looks } of rows) {
    board.section(label);
    for (const studio of board.studios) {
      reseed();
      const [actor, mate] = [-1, 1].map((side, i) => stand(studio, 250 + (side * PAIR_APART) / 2, looks[WHOS[i]!])) as [TActor, TActor];
      const parts = { actor, mate, spec: { ...looks.male, name: "" }, mateSpec: { ...looks.female, name: "" }, isShared: true };
      board.add(studio, id, "", studio.shoot(PAIR_CROP, ratio, { ...parts, room: roomOf(studio, PAIR_CROP, ratio), marks: studio.pet.createMarks() }));
      await rest();
    }
  }
};

/** 팔과 다리의 길이를 잴 자리. 몸의 자리를 옮긴 시안은 rig.ts에서 MEASURE로 내보내고, 없으면 지금 rig.ts의 값을 쓴다 */
interface IMeasure {
  shoulder: readonly [number, number];
  hand: readonly [number, number];
  hipY: number;
  foot: readonly [number, number];
  ground: number;
  top: number;
  chin: number;
}
const NOW: IMeasure = { shoulder: [78, 135], hand: [57.5, 163.5], hipY: 164, foot: [88.5, 204], ground: 211, top: 14, chin: 138 };
const measureOf = ({ pet }: TStudio) => (pet as { MEASURE?: IMeasure }).MEASURE ?? NOW;

const TICK = 1 / 60;

/** 동작을 처음부터 끝까지 돌리면서 손과 발이 몸에서 움직인 폭을 잰다. 값은 방 그림의 칸이고, 390px 화면에서 1칸이 1px이다 */
const rangesOf = (studio: TStudio, start: (actor: TActor) => void, from: number, to: number) => {
  const { pet } = studio;
  const measure = measureOf(studio);
  reseed();
  const actor = pet.createActor({ x: 150, ground: GROUND });
  actor.setDriven(true);
  actor.update(TICK, WORLD);
  start(actor);
  const figure = pet.figureOf({ ...WORN.female, name: "" }, 0);
  const spans = { hand: [Infinity, -Infinity, Infinity, -Infinity], foot: [Infinity, -Infinity, Infinity, -Infinity] };
  const at = { x: 0, y: 0 };
  for (let time = 0; time < to; time += TICK) {
    actor.update(TICK, WORLD);
    if (time < from) continue;
    const lifts = pet.liftsOf(figure, actor.pose);
    for (const [name, part, point] of [
      ["hand", lifts.has("arm-l") ? "lift-l" : "arm-l", measure.hand],
      ["foot", "leg-l", measure.foot],
    ] as const) {
      pet.warpOf(part, figure, actor.pose, actor.place)(point[0], point[1], at);
      const span = spans[name];
      span[0] = Math.min(span[0]!, at.x - actor.place.x);
      span[1] = Math.max(span[1]!, at.x - actor.place.x);
      span[2] = Math.min(span[2]!, at.y - actor.place.y);
      span[3] = Math.max(span[3]!, at.y - actor.place.y);
    }
  }
  const round = (v: number) => Math.round(v * 10) / 10;
  return { handX: round(spans.hand[1]! - spans.hand[0]!), handY: round(spans.hand[3]! - spans.hand[2]!), footX: round(spans.foot[1]! - spans.foot[0]!), footY: round(spans.foot[3]! - spans.foot[2]!) };
};

const stepSeconds = (pace: number) => (Math.PI * 2) / (7 + pace * 0.07);

/** 서 있을 때의 팔과 다리 길이, 걸을 때와 손을 흔들 때 손발이 움직인 폭을 잰다 */
const measure = (board: IBoard) => {
  for (const studio of board.studios) {
    const { shoulder, hand, hipY, ground, top, chin } = measureOf(studio);
    const actor = stand(studio, 250, FIRST.female);
    const { scale } = actor.place;
    const round = (v: number) => Math.round(v * 10) / 10;
    board.note(board.nameOf(studio), {
      scale: round(scale * 100) / 100,
      height: round((ground - top) * scale),
      head: round((chin - top) * scale),
      arm: round(Math.hypot(hand[0] - shoulder[0], hand[1] - shoulder[1]) * scale),
      leg: round((ground - hipY) * scale),
      walk: rangesOf(studio, each => each.walkTo({ x: 900, ground: GROUND }), 0.7, 0.7 + stepSeconds(56)),
      drive: rangesOf(studio, each => each.steer(1, 0, 150), 0.7, 0.7 + stepSeconds(150)),
      wave: rangesOf(studio, each => each.begin("wave"), 0, 1.6),
    });
  }
};

export const paintDraftActs = async (board: IBoard) => {
  board.title("시안: 동작");
  measure(board);
  const walks: IRow[] = [
    { id: "step", label: "옆으로 걷는 한 걸음", x: 150, follows: true, start: actor => actor.walkTo({ x: 600, ground: GROUND }), times: strideOf(56) },
    { id: "drive", label: "만나기에서 조이스틱으로 걷는 한 걸음", x: 150, follows: true, start: actor => actor.steer(1, 0, 150), times: strideOf(150) },
  ];
  await paintSolo(board, [soloRow(board, "wave"), ...walks], WORN);
  await paintDuets(board, DUETS.filter(({ id }) => id === "embrace"), WORN, 2);
};

const ROOM_CROP: ICrop = { left: 0, top: 0, width: 360, height: 330 };
const ROOM_FURNITURE = ["clock", "frame", "tulips", "rug", "lamp", "shelf", "plant", "books", "armchair", "sofa", "garland"];
/** 가구 옆에 세워 볼 것. 앉는 것, 키가 큰 것, 손에 닿는 것을 고른다 */
const BESIDE = ["armchair", "sofa", "shelf", "fridge", "tea", "vanity", "piano", "longmirror"];
/** furniture.ts와 같은 배율이라 가구 판과 크기를 견줄 수 있다 */
const BESIDE_SCALE = 0.72;

export const paintDraftRooms = async (board: IBoard) => {
  board.title("시안: 방과 가구 옆에 선 모습");
  board.section("가구를 놓은 방. 390px 화면에서 보는 크기다");
  const ratio = (cellWidth(4) * devicePixelRatio) / ROOM_CROP.width;
  for (const studio of board.studios) {
    reseed();
    const home = { ...studio.pet.DEFAULT_HOME, furniture: ROOM_FURNITURE };
    const room = roomOf(studio, ROOM_CROP, ratio, ROOM_FURNITURE);
    room.update(TICK, WORLD);
    const [actor, mate] = [128, 236].map((x, i) => stand(studio, x, WORN[WHOS[i]!])) as [TActor, TActor];
    const parts = { actor, mate, spec: { ...WORN.male, name: "" }, mateSpec: { ...WORN.female, name: "" }, isShared: true };
    board.add(studio, "room", "", studio.shoot(ROOM_CROP, ratio, { ...parts, room, marks: studio.pet.createMarks(), home, windows: [0] }));
    await rest();
  }
  const beside = BESIDE_SCALE * devicePixelRatio;
  for (const name of BESIDE) {
    board.section(board.studios[0]!.pet.FURNITURE_LABELS[name]!);
    for (const studio of board.studios) {
      reseed();
      const { x, crop } = frameBeside(studio.pet.buildItem(name)!.box, 96, 326);
      const room = roomOf(studio, crop, beside, [name]);
      room.update(TICK, WORLD);
      const home = { ...studio.pet.DEFAULT_HOME, furniture: [name] };
      board.add(studio, name, "", studio.shoot(crop, beside, { actor: standAt(studio, x, GROUND), room, marks: studio.pet.createMarks(), spec: { ...WORN.female, name: "" }, home }));
      await rest();
    }
  }
};

/** 온몸을 담는 자리. 그림판 위아래 여백은 Character.tsx의 WHOLE과 같다 */
const wholeOf = (studio: TStudio) => [-10, -44, 220, measureOf(studio).ground + 9 + 44] as const;
const HEAD_VIEW = [12, -18, 176, 176] as const;
/** 지금 그림이 화면에 놓이는 높이(CSS px). 지도 핀은 mapMarkers의 PIN_SIZE + 8을 폭으로, 위젯은 widgetAssets의 FULL과 HEAD를 3으로 나눈 폭으로 그린다 */
const SMALL = [
  { id: "pin", label: "지도 핀, 높이 67px", height: 67, isHead: false },
  { id: "widget", label: "위젯의 온몸, 높이 96px", height: 96, isHead: false },
  { id: "widget-head", label: "위젯의 얼굴, 56px", height: 56, isHead: true },
  { id: "tiny", label: "더 줄인 온몸, 높이 44px", height: 44, isHead: false },
];

const pump = async <T>(work: Promise<T>) => {
  let isDone = false;
  void work.finally(() => (isDone = true));
  while (!isDone) {
    passTime(16);
    await rest();
  }
  return work;
};

/** 지도와 위젯처럼 작게 쓰는 자리. 쓰는 크기 그대로 그리고, 옆에 세 배로 키운 것을 붙인다 */
export const paintDraftSmall = async (board: IBoard) => {
  board.title("시안: 작은 크기");
  for (const { id, label, height, isHead } of SMALL) {
    board.section(label);
    for (const who of WHOS)
      for (const studio of board.studios) {
        const view = isHead ? HEAD_VIEW : wholeOf(studio);
        const width = Math.round((height * view[2]) / view[3]);
        const spec = { ...WORN[who], name: "" };
        // 앱은 화면 배율의 세 배까지 구워 두고 줄여 그린다.
        const baked = await pump(studio.pet.bakePortrait(spec, view, width * 3, isHead));
        const cell = document.createElement("canvas");
        const zoom = 3;
        cell.width = Math.round((width * (1 + zoom) + 24) * devicePixelRatio);
        cell.height = Math.round(height * zoom * devicePixelRatio);
        const ctx = cell.getContext("2d")!;
        ctx.scale(devicePixelRatio, devicePixelRatio);
        ctx.fillStyle = "#e9f1e4";
        ctx.fillRect(0, 0, cell.width, cell.height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(baked, 8, height * zoom - height - 8, width, height);
        ctx.drawImage(baked, width + 16, 0, width * zoom, height * zoom);
        board.add(studio, `${id}-${who}`, WHO_LABELS[who], cell);
        await rest();
      }
  }
};
