import { springTo, type ISpring } from "@/features/pet/actor";
import { KITE_PATH, TandemBike } from "./venueArtShore";
import { seeded } from "./random";
import { runsOf } from "./venuePieces";
import type { TPropMaker } from "./venueProps";

/** 항구, 강변, 폭포에서만 쓰는 움직이는 것 */

const INK = "#2d2b28";
const TURN = Math.PI * 2;

/** 낮 하늘을 가로질러 나는 갈매기 */
export const gulls =
  (count = 4): TPropMaker =>
  kit => ({
    sky(ctx, view) {
      if (kit.isNight) return;
      const width = view.right - view.left;
      const time = kit.now();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let bird = 0; bird < count; bird++) {
        const t = (time * (0.018 + bird * 0.004) + bird * 0.27) % 1;
        const x = view.left + (t * 1.2 - 0.1) * width;
        const y = kit.horizon - 250 - bird * 34 + Math.sin(time * 0.6 + bird * 2) * 18;
        const flap = Math.sin(time * 5 + bird * 1.7) * 7;
        ctx.beginPath();
        ctx.moveTo(x - 15, y - 3 + flap);
        ctx.quadraticCurveTo(x - 7, y - 8, x, y);
        ctx.quadraticCurveTo(x + 7, y - 8, x + 15, y - 3 + flap);
        ctx.stroke();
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
    return {
      toys: {
        [id]: {
          verb: () => (isOn ? offVerb : toy.verb),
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

/** 연. 날리면 하늘로 올라가 바람을 타고, 내리면 세워 둔 자리로 돌아온다. 그림은 놀 것과 같은 id로 세워 둔다 */
export const kite =
  (id: string, offVerb: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = kit.piece(id);
    const rise: ISpring = { p: 0, v: 0 };
    let isFlying = false;
    return {
      toys: {
        [id]: {
          verb: () => (isFlying ? offVerb : toy.verb),
          roll: () => (isFlying ? 0 : 1),
          apply(value, world) {
            isFlying = value > 0;
            if (piece) piece.isHidden = isFlying;
            world.emit(isFlying ? "sparkle" : "dust", toy.x, toy.ground - 40);
          },
          state: () => (isFlying ? 1 : 0),
        },
      },
      update(dt) {
        springTo(rise, isFlying ? 1 : 0, 0.9, 1, dt);
      },
      drawables: () =>
        rise.p < 0.03
          ? []
          : [
              {
                ground: toy.ground + 1,
                draw(ctx) {
                  const time = kit.now();
                  const x = toy.x + (170 + Math.sin(time * 0.7) * 44) * rise.p;
                  const y = toy.ground - 30 - (440 + Math.sin(time * 1.1) * 26) * rise.p;
                  const tilt = 0.32 + Math.sin(time * 1.3) * 0.12;
                  ctx.lineCap = "round";
                  ctx.lineJoin = "round";
                  ctx.strokeStyle = "rgba(45, 43, 40, 0.55)";
                  ctx.lineWidth = 1.6;
                  ctx.beginPath();
                  ctx.moveTo(toy.x - 20, toy.ground - 14);
                  ctx.quadraticCurveTo(toy.x + 40, y + 230, x, y + 8);
                  ctx.stroke();
                  ctx.save();
                  ctx.translate(x, y);
                  ctx.rotate(tilt);
                  ctx.strokeStyle = "#f7b2c4";
                  ctx.lineWidth = 3.4;
                  ctx.beginPath();
                  ctx.moveTo(0, 44);
                  for (let step = 1; step <= 6; step++) ctx.lineTo(Math.sin(time * 4 + step * 0.9) * 9, 44 + step * 15);
                  ctx.stroke();
                  const body = new Path2D(KITE_PATH);
                  ctx.fillStyle = "#e8695a";
                  ctx.fill(body);
                  ctx.fillStyle = "#f6cf5f";
                  ctx.fill(new Path2D("M0 -34 L24 0 L0 0 Z"));
                  ctx.fill(new Path2D("M0 0 L0 44 L-24 0 Z"));
                  ctx.strokeStyle = INK;
                  ctx.lineWidth = 3;
                  ctx.stroke(body);
                  ctx.lineWidth = 1.6;
                  ctx.stroke(new Path2D("M0 -34 V44 M-24 0 H24"));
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
    let wait = 0;
    return {
      toys: {
        [id]: {
          apply() {
            blowing = 2.4;
          },
        },
      },
      update(dt) {
        if (blowing > 0) {
          blowing -= dt;
          wait -= dt;
          if (wait <= 0) {
            wait = 0.1;
            live.push({ x: toy.x + 24, y: toy.ground - 72, vx: 26 + random() * 90, vy: -30 - random() * 80, r: 5 + random() * 11, age: 0, life: 2.2 + random() * 2 });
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
    const random = seeded(31);
    const streaks = Array.from({ length: 28 }, () => ({ at: random(), phase: random(), speed: 0.5 + random() * 0.4, length: 50 + random() * 70 }));
    const middle = (left + right) / 2;
    return {
      back(ctx) {
        const time = kit.now();
        ctx.lineCap = "round";
        ctx.lineWidth = 4;
        for (const { at, phase, speed, length } of streaks) {
          const t = (time * speed + phase) % 1;
          const y = top + t * (bottom - top);
          const x = middle + (at - 0.5) * (right - left - 26) * (1 + t * 0.14);
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 + 0.4 * Math.sin(t * Math.PI)})`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, Math.min(bottom, y + length));
          ctx.stroke();
        }
        ctx.fillStyle = "#ffffff";
        for (let puff = 0; puff < 8; puff++) {
          const t = (time * 0.3 + puff / 8) % 1;
          ctx.globalAlpha = Math.sin(t * Math.PI) * 0.55;
          ctx.beginPath();
          ctx.arc(left - 40 + ((puff * 61) % (right - left + 80)), bottom + 8 - t * 50, 20 + t * 24, 0, TURN);
          ctx.fill();
        }
        if (!kit.isNight) {
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 7;
          for (const [index, color] of RAINBOW.entries()) {
            ctx.strokeStyle = color;
            ctx.beginPath();
            ctx.arc(right + 170, bottom + 20, 190 - index * 7, Math.PI * 1.06, Math.PI * 1.72);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      },
    };
  };
