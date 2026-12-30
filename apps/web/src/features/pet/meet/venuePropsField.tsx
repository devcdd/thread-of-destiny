import { springTo, type ISpring } from "@/features/pet/actor";
import type { IInk } from "@/features/pet/ink";
import { Apple, APPLE_SPOTS, AppleTree, ROD_TIP, SwanBack, SwanFront, WindmillBlades } from "./venueArtField";
import { Fish } from "./venueArtCritters";
import { Bobber, SkipStone, WishNote } from "./venueArtBits";
import { drawPiece, runsOf, stand } from "./venuePieces";
import { createRipples, type TPropMaker } from "./venueProps";

/** 벚꽃길, 목장, 호숫가에서만 쓰는 움직이는 것 */

const TURN = Math.PI * 2;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

/** 소원 나무. 쪽지를 달 때마다 하나씩 늘고, 다 차면 처음부터 다시 단다. spots는 나무 밑동에서 잰 매다는 자리다 */
export const wishes =
  (id: string, spots: readonly (readonly [x: number, y: number])[], colors: readonly string[]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const notes = colors.map(color => runsOf(<WishNote color={color} />).inks);
    let count = 3;
    return {
      toys: {
        [id]: {
          roll: () => (count >= spots.length ? 1 : count + 1),
          apply(value, world) {
            count = clamp(value, 0, spots.length);
            const [x, y] = spots[count - 1] ?? [0, -100];
            world.emit("sparkle", toy.x + x, toy.ground + y + 22);
            world.emit("heart", toy.x + x, toy.ground + y - 12, { size: 0.9 });
          },
          state: () => count,
        },
      },
      drawables: () => [
        {
          ground: toy.ground + 1,
          draw(ctx) {
            for (let index = 0; index < count; index++) {
              const [x, y] = spots[index]!;
              ctx.save();
              ctx.translate(toy.x + x, toy.ground + y);
              ctx.rotate(Math.sin(kit.now() * 1.6 + index * 1.3) * 0.12);
              kit.kiln.draw(ctx, notes[index % notes.length]!);
              ctx.restore();
            }
          },
        },
      ],
    };
  };

const SHAKE_SECONDS = 3.2;

