import type { ReactNode } from "react";
import { springTo, type ISpring, type IWorld } from "@/features/pet/actor";
import { hangOn, hungAt, hungValueOf, KEEPSAKES, keepsakeColorOf } from "./keepsakes";
import { MailEnvelope, MailFlag } from "./venueArt";
import { LoveLock, WishNote } from "./venueArtBits";
import { runsOf } from "./venuePieces";
import { createHold, type TPropMaker } from "./venueProps";

/**
 * 만나기에 남긴 글(keepsakes)을 그리는 것. 소원 나무의 쪽지, 철망의 자물쇠, 동네 우체통의 편지다.
 * 두 화면이 서버에 남은 글을 저마다 받아 그린다. 남긴 사람이 곁에 있으면 새로 남은 것은 안무의 손이 닿을 때(apply) 나타난다
 */

/** 안무의 손이 닿기를 기다리는 상한(초). 걸어가다가 다른 데로 가면 이때 저절로 나타난다 */
const PATIENCE = 9;

/** 안무가 보여 줄 때까지 새로 남은 것을 미뤄 둔다. 안무가 먼저 닿았으면 뒤에 온 것을 미루지 않는다 */
const createDelay = (reveal: (world: IWorld, value?: number) => void) => {
  let held: { world: IWorld; for: number } | undefined;
  let early = 0;
  return {
    get isHeld() {
      return !!held;
    },
    /** 미뤄 둘 수 있으면 미루고 true를 돌려준다 */
    hold(world: IWorld) {
      const isLate = early > 0;
      early = 0;
      if (!isLate) held = { world, for: 0 };
      return !isLate;
    },
    release(value: number) {
      if (!held) return void (early = PATIENCE);
      const { world } = held;
      held = undefined;
      reveal(world, value);
    },
    update(dt: number) {
      early = Math.max(0, early - dt);
      if (!held || (held.for += dt) < PATIENCE) return;
      const { world } = held;
      held = undefined;
      reveal(world);
    },
  };
};

/** 한꺼번에 여럿이 새로 달리면 이만큼까지만 반짝인다 */
const CHEERS = 3;

interface IHangerLook {
  spots: readonly (readonly [x: number, y: number])[];
  art: (color: string) => ReactNode;
  /** 바람에 흔들리는 폭(라디안) */
  sway: number;
  /** 새로 달린 자리에서 반짝인다 */
  cheer: (world: IWorld, x: number, y: number) => void;
}

const hanger =
  (kind: "wish" | "lock", { spots, art, sway, cheer }: IHangerLook): TPropMaker =>
  kit => {
    const toy = kit.toy(KEEPSAKES[kind].toy);
    let slots: (string | undefined)[] = spots.map(() => undefined);
    /** 새로 달린 것이 커지며 매달리는 정도. 다 매달린 것은 없다 */
    const growing = new Map<string, ISpring>();
    /** 안무가 달 때까지 그리지 않는 것 */
    const hidden = new Set<string>();
    /** 안무에 넘긴 마지막 값. 걸어가는 사이에 저절로 달려도 손은 가던 자리로 간다 */
    let value = 0;
    const grow = (id: string, world: IWorld, from = 0) => {
      growing.set(id, { p: from, v: 0 });
      if (growing.size > CHEERS) return;
      const [x, y] = spots[slots.indexOf(id)]!;
      cheer(world, toy.x + x, toy.ground + y);
    };
    const delay = createDelay((world, at) => {
      const ids = [...hidden].filter(id => slots.includes(id));
      hidden.clear();
      const slot = at === undefined ? undefined : hungAt(at).slot;
      // 두 화면에서 빈 자리가 다르면, 손이 닿은 자리가 비어 있을 때 그리로 옮겨 단다.
      if (slot !== undefined && ids[0] !== undefined && slot < slots.length && slots[slot] === undefined) {
        slots[slots.indexOf(ids[0])] = undefined;
        slots[slot] = ids[0];
      }
      // 손에 들고 온 것은 이미 다 큰 채로 달린다.
      for (const id of ids) grow(id, world, at === undefined ? 0 : 0.85);
    });
    return {
      toys: {
        [toy.id]: {
          roll() {
            const slot = slots.findIndex(id => id !== undefined && hidden.has(id));
            if (slot >= 0) value = hungValueOf(kind, slot, slots[slot]!);
            return value;
          },
          apply: value => delay.release(value),
        },
      },
      setKeepsakes(counts, world, isAwaited) {
        const before = slots;
        slots = hangOn(slots, counts[kind].hung);
        const fresh = world ? slots.filter((id): id is string => id !== undefined && !before.includes(id)) : [];
        if (!world || !fresh.length) return;
        if (isAwaited && (delay.isHeld || delay.hold(world))) for (const id of fresh) hidden.add(id);
        else for (const id of fresh) grow(id, world);
      },
      update(dt) {
        delay.update(dt);
        for (const [id, grown] of growing) {
          springTo(grown, 1, 2.4, 0.42, dt);
          if (Math.abs(grown.p - 1) < 0.004 && Math.abs(grown.v) < 0.02) growing.delete(id);
        }
      },
      drawables: () => [
        {
          ground: toy.ground + 1,
          draw(ctx) {
            for (const [index, id] of slots.entries()) {
              if (id === undefined || hidden.has(id)) continue;
              const [x, y] = spots[index]!;
              const size = Math.max(0.01, growing.get(id)?.p ?? 1);
              ctx.save();
              ctx.translate(toy.x + x, toy.ground + y);
              if (sway) ctx.rotate(Math.sin(kit.now() * 1.6 + index * 1.3) * sway);
              if (size !== 1) ctx.scale(size, size);
              kit.kiln.draw(ctx, runsOf(art(keepsakeColorOf(kind, id))).inks);
              ctx.restore();
            }
          },
        },
      ],
    };
  };

