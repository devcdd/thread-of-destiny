import type { IPoint } from "@/features/pet/ink";
import { Balloon, BALLOON_COLORS, BALLOON_STRING, CarouselBase, CarouselHorse, CarouselPole, CarouselTop, WHEEL_CARS, WHEEL_HUB, WHEEL_RADIUS, WheelCar, STRIKER_PAD, WheelLegs, WheelRim } from "./venueArtTown";
import { springTo, type ISpring } from "@/features/pet/actor";
import { Puck } from "./venueArtBits";
import { seeded } from "./random";
import { canvasOf, fillWith, SKY_TOP } from "./skyPainter";
import { drawPiece, glow, runsOf, stand, type ISceneView } from "./venuePieces";
import { createHandover } from "./venuePropsHand";
import { createHold, type TPropMaker } from "./venueProps";

/** 시장과 놀이공원에서만 쓰는 움직이는 것 */

const STEEL = "#6d7688";
const STRING = "#8a6a5c";
const TURN = Math.PI * 2;

/** 분수 윗접시에서 물이 뜨는 높이와 아래 못의 수면. 분수 그림(Fountain)의 좌표다 */
const [JET_TOP, POOL] = [-84, -23];
const DROPS = (() => {
  const random = seeded(17);
  return Array.from({ length: 26 }, (_, index) => ({ side: index % 2 ? 1 : -1, reach: 38 + random() * 26, rise: 26 + random() * 26, pace: 0.72 + random() * 0.3, delay: random(), size: 1.5 + random() * 1.7 }));
})();