/** 흔들면 꽃잎이 쏟아지는 나무. 그림은 놀 것과 같은 id로 세워 둔다 */
export const shaker =
  (id: string, petals: readonly string[]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const squash: ISpring = { p: 0, v: 0 };
    const piece = kit.piece(id);
    if (piece) piece.squash = squash;
    const bits: { x: number; y: number; vx: number; vy: number; age: number; tint: string; spin: number }[] = [];
    return {
      toys: {
        [id]: {
          apply(_, world) {
            squash.v -= 0.5;
            for (let index = 0; index < 28; index++)
              bits.push({ x: toy.x + (world.random() - 0.5) * 290, y: toy.ground - 150 - world.random() * 180, vx: (world.random() - 0.5) * 60, vy: 20 + world.random() * 50, age: 0, tint: petals[index % petals.length]!, spin: world.random() * 6 });
            world.emit("flower", toy.x - 44, toy.ground - 210);
            world.emit("flower", toy.x + 52, toy.ground - 236);
          },
        },
      },
      update(dt) {
        springTo(squash, 0, 3.4, 0.22, dt);
        for (const bit of bits) {
          bit.age += dt;
          bit.x += (bit.vx + Math.sin(bit.age * 3 + bit.spin) * 30) * dt;
          bit.y += bit.vy * dt;
          bit.vy += 40 * dt;
        }
        while (bits[0] && bits[0].age > SHAKE_SECONDS) bits.shift();
      },
      front(ctx) {
        for (const bit of bits) {
          ctx.globalAlpha = Math.min(1, (SHAKE_SECONDS - bit.age) * 2);
          ctx.fillStyle = bit.tint;
          ctx.beginPath();
          ctx.ellipse(bit.x, bit.y, 6, 3.4, bit.age * 3 + bit.spin, 0, TURN);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
    };
  };

const BREEZE = 0.35;

/** 풍차의 날개. 바람에 천천히 돌다가 만지면 세게 돈다. hub는 축이 바닥에서 떨어진 높이다 */
export const windmill =
  (id: string, hub: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const blades = runsOf(<WindmillBlades />).inks;
    let angle = 0;
    let speed = BREEZE;
    return {
      toys: {
        [id]: {
          apply(_, world) {
            speed = 5.4;
            world.emit("sparkle", toy.x, toy.ground - hub);
            world.emit("leaf", toy.x + 70, toy.ground - hub + 40, { vx: 130 });
            world.emit("leaf", toy.x - 60, toy.ground - hub - 30, { vx: 110 });
          },
        },
      },
      update(dt) {
        speed += (BREEZE - speed) * Math.min(1, dt * 0.5);
        angle += speed * dt;
      },
      drawables: () => [
        {
          ground: toy.ground - 1,
          draw(ctx) {
            ctx.save();
            ctx.translate(toy.x, toy.ground - hub);
            ctx.rotate(angle);
            kit.kiln.draw(ctx, blades);
            ctx.restore();
          },
        },
      ],
    };
  };

const APPLE_SECONDS = 24;

/** 사과나무. 하나씩 따면 줄고, 시간이 지나면 다시 열린다 */
export const appleTree =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const tree = stand(<AppleTree />, toy.x, toy.ground - 2, 60);
    const squash: ISpring = { p: 0, v: 0 };
    tree.squash = squash;
    const apple = runsOf(<Apple />).inks;
    let left: number = APPLE_SPOTS.length;
    let growIn = APPLE_SECONDS;
    return {
      toys: {
        [id]: {
          verb: () => (left > 0 ? toy.verb : undefined),
          roll: () => Math.max(0, left - 1),
          apply(value, world) {
            left = clamp(value, 0, APPLE_SPOTS.length);
            growIn = APPLE_SECONDS;
            squash.v -= 0.3;
            const [x, y] = APPLE_SPOTS[left] ?? [0, -200];
            world.emit("star", toy.x + x, toy.ground + y, { vy: -160 });
            world.emit("heart", toy.x + x + 16, toy.ground + y - 24, { size: 0.9 });
          },
          state: () => left,
        },
      },
      update(dt) {
        springTo(squash, 0, 3.4, 0.22, dt);
        if (left >= APPLE_SPOTS.length) return;
        growIn -= dt;
        if (growIn > 0) return;
        left++;
        growIn = APPLE_SECONDS;
      },
      drawables: () => [
        {
          ground: tree.ground,
          draw(ctx) {
            drawPiece(ctx, kit.kiln, tree, kit.now());
            for (let index = 0; index < left; index++) {
              const [x, y] = APPLE_SPOTS[index]!;
              ctx.save();
              ctx.translate(tree.x + x, tree.y + y);
              kit.kiln.draw(ctx, apple);
              ctx.restore();
            }
          },
        },
      ],
    };
  };

/** 오리배. 물 위에서 천천히 떠다니고, 타면 더 멀리 오간다. depth는 앉는 자리에서 물 쪽으로 들어간 거리다 */
export const swanBoat =
  (seatId: string, depth = -28): TPropMaker =>
  kit => {
    const seat = kit.seat(seatId);
    const back = runsOf(<SwanBack />).inks;
    const front = runsOf(<SwanFront />).inks;
    const taken = seat.slots.map(() => false);
    const reach: ISpring = { p: 0, v: 0 };
    const driftOf = () => Math.sin(kit.now() * 0.35) * (14 + reach.p * 60);
    const bobOf = () => Math.sin(kit.now() * 1.7) * 2.4;
    const water = seat.ground + depth;
    const hull = (inks: IInk[]) => (ctx: CanvasRenderingContext2D) => {
      ctx.save();
      ctx.translate(seat.x + driftOf(), water - bobOf());
      kit.kiln.draw(ctx, inks);
      ctx.restore();
    };
    return {
      update(dt) {
        springTo(reach, taken.some(Boolean) ? 1 : 0, 0.5, 1, dt);
      },
      drawables: () => [
        {
          ground: water - 1,
          draw(ctx) {
            ctx.save();
            ctx.globalAlpha *= 0.24;
            ctx.translate(seat.x + driftOf(), water + bobOf() + 4);
            ctx.transform(1, 0, Math.sin(kit.now() * 1.3) * 0.03, -0.5, 0, 0);
            kit.kiln.draw(ctx, back);
            kit.kiln.draw(ctx, front);
            ctx.restore();
            ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.ellipse(seat.x + driftOf(), water + 6, 98 + Math.sin(kit.now() * 1.7) * 4, 9, 0, 0, TURN);
            ctx.stroke();
            hull(back)(ctx);
          },
        },
        { ground: water + 1, draw: hull(front) },
      ],
      seatShift(id, slot, isTaken) {
        if (id !== seatId || taken[slot] === undefined) return undefined;
        taken[slot] = isTaken;
        return { dx: driftOf(), dg: depth, lift: bobOf() };
      },
    };
  };

const FISH_COLORS = ["#f6a94a", "#8fb4e3", "#f7b2c4"] as const;
const BITE = 0.7;
const LEAP = 0.8;

/** 낚시. 찌가 흔들리다가 물고기가 튀어 오른다. 값은 물고기의 색이다 */
export const fishing =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const fishes = FISH_COLORS.map(color => runsOf(<Fish color={color} />).inks);
    const float = runsOf(<Bobber />).inks;
    const ripples = createRipples();
    const bobber = { x: toy.x - 78, y: toy.ground - 50 };
    let age = 10;
    let tint = 0;
    let isJudged = true;
    return {
      toys: {
        [id]: {
          roll: world => Math.floor(world.random() * fishes.length),
          apply(value) {
            tint = clamp(value, 0, fishes.length - 1);
            age = 0;
            isJudged = false;
            ripples.add(bobber.x, bobber.y);
            ripples.add(bobber.x, bobber.y, 0.35);
            ripples.add(bobber.x, bobber.y, BITE, 1.5);
            ripples.add(bobber.x - 34, bobber.y + 4, BITE + LEAP, 1.3);
          },
        },
      },
      update(dt, world) {
        age += dt;
        ripples.update(dt);
        if (isJudged || age < BITE) return;
        isJudged = true;
        world.emit("surprise", toy.x + 16, toy.ground - 130);
        world.emit("star", bobber.x, bobber.y - 70, { vy: -200 });
      },
      back: ctx => ripples.draw(ctx),
      drawables: () => [
        {
          ground: toy.ground + 1,
          draw(ctx) {
            const dip = age < BITE ? 4 + Math.sin(age * 22) * 3 : Math.sin(kit.now() * 2) * 1.5;
            ctx.strokeStyle = "rgba(107, 80, 68, 0.75)";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(toy.x + ROD_TIP[0], toy.ground + ROD_TIP[1]);
            ctx.quadraticCurveTo(bobber.x + 6, bobber.y - 40, bobber.x, bobber.y + dip);
            ctx.stroke();
            ctx.save();
            ctx.translate(bobber.x, bobber.y + dip);
            kit.kiln.draw(ctx, float);
            ctx.restore();
            const leap = (age - BITE) / LEAP;
            if (leap <= 0 || leap >= 1) return;
            ctx.save();
            ctx.translate(bobber.x - leap * 34, bobber.y - Math.sin(leap * Math.PI) * 78);
            ctx.rotate(Math.PI - 1.1 + leap * 2.2);
            kit.kiln.draw(ctx, fishes[tint]!);
            ctx.restore();
          },
        },
      ],
    };
  };

