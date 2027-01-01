import { springTo, type ISpring } from "@/features/pet/actor";
import type { IInk } from "@/features/pet/ink";
import { Apple, APPLE_SPOTS, AppleTree, HIGH_APPLES, SwanBack, SwanFront, WindmillBlades } from "./venueArtField";
import { drawFish, FISH_COUNT } from "./critters/flyers";
import { Bobber, SkipStone } from "./venueArtBits";
import { drawPiece, runsOf, stand } from "./venuePieces";
import { createHeard, createHold, createRipples, type TPropMaker } from "./venueProps";
import { BUCKET, FLOAT, ROD_TIP, type TFishingLine } from "./rod";
import type { IPoint } from "@/features/pet/ink";

/** 벚꽃길, 목장, 호숫가에서만 쓰는 움직이는 것 */

const TURN = Math.PI * 2;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

const SHAKE_SECONDS = 3.2;

/** 흔들면 꽃잎이 쏟아지는 나무. 그림은 놀 것과 같은 id로 세워 둔다 */
export const shaker =
  (id: string, petals: readonly string[]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const squash: ISpring = { p: 0, v: 0 };
    const piece = kit.piece(id);
    if (piece) piece.squash = squash;
    const hold = createHold();
    /** 손으로 민 만큼 밑동부터 기운 정도. 놓으면 출렁이다 멎는다 */
    const lean: ISpring = { p: 0, v: 0 };
    const bits: { x: number; y: number; vx: number; vy: number; age: number; tint: string; spin: number }[] = [];
    return {
      toys: {
        [id]: {
          tell: hold.tell,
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
        hold.update();
        const pushed = hold.value("lean");
        if (pushed === undefined) springTo(lean, 0, 2.2, 0.2, dt);
        else Object.assign(lean, { v: (pushed - lean.p) / Math.max(dt, 1e-3), p: pushed });
        if (piece) piece.lean = lean.p;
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
const QUARTER = Math.PI / 2;

/** 풍차의 날개. 바람에 천천히 돌다가 만지면 세게 돈다. hub는 축이 바닥에서 떨어진 높이다 */
export const windmill =
  (id: string, hub: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const blades = runsOf(<WindmillBlades />).inks;
    const hold = createHold();
    let angle = 0;
    let speed = BREEZE;
    /** 손이 닿기 전에, 아래로 온 날개 하나를 손이 갈 자리에 맞춘다 */
    const caught: ISpring = { p: 0, v: BREEZE };
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (hold.isMates ? undefined : toy.verb),
          apply(_, world) {
            speed = 5.4;
            world.emit("sparkle", toy.x, toy.ground - hub);
            world.emit("leaf", toy.x + 70, toy.ground - hub + 40, { vx: 130 });
            world.emit("leaf", toy.x - 60, toy.ground - hub - 30, { vx: 110 });
          },
        },
      },
      update(dt) {
        hold.update();
        const blade = hold.value("blade");
        if (blade !== undefined) {
          // 날개 네 장이 똑같아서 가장 가까운 것을 맞춘다.
          const gap = (Math.PI - blade - caught.p) % QUARTER;
          const near = gap > QUARTER / 2 ? gap - QUARTER : gap < -QUARTER / 2 ? gap + QUARTER : gap;
          const grip = hold.value("grip") ?? 0;
          if (grip >= 1) Object.assign(caught, { p: caught.p + near, v: near / Math.max(dt, 1e-3) });
          else springTo(caught, caught.p + near, 1.3, 1, dt);
          angle = caught.p;
          speed = Math.max(BREEZE, caught.v);
          return;
        }
        speed += (BREEZE - speed) * Math.min(1, dt * 0.5);
        angle += speed * dt;
        Object.assign(caught, { p: angle, v: speed });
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
            for (const vx of [-46, 8, 52]) world.emit("leaf", toy.x + x + vx * 0.2, toy.ground + y - 12, { vx, vy: -30, size: 0.7 });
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
            for (const [x, y] of [...HIGH_APPLES, ...APPLE_SPOTS.slice(0, left)]) {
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

const BITE = 0.7;
const LEAP = 0.8;
/** 물고기의 가운데에서 입까지의 거리와, 놓아준 물고기가 양동이까지 떨어지는 시간(초) */
const MOUTH = 12.6;
const POUR = 0.2;
/** 물고기가 걸려 있을 때 찌가 낚싯대 쪽으로 올라가 있는 거리 */
const FLOAT_GAP = 22;

/** 낚시. 안무가 낚싯대를 쥐고 있는 동안에는 줄과 찌와 물고기를 낚싯대 끝에 이어 그리고, 안무 없이 쓰면 물고기가 튀어 오른다. 값은 물고기의 색이다 */
export const fishing =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const float = runsOf(<Bobber />).inks;
    const ripples = createRipples();
    const bobber = { x: toy.x + FLOAT.x, y: toy.ground + FLOAT.y };
    /** 낚싯대를 쥔 사람마다 안무가 넘긴 값. end는 마지막에 그린 물고기의 자리다 */
    const lines = createHeard<{ line: TFishingLine; end: IPoint }>();
    let age = 10;
    let tint = 0;
    let isJudged = true;

    const drawLine = (ctx: CanvasRenderingContext2D, from: IPoint, to: IPoint, slack: number) => {
      ctx.strokeStyle = "rgba(107, 80, 68, 0.75)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 + slack, to.x, to.y);
      ctx.stroke();
    };
    const drawFloat = (ctx: CanvasRenderingContext2D, x: number, y: number, tilt = 0) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      kit.kiln.draw(ctx, float);
      ctx.restore();
    };
    const drawCatch = (ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, flick: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      drawFish(ctx, inks => kit.kiln.draw(ctx, inks), tint, flick);
      ctx.restore();
    };

    const drawHeld = (ctx: CanvasRenderingContext2D, each: { line: TFishingLine; end: IPoint }) => {
      const { line } = each;
      const tip = line.tip();
      const hung = { x: tip.x + Math.sin(line.swing) * line.length, y: tip.y + Math.cos(line.swing) * line.length };
      const k = line.afloat;
      const bob = k >= 1 && !line.sink ? Math.sin(kit.now() * 2.6) * 1.5 : 0;
      const end = { x: hung.x + (line.x - hung.x) * k, y: hung.y + (line.y - hung.y) * k - line.arc + bob };
      const isOut = line.hooked > 0 && k < 1;
      drawLine(ctx, tip, { x: end.x, y: end.y + (isOut ? 0 : Math.min(line.sink, 6)) }, line.slack);
      if (isOut) {
        // 줄에 매달린 물고기는 머리가 위로 가고, 줄이 기운 만큼 같이 기운다.
        const pull = Math.atan2(end.y - tip.y, end.x - tip.x);
        const at = { x: end.x + Math.cos(pull) * MOUTH, y: end.y + Math.sin(pull) * MOUTH };
        each.end = at;
        const calm = clamp(line.length / 50, 0, 1) * (1 - k);
        drawFloat(ctx, end.x - Math.cos(pull) * FLOAT_GAP, end.y - Math.sin(pull) * FLOAT_GAP, pull - Math.PI / 2);
        drawCatch(ctx, at.x, at.y, pull + Math.PI, Math.sin(kit.now() * 24) * (1 - 0.55 * calm));
        return;
      }
      ctx.save();
      if (line.sink > 0) {
        // 물에 잠긴 만큼은 보이지 않는다.
        ctx.beginPath();
        ctx.rect(end.x - 30, line.y - 60, 60, 64);
        ctx.clip();
      }
      drawFloat(ctx, end.x, end.y + line.sink, k < 1 ? Math.atan2(end.y - tip.y, end.x - tip.x) - Math.PI / 2 : 0);
      ctx.restore();
      if (line.poured >= 0 && line.poured < POUR) {
        const u = line.poured / POUR;
        drawCatch(ctx, each.end.x + (toy.x + BUCKET.x - each.end.x) * u, each.end.y + (toy.ground + BUCKET.y - 8 - each.end.y) * u * u, -Math.PI / 2 - u * 2.6, Math.sin(kit.now() * 30));
      }
    };

    return {
      toys: {
        [id]: {
          // 낚싯대가 하나라서 상대가 쓰는 동안에는 기다린다.
          verb: () => (lines.last("mate") ? undefined : toy.verb),
          roll: world => Math.floor(world.random() * FISH_COUNT),
          apply(value) {
            tint = clamp(value, 0, FISH_COUNT - 1);
            if (lines.values().length) {
              ripples.add(bobber.x, bobber.y, 0, 1.4);
              ripples.add(bobber.x - 12, bobber.y + 2, 0.3, 1.1);
              ripples.add(bobber.x + 12, bobber.y, 0.6, 1.1);
              ripples.add(bobber.x, bobber.y, 0.9, 1.6);
              return;
            }
            age = 0;
            isJudged = false;
            ripples.add(bobber.x, bobber.y);
            ripples.add(bobber.x, bobber.y, 0.35);
            ripples.add(bobber.x, bobber.y, BITE, 1.5);
            ripples.add(bobber.x - 34, bobber.y + 4, BITE + LEAP, 1.3);
          },
          tell(told, who) {
            const line = told as TFishingLine;
            const last = lines.last(who);
            // 찌가 물에 떨어지거나 까딱거릴 때마다 동그라미가 퍼진다.
            if (last && ((last.line.afloat < 1 && line.afloat >= 1) || (last.line.sink <= 0 && line.sink > 0))) ripples.add(line.x, line.y, 0, 0.8);
            lines.hear(who, { line, end: last?.end ?? bobber });
          },
        },
      },
      update(dt, world) {
        age += dt;
        ripples.update(dt);
        lines.update();
        const rack = kit.piece(id);
        if (rack) rack.taken = lines.values().length ? "rod" : undefined;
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
            const held = lines.values();
            if (held.length) return held.forEach(each => drawHeld(ctx, each));
            const dip = age < BITE ? 4 + Math.sin(age * 22) * 3 : Math.sin(kit.now() * 2) * 1.5;
            drawLine(ctx, { x: toy.x + ROD_TIP[0], y: toy.ground + ROD_TIP[1] }, { x: bobber.x, y: bobber.y + dip }, 6);
            drawFloat(ctx, bobber.x, bobber.y + dip);
            const leap = (age - BITE) / LEAP;
            if (leap > 0 && leap < 1) drawCatch(ctx, bobber.x - leap * 34, bobber.y - Math.sin(leap * Math.PI) * 78, Math.PI - 1.1 + leap * 2.2, Math.sin(age * 34));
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
