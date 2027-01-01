import type { TTag } from "./choose";
import { admire, arcade, bat, blow, browse, checkTime, chess, copyPaw, cuddle, darts, drums, feedFish, guitar, gumball, lamp, milk, mirror, paint, peek, piano, playTune, popcorn, prick, rummage, shake, sip, smell, soda, straighten, stroke, telescope, warm, water, wipe, type TChore } from "./chores";

/** 가구마다 혼자 할 만한 일. 손이 닿을 자리는 가구 그림의 네모 안에서 적는다 */

export interface IUse {
  /** 같은 kind는 잇달아 하지 않는다 */
  kind: string;
  play: TChore;
  /** 손이 닿는 자리. inset은 서 있는 쪽 가장자리에서 안쪽으로, down은 위에서 아래로 잰 비율이다 */
  grab: readonly [inset: number, down: number];
  /** 손이 닿지 않아도 되는 일. 올려다보거나 불기만 한다 */
  isAfar?: boolean;
  /** 손이 닿는 자리에서 떨어져 서는 거리(그림판) */
  gap?: number;
  weight?: number;
  tags?: readonly TTag[];
  /** 불을 켜고 끄는 일이나 음악을 트는 일. 사용자가 만진 조명이나 이미 나오는 음악은 건드리지 않는다 */
  needs?: "light" | "silence";
}

const watering = (down = 0.3): IUse => ({ kind: "water", play: water, grab: [0.45, down], gap: 50, tags: ["water"] });
const looking = (inset = 0.5, down = 0.5): IUse => ({ kind: "admire", play: admire, grab: [inset, down], isAfar: true, gap: 64, weight: 0.5 });
const fixing = (down = 0.9): IUse => ({ kind: "straighten", play: straighten, grab: [0.25, down], tags: ["chore"] });
const wiping = (inset = 0.4, down = 0.45): IUse => ({ kind: "wipe", play: wipe, grab: [inset, down], weight: 0.6, tags: ["chore"] });
const switching = (down: number, inset = 0.5): IUse => ({ kind: "light", play: lamp, grab: [inset, down], tags: ["light"], needs: "light" });
const petting = (inset: number, down: number): IUse => ({ kind: "stroke", play: stroke, grab: [inset, down], tags: ["comfort"] });
const blowing = (down = 0.75): IUse => ({ kind: "blow", play: blow, grab: [0.5, down], isAfar: true, gap: 52 });
const peeking = (inset: number, down: number): IUse => ({ kind: "peek", play: peek, grab: [inset, down], isAfar: true, gap: 46 });
const primping = (down = 0.5): IUse => ({ kind: "mirror", play: mirror, grab: [0.5, down], isAfar: true, gap: 52 });
const timing = (down = 0.5): IUse => ({ kind: "time", play: checkTime, grab: [0.5, down], isAfar: true, gap: 60 });
const smelling = (down = 0.25): IUse => ({ kind: "smell", play: smell, grab: [0.4, down], gap: 38 });
const warming = (down: number): IUse => ({ kind: "warm", play: warm, grab: [0.5, down], isAfar: true, gap: 64, tags: ["warm"] });
const spinning = (inset: number, down: number): IUse => ({ kind: "music", play: playTune, grab: [inset, down], tags: ["lively"], needs: "silence" });

