import { springTo, type ISpring } from "@/features/pet/actor";
import { flapOf, paintBird } from "./critters/props";
import { Kite } from "./venueArtBits";
import { SWITCH, SwitchLever, SwitchPost, TandemBike } from "./venueArtShore";
import { seeded } from "./random";
import { SKY_TOP } from "./skyPainter";
import { drawPiece, runsOf, stand } from "./venuePieces";
import { createHold, type TPropMaker } from "./venueProps";
import { paintFalls } from "./waterPainter";

/** 항구, 강변, 폭포에서만 쓰는 움직이는 것 */

const TURN = Math.PI * 2;

/** 낮 하늘을 가로질러 나는 갈매기 */
export const gulls =
  (count = 4): TPropMaker =>
  kit => ({
    sky(ctx, view) {
      if (kit.isNight) return;
      const width = view.right - view.left;
      const time = kit.now();
      for (let bird = 0; bird < count; bird++) {
        const t = (time * (0.018 + bird * 0.004) + bird * 0.27) % 1;
        const x = view.left + (t * 1.2 - 0.1) * width;
        const y = Math.max(kit.horizon - 250, SKY_TOP + 130) - bird * 30 + Math.sin(time * 0.6 + bird * 2) * 18;
        paintBird(kit, ctx, "gull", x, y, 1.45 - bird * 0.14, flapOf(time, bird));
      }
    },
  });

/** 등대 불. 켜 두면 빛줄기가 돌고 밤에 잘 보인다. lamp는 불빛이 바닥에서 떨어진 높이다 */
export const beacon =
  (id: string, lamp: number, offVerb: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const y = toy.ground - lamp;
    let isOn = kit.isNight;
    const post = stand(<SwitchPost />, toy.x + SWITCH.x, toy.ground - 1, 12);
    const lever = runsOf(<SwitchLever />).inks;
    const hold = createHold();
    const tip: ISpring = { p: isOn ? SWITCH.on : SWITCH.off, v: 0 };
    return {
      update(dt) {
        hold.update();
        const held = hold.value("lever");
        if (held === undefined) springTo(tip, isOn ? SWITCH.on : SWITCH.off, 5, 0.6, dt);
        else Object.assign(tip, { p: held, v: 0 });
      },
      drawables: () => [
        {
          ground: post.ground,
          draw(ctx) {
            drawPiece(ctx, kit.kiln, post, kit.now());
            ctx.save();
            ctx.translate(post.x, post.y - SWITCH.pivot);
            ctx.rotate(-tip.p);
            kit.kiln.draw(ctx, lever);
            ctx.restore();
          },
        },
      ],
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (hold.isMates ? undefined : isOn ? offVerb : toy.verb),
          roll: () => (isOn ? 0 : 1),
          apply(value, world) {
            isOn = value > 0;
            world.emit(isOn ? "sparkle" : "dust", toy.x, y);
          },
          state: () => (isOn ? 1 : 0),
        },
      },
      glows: darkness => (isOn ? [{ x: toy.x, y, r: 130, tint: "255, 236, 170", strength: 0.3 + darkness * 0.6 }] : []),
      lights(ctx, darkness) {
        if (!isOn) return;
        const turn = kit.now() * 0.6;
        for (const side of [0, Math.PI]) {
          const facing = Math.cos(turn + side);
          if (Math.abs(facing) < 0.08) continue;
          const reach = 760 * facing;
          const spread = 24 + 70 * (1 - Math.abs(facing));
          const beam = ctx.createLinearGradient(toy.x, y, toy.x + reach, y);
          beam.addColorStop(0, `rgba(255, 240, 180, ${0.1 + 0.45 * darkness})`);
          beam.addColorStop(1, "rgba(255, 240, 180, 0)");
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(toy.x, y - 6);
          ctx.lineTo(toy.x + reach, y - spread);
          ctx.lineTo(toy.x + reach, y + spread);
          ctx.lineTo(toy.x, y + 6);
          ctx.closePath();
          ctx.fill();
        }
      },
    };
  };