const THROW = 0.3;
const HOP = 0.28;

/** 물수제비. 던진 돌이 물 위를 튀고 닿는 자리마다 물결이 인다. 값은 튄 횟수다 */
export const skipping =
  (id: string, shore: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const pebble = runsOf(<SkipStone />).inks;
    const ripples = createRipples();
    let hops = 0;
    let age = 10;
    const spotOf = (hop: number) => ({ x: toy.x - 60 - hop * 62 + hop * hop * 3, y: shore - 12 - hop * 12 + hop * hop * 0.9 });
    const stoneAt = () => {
      if (age < THROW) {
        const t = age / THROW;
        const to = spotOf(0);
        return { x: toy.x - 12 + (to.x - toy.x + 12) * t, y: toy.ground - 56 + (to.y - toy.ground + 56) * t * t };
      }
      const hop = Math.floor((age - THROW) / HOP);
      if (hop + 1 >= hops) return undefined;
      const t = (age - THROW) / HOP - hop;
      const from = spotOf(hop);
      const to = spotOf(hop + 1);
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 16 * (1 - hop * 0.1) };
    };
    return {
      toys: {
        [id]: {
          roll: world => 2 + Math.floor(world.random() * 5),
          apply(value, world) {
            hops = clamp(value, 1, 7);
            age = 0;
            for (let hop = 0; hop < hops; hop++) {
              const { x, y } = spotOf(hop);
              ripples.add(x, y, THROW + hop * HOP, 1 - hop * 0.09);
            }
            if (hops >= 5) world.emit("star", toy.x - 40, toy.ground - 96, { vy: -180 });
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

/** 해와 달이 물에 비친 반짝임. 해와 달처럼 화면의 같은 자리를 따라온다 */
export const glitter =
  (top: number, bottom: number): TPropMaker =>
  kit => ({
    back(ctx, view) {
      const x = view.left + (view.right - view.left) * 0.78;
      const time = kit.now();
      ctx.strokeStyle = kit.isNight ? "rgb(255, 243, 196)" : "rgb(255, 255, 255)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (let row = 0; row < 7; row++) {
        const y = top + ((bottom - top) * row) / 6;
        const half = 10 + row * 7 + Math.sin(time * 1.6 + row * 1.3) * 6;
        ctx.globalAlpha = 0.45 + Math.sin(time * 2.1 + row * 2.2) * 0.25;
        ctx.beginPath();
        ctx.moveTo(x - half, y);
        ctx.lineTo(x + half, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  });
