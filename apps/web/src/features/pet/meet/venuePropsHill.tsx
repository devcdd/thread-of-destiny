import type { ReactNode } from "react";
import { springTo, type ISpring } from "@/features/pet/actor";
import { BELL_CORD, BellCord, CampLantern, LoveBell } from "./venueArtHill";
import { paintBird } from "./critters/props";
import { SKY_TOP } from "./skyPainter";
import { drawPiece, flat, runsOf, type ISceneView } from "./venuePieces";
import { createHold, type TPropMaker } from "./venueProps";
import { paintPool, type IPool } from "./waterPainter";

/** 숲속, 캠핑장, 전망대, 눈밭, 온천에서만 쓰는 움직이는 것 */

const TURN = Math.PI * 2;

/** 치면 통통 튀는 것. 그림은 놀 것과 같은 id로 세워 둔다 */
export const bouncer =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const squash: ISpring = { p: 0, v: 0 };
    const piece = kit.piece(id);
    if (piece) piece.squash = squash;
    const hold = createHold();
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          apply(_, world) {
            squash.v -= 3.4;
            world.emit("note", toy.x - 34, toy.ground - 130);
            world.emit("star", toy.x + 22, toy.ground - 140, { vy: -200 });
            world.emit("dust", toy.x, toy.ground - 6, { size: 0.7 });
          },
        },
      },
      update(dt) {
        hold.update();
        // 손으로 누르는 동안은 눌린 만큼 바로 들어가고, 놓으면 출렁인다.
        const pressed = hold.value("pat") ?? 0;
        springTo(squash, -pressed, pressed > 0.005 ? 9 : 3.4, pressed > 0.005 ? 0.8 : 0.22, dt);
      },
    };
  };

/** 나무 두 그루 사이에 건 해먹. half는 가운데에서 매단 곳까지의 거리, tie는 매단 높이, sag는 가운데가 바닥에서 뜬 높이다 */
export const hammock =
  (seatId: string, half: number, tie = 90, sag = 14): TPropMaker =>
  kit => {
    const seat = kit.seat(seatId);
    const left = seat.x - half;
    const right = seat.x + half;
    const end = seat.ground - tie;
    const dipOf = (height: number) => seat.ground - height * 2 + tie;
    const clothOf = (top: number, bottom: number) => `M${left} ${end} Q${seat.x} ${dipOf(top)} ${right} ${end} Q${seat.x} ${dipOf(bottom)} ${left} ${end} Z`;
    const back = runsOf(<path d={clothOf(sag + 36, sag)} fill="#f1e2cc" />).inks;
    const front = runsOf(
      <>
        <path d={clothOf(sag + 16, sag - 4)} fill="#fff6ec" />
        {[sag + 2, sag + 9].map(height => (
          <path key={height} d={`M${left + 8} ${end + 3} Q${seat.x} ${dipOf(height)} ${right - 8} ${end + 3}`} stroke="#e8695a" strokeWidth={3.4} />
        ))}
      </>,
    ).inks;
    return {
      drawables: () => [
        { ground: seat.ground - 1, draw: ctx => kit.kiln.draw(ctx, back) },
        {
          ground: seat.ground + 1,
          draw: ctx => kit.kiln.draw(ctx, front),
        },
      ],
    };
  };

/** 나뭇잎 사이로 비껴 드는 햇살. 낮에만 보인다 */
export const sunbeams =
  (spots: readonly number[]): TPropMaker =>
  kit => ({
    front(ctx) {
      if (kit.isNight) return;
      const fill = ctx.createLinearGradient(0, 0, 0, 880);
      fill.addColorStop(0, "rgba(255, 250, 220, 0.26)");
      fill.addColorStop(1, "rgba(255, 250, 220, 0)");
      ctx.fillStyle = fill;
      for (const x of spots) {
        const sway = Math.sin(kit.now() * 0.3 + x) * 14;
        // 넓은 빛줄기 위에 좁은 것을 겹쳐서 가장자리가 칼로 자른 듯 보이지 않게 한다.
        for (const inset of [0, 26]) {
          ctx.beginPath();
          ctx.moveTo(x + 90 + sway + inset, -30);
          ctx.lineTo(x + 200 + sway - inset, -30);
          ctx.lineTo(x - 130 - inset, 880);
          ctx.lineTo(x - 320 + inset, 880);
          ctx.closePath();
          ctx.fill();
        }
      }
    },
  });