/** 둘이 타는 자전거. 타면 길을 따라 range만큼 오가고, 내리면 세워 둔 자리로 돌아온다 */
export const tandem =
  (seatId: string, range: number): TPropMaker =>
  kit => {
    const seat = kit.seat(seatId);
    const arts = [false, true].map(
      isFlipped =>
        runsOf(
          <g transform={isFlipped ? "scale(-1 1)" : undefined}>
            <TandemBike />
          </g>,
        ).inks,
    );
    const taken = seat.slots.map(() => false);
    let phase = 0;
    let offset = 0;
    let isLeft = false;
    return {
      update(dt) {
        const isRiding = taken.some(Boolean);
        phase = isRiding ? phase + dt * 0.42 : 0;
        const next = offset + ((isRiding ? Math.sin(phase) * range : 0) - offset) * Math.min(1, dt * (isRiding ? 6 : 1.6));
        if (Math.abs(next - offset) > 0.02) isLeft = next < offset;
        offset = next;
      },
      drawables: () => [
        {
          ground: seat.ground + 2,
          draw(ctx) {
            ctx.save();
            ctx.translate(seat.x + offset, seat.ground);
            kit.kiln.draw(ctx, arts[isLeft ? 1 : 0]!);
            ctx.restore();
          },
        },
      ],
      seatShift(id, slot, isTaken) {
        if (id !== seatId || taken[slot] === undefined) return undefined;
        taken[slot] = isTaken;
        return { dx: offset, lift: 0 };
      },
    };
  };

/** 연이 다 올랐을 때 세워 둔 자리에서 떨어진 거리와 높이 */
export const KITE_SKY = { x: 170, up: 350 } as const;
/** 땅에 세워 둔 연의 가운데가 떨어진 높이 */
const KITE_LOW = 32;

/** 연. 얼레를 들고 있는 동안만 떠 있고, 놓으면 세워 둔 자리로 내려온다. 그림은 놀 것과 같은 id로 세워 둔다 */
export const kite =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = kit.piece(id);
    const art = runsOf(<Kite />).inks;
    const hold = createHold();
    const rise: ISpring = { p: 0, v: 0 };
    /** 당기면 줄이 짧아지면서 솟고, 풀면 바람을 타고 멀어진다 */
    const pull: ISpring = { p: 0, v: 0 };
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          touch: () => hold.point("reel"),
          verb: () => (hold.isMates ? undefined : toy.verb),
          roll: () => 1,
          apply(value, world) {
            if (value > 0) world.emit("dust", toy.x + 6, toy.ground - 4, { size: 0.7 });
          },
        },
      },
      update(dt) {
        hold.update();
        springTo(rise, hold.value("rise") ?? 0, 0.55, 0.9, dt);
        springTo(pull, hold.value("pull") ?? 0, 1.1, 0.7, dt);
        if (piece) piece.isHidden = hold.isHeld || rise.p > 0.02;
      },
      drawables: () =>
        !piece?.isHidden
          ? []
          : [
              {
                ground: toy.ground + 1,
                draw(ctx) {
                  const time = kit.now();
                  const sky = Math.max(0, rise.p);
                  const x = toy.x + 6 + (KITE_SKY.x + Math.sin(time * 0.7) * 34 - pull.p * 26) * sky;
                  const y = toy.ground - KITE_LOW - (KITE_SKY.up + Math.sin(time * 1.1) * 20 + pull.p * 34) * sky;
                  const tilt = 0.32 + Math.sin(time * 1.3) * 0.12 * sky - pull.p * 0.16 * sky;
                  const [hand, reel] = [hold.point("hand"), hold.point("reel")];
                  ctx.lineCap = "round";
                  ctx.lineJoin = "round";
                  ctx.strokeStyle = "rgba(107, 80, 68, 0.7)";
                  ctx.lineWidth = 1.6;
                  if (hand) {
                    ctx.beginPath();
                    if (reel) {
                      ctx.moveTo(reel.x, reel.y);
                      ctx.lineTo(hand.x, hand.y);
                    }
                    ctx.moveTo(hand.x, hand.y);
                    // 당기면 줄이 팽팽해진다.
                    const slack = (0.16 - 0.12 * pull.p) * Math.hypot(x - hand.x, y - hand.y);
                    ctx.quadraticCurveTo((hand.x + x) / 2 + slack * 0.5, (hand.y + y) / 2 + slack, x, y + 8);
                    ctx.stroke();
                  }
                  ctx.save();
                  ctx.translate(x, y);
                  ctx.rotate(tilt);
                  ctx.strokeStyle = "#f7b2c4";
                  ctx.lineWidth = 3.4;
                  ctx.beginPath();
                  ctx.moveTo(0, 44);
                  // 땅에 있을 때는 꼬리가 옆으로 늘어져 있다.
                  for (let step = 1; step <= 6; step++) ctx.lineTo(Math.sin(time * 4 + step * 0.9) * 9 * sky - (1 - sky) * step * 9, 44 + step * 15 * Math.min(1, sky * 3) - (1 - Math.min(1, sky * 3)) * (step % 2) * 5);
                  ctx.stroke();
                  kit.kiln.draw(ctx, art);
                  ctx.restore();
                },
              },
            ],
    };
  };