/** 소원 나무. spots는 나무 밑동에서 잰 매다는 자리다 */
export const wishes = (spots: IHangerLook["spots"]) =>
  hanger("wish", {
    spots,
    art: color => <WishNote color={color} />,
    sway: 0.12,
    cheer(world, x, y) {
      world.emit("sparkle", x, y + 22);
      world.emit("heart", x, y - 12, { size: 0.9 });
    },
  });

/** 전망대의 철망. spots는 철망의 밑에서 잰 거는 자리다 */
export const locks = (spots: IHangerLook["spots"]) =>
  hanger("lock", {
    spots,
    art: color => <LoveLock color={color} />,
    sway: 0,
    cheer(world, x, y) {
      world.emit("heart", x, y - 16, { size: 0.9 });
      world.emit("sparkle", x + 12, y);
    },
  });

/** 우체통 투입구의 높이와 편지가 드나드는 길이. 우체통의 밑에서 잰다 */
export const SLOT_Y = -65;
const SLIDE = 12;
/** 깃발을 단 자리와 내렸을 때의 각도 */
const [FLAG_X, FLAG_Y] = [25, -52];
const FLAG_DOWN = 2.6;
/** 깃발의 그림에서 손으로 잡는 데까지의 길이 */
const FLAG_LONG = 15;
/** 깃발을 k(0에서 1)만큼 올렸을 때 그 끝의 자리. 우체통의 밑에서 잰다 */
export const flagTipAt = (k: number) => ({ x: FLAG_X + Math.sin((1 - k) * FLAG_DOWN) * FLAG_LONG, y: FLAG_Y - Math.cos((1 - k) * FLAG_DOWN) * FLAG_LONG });
/** 보낸 사람이 올린 깃발을 그대로 두는 시간(초) */
const FLAG_STAYS = 5;
/** 새 편지가 투입구 위에서 내려오기 시작하는 높이를 편지가 나온 정도로 적은 것 */
const ABOVE = 2.8;

/** 동네 우체통. 안 읽은 편지가 있으면 깃발이 올라가고 투입구로 편지가 삐져나온다. 그림은 기둥과 통만 세워 둔다 */
export const postbox = (): TPropMaker => kit => {
  const toy = kit.toy(KEEPSAKES.letter.toy);
  const flag = runsOf(<MailFlag />).inks;
  const envelope = runsOf(<MailEnvelope />).inks;
  let letters: { count: number; unread: number } | undefined;
  /** 편지가 투입구 밖으로 나온 정도. 0이면 다 들어갔다 */
  const out: ISpring = { p: 0, v: 0 };
  const raised: ISpring = { p: 0, v: 0 };
  const goal = () => (letters?.unread ? 1 : 0);
  const hold = createHold();
  /** 안무가 올린 깃발이 저절로 내려가기까지 남은 시간(초) */
  let flagged = 0;
  /** 안무가 편지를 넣을 때까지 미뤄 둔 수 */
  let next: typeof letters;
  const delay = createDelay((world, value) => {
    letters = next;
    if (value === undefined) return drop(world);
    // 손에 든 편지가 그대로 투입구로 들어간다.
    Object.assign(out, { p: 1, v: 0 });
    cheer(world);
  });
  const cheer = (world: IWorld) => {
    world.emit("heart", toy.x, toy.ground - 96, { size: 1.1 });
    world.emit("sparkle", toy.x + 14, toy.ground - 74);
  };
  const drop = (world: IWorld) => {
    Object.assign(out, { p: ABOVE, v: 0 });
    cheer(world);
  };
  return {
    toys: { [toy.id]: { tell: hold.tell, roll: () => 1, apply: value => delay.release(value), verb: () => (letters?.unread ? "편지 읽기" : toy.verb) } },
    setKeepsakes({ letter }, world, isAwaited) {
      next = letter;
      if (delay.isHeld) return;
      const hasNew = !!letters && letter.count > letters.count;
      const hasChanged = letters?.count !== letter.count || letters.unread !== letter.unread;
      if (world && hasNew && isAwaited && delay.hold(world)) return;
      letters = letter;
      if (!hasChanged) return;
      if (!world) {
        Object.assign(out, { p: goal(), v: 0 });
        Object.assign(raised, { p: goal(), v: 0 });
      } else if (hasNew) drop(world);
    },
    update(dt) {
      springTo(out, goal(), 1.1, 1, dt);
      delay.update(dt);
      hold.update();
      const told = hold.value("flag");
      flagged = told === undefined ? Math.max(0, flagged - dt) : told > 0.9 ? FLAG_STAYS : 0;
      if (told === undefined) springTo(raised, flagged > 0 ? 1 : goal(), 2, 0.5, dt);
      else Object.assign(raised, { p: Math.max(told, Math.min(raised.p, goal())), v: 0 });
    },
    drawables: () => [
      {
        ground: toy.ground + 1,
        draw(ctx) {
          ctx.save();
          ctx.translate(toy.x, toy.ground);
          if (out.p > 0.02) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(-40, SLOT_Y - 90, 80, 90);
            ctx.clip();
            ctx.translate(0, SLOT_Y + (1 - out.p) * SLIDE);
            kit.kiln.draw(ctx, envelope);
            ctx.restore();
          }
          ctx.translate(FLAG_X, FLAG_Y);
          ctx.rotate((1 - raised.p) * FLAG_DOWN);
          kit.kiln.draw(ctx, flag);
          ctx.restore();
        },
      },
    ],
  };
};