/** 기타. 들고 치는 동안만 소리가 나고 음표가 오르며, 내려놓으면 받침대로 돌아간다. 그림은 놀 것과 같은 id로 세워 둔다 */
export const strummer =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = kit.piece(id);
    const hold = createHold();
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (hold.isMates ? undefined : toy.verb),
          roll: () => 1,
          apply() {},
        },
      },
      update() {
        hold.update();
        if (piece) piece.taken = hold.isHeld ? "guitar" : undefined;
      },
      hasMusic: () => (hold.value("playing") ?? 0) > 0,
    };
  };

/** 장대에 건 랜턴. 켜 두면 둘레가 밝아진다. at은 장대 밑에서 잰 매다는 곳이다 */
export const hangingLantern =
  (id: string, offVerb: string, at: readonly [dx: number, dy: number]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const arts = [false, true].map(isLit => runsOf(<CampLantern isLit={isLit} />).inks);
    const x = toy.x + at[0];
    const y = toy.ground + at[1];
    let isLit = false;
    const hold = createHold();
    const swing: ISpring = { p: 0, v: 0 };
    return {
      update(dt) {
        hold.update();
        const held = hold.value("swing");
        if (held === undefined) springTo(swing, 0, 1.1, 0.12, dt);
        else Object.assign(swing, { v: (held - swing.p) / Math.max(dt, 1e-3), p: held });
      },
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (hold.isMates ? undefined : isLit ? offVerb : toy.verb),
          roll: () => (isLit ? 0 : 1),
          apply(value, world) {
            isLit = value > 0;
            if (isLit) world.emit("sparkle", x, y + 14);
            else world.emit("dust", x - 8, y + 6, { vx: -14, vy: -40, size: 0.4 });
          },
          state: () => (isLit ? 1 : 0),
        },
      },
      drawables: () => [
        {
          ground: toy.ground + 1,
          draw(ctx) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(swing.p + Math.sin(kit.now() * 1.4) * (hold.isHeld ? 0 : 0.05));
            kit.kiln.draw(ctx, arts[isLit ? 1 : 0]!);
            ctx.restore();
          },
        },
      ],
      glows: darkness => (isLit ? [{ x, y: y + 16, r: 170, tint: "255, 226, 150", strength: 0.25 + darkness * 0.7 }] : []),
    };
  };