/** 분수의 솟는 물과 넘쳐 떨어지는 물, 못에 퍼지는 물결. x와 ground는 분수가 선 자리고 y는 분수 그림의 원점이다 */
export const fountainJets =
  (x: number, ground: number, y: number): TPropMaker =>
  kit => {
    const draw = (ctx: CanvasRenderingContext2D) => {
      const t = kit.now();
      ctx.save();
      ctx.translate(x, y);
      ctx.lineCap = "round";
      for (let index = 0; index < 4; index++) {
        const grown = (t * 0.7 + index / 4) % 1;
        ctx.beginPath();
        ctx.ellipse(index % 2 ? 48 : -48, POOL + 2, 6 + grown * 24, 2 + grown * 6, 0, 0, TURN);
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * (1 - grown)})`;
        ctx.stroke();
      }
      const fall = ctx.createLinearGradient(0, -80, 0, POOL);
      fall.addColorStop(0, "rgba(255, 255, 255, 0.92)");
      fall.addColorStop(0.45, "rgba(196, 233, 250, 0.72)");
      fall.addColorStop(1, "rgba(150, 212, 240, 0.4)");
      for (const side of [-1, 1]) {
        const sway = Math.sin(t * 5 + side) * 1.6;
        ctx.beginPath();
        ctx.moveTo(side * 22, -80);
        ctx.quadraticCurveTo(side * (50 + sway), -76, side * (57 + sway), POOL + 1);
        ctx.quadraticCurveTo(side * 48, POOL + 5, side * (39 + sway * 0.6), POOL + 1);
        ctx.quadraticCurveTo(side * 37, -62, side * 22, -74);
        ctx.closePath();
        ctx.fillStyle = fall;
        ctx.fill();
        ctx.setLineDash([11, 9]);
        ctx.lineDashOffset = -t * 62;
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        for (const inset of [0, 8]) {
          ctx.beginPath();
          ctx.moveTo(side * (30 - inset * 0.4), -78);
          ctx.quadraticCurveTo(side * (49 - inset + sway), -72, side * (53 - inset + sway), POOL);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      const tall = 44 + Math.sin(t * 7) * 3 + Math.sin(t * 3.1) * 3;
      const jet = ctx.createLinearGradient(0, JET_TOP - tall, 0, JET_TOP);
      jet.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      jet.addColorStop(1, "rgba(164, 219, 245, 0.75)");
      ctx.beginPath();
      ctx.moveTo(-7, JET_TOP + 2);
      ctx.quadraticCurveTo(-3, JET_TOP - tall * 0.6, -4.5, JET_TOP - tall);
      ctx.quadraticCurveTo(0, JET_TOP - tall - 7, 4.5, JET_TOP - tall);
      ctx.quadraticCurveTo(3, JET_TOP - tall * 0.6, 7, JET_TOP + 2);
      ctx.closePath();
      ctx.fillStyle = jet;
      ctx.fill();
      for (const { side, reach, rise, pace, delay, size } of DROPS) {
        const p = (t * pace + delay) % 1;
        const top = JET_TOP - tall * 0.8;
        ctx.beginPath();
        ctx.arc(side * reach * p, top + (POOL - top) * p * p - rise * 2.2 * p * (1 - p), size * (1 - p * 0.3), 0, TURN);
        ctx.fillStyle = `rgba(${p < 0.5 ? "255, 255, 255" : "214, 240, 252"}, ${0.95 - p * 0.35})`;
        ctx.fill();
      }
      ctx.restore();
    };
    return { drawables: () => [{ ground: ground + 0.1, draw }] };
  };

/** 천천히 도는 관람차. x와 ground는 다리가 선 자리다 */
export const wheel =
  (x: number, ground: number): TPropMaker =>
  kit => {
    const legs = stand(<WheelLegs />, x, ground);
    const rim = runsOf(<WheelRim />).inks;
    const cars = Array.from({ length: WHEEL_CARS }, (_, index) => runsOf(<WheelCar color={BALLOON_COLORS[index % BALLOON_COLORS.length]!} />).inks);
    const hub = ground - WHEEL_HUB;
    const angleOf = (index: number) => kit.now() * 0.12 + (index / WHEEL_CARS) * TURN;
    return {
      drawables: () => [
        {
          ground,
          draw(ctx) {
            drawPiece(ctx, kit.kiln, legs, 0);
            ctx.save();
            ctx.translate(x, hub);
            ctx.rotate(angleOf(0));
            kit.kiln.draw(ctx, rim);
            ctx.restore();
            for (const [index, car] of cars.entries()) {
              ctx.save();
              ctx.translate(x + Math.cos(angleOf(index)) * WHEEL_RADIUS, hub + Math.sin(angleOf(index)) * WHEEL_RADIUS);
              kit.kiln.draw(ctx, car);
              ctx.restore();
            }
          },
        },
      ],
      glows(darkness) {
        if (darkness < 0.05) return [];
        const cars = Array.from({ length: WHEEL_CARS }, (_, index) => {
          const angle = angleOf(index);
          return { x: x + Math.cos(angle) * WHEEL_RADIUS, y: hub + Math.sin(angle) * WHEEL_RADIUS + 26, r: 46, tint: index % 2 ? "255, 190, 200" : "255, 226, 150", strength: 0.3 + darkness * 0.7 };
        });
        return [{ x, y: hub, r: 150, tint: "255, 226, 150", strength: 0.25 + darkness * 0.5 }, ...cars];
      },
    };
  };

const RIDE_X = 96;
const RIDE_Y = 22;
const RIDE_PACE = 0.9;
/** 말 네 마리가 처음 서 있는 자리. 앞의 두 마리가 앉는 칸이다 */
const HORSE_HOMES = [0.75, 0.25, -0.25, -0.75].map(turn => turn * Math.PI);
const SADDLES = ["#e8695a", "#8fb4e3", "#b9a4e6", "#a8dcc8"] as const;

/** 회전목마. 누가 타면 돌고, 다 내리면 말이 처음 자리에 올 때까지 돌다가 선다 */
export const carousel =
  (seatId: string): TPropMaker =>
  kit => {
    const seat = kit.seat(seatId);
    const x = seat.x;
    const ground = seat.ground - RIDE_Y * Math.SQRT1_2;
    const base = stand(<CarouselBase />, x, ground);
    const pole = stand(<CarouselPole />, x, ground);
    const top = stand(<CarouselTop isLit={kit.isNight} />, x, ground);
    const horses = SADDLES.map(saddle => runsOf(<CarouselHorse saddle={saddle} />).inks);
    const taken = seat.slots.map(() => false);
    let angle = 0;
    let speed = 0;
    const phaseOf = (index: number) => angle + HORSE_HOMES[index]!;
    const bobOf = (index: number) => Math.sin(angle * 3 + index * 1.7) * 6 * (speed / RIDE_PACE);
    return {
      ground(ctx) {
        // 발판은 앞뒤로 나눠 그려서 다른 그림처럼 그림자를 굽지 못한다. 해가 오른쪽에 있어 그림자는 왼쪽 앞으로 눕는다.
        ctx.save();
        ctx.translate(x - 34, ground + 34);
        ctx.scale(1, 0.3);
        const shade = ctx.createRadialGradient(0, 0, 110, 0, 0, 212);
        shade.addColorStop(0, "rgba(96, 68, 104, 0.34)");
        shade.addColorStop(1, "rgba(96, 68, 104, 0)");
        ctx.fillStyle = shade;
        ctx.fillRect(-212, -212, 424, 424);
        ctx.restore();
      },
      update(dt) {
        const isRiding = taken.some(Boolean);
        const quarter = Math.PI / 2;
        if (isRiding) speed += (RIDE_PACE - speed) * Math.min(1, dt * 1.4);
        else if (angle !== 0) speed = Math.max(0.3, speed - dt * 0.5);
        const before = angle;
        angle += speed * dt;
        // 말 네 마리가 똑같이 생겨서, 빈 채로 4분의 1바퀴를 채우면 처음 자리로 보고 세운다.
        if (!isRiding && speed <= 0.45 && Math.floor(angle / quarter) !== Math.floor(before / quarter)) angle = speed = 0;
      },
      drawables: () => [
        { ground: ground - RIDE_Y - 8, draw: ctx => drawPiece(ctx, kit.kiln, base, 0) },
        { ground, draw: ctx => drawPiece(ctx, kit.kiln, pole, 0) },
        ...horses.map((inks, index) => {
          const phase = phaseOf(index);
          const depth = ground + Math.sin(phase) * RIDE_Y;
          return {
            ground: depth,
            draw: (ctx: CanvasRenderingContext2D) => {
              ctx.save();
              ctx.translate(x + Math.cos(phase) * RIDE_X, depth - bobOf(index));
              // 도는 쪽으로 머리를 둔다.
              ctx.scale(Math.sin(phase) > 0 ? -1 : 1, 1);
              kit.kiln.draw(ctx, inks);
              ctx.restore();
            },
          };
        }),
        { ground: ground + RIDE_Y + 4, draw: ctx => drawPiece(ctx, kit.kiln, top, kit.now()) },
      ],
      glows: darkness => (darkness < 0.05 ? [] : [-1, 0, 1].map(side => ({ x: x + side * 110, y: ground - 206, r: 90, tint: "255, 226, 150", strength: 0.25 + darkness * 0.6 }))),
      seatShift(id, slot, isTaken) {
        if (id !== seatId || taken[slot] === undefined) return undefined;
        taken[slot] = isTaken;
        const phase = phaseOf(slot);
        return { dx: Math.cos(phase) * RIDE_X - seat.slots[slot]!, dg: (Math.sin(phase) - Math.SQRT1_2) * RIDE_Y, lift: bobOf(slot) };
      },
    };
  };

const STRIKE_RISE = 0.4;
const STRIKE_FALL = 0.9;

/** 힘자랑 기계. 망치로 친 힘만큼 추가 올라가고, 끝까지 올라가면 종이 울린다 */
export const striker =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const puck = runsOf(<Puck />).inks;
    const piece = kit.piece(id);
    const hold = createHold();
    const press: ISpring = { p: 0, v: 0 };
    let power = 0;
    let age = 10;
    let isJudged = true;
    const heightOf = () => {
      if (age >= STRIKE_RISE + STRIKE_FALL) return 0;
      const top = power * 1.9;
      if (age < STRIKE_RISE) return top * (1 - (1 - age / STRIKE_RISE) ** 2);
      return top * (1 - ((age - STRIKE_RISE) / STRIKE_FALL) ** 2);
    };
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (hold.isMates ? undefined : toy.verb),
          roll: world => 52 + Math.round(world.random() * 48),
          apply(value, world) {
            power = Math.min(100, Math.max(0, value));
            age = 0;
            isJudged = false;
            press.p = 0.6;
            for (const side of [-1, 1]) world.emit("dust", toy.x + STRIKER_PAD.x + side * 14, toy.ground - 8, { vx: side * 60, size: 0.6 });
            world.emit("star", toy.x + STRIKER_PAD.x + 14, toy.ground - 20, { vx: 50, vy: -120, size: 0.6 });
          },
        },
      },
      update(dt, world) {
        hold.update();
        springTo(press, 0, 5, 0.35, dt);
        if (piece) {
          piece.taken = hold.isHeld ? "mallet" : undefined;
          piece.moved = { pad: { grow: 1 - press.p } };
        }
        age += dt;
        if (isJudged || age < STRIKE_RISE) return;
        isJudged = true;
        if (power >= 86) {
          world.emit("star", toy.x, toy.ground - 280, { vy: -180 });
          world.emit("note", toy.x + 24, toy.ground - 262);
          world.emit("sparkle", toy.x - 22, toy.ground - 250);
        } else if (power < 68) world.emit("sweat", toy.x + 30, toy.ground - 60 - power * 1.9);
      },
      drawables: () => [
        {
          ground: toy.ground - 1,
          draw(ctx) {
            const y = toy.ground - 48 - heightOf();
            ctx.save();
            ctx.translate(toy.x, y);
            kit.kiln.draw(ctx, puck);
            ctx.restore();
          },
        },
      ],
    };
  };

export const CLAW_SECONDS = 1.7;

/** 인형 뽑기. 집게가 내려갔다 올라오고, 뽑았는지는 누른 쪽이 정한 값(1이면 뽑음)을 따른다. top은 집게를 매단 높이, k는 기계를 줄인 배율이다 */
export const clawGame =
  (id: string, top: number, k: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    let age = 10;
    let isWin = false;
    let isJudged = true;
    const ropeOf = () => {
      const t = age / CLAW_SECONDS;
      if (t >= 1) return 14;
      return 14 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 44;
    };
    return {
      toys: {
        [id]: {
          roll: world => (world.random() < 0.55 ? 1 : 0),
          apply(value) {
            age = 0;
            isWin = value > 0;
            isJudged = false;
          },
        },
      },
      update(dt, world) {
        age += dt;
        if (isJudged || age < CLAW_SECONDS * 0.8) return;
        isJudged = true;
        if (isWin) {
          world.emit("star", toy.x - 14, top + 30, { vy: -200 });
          world.emit("heart", toy.x + 12, top + 10, { size: 1.1 });
          world.emit("sparkle", toy.x, top - 10);
        } else {
          world.emit("sweat", toy.x + 34, top + 40);
          world.emit("question", toy.x - 30, top + 10);
        }
      },
      drawables: () => [
        {
          ground: toy.ground - 1,
          draw(ctx) {
            const sway = age < CLAW_SECONDS ? Math.sin(age * 9) * 3 : 0;
            const end = ropeOf();
            ctx.save();
            ctx.translate(toy.x, top);
            ctx.scale(k, k);
            ctx.strokeStyle = STEEL;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(sway, end);
            ctx.moveTo(sway - 9, end + 13);
            ctx.lineTo(sway - 6, end + 1);
            ctx.lineTo(sway + 6, end + 1);
            ctx.lineTo(sway + 9, end + 13);
            ctx.stroke();
            if (isWin && age > CLAW_SECONDS * 0.5 && age < CLAW_SECONDS) {
              ctx.beginPath();
              ctx.arc(sway, end + 16, 9, 0, TURN);
              ctx.fillStyle = "#f7b2c4";
              ctx.fill();
              ctx.lineWidth = 2.2;
              ctx.stroke();
            }
            ctx.restore();
          },
        },
      ],
    };
  };

/** 사진 부스. 찍으면 화면이 번쩍인다 */
export const photoFlash =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    let flash = 0;
    const hold = createHold();
    let shot = 0;
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          apply(_, world) {
            flash = 1;
            world.emit("sparkle", toy.x - 30, toy.ground - 150);
            world.emit("sparkle", toy.x + 34, toy.ground - 120);
          },
        },
      },
      update(dt) {
        flash = Math.max(0, flash - dt * 2.2);
        hold.update();
        // 첫 장은 apply가, 이어 찍는 것은 안무가 번쩍인다.
        const taken = hold.value("shot") ?? 0;
        if (taken > Math.max(1, shot)) flash = 1;
        shot = taken;
      },
      lights(ctx) {
        if (flash <= 0) return;
        ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.7})`;
        ctx.fillRect(toy.x - 1400, toy.ground - 1400, 2800, 2400);
      },
    };
  };

