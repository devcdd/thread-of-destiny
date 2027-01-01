import type { IMeetGpu } from "@/features/pet/meet/meetPainter";
import type { TMeetStage } from "@/features/pet/meet/meetStage";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import type { TPetAction } from "@/features/pet/api";
import type { IRoomItem } from "@/features/pet/room/roomPlan";
import type { TSky } from "@/features/pet/stageRoom";
import { passTime, real, reseed } from "./clock";
import { MOVING } from "./looks";
import { countDraws, startLedger } from "./perfLedger";
import { withFrames } from "./studio";

/**
 * 돌보기와 만나기의 무대를 휴대폰 크기로 돌려서 한 프레임에 드는 시간을 잰다. perf.mjs가 장면을 고르고 CPU 시간을 읽는다.
 * 하루 전 커밋의 코드도 같은 장면으로 재야 해서, 앱의 모듈은 모두 주소로 불러오고 그때 없던 모듈은 쓰지 않는다
 */

/** 앱의 화면 크기(CSS px) */
const SCREEN = { width: 390, height: 800 };
/** 돌보기에서 화면 위아래의 버튼이 가리는 크기 */
const CLEAR = { top: 56, bottom: 150 };
const FRAME_MS = 1000 / 60;
/** 화면이 열리고 그림을 다 구울 때까지 돌려 두는 시간 */
const WARM_MS = 3000;
/** 조이스틱을 한쪽으로 미는 시간(초) */
const PUSH_SECONDS = 1.6;
/** 돌보기와 둘이 하는 동작을 다시 시작하는 간격(초) */
const AGAIN_SECONDS = 3.2;

interface IPerfStage {
  /** t는 재기 시작한 뒤로 지난 시간(초)이다 */
  step?: (t: number, isEvery: (seconds: number) => boolean) => void;
  layers: HTMLCanvasElement[];
  close: () => void;
}

const from = <T>(file: string) => import(/* @vite-ignore */ `/src/features/pet/${file}`) as Promise<T>;

const loadCare = async () => {
  const [gpuPainter, petStage, home, careActions, ourRoom] = await Promise.all([
    from<typeof import("@/features/pet/gpu/gpuPainter")>("gpu/gpuPainter.ts"),
    from<typeof import("@/features/pet/petStage")>("petStage.ts"),
    from<typeof import("@/features/pet/home")>("home.ts"),
    from<typeof import("@/features/pet/careActions")>("careActions.tsx"),
    from<typeof import("@/features/pet/room/roomPlan")>("room/roomPlan.ts"),
  ]);
  return { ...gpuPainter, ...petStage, ...home, ...careActions, ...ourRoom };
};

const loadMeet = async () => {
  const [stage, gpu, venues, stageView, homePlan] = await Promise.all([
    from<typeof import("@/features/pet/meet/meetStage")>("meet/meetStage.ts"),
    from<typeof import("@/features/pet/meet/meetGpu")>("meet/meetGpu.ts"),
    from<typeof import("@/features/pet/meet/venues")>("meet/venues.ts"),
    from<typeof import("@/features/pet/stageView")>("stageView.ts"),
    from<typeof import("@/features/pet/room/homePlan")>("room/homePlan.ts"),
  ]);
  return { ...stage, ...gpu, ...venues, ...stageView, ...homePlan };
};

const FURNITURE = ["clock", "frame", "tulips", "rug", "lamp", "shelf", "plant", "sofa", "pendant"];
/** 우리 방을 가득 채운 배치 */
const FULL_ROOM: readonly (readonly [name: string, x: number, y: number])[] = [
  ["frame", 271, 60], ["clock", 120, 50], ["neon", 420, 62], ["map", -60, 70], ["garland", 200, -40], ["pendant", 60, -40], ["disco", 460, -40],
  ["shelf", -62, 224], ["cabinet", 20, 226], ["fridge", 640, 226], ["longclock", 500, 226], ["plant", 572, 226], ["monstera", 110, 232], ["lamp", 398, 236],
  ["heartrug", 271, 372], ["checkrug", 540, 360], ["sofa", 271, 262], ["armchair", 470, 290], ["tea", 300, 330], ["fireplace", 180, 240],
  ["teddy", 60, 330], ["cat", 380, 380], ["guitar", 660, 300], ["turntable", 0, 300], ["fishbowl", 600, 320], ["heater", 150, 320], ["tree", 720, 260], ["books", 430, 350],
];