/** 사랑의 종. 줄 끝의 하트를 당겼다 놓으면 흔들리면서 세 번 울린다. hang은 매단 곳이 바닥에서 떨어진 높이다 */
export const bell =
  (id: string, hang: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const [art, cord] = [runsOf(<LoveBell />).inks, runsOf(<BellCord />).inks];
    const long = BELL_CORD.heart - BELL_CORD.top;
    const hold = createHold();
    const swing: ISpring = { p: 0, v: 0 };
    /** 줄이 기운 각과 잡아당겨 늘어난 배율. 놓으면 종 안에서 흔들린다 */
    const clapper: ISpring = { p: 0, v: 0 };
    let taut = 1;
    let rings = 0;
    let ringIn = 0;
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          apply(_, world) {
            rings = 3;
            ringIn = 0;
            world.emit("heart", toy.x, toy.ground - hang - 50, { size: 1.2 });
          },
        },
      },
      update(dt, world) {
        hold.update();
        springTo(swing, hold.value("bell") ?? 0, 1.5, hold.isHeld ? 0.5 : 0.12, dt);
        const hand = hold.point("heart");
        if (hand) {
          const [dx, dy] = [hand.x - toy.x + Math.sin(swing.p) * BELL_CORD.top, hand.y - (toy.ground - hang) - Math.cos(swing.p) * BELL_CORD.top];
          const angle = -Math.atan2(dx, dy);
          Object.assign(clapper, { v: (angle - clapper.p) / Math.max(dt, 1e-3), p: angle });
          taut = Math.hypot(dx, dy) / long;
        } else {
          springTo(clapper, swing.p * 1.4, 1.2, 0.14, dt);
          taut += (1 - taut) * Math.min(1, dt * 12);
        }
        if (rings <= 0) return;
        ringIn -= dt;
        if (ringIn > 0) return;
        ringIn = 0.45;
        rings--;
        world.emit("note", toy.x + (rings - 1) * 36, toy.ground - hang + 10, { vy: -90 });
        world.emit("sparkle", toy.x - (rings - 1) * 30, toy.ground - hang + 44);
      },
      drawables: () => [
        {
          ground: toy.ground - 1,
          draw(ctx) {
            ctx.save();
            ctx.translate(toy.x, toy.ground - hang);
            ctx.save();
            ctx.translate(-Math.sin(swing.p) * BELL_CORD.top, Math.cos(swing.p) * BELL_CORD.top);
            ctx.rotate(clapper.p);
            ctx.scale(1, taut);
            kit.kiln.draw(ctx, cord);
            ctx.restore();
            ctx.rotate(swing.p);
            kit.kiln.draw(ctx, art);
            ctx.restore();
          },
        },
      ],
    };
  };

const STREAK = 0.9;

/** 망원경. 밤에 보면 별똥별이 잇달아 떨어지고, 보지 않아도 가끔 하나씩 떨어진다. 낮에는 새 떼가 지나간다 */
export const stargazer =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = kit.piece(id);
    const hold = createHold();
    /** 몸통을 돌린 각. 들여다보던 데를 가리킨 채로 멎었다가 천천히 돌아온다 */
    const aim: ISpring = { p: 0, v: 0 };
    let age = 10;
    const streak = (ctx: CanvasRenderingContext2D, view: ISceneView, t: number, x: number, y: number) => {
      const headX = view.left + x * (view.right - view.left) + t * 230;
      const headY = Math.max(kit.horizon - 480, SKY_TOP + 16) + y + t * 136;
      const tail = ctx.createLinearGradient(headX - 96, headY - 57, headX, headY);
      tail.addColorStop(0, "rgba(255, 246, 200, 0)");
      tail.addColorStop(1, `rgba(255, 246, 200, ${Math.sin(t * Math.PI)})`);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 3.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(headX - 96, headY - 57);
      ctx.lineTo(headX, headY);
      ctx.stroke();
    };
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (hold.isMates ? undefined : toy.verb),
          apply(_, world) {
            age = 0;
            world.emit("sparkle", toy.x + 34, toy.ground - 110);
            world.emit(kit.isNight ? "star" : "heart", toy.x, toy.ground - 140, { vy: -160 });
          },
        },
      },
      update(dt) {
        age += dt;
        hold.update();
        const held = hold.value("aim");
        if (held === undefined) springTo(aim, 0, 0.8, 1, dt);
        else Object.assign(aim, { p: held, v: 0 });
        if (piece) piece.moved = { tube: { turn: aim.p } };
      },
      sky(ctx, view) {
        if (kit.isNight) {
          const idle = kit.now() % 11;
          if (idle < STREAK) streak(ctx, view, idle / STREAK, 0.15 + ((Math.floor(kit.now() / 11) * 0.37) % 0.55), 20);
          for (const [index, delay] of [0, 0.5, 1.1].entries()) {
            const t = (age - delay) / STREAK;
            if (t > 0 && t < 1) streak(ctx, view, t, 0.2 + index * 0.24, index * 34);
          }
          return;
        }
        const t = age / 3.4;
        if (t >= 1) return;
        for (let bird = 0; bird < 4; bird++) {
          const x = view.left + (0.02 + t * 0.8 + bird * 0.07) * (view.right - view.left);
          const y = Math.max(kit.horizon - 360, SKY_TOP + 84) + ((bird * 37) % 50) - Math.sin(t * Math.PI) * 30;
          paintBird(kit, ctx, "bluebird", x, y, 0.72, Math.sin(kit.now() * 11 + bird));
        }
      },
    };
  };

