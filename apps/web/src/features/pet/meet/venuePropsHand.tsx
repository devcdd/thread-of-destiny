import { springTo, type ISpring } from "@/features/pet/actor";
import type { IPoint } from "@/features/pet/ink";
import type { TTold } from "@/features/pet/routine";
import { SkipStone } from "./venueArtBits";
import { runsOf } from "./venuePieces";
import { createHold, createRipples, type TPropMaker } from "./venueProps";
import { createSplashes } from "./venueSplash";

/** 안무의 손을 떠난 것. 안무가 tell로 넘긴 손의 자리에서 시작해서, 키와 자세가 달라도 손에서 이어진다 */

/** 마지막으로 넘겨받은 손의 자리. 안무 없이 효과만 오면 fallback에서 시작한다 */
export const createHandover = (fallback: IPoint) => {
  let told: TTold = {};
  return {
    tell: (next: TTold) => void (told = next),
    at(name = "hand"): IPoint {
      const point = told[name];
      return typeof point === "function" ? point() : fallback;
    },
  };
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 분수에 던진 동전이 떨어진 자리에서 물이 튀고 반짝인다. 값은 가운데에서 옆으로 떨어진 거리다 */
export const wishCoins =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const splashes = createSplashes();
    return {
      toys: {
        [id]: {
          roll: world => Math.round((world.random() - 0.5) * 80),
          apply(value, world) {
            const ground = toy.ground + 3 + ((Math.abs(value) * 3) % 7);
            splashes.add(toy.x + value, ground, 0.62);
            for (const side of [-1, 1]) world.emit("sparkle", toy.x + value + side * 16, ground - 26, { vx: side * 16, vy: -50, size: 0.7 });
          },
        },
      },
      update: dt => splashes.update(dt),
      drawables: () => splashes.drawables(kit.kiln),
    };
  };

/** 물수제비의 첫 물결까지 걸리는 시간과 튀는 간격(초) */
export const SKIPPING = { first: 0.3, hop: 0.28 } as const;

/** 물수제비. 던진 돌이 물 위를 튀고 닿는 자리마다 물결이 인다. 값은 튄 횟수다 */
export const skipping =
  (id: string, shore: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const pebble = runsOf(<SkipStone />).inks;
    const ripples = createRipples();
    const handover = createHandover({ x: toy.x - 12, y: toy.ground - 56 });
    let from = handover.at();
    let hops = 0;
    let age = 10;
    const spotOf = (hop: number) => ({ x: toy.x - 60 - hop * 62 + hop * hop * 3, y: shore - 12 - hop * 12 + hop * hop * 0.9 });
    const stoneAt = () => {
      if (age < SKIPPING.first) {
        const t = age / SKIPPING.first;
        const to = spotOf(0);
        return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t * t };
      }
      const hop = Math.floor((age - SKIPPING.first) / SKIPPING.hop);
      if (hop + 1 >= hops) return undefined;
      const t = (age - SKIPPING.first) / SKIPPING.hop - hop;
      const [left, to] = [spotOf(hop), spotOf(hop + 1)];
      return { x: left.x + (to.x - left.x) * t, y: left.y + (to.y - left.y) * t - Math.sin(t * Math.PI) * 16 * (1 - hop * 0.1) };
    };
    return {
      toys: {
        [id]: {
          tell: handover.tell,
          roll: world => 2 + Math.floor(world.random() * 5),
          apply(value) {
            hops = clamp(Math.round(value), 1, 7);
            age = 0;
            from = handover.at();
            for (let hop = 0; hop < hops; hop++) {
              const { x, y } = spotOf(hop);
              ripples.add(x, y, SKIPPING.first + hop * SKIPPING.hop, 1 - hop * 0.09);
            }
          },
        },
      },
      update(dt) {
        age += dt;
        ripples.update(dt);
      },
      back(ctx) {
        ripples.draw(ctx);
        const stone = stoneAt();
        if (!stone) return;
        ctx.save();
        ctx.translate(stone.x, stone.y);
        kit.kiln.draw(ctx, pebble);
        ctx.restore();
      },
    };
  };

const PETAL_SECONDS = 2.8;