const openScreen = async () => {
  const onLost = () => {
    throw new Error("그리다가 GPU를 잃었어요");
  };
  const [pet, meet] = await Promise.all([loadCare(), loadMeet()]);
  const canvas = document.createElement("canvas");
  const painter = await withFrames(pet.createGpuPainter(canvas, onLost));
  const [middle, top] = [document.createElement("canvas"), document.createElement("canvas")];
  const gpu = await withFrames(meet.createMeetGpu(middle, top, onLost));
  return { pet, canvas, painter, meet, gpu, middle, top };
};
type TScreen = Awaited<ReturnType<typeof openScreen>>;

const homeOf = ({ pet, meet }: TScreen) => meet.furnishedOf({ ...pet.DEFAULT_HOME, furniture: FURNITURE }, null);

/** 앱처럼 canvas를 겹쳐 놓아야 화면에 합치는 일까지 같이 잰다 */
const show = (layers: HTMLCanvasElement[]) => {
  for (const layer of layers) {
    layer.style.cssText = `position:absolute;left:0;top:0;width:${SCREEN.width}px;height:${SCREEN.height}px`;
    document.body.append(layer);
  }
};

const openCare = (screen: TScreen, action?: TPetAction): IPerfStage => {
  const { pet, painter, meet } = screen;
  const nothing = () => {};
  const [own, outside] = [document.createElement("canvas"), document.createElement("canvas")];
  const stage = pet.createPetStage(own, { onTap: nothing, onRub: nothing, onSay: nothing, onHaptic: nothing, onAnchor: nothing }, false, outside);
  stage.replacePainter(painter, nothing);
  const { HOME_ROOM } = meet;
  stage.resize(SCREEN.width, SCREEN.height, meet.homeShot(SCREEN.width, SCREEN.height, CLEAR, HOME_ROOM.right - HOME_ROOM.left), "home", { bottom: CLEAR.bottom, side: 0, sideEnd: 0 });
  const input = { spec: MOVING.female, home: homeOf(screen), scene: "room" as const, weather: { kind: "clear", night: false, tempC: 18 } as const, mate: MOVING.male, stats: { fullness: 70, energy: 70, happiness: 70 }, staysPut: false, isWaiting: false };
  stage.set(input);
  const layers = [own, screen.canvas];
  show(layers);
  let key = 0;
  const info = pet.ACTIONS.find(each => each.action === action);
  return {
    layers,
    step: (_, isEvery) => {
      if (info && isEvery(AGAIN_SECONDS)) stage.set({ ...input, spec: { ...input.spec, ...info.poses[0] }, scene: info.scene ?? "room", reaction: { action: info.action, key: ++key, ms: info.ms } });
    },
    close: () => stage.destroy(),
  };
};

interface IMeetOptions {
  at?: { x: number; ground: number };
  sky?: TSky;
  /** 만나기에 들어와 있는 상대가 나와 떨어져 선 거리 */
  mate?: number;
  isFull?: boolean;
  step?: (stage: TMeetStage, t: number, isEvery: (seconds: number) => boolean) => void;
}

const openMeet = (screen: TScreen, id: TVenueId, { at, sky = { kind: "clear", night: false }, mate, isFull, step }: IMeetOptions): IPerfStage => {
  const { pet, meet, gpu, middle, top } = screen;
  const canvas = document.createElement("canvas");
  const nothing = () => {};
  const home = homeOf(screen);
  const items: IRoomItem[] = (isFull ? FULL_ROOM : []).map(([name, x, y], i) => ({ id: `${name}-${i}`, name, x, y, flip: false }));
  const homes = { mine: home, partner: home, ours: { ...pet.EMPTY_ROOM, items } };
  const venue = meet.venueOf(id, homes);
  const { spawn } = venue;
  if (at) venue.spawn = at;
  const events = { onHud: nothing, onSend: nothing, onFlush: nothing, onCare: nothing, onHaptic: nothing, onUse: nothing, onMateFind: nothing, onWrite: nothing };
  const stage = meet.createMeetStage(canvas, events, id, false, true);
  stage.resize(SCREEN.width, SCREEN.height, CLEAR);
  stage.setGpu(gpu as IMeetGpu);
  stage.set({ me: MOVING.female, mate: MOVING.male, names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: sky, partner: sky }, isLoaded: true });
  venue.spawn = spawn;
  if (mate !== undefined) stage.remote({ v: id, x: (at ?? spawn).x + mate, g: (at ?? spawn).ground });
  const layers = [canvas, middle, top];
  show(layers);
  return { layers, step: (t, isEvery) => step?.(stage, t, isEvery), close: () => stage.destroy() };
};