/** 굴뚝 연기와 온천 김. spots에서 피어올라 옅어진다 */
export const puffs =
  (spots: readonly (readonly [x: number, y: number])[], { rise = 90, size = 16, pace = 0.25, strength = 0.34 }: { rise?: number; size?: number; pace?: number; strength?: number } = {}): TPropMaker =>
  kit => ({
    front(ctx) {
      const time = kit.now();
      ctx.fillStyle = "#ffffff";
      for (const [index, [x, y]] of spots.entries()) {
        for (let puff = 0; puff < 3; puff++) {
          const t = (time * pace + puff / 3 + index * 0.37) % 1;
          ctx.globalAlpha = Math.sin(t * Math.PI) * strength;
          ctx.beginPath();
          ctx.arc(x + Math.sin(time * 0.9 + puff * 2 + index) * 10 + t * 14, y - t * rise, size * (0.6 + t), 0, TURN);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
  });

const AURORA_TINTS = ["120, 240, 190", "150, 180, 255", "210, 160, 255"] as const;

/** 밤하늘에 일렁이는 오로라 */
export const aurora = (): TPropMaker => kit => ({
  sky(ctx, view) {
    if (!kit.isNight) return;
    const time = kit.now();
    const width = view.right - view.left;
    for (const [band, tint] of AURORA_TINTS.entries()) {
      const base = kit.horizon - 410 + band * 46;
      const waveAt = (step: number) => base + Math.sin(step * 0.5 + time * 0.3 + band * 1.7) * 26 + Math.sin(step * 0.21 - time * 0.2 + band) * 18;
      ctx.beginPath();
      for (let step = 0; step <= 24; step++) ctx.lineTo(view.left + (step / 24) * width, waveAt(step));
      for (let step = 24; step >= 0; step--) ctx.lineTo(view.left + (step / 24) * width, waveAt(step) + 130);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, base - 50, 0, base + 180);
      fill.addColorStop(0, `rgba(${tint}, 0)`);
      fill.addColorStop(0.3, `rgba(${tint}, 0.34)`);
      fill.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = fill;
      ctx.fill();
    }
  },
});

/** 바닥에 찍었다가 지우는 자국. 눈 천사다 */
export const stamp =
  (id: string, node: ReactNode, offVerb: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = flat(node, toy.x, toy.ground);
    let isOn = false;
    return {
      toys: {
        [id]: {
          verb: () => (isOn ? offVerb : toy.verb),
          roll: () => (isOn ? 0 : 1),
          apply(value, world) {
            isOn = value > 0;
            for (const side of [-1, 1]) world.emit(isOn ? "sparkle" : "dust", toy.x + side * 44, toy.ground - 10, { vx: side * 40 });
          },
          state: () => (isOn ? 1 : 0),
        },
      },
      back(ctx) {
        if (isOn) drawPiece(ctx, kit.kiln, piece, 0);
      },
    };
  };

/** 들어가 앉는 물. 둘레에 얹은 돌이 물 위로 와야 하면 isUnder를 켜고, bank를 넘기면 물을 그린 뒤에 바로 얹는다 */
export const bathWater =
  (pool: IPool, { isUnder = false, bank }: { isUnder?: boolean; bank?: ReactNode } = {}): TPropMaker =>
  kit => {
    const rim = bank ? flat(bank, pool.x, pool.y) : undefined;
    return {
      [isUnder ? "ground" : "back"](ctx: CanvasRenderingContext2D) {
        paintPool(ctx, pool, kit.now(), kit.isNight);
        if (rim) drawPiece(ctx, kit.kiln, rim, 0);
      },
    };
  };
