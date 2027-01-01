import type { IErrand, ILife, IWorld } from "@/features/pet/actor";
import { GROUND } from "@/features/pet/body.js";
import type { IPoint } from "@/features/pet/ink";
import { detourOf, type IVenue } from "@/features/pet/meet/venues";
import type { IRoutine, IScenery } from "@/features/pet/routine";
import { chairOf, rugSpotOf } from "@/features/pet/room/homePlan";
import type { TRoomPainter } from "@/features/pet/room/roomPainter";
import { frameOf, type IPlacedItem, type IRoomPlan } from "@/features/pet/room/roomPlan";
import { LIGHTS } from "@/features/pet/stageRoom";
import { doze, dustWall, gaze, hum, readSeated, restSeated, sipSeated, stretch, tidyUp, watchSeated } from "./alone";
import { REACH_TOP, type IGrip } from "./body";
import { choose, HISTORY, type IOption, type THistory, type TTag } from "./choose";
import { USES, type IUse } from "./furniture";

/** 놓인 가구를 보고 캐릭터가 혼자 할 일을 준다. 상대에게 알리거나 저장하는 것은 없고, 소리와 진동도 내지 않는다 */

type TMe = Parameters<ILife["next"]>[0];
type TPainter = Pick<TRoomPainter, "placed" | "poke" | "nudge" | "press" | "take" | "light" | "lightOf" | "hasMusic" | "isNight">;

interface IPlanFor extends Pick<IRoomPlan, "layerOf" | "windows"> {
  weather: () => string | undefined;
  now?: () => Date;
}

interface ICandidate extends IOption {
  item?: IPlacedItem;
  errand: () => IErrand;
}

/** 손으로 만지는 일에서 손이 닿을 자리와 떨어져 서는 거리(그림판) */
const GAP = 46;
/** 벽에 걸거나 벽에 붙인 것 앞에 설 때 바닥의 맨 뒤에서 나오는 거리 */
const OFF_WALL = 4;
/** 걷는 범위의 끝에서 이만큼 안쪽에 선다 */
const MARGIN = 14;
/** 가구가 걷는 범위보다 이만큼 앞에 있으면 손이 닿지 않는다 */
const TOO_NEAR = 22;
/** 가구의 그림자만큼만 막는다. 더 넓히면 좁은 방에서 걸을 데가 없다 */
const BLOCK_DEPTH = 9;
const FLOOR_SEAT = -9;
const WINDOW = { x: 82, y: 96 };
/** 앉아서 텔레비전을 볼 때 떨어지는 거리(방 좌표) */
const TV_GAP = 96;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const silent = (at: IPoint, ground: number): IScenery => {
  const toy = { x: at.x, ground };
  return { toy, target: toy, value: 0, onHit: () => {}, sound: () => {}, toss: () => () => undefined, lens: () => {} };
};