/** 두 손에서 흩뿌린 꽃잎. 솟았다가 좌우로 흔들리며 내려와 바닥에 눕고 사라진다 */
export const petalToss =
  (id: string, colors: readonly string[]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const handover = createHandover({ x: toy.x, y: toy.ground - 110 });
    const bits: { x: number; y: number; vx: number; vy: number; floor: number; age: number; spin: number; color: string }[] = [];
    return {
      toys: {
        [id]: {
          tell: handover.tell,
          apply(_, world) {
            for (const name of ["hand", "other"]) {
              const from = handover.at(name);
              const aside = from.x < (handover.at("hand").x + handover.at("other").x) / 2 ? -1 : 1;
              for (let i = 0; i < 16; i++)
                bits.push({ x: from.x, y: from.y, vx: (world.random() - 0.5) * 150 + aside * -20, vy: -150 - world.random() * 150, floor: toy.ground - 8 + world.random() * 34, age: world.random() * 0.1, spin: world.random() * 6, color: colors[i % colors.length]! });
            }
          },
        },
      },
      update(dt) {
        for (const bit of bits) {
          bit.age += dt;
          if (bit.y >= bit.floor) continue;
          // 솟을 때는 공기에 금세 느려지고, 내려올 때는 팔랑거린다.
          const drag = Math.exp(-dt * 2.6);
          bit.vx = bit.vx * drag + Math.sin(bit.age * 4 + bit.spin) * 90 * dt;
          bit.vy = bit.vy * drag + 250 * dt;
          bit.x += bit.vx * dt;
          bit.y = Math.min(bit.floor, bit.y + bit.vy * dt);
        }
        for (let i = bits.length - 1; i >= 0; i--) if (bits[i]!.age > PETAL_SECONDS) bits.splice(i, 1);
      },
      front(ctx) {
        for (const { x, y, floor, age, spin, color } of bits) {
          const isDown = y >= floor;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(isDown ? spin : Math.sin(age * 5 + spin) * 1.1);
          ctx.scale(1, isDown ? 0.5 : 0.45 + 0.55 * Math.abs(Math.cos(age * 4 + spin)));
          ctx.globalAlpha = clamp((PETAL_SECONDS - age) * 3, 0, 1);
          ctx.fillStyle = color;
          ctx.strokeStyle = "#6b5044";
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(-4.4, 1);
          ctx.bezierCurveTo(-5, -3, 0, -5, 5, -3);
          ctx.bezierCurveTo(5, 1, 1, 4, -4.4, 1);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      },
    };
  };

const WATER = "#a9dbea";
const FALL = 560;

/** 바가지에서 쏟아지는 물. 안무가 넘긴 바가지에서 몸에 닿는 데까지 줄기로 떨어지고, 닿은 데서 방울로 부서져 바닥에 튄다 */
export const washing =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const hold = createHold();
    const splashes = createSplashes();
    const drops: { x: number; y: number; vx: number; vy: number; floor: number; r: number }[] = [];
    let wait = 0;
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          apply() {
            if (!hold.isHeld) splashes.add(toy.x, toy.ground + 4, 0.5);
          },
        },
      },
      update(dt, world) {
        hold.update();
        splashes.update(dt);
        const piece = kit.piece(id);
        if (piece) piece.taken = hold.isHeld ? "dipper" : undefined;
        wait -= dt;
        const [x, y, floor] = [hold.value("x"), hold.value("y"), hold.value("floor")];
        if ((hold.value("pour") ?? 0) > 0.3 && x !== undefined && y !== undefined && floor !== undefined && wait <= 0) {
          wait = 0.03;
          const isHigh = (hold.value("isHigh") ?? 0) > 0;
          drops.push({ x: x + (world.random() - 0.5) * (isHigh ? 22 : 10), y, vx: (world.random() - 0.5) * 90, vy: -40 - world.random() * 70, floor: floor + world.random() * 8, r: 1.1 + world.random() * 1.5 });
        }
        for (const drop of drops) {
          drop.vy += FALL * dt;
          drop.x += drop.vx * dt;
          drop.y += drop.vy * dt;
        }
        for (let i = drops.length - 1; i >= 0; i--) if (drops[i]!.y > drops[i]!.floor) drops.splice(i, 1);
      },
      drawables: () => splashes.drawables(kit.kiln),
      front(ctx) {
        ctx.fillStyle = WATER;
        ctx.strokeStyle = "#6b5044";
        const cup = hold.point("cup");
        const [pour, x, y] = [hold.value("pour") ?? 0, hold.value("x"), hold.value("y")];
        if (cup && pour > 0.08 && x !== undefined && y !== undefined) {
          const wide = 1.5 + 4 * pour;
          const end = cup.y + (y - cup.y) * Math.min(1, pour * 1.6);
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(cup.x - wide * 0.7, cup.y);
          ctx.quadraticCurveTo(x - wide * 0.8, cup.y + 4, x - wide, end);
          ctx.quadraticCurveTo(x, end + 3, x + wide, end);
          ctx.quadraticCurveTo(x + wide * 0.8, cup.y + 2, cup.x + wide * 0.7, cup.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.strokeStyle = "#7fb9cf";
        ctx.lineWidth = 0.9;
        for (const drop of drops) {
          ctx.beginPath();
          ctx.ellipse(drop.x, drop.y, drop.r, drop.r * 1.35, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      },
    };
  };

/** 놀 것의 어느 쪽을 쓸지 차례로 돌아간다. 값을 미리 알아야 그 앞에 가서 설 수 있어서 무작위로 뽑지 않는다 */
export const takingTurns =
  (id: string, count: number): TPropMaker =>
  () => {
    let next = 0;
    return { toys: { [id]: { roll: () => next, apply: value => void (next = (Math.round(value) + 1) % count), state: () => (next + count - 1) % count } } };
  };

/** 꽃밭에서 한 송이씩 차례로 들여다본다. 손으로 당긴 꽃은 그만큼 기울고, 놓으면 흔들리다 멎는다 */
export const bloomBed =
  (id: string, picks: readonly { index: number }[]): TPropMaker =>
  kit => {
    const turns = takingTurns(id, picks.length)(kit).toys![id]!;
    const hold = createHold();
    const leans = new Map<number, ISpring>();
    return {
      toys: { [id]: { ...turns, tell: hold.tell } },
      update(dt) {
        hold.update();
        const held = hold.value("bloom");
        if (held !== undefined && !leans.has(held)) leans.set(held, { p: 0, v: 0 });
        for (const [index, lean] of leans) {
          const isHeld = index === held;
          springTo(lean, isHeld ? (hold.value("lean") ?? 0) : 0, isHeld ? 9 : 2.4, isHeld ? 1 : 0.16, dt);
          const piece = kit.piece(`${id}-${index}`);
          if (piece) piece.lean = lean.p;
        }
      },
    };
  };