export const USES: Record<string, readonly IUse[]> = {
  frame: [fixing(), looking()],
  cutout: [fixing(), looking()],
  lpframe: [fixing(), looking()],
  fruitart: [fixing(), looking()],
  neon: [switching(0.95), looking()],
  clock: [timing()],
  cuckoo: [timing(0.45)],
  longclock: [timing(0.3), wiping(0.3, 0.55)],
  calendar: [fixing(0.95), looking()],
  photos: [fixing(0.92), looking(0.4)],
  quilt: [fixing(0.95), looking()],
  map: [fixing(0.92), looking(0.4)],
  moons: [looking()],
  board: [fixing(0.92), looking()],
  plates: [fixing(0.9), looking()],
  mirror: [primping()],
  sunmirror: [primping()],
  wavymirror: [primping(0.6)],
  longmirror: [primping(0.3)],
  vanity: [primping(0.25)],
  dart: [{ kind: "darts", play: darts, grab: [0.5, 0.5], isAfar: true, gap: 104, tags: ["lively"] }],

  mushroom: [switching(0.3)],
  lava: [switching(0.35), peeking(0.5, 0.5)],
  candles: [switching(0.25)],
  snowglobe: [{ kind: "snowglobe", play: shake, grab: [0.5, 0.5] }],
  musicbox: [spinning(0.35, 0.85)],
  cassette: [spinning(0.35, 0.3)],
  tulips: [smelling(), watering(0.35)],
  berryvase: [smelling(0.3), watering(0.35)],
  luckycat: [{ kind: "luckycat", play: copyPaw, grab: [0.5, 0.35], isAfar: true, gap: 54 }],
  cacti: [{ kind: "cactus", play: prick, grab: [0.3, 0.4] }, watering(0.4)],
  glassdome: [peeking(0.5, 0.45)],

  lamp: [switching(0.4)],
  washi: [switching(0.45)],
  kokeshi: [switching(0.4)],
  tuliplamp: [switching(0.45)],
  coatrack: [fixing(0.35)],
  shelf: [{ kind: "read", play: browse, grab: [0.25, 0.35], tags: ["cozy"] }, { ...wiping(0.35, 0.2), weight: 0.4 }],
  books: [{ kind: "read", play: browse, grab: [0.4, 0.3], tags: ["cozy"] }],
  arcade: [{ kind: "arcade", play: arcade, grab: [0.35, 0.56], tags: ["lively"] }],
  fridge: [{ kind: "drink", play: milk, grab: [0.25, 0.4], tags: ["drink"] }, wiping(0.35, 0.6)],
  vending: [{ kind: "drink", play: soda, grab: [0.25, 0.55], tags: ["drink"] }, wiping(0.35, 0.3)],
  cabinet: [peeking(0.5, 0.35), wiping(0.4, 0.5)],

  plant: [watering(0.35)],
  monstera: [watering()],
  olive: [watering()],
  pampas: [wiping(0.4, 0.75), smelling(0.15)],
  bigcactus: [{ kind: "cactus", play: prick, grab: [0.25, 0.35] }, watering()],
  giantflower: [smelling(0.2), wiping(0.45, 0.6)],

  gumball: [{ kind: "snack", play: gumball, grab: [0.35, 0.75], tags: ["eat"] }],
  popcorn: [{ kind: "snack", play: popcorn, grab: [0.3, 0.55], tags: ["eat"] }],
  goose: [petting(0.4, 0.15), switching(0.3)],
  balloondog: [petting(0.45, 0.3)],
  lpbox: [{ kind: "records", play: rummage, grab: [0.45, 0.15] }],
  heater: [warming(0.55)],
  fireplace: [warming(0.8)],
  snowman: [petting(0.45, 0.1)],
  chess: [{ kind: "chess", play: chess, grab: [0.35, 0.18] }],
  turntable: [spinning(0.3, 0.25)],
  fishbowl: [{ kind: "fish", play: feedFish, grab: [0.45, 0.12] }, peeking(0.45, 0.45)],
  easel: [{ kind: "paint", play: paint, grab: [0.4, 0.4] }],
  tree: [fixing(0.5), looking(0.5, 0.15)],
  moon: [switching(0.4), petting(0.5, 0.15)],
  bigbear: [petting(0.4, 0.2)],
  retrotv: [wiping(0.3, 0.2)],
  telescope: [{ kind: "telescope", play: telescope, grab: [0.2, 0.3], gap: 34 }],
  tea: [{ kind: "drink", play: sip, grab: [0.3, 0.3], tags: ["drink"] }],
  cafecart: [{ kind: "drink", play: sip, grab: [0.3, 0.3], tags: ["drink"] }],
  teddy: [{ kind: "cuddle", play: cuddle, grab: [0.5, 0.5], gap: 36, tags: ["comfort"] }],
  cat: [petting(0.35, 0.35)],
  dachshund: [petting(0.3, 0.3)],
  guitar: [{ kind: "guitar", play: guitar, grab: [0.5, 0.5], gap: 38, tags: ["lively"], needs: "silence" }],
  piano: [{ kind: "piano", play: piano, grab: [0.25, 0.45], tags: ["lively"], needs: "silence" }, { ...wiping(0.3, 0.15), weight: 0.3 }],
  drums: [{ kind: "drums", play: drums, grab: [0.25, 0.4], tags: ["lively"], needs: "silence" }],
  balloons: [{ kind: "balloons", play: bat, grab: [0.25, 0.3], tags: ["lively"] }],
  tent: [peeking(0.4, 0.6)],

  garland: [looking(0.5, 0.6)],
  lights: [looking(0.5, 0.6)],
  pendant: [looking(0.5, 0.8)],
  disco: [looking(0.5, 0.7)],
  paperlamp: [looking(0.5, 0.7)],
  chandelier: [looking(0.5, 0.8)],
  petallamp: [looking(0.5, 0.8)],
  mobile: [blowing()],
  starfall: [blowing()],
  hanging: [looking(0.5, 0.7)],
  bouquet: [looking(0.5, 0.7)],
  dreamcatcher: [blowing()],
  windchime: [blowing()],
  birdcage: [blowing(0.6)],
  cranes: [blowing()],
};