interface IBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
}

/** 비눗방울. 한 번 불면 방울이 한동안 이어 나와 바람을 타고 떠오른다 */
export const bubbles =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const random = seeded(47);
    const live: IBubble[] = [];
    let blowing = 0;
    const hold = createHold();
    let wait = 0;
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          apply() {
            // 부는 동안은 안무가 정한다.
            if (!hold.isHeld) blowing = 2.4;
          },
        },
      },
      update(dt) {
        hold.update();
        const kitPiece = kit.piece(id);
        if (kitPiece) kitPiece.taken = hold.isHeld ? "wand" : undefined;
        blowing -= dt;
        if (blowing > 0 || (hold.value("blow") ?? 0) > 0) {
          const ring = hold.point("ring") ?? { x: toy.x + 17, y: toy.ground - 44 };
          const to = hold.value("to") ?? 1;
          wait -= dt;
          if (wait <= 0) {
            wait = 0.1;
            live.push({ x: ring.x + to * 4, y: ring.y, vx: to * (26 + random() * 90), vy: -30 - random() * 80, r: 4 + random() * 8, age: 0, life: 2.2 + random() * 2 });
          }
        }
        for (const bubble of live) {
          bubble.age += dt;
          bubble.x += (bubble.vx + Math.sin(bubble.age * 3 + bubble.r) * 16) * dt;
          bubble.y += bubble.vy * dt;
          bubble.vx *= 1 - dt * 0.4;
        }
        const firstLive = live.findIndex(bubble => bubble.age <= bubble.life);
        if (firstLive !== 0) live.splice(0, firstLive < 0 ? live.length : firstLive);
      },
      drawables: () =>
        live.length === 0
          ? []
          : [
              {
                ground: toy.ground + 2,
                draw(ctx) {
                  for (const { x, y, r, age, life } of live) {
                    const grow = Math.min(1, age * 5);
                    const fade = Math.min(1, (life - age) * 4);
                    const size = r * grow;
                    ctx.globalAlpha = fade;
                    ctx.fillStyle = "rgba(238, 247, 253, 0.42)";
                    ctx.strokeStyle = "rgba(111, 169, 207, 0.9)";
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.arc(x, y, size, 0, TURN);
                    ctx.fill();
                    ctx.stroke();
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
                    ctx.lineWidth = Math.max(1.4, size * 0.22);
                    ctx.lineCap = "round";
                    ctx.beginPath();
                    ctx.arc(x, y, size * 0.58, Math.PI * 1.05, Math.PI * 1.45);
                    ctx.stroke();
                    ctx.strokeStyle = "rgba(247, 178, 196, 0.7)";
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.arc(x, y, size * 0.7, Math.PI * 0.1, Math.PI * 0.45);
                    ctx.stroke();
                  }
                  ctx.globalAlpha = 1;
                },
              },
            ],
    };
  };

const RAINBOW = ["#f08a7c", "#f6cf5f", "#9ccf9a", "#8fb4e3", "#b9a4e6"] as const;

/** 폭포. 물줄기가 떨어지고 아래에서 물보라가 일고, 낮에는 무지개가 선다. left와 right는 물줄기의 양 끝이다 */
export const cascade =
  (left: number, right: number, top: number, bottom: number): TPropMaker =>
  kit => {
    return {
      back(ctx) {
        const time = kit.now();
        paintFalls(ctx, { left, right, top, bottom }, time, kit.isNight);
        if (!kit.isNight) {
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 7;
          for (const [index, color] of RAINBOW.entries()) {
            // 양 끝은 물보라와 하늘에 스며든다.
            const fade = ctx.createLinearGradient(right - 16, 0, right + 290, 0);
            for (const [at, alpha] of [[0, "00"], [0.24, "ff"], [0.6, "ff"], [1, "00"]] as const) fade.addColorStop(at, `${color}${alpha}`);
            ctx.strokeStyle = fade;
            ctx.beginPath();
            ctx.arc(right + 170, bottom + 20, 190 - index * 7, Math.PI * 1.06, Math.PI * 1.72);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      },
    };
  };
