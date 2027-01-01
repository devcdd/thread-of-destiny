import type { ReactNode } from "react";
import { springTo, type ISpring, type IWorld } from "@/features/pet/actor";
import { hangOn, KEEPSAKES, keepsakeColorOf } from "./keepsakes";
import { MailEnvelope, MailFlag } from "./venueArt";
import { LoveLock, WishNote } from "./venueArtBits";
import { runsOf } from "./venuePieces";
import type { IToyPlay, TPropMaker } from "./venueProps";

/**
 * 만나기에 남긴 글(keepsakes)을 그리는 것. 소원 나무의 쪽지, 철망의 자물쇠, 동네 우체통의 편지다.
 * 두 화면이 서버에 남은 글을 저마다 받아 그려서, 다른 놀 것처럼 누른 결과를 주고받지 않는다
 */

/** 새로 고치지 않은 상대의 화면은 아직 누른 결과를 보내온다. 그 수는 남은 글과 달라서 버린다 */
const IGNORED: IToyPlay = { apply() {} };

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
    return {
      toys: { [toy.id]: IGNORED },
      setKeepsakes(counts, world) {
        const before = slots;
        slots = hangOn(slots, counts[kind].hung);
        if (!world) return;
        for (const [index, id] of slots.entries()) {
          if (id === undefined || before.includes(id)) continue;
          growing.set(id, { p: 0, v: 0 });
          if (growing.size > CHEERS) continue;
          const [x, y] = spots[index]!;
          cheer(world, toy.x + x, toy.ground + y);
        }
      },
      update(dt) {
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
              if (id === undefined) continue;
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

/** 우체통 투입구의 높이와 편지가 드나드는 길이. 우체통 그림(Mailbox)의 좌표다 */
const SLOT_Y = -95;
const SLIDE = 18;
/** 깃발을 단 자리와 내렸을 때의 각도 */
const [FLAG_X, FLAG_Y] = [37, -76];
const FLAG_DOWN = 2.6;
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
  return {
    toys: { [toy.id]: { ...IGNORED, verb: () => (letters?.unread ? "편지 읽기" : toy.verb) } },
    setKeepsakes({ letter }, world) {
      const hasNew = !!letters && letter.count > letters.count;
      const hasChanged = letters?.count !== letter.count || letters.unread !== letter.unread;
      letters = letter;
      if (!hasChanged) return;
      if (!world) {
        Object.assign(out, { p: goal(), v: 0 });
        Object.assign(raised, { p: goal(), v: 0 });
      } else if (hasNew) {
        Object.assign(out, { p: ABOVE, v: 0 });
        world.emit("heart", toy.x, toy.ground - 124, { size: 1.1 });
        world.emit("sparkle", toy.x + 18, toy.ground - 100);
      }
    },
    update(dt) {
      springTo(out, goal(), 1.1, 1, dt);
      springTo(raised, goal(), 2, 0.5, dt);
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