const BALLOON_SECONDS = 9;

/** 풍선 수레. 누를 때마다 풍선 하나가 하늘로 날아간다. 값은 풍선의 색이다 */
export const balloons =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const arts = BALLOON_COLORS.map(color => runsOf(<Balloon color={color} />).inks);
    const flying: { tint: number; age: number; from: IPoint }[] = [];
    const handover = createHandover({ x: toy.x + 8, y: toy.ground - 150 + BALLOON_STRING });
    return {
      toys: {
        [id]: {
          roll: world => Math.floor(world.random() * arts.length),
          tell: handover.tell,
          apply(value) {
            flying.push({ tint: ((Math.round(value) % arts.length) + arts.length) % arts.length, age: 0, from: handover.at() });
          },
        },
      },
      update(dt) {
        for (const each of flying) each.age += dt;
        while (flying[0] && flying[0].age > BALLOON_SECONDS) flying.shift();
      },
      front(ctx) {
        for (const { tint, age, from } of flying) {
          const x = from.x + (Math.sin(age * 1.3 + tint) - Math.sin(tint)) * 26 + age * 9;
          const y = from.y - BALLOON_STRING - age * 74 - age * age * 2;
          ctx.globalAlpha = Math.min(1, (BALLOON_SECONDS - age) / 2);
          ctx.strokeStyle = STRING;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + Math.sin(age * 3) * 8, y + 22, x - Math.sin(age * 2) * 6, y + 44);
          ctx.stroke();
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.sin(age * 1.3 + tint) * 0.12);
          kit.kiln.draw(ctx, arts[tint]!);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      },
    };
  };