/** 양옆으로 번갈아 걷는다 */
const pace = (stage: TMeetStage, t: number, isEvery: (seconds: number) => boolean) => {
  if (isEvery(PUSH_SECONDS)) stage.steer(Math.floor(t / PUSH_SECONDS + 0.01) % 2 === 0 ? 1 : -1, 0);
};
/** 장소를 차례로 옮겨 다닌다. 떠난 장소의 그림이 메모리에 남는지 볼 때 쓴다 */
const TOUR: readonly TVenueId[] = ["village", "park", "beach", "market", "farm"];
const TOUR_SECONDS = 4;
const RAIN: TSky = { kind: "rain", night: false };
const NIGHT: TSky = { kind: "clear", night: true };

const SCENES: Record<string, (screen: TScreen) => IPerfStage> = {
  "care-idle": screen => openCare(screen),
  "care-pat": screen => openCare(screen, "pat"),
  "care-feed": screen => openCare(screen, "feed"),
  "home-walk": screen => openMeet(screen, "myHome", { step: pace }),
  "village-walk": screen => openMeet(screen, "village", { at: { x: 900, ground: 720 }, step: pace }),
  "farm-walk": screen => openMeet(screen, "farm", { step: pace }),
  "park-idle": screen => openMeet(screen, "park", { at: { x: 760, ground: 740 } }),
  "park-night": screen => openMeet(screen, "park", { at: { x: 760, ground: 740 }, sky: NIGHT, step: pace }),
  "park-rain": screen => openMeet(screen, "park", { at: { x: 760, ground: 740 }, sky: RAIN, step: pace }),
  "park-hug": screen => openMeet(screen, "park", { at: { x: 740, ground: 740 }, mate: 70, step: (stage, _, isEvery) => isEvery(AGAIN_SECONDS) && stage.duo("embrace") }),
  "park-pond": screen => openMeet(screen, "park", { at: { x: 1195, ground: 716 }, step: (stage, _, isEvery) => isEvery(AGAIN_SECONDS) && stage.goTo("pond") }),
  tour: screen => openMeet(screen, "park", { step: (stage, t, isEvery) => isEvery(TOUR_SECONDS) && stage.travel(TOUR[Math.floor(t / TOUR_SECONDS + 0.01) % TOUR.length]!) }),
  "room-idle": screen => openMeet(screen, "ourRoom", { isFull: true }),
  "room-walk": screen => openMeet(screen, "ourRoom", { isFull: true, step: pace }),
};

/** 화면이 그리는 프레임마다 무대의 시각을 한 프레임씩 돌린다. 프레임마다 걸린 시간(ms)을 돌려준다 */
const run = (stage: IPerfStage, frames: number, clock: { t: number }) =>
  new Promise<number[]>(resolve => {
    const spent: number[] = [];
    const tick = () => {
      const from = real.now();
      const dt = FRAME_MS / 1000;
      const isEvery = (seconds: number) => Math.floor(clock.t / seconds) !== Math.floor((clock.t - dt) / seconds) || clock.t === 0;
      stage.step?.(clock.t, isEvery);
      passTime(FRAME_MS);
      clock.t += dt;
      spent.push(real.now() - from);
      if (spent.length < frames) real.frame(tick);
      else resolve(spent);
    };
    real.frame(tick);
  });

const startPerf = async () => {
  const ledger = new URLSearchParams(location.search).has("ledger") ? startLedger() : undefined;
  const screen = await openScreen();
  let stage: IPerfStage | undefined;
  let clock = { t: 0 };
  Object.assign(window, {
    perfScenes: Object.keys(SCENES),
    perfLedger: () => ledger?.(),
    /** 장면을 열고 첫 그림이 다 구워질 때까지 걸린 시간을 돌려준다 */
    perfOpen(name: string) {
      reseed();
      clock = { t: 0 };
      const from = real.now();
      stage = SCENES[name]!(screen);
      passTime(WARM_MS);
      return real.now() - from;
    },
    perfRun: (frames: number) => run(stage!, frames, clock),
    perfDraws: (frames: number) => countDraws(() => run(stage!, frames, clock), frames),
    /** 지금 화면을 한 장으로 겹친다 */
    perfShot() {
      const [first] = stage!.layers;
      const shot = Object.assign(document.createElement("canvas"), { width: SCREEN.width * 2, height: SCREEN.height * 2 });
      passTime(FRAME_MS * 2);
      for (const layer of stage!.layers) shot.getContext("2d")!.drawImage(layer, 0, 0, shot.width, shot.height);
      return first && shot.toDataURL("image/png");
    },
    perfClose() {
      stage?.close();
      for (const layer of stage?.layers ?? []) layer.remove();
      stage = undefined;
    },
  });
};

try {
  await startPerf();
  document.body.dataset.state = "done";
} catch (error) {
  document.body.dataset.state = "failed";
  throw error;
}