export const createHomeLife = (painter: TPainter, { layerOf, windows, weather, now = () => new Date() }: IPlanFor) => {
  let past: THistory = [];
  /** 지금 쓰는 가구. 집 꾸미기에서 치우거나 옮기면 하던 일을 그만둬야 한다 */
  let using: Pick<IPlacedItem, "id" | "x" | "y"> | undefined;
  let isLost = false;

  const isOnFloor = (item: IPlacedItem) => item.on === undefined && (item.place === "floor" || item.place === "small") && layerOf(item) === "floor";

  const candidatesOf = (me: TMe, world: IWorld): ICandidate[] => {
    const { random } = world;
    const quiet: IWorld = { ...world, haptic: () => {} };
    const { placed } = painter;
    const between = (from: number, to: number) => from + (to - from) * random();
    const [left, right] = [world.left + MARGIN, world.right - MARGIN];
    const blocks = placed.filter(isOnFloor).map(({ id, x, ground, width }) => ({ id, x, ground: ground - 5, rx: width * 0.42, ry: BLOCK_DEPTH }));

    const walk = (to: { x: number; ground: number }, own?: string): Pick<IErrand, "to" | "via"> => {
      const floor: IVenue["floor"] = { left: world.left, right: world.right, back: world.back, front: world.front };
      return { to, via: detourOf({ floor, blocks: blocks.filter(({ id }) => id !== own) }, me, to) };
    };
    const isFree = (x: number, ground: number, own?: string) => !blocks.some(block => block.id !== own && Math.hypot((x - block.x) / block.rx, (ground - block.ground) / block.ry) < 1);

    /** at을 바라보고 설 자리. 걷는 범위 안에서 가까운 쪽이고, 양쪽 다 막히면 없다 */
    const standBy = (atOf: (side: -1 | 1) => IPoint, ground: number, gap: number, slack: number, own?: string) => {
      const scale = world.scaleAt(ground) * me.stature;
      return ([1, -1] as const)
        .flatMap(side => {
          const at = atOf(side);
          const wanted = at.x - side * gap * scale;
          const x = clamp(wanted, left, right);
          return Math.abs(x - wanted) <= slack * scale && isFree(x, ground, own) ? [{ side, at, x, ground, scale }] : [];
        })
        .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    };

    const use = (item: IPlacedItem, { kind, play, grab: [inset, down], isAfar = false, gap = GAP, weight = 1, tags, needs }: IUse): ICandidate[] => {
      const lit = painter.lightOf(item.id);
      if (needs === "light" && (!lit || lit.isTouched)) return [];
      if (needs === "silence" && painter.hasMusic) return [];
      const ground = isOnFloor(item) ? Math.max(world.back, item.ground + 2) : world.back + OFF_WALL;
      if (ground > world.front + TOO_NEAR) return [];
      const box = frameOf(item);
      const y = box.top + (box.bottom - box.top) * down;
      const stand = standBy(side => ({ x: side > 0 ? box.left + (box.right - box.left) * inset : box.right - (box.right - box.left) * inset, y }), Math.min(ground, world.front), gap, isAfar ? 26 : 9, item.id);
      if (!stand || (!isAfar && GROUND - (stand.ground - y) / stand.scale < REACH_TOP)) return [];
      const { at, side } = stand;
      const grip = (): IGrip => ({
        at,
        k: item.k,
        isLit: !!lit?.isLit,
        // 걸어오는 사이에 사용자가 음악을 틀었으면, 다시 눌러 끄지 않게 흔들기만 한다.
        poke: () => (LIGHTS[item.name] || (needs === "silence" && painter.hasMusic) ? painter.nudge(item.id) : painter.poke(item.id, quiet)),
        lift: () => painter.take(item.id),
        light: isOn => painter.light(item.id, isOn),
      });
      const errand = () => ({ ...walk({ x: stand.x, ground: stand.ground }, item.id), side, routine: play(grip()), scenery: silent(at, item.ground), rest: kind === "music" ? 0.2 : between(2.5, 5) });
      return [{ key: `${kind} ${item.id}`, kind, family: "thing", weight, tags, item, errand }];
    };

    /** 앉아서 하는 일. 앉는 자리마다 쉬고, 읽고, 마시고, 존다 */
    const sitting = (to: { x: number; ground: number }, seat: number, side: -1 | 1, weight: number, item?: IPlacedItem): ICandidate[] => {
      if (to.x < world.left || to.x > world.right || to.ground < world.back || to.ground > world.front + 8) return [];
      const sit = (name: string, share: number, tags: readonly TTag[], routineOf: () => IRoutine): ICandidate => ({
        key: `sit ${name}`,
        kind: "sit",
        family: "rest",
        weight: weight * share,
        tags,
        item,
        errand: () => ({ ...walk(to, item?.id), seat, side, routine: routineOf(), scenery: silent({ x: to.x + side * 60, y: to.ground - 60 }, to.ground), rest: between(1.5, 3), onArrive: () => item && painter.press(item.id) }),
      });
      return [
        sit("rest", 1, [], () => restSeated(between(14, 22))),
        sit("read", 1.1, ["cozy"], () => readSeated(between(24, 38))),
        sit("drink", 0.7, ["drink", "cozy"], () => sipSeated(between(15, 21))),
        sit("doze", 0.5, ["sleepy"], () => doze(between(16, 26))),
      ];
    };

    const seatsOf = (item: IPlacedItem): ICandidate[] => {
      if (item.place === "rug") return sitting(rugSpotOf(item, 290), FLOOR_SEAT, me.x < item.x ? 1 : -1, 0.7, item);
      if (!isOnFloor(item)) return [];
      const chair = chairOf(item);
      return chair ? sitting(chair, chair.lift, chair.faces, 1.5, item) : [];
    };

    const tvOf = (item: IPlacedItem): ICandidate[] => {
      if (item.name !== "retrotv" || !isOnFloor(item)) return [];
      const box = frameOf(item);
      const stand = standBy(() => ({ x: item.x, y: (box.top + box.bottom) / 2 }), clamp(item.ground - 6, world.back, world.front), TV_GAP, 20, item.id);
      if (!stand) return [];
      const { at, side, x, ground } = stand;
      return [{ key: "tv", kind: "tv", family: "thing", weight: 1.6, tags: ["cozy"], item, errand: () => ({ ...walk({ x, ground }), seat: FLOOR_SEAT, side, routine: watchSeated(between(16, 24), at, () => painter.poke(item.id, { ...quiet, emit: () => {} })), scenery: silent(at, ground), rest: between(2, 4) }) }];
    };

    const windowsOf = (dx: number): ICandidate[] => {
      const at = { x: WINDOW.x + dx, y: WINDOW.y };
      const stand = standBy(() => at, world.back + OFF_WALL, 62, 24);
      if (!stand) return [];
      const isStarry = painter.isNight && weather() === "clear";
      return [{ key: `window ${dx}`, kind: "window", family: "thing", weight: 1.5, tags: ["window"], errand: () => ({ ...walk(stand), side: stand.side, routine: gaze(at, between(8, 13), isStarry), scenery: silent(at, stand.ground), rest: between(2.5, 4.5) }) }];
    };

    const towardMiddle = me.x < (left + right) / 2 ? 1 : -1;
    const alone = (kind: string, weight: number, tags: readonly TTag[], rest: Partial<IErrand>): ICandidate => ({
      key: kind,
      kind,
      family: "alone",
      weight,
      tags,
      errand: () => ({ side: towardMiddle, scenery: silent({ x: me.x + towardMiddle * 60, y: me.ground - 80 }, me.ground), rest: between(2.5, 5), ...rest }),
    });

    /** 방 안을 조금 걷는다. 가구에 막힌 데로는 가지 않는다 */
    const stroll = (): ICandidate[] => {
      for (let turn = 0; turn < 6; turn++) {
        const x = me.x + (random() < 0.5 ? -1 : 1) * between(60, 170);
        const ground = between(world.back + 4, world.front);
        if (x < left || x > right || !isFree(x, ground)) continue;
        return [{ ...alone("stroll", 2.2, [], {}), errand: () => ({ ...walk({ x, ground }), side: x > me.x ? 1 : -1, rest: between(3, 6) }) }];
      }
      return [];
    };

    return [
      { key: "pause", kind: "pause", family: "rest", weight: 1.6, errand: () => ({ side: towardMiddle, rest: between(5, 9) }) },
      ...placed.flatMap(item => [...(USES[item.name] ?? []).flatMap(each => use(item, each)), ...seatsOf(item), ...tvOf(item)]),
      ...sitting({ x: me.x, ground: Math.max(me.ground, world.back + 8) }, FLOOR_SEAT, towardMiddle, 0.25),
      ...windows.flatMap(windowsOf),
      ...stroll(),
      alone("stretch", 1, ["wake"], { routine: stretch() }),
      alone("hum", 1, [], { routine: hum() }),
      alone("dust", 0.7, ["chore"], { routine: dustWall() }),
      alone("tidy", 0.7, [], { routine: tidyUp() }),
      alone("look", 0.8, [], { act: "look" }),
      alone("yawn", 0.5, ["sleepy"], { act: "yawn" }),
      alone("wave", 0.5, [], { act: "wave" }),
      alone("dance", 0.35, ["lively"], { act: "dance" }),
    ];
  };

  /** 몸이 힘들거나 서운하면 그것부터 드러낸다 */
  const moanOf = ({ mind }: TMe, { random }: IWorld): IErrand["act"] => {
    if (random() >= 0.35) return undefined;
    const last = past[0]?.kind;
    if (mind.fullness <= 25 && last !== "hungry") return "hungry";
    if (mind.energy <= 30 && last !== "yawn") return "yawn";
    if (mind.happiness <= 20 && last !== "sulk") return "sulk";
    return undefined;
  };

  const remember = ({ key, kind, family }: THistory[number]) => void (past = [{ key, kind, family }, ...past].slice(0, HISTORY));

  return {
    /** 지금 할 수 있는 일을 모두 준다. 갤러리와 테스트가 하나씩 골라 시킨다 */
    optionsOf: candidatesOf,
    next(me: TMe, world: IWorld): IErrand {
      using = undefined;
      const plain = { side: world.random() < 0.5 ? -1 : 1, rest: 2.5 + world.random() * 2 } as const;
      if (isLost) {
        isLost = false;
        return { ...plain, act: "look" };
      }
      const moan = moanOf(me, world);
      if (moan) {
        remember({ key: moan, kind: moan, family: "alone" });
        return { ...plain, act: moan };
      }
      const found = choose(candidatesOf(me, world), past, { hour: now().getHours(), weather: weather(), mind: me.mind }, world.random);
      if (!found) return plain;
      remember(found);
      using = found.item;
      return found.errand();
    },
    /** 쓰던 가구가 치워졌거나 옮겨졌는지. 그렇다고 답하면 다음에는 두리번거린다 */
    checkLost() {
      if (!using || painter.placed.some(({ id, x, y }) => id === using!.id && x === using!.x && y === using!.y)) return false;
      using = undefined;
      isLost = true;
      return true;
    },
    /** 최근에 한 일. 최근 것이 앞이다 */
    get past() {
      return past;
    },
  };
};

export type THomeLife = ReturnType<typeof createHomeLife>;