const FIREWORK_SECONDS = 2.8;
const FIREWORK_TINTS = ["255, 96, 120", "255, 200, 72", "88, 200, 255", "206, 128, 255", "112, 236, 140"] as const;

/** 불꽃의 고리. 바깥 고리가 먼저 멀리 퍼지고 안쪽 고리가 속을 채운다 */
const FIREWORK_RINGS = [{ count: 24, reach: 1, tail: 0.36 }, { count: 14, reach: 0.6, tail: 0.3 }] as const;

/** 불씨 하나. 매번 그라데이션을 만들지 않게 색마다 한 번만 그려 둔다 */
const sparks = new Map<string, HTMLCanvasElement>();
const sparkOf = (tint: string) => {
  const kept = sparks.get(tint);
  if (kept) return kept;
  const canvas = canvasOf(32, 32);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = fillWith(ctx.createRadialGradient(16, 16, 0, 16, 16, 16), [[0, "rgba(255, 250, 230, 1)"], [0.18, "rgba(255, 246, 214, 0.95)"], [0.34, `rgba(${tint}, 0.95)`], [0.6, `rgba(${tint}, 0.34)`], [1, `rgba(${tint}, 0)`]]);
  ctx.fillRect(0, 0, 32, 32);
  sparks.set(tint, canvas);
  return canvas;
};

/** 밤하늘에 터지는 불꽃. 화면 폭에 맞춰 뜨고, 두 줄이 엇갈려 터진다 */
export const fireworks = (): TPropMaker => kit => {
  let view: ISceneView | undefined;
  const burstsAt = (time: number) =>
    [0, 1].map(lane => {
      const at = time + lane * (FIREWORK_SECONDS / 2);
      const index = Math.floor(at / FIREWORK_SECONDS);
      const random = seeded(index * 2 + lane + 11);
      return { age: at % FIREWORK_SECONDS, x: 0.12 + random() * 0.76, y: Math.max(kit.horizon - 470, SKY_TOP + 104) + random() * 130, tint: FIREWORK_TINTS[Math.floor(random() * FIREWORK_TINTS.length)]!, size: 82 + random() * 56 };
    });
  const paintSparks = (ctx: CanvasRenderingContext2D, seen: ISceneView) => {
    const width = seen.right - seen.left;
    const now = kit.now();
    ctx.save();
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = "source-over";
    for (const { age, x, y, tint, size } of burstsAt(now)) {
      const at = seen.left + x * width;
      const spark = sparkOf(tint);
      if (age < 0.5) {
        const head = kit.horizon - (kit.horizon - y) * (1 - (1 - age / 0.5) ** 2);
        for (let step = 0; step < 7; step++) {
          ctx.globalAlpha = 0.9 * (1 - step / 7);
          const r = 7 - step * 0.7;
          ctx.drawImage(spark, at + Math.sin(head * 0.05 + step) * step * 0.4 - r, head + step * 8 - r, r * 2, r * 2);
        }
        continue;
      }
      const t = (age - 0.5) / (FIREWORK_SECONDS - 0.5);
      const spread = size * (1 - Math.exp(-t * 5));
      const flash = Math.max(0, 1 - t * 9);
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.8;
        ctx.drawImage(spark, at - size * 0.7, y - size * 0.7, size * 1.4, size * 1.4);
      }
      ctx.strokeStyle = `rgb(${tint})`;
      for (const [ring, { count, reach, tail }] of FIREWORK_RINGS.entries())
        for (let i = 0; i < count; i++) {
          const angle = ((i + ring * 0.5) / count) * TURN;
          const own = 0.88 + (((i * 37 + ring * 11) % 13) / 13) * 0.24;
          const far = spread * reach * own;
          const fall = t * t * 40 * own;
          const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
          // 꺼지기 전에 불씨마다 따로 깜빡인다.
          const fade = Math.max(0, 1 - t ** 3) * (t > 0.5 ? 0.55 + 0.45 * Math.sin(now * 26 + i * 2.1) : 1);
          const from = far * (1 - tail * (1 - t));
          ctx.globalAlpha = fade * 0.72 * Math.min(1, t * 7);
          ctx.lineWidth = 2.6 - t * 1.4;
          ctx.beginPath();
          ctx.moveTo(at + cos * from, y + sin * from + fall * 0.7);
          ctx.lineTo(at + cos * far, y + sin * far + fall);
          ctx.stroke();
          const r = (ring ? 6.4 : 8.4) * (1 - t * 0.4);
          ctx.globalAlpha = fade;
          ctx.drawImage(spark, at + cos * far - r, y + sin * far + fall - r, r * 2, r * 2);
        }
    }
    ctx.restore();
  };

  return {
    sky(_, seen) {
      view = seen;
    },
    lights(ctx, darkness) {
      if (!view || !kit.isNight || darkness < 0.05) return;
      const width = view.right - view.left;
      for (const { age, x, y, tint, size } of burstsAt(kit.now())) {
        if (age < 0.5) continue;
        const t = (age - 0.5) / (FIREWORK_SECONDS - 0.5);
        glow(ctx, view.left + x * width, y, size * 2.4, tint, Math.max(0, 1 - t * 1.4) * 0.55);
      }
      // 하늘에 그리면 밤의 어둠이 덮여 색이 죽어서, 빛을 얹을 때 같이 그린다. source-atop은 캐릭터에만 빛을 비추는 차례다.
      if (ctx.globalCompositeOperation === "screen") paintSparks(ctx, view);
    },
  };
};
