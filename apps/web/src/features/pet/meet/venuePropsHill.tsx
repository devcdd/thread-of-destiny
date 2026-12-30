import type { ReactNode } from "react";
import { springTo, type ISpring } from "@/features/pet/actor";
import { CampLantern, LoveBell } from "./venueArtHill";
import { drawPiece, flat, glow, runsOf, type ISceneView } from "./venuePieces";
import type { TPropMaker } from "./venueProps";
import type { ISpotAt } from "./venues";

/** 숲속, 캠핑장, 전망대, 눈밭, 온천에서만 쓰는 움직이는 것 */

const INK = "#2d2b28";
const TURN = Math.PI * 2;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

/** 치면 통통 튀는 것. 그림은 놀 것과 같은 id로 세워 둔다 */
export const bouncer =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const squash: ISpring = { p: 0, v: 0 };
    const piece = kit.piece(id);
    if (piece) piece.squash = squash;
    return {
      toys: {
        [id]: {
          apply(_, world) {
            squash.v -= 3.4;
            world.emit("note", toy.x - 34, toy.ground - 130);
            world.emit("star", toy.x + 22, toy.ground - 140, { vy: -200 });
            world.emit("dust", toy.x, toy.ground - 6, { size: 0.7 });
          },
        },
      },
      update: dt => springTo(squash, 0, 3.4, 0.22, dt),
    };
  };

/** 나무 두 그루 사이에 건 해먹. half는 가운데에서 매단 곳까지의 거리, tie는 매단 높이, sag는 가운데가 바닥에서 뜬 높이다 */
export const hammock =
  (seatId: string, half: number, tie = 104, sag = 34): TPropMaker =>
  kit => {
    const seat = kit.seat(seatId);
    const left = seat.x - half;
    const right = seat.x + half;
    const end = seat.ground - tie;
    const dipOf = (height: number) => seat.ground - height * 2 + tie;
    const cloth = (ctx: CanvasRenderingContext2D, top: number, bottom: number, fill: string) => {
      ctx.beginPath();
      ctx.moveTo(left, end);
      ctx.quadraticCurveTo(seat.x, dipOf(top), right, end);
      ctx.quadraticCurveTo(seat.x, dipOf(bottom), left, end);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    return {
      drawables: () => [
        { ground: seat.ground - 1, draw: ctx => cloth(ctx, sag + 36, sag, "#f1e2cc") },
        {
          ground: seat.ground + 1,
          draw(ctx) {
            cloth(ctx, sag + 16, sag - 4, "#fff6ec");
            ctx.strokeStyle = "#e8695a";
            ctx.lineWidth = 3.4;
            for (const height of [sag + 2, sag + 9]) {
              ctx.beginPath();
              ctx.moveTo(left + 8, end + 3);
              ctx.quadraticCurveTo(seat.x, dipOf(height), right - 8, end + 3);
              ctx.stroke();
            }
          },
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

/** 기타. 치는 동안 음표가 오르고 둘이 박자를 탄다 */
export const strummer =
  (id: string, offVerb: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    let isPlaying = false;
    let noteIn = 0;
    return {
      toys: {
        [id]: {
          verb: () => (isPlaying ? offVerb : toy.verb),
          roll: () => (isPlaying ? 0 : 1),
          apply(value, world) {
            isPlaying = value > 0;
            noteIn = 0.4;
            world.emit(isPlaying ? "note" : "dust", toy.x, toy.ground - 110);
          },
          state: () => (isPlaying ? 1 : 0),
        },
      },
      update(dt, world) {
        if (!isPlaying) return;
        noteIn -= dt;
        if (noteIn > 0) return;
        noteIn = 0.7;
        world.emit("note", toy.x + (world.random() - 0.5) * 50, toy.ground - 100, { vy: -70, size: 0.8 });
      },
      hasMusic: () => isPlaying,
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
    return {
      toys: {
        [id]: {
          verb: () => (isLit ? offVerb : toy.verb),
          roll: () => (isLit ? 0 : 1),
          apply(value, world) {
            isLit = value > 0;
            world.emit(isLit ? "sparkle" : "dust", x, y + 20);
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
            ctx.rotate(Math.sin(kit.now() * 1.4) * 0.06);
            kit.kiln.draw(ctx, arts[isLit ? 1 : 0]!);
            ctx.restore();
          },
        },
      ],
      lights(ctx, darkness) {
        if (isLit) glow(ctx, x, y + 24, 170, "255, 226, 150", 0.25 + darkness * 0.7);
      },
    };
  };

/** 철망에 거는 자물쇠. 걸 때마다 하나씩 늘고, 다 차면 처음부터 다시 건다. spots는 철망 밑에서 잰 거는 자리다 */
export const locks =
  (id: string, spots: readonly (readonly [x: number, y: number])[], colors: readonly string[]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    let count = 4;
    return {
      toys: {
        [id]: {
          roll: () => (count >= spots.length ? 1 : count + 1),
          apply(value, world) {
            count = clamp(value, 0, spots.length);
            const [x, y] = spots[count - 1] ?? [0, -40];
            world.emit("heart", toy.x + x, toy.ground + y - 16, { size: 0.9 });
            world.emit("sparkle", toy.x + x + 12, toy.ground + y);
          },
          state: () => count,
        },
      },
      drawables: () => [
        {
          ground: toy.ground + 1,
          draw(ctx) {
            ctx.strokeStyle = INK;
            ctx.lineWidth = 2;
            for (let index = 0; index < count; index++) {
              const [x, y] = spots[index]!;
              const at = { x: toy.x + x, y: toy.ground + y };
              ctx.beginPath();
              ctx.arc(at.x, at.y, 4, Math.PI, 0);
              ctx.stroke();
              ctx.beginPath();
              ctx.roundRect(at.x - 6.5, at.y, 13, 11, 3);
              ctx.fillStyle = colors[index % colors.length]!;
              ctx.fill();
              ctx.stroke();
            }
          },
        },
      ],
    };
  };

/** 사랑의 종. 치면 흔들리면서 세 번 울린다. hang은 매단 곳이 바닥에서 떨어진 높이다 */
export const bell =
  (id: string, hang: number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const art = runsOf(<LoveBell />).inks;
    const swing: ISpring = { p: 0, v: 0 };
    let rings = 0;
    let ringIn = 0;
    return {
      toys: {
        [id]: {
          apply(_, world) {
            swing.v += 4;
            rings = 3;
            ringIn = 0.1;
            world.emit("heart", toy.x, toy.ground - hang - 50, { size: 1.2 });
          },
        },
      },
      update(dt, world) {
        springTo(swing, 0, 1.5, 0.07, dt);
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
            ctx.rotate(swing.p * 1.1);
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
    let age = 10;
    const streak = (ctx: CanvasRenderingContext2D, view: ISceneView, t: number, x: number, y: number) => {
      const headX = view.left + x * (view.right - view.left) + t * 230;
      const headY = kit.horizon - 480 + y + t * 136;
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
          apply(_, world) {
            age = 0;
            world.emit("sparkle", toy.x + 34, toy.ground - 110);
            world.emit(kit.isNight ? "star" : "heart", toy.x, toy.ground - 140, { vy: -160 });
          },
        },
      },
      update(dt) {
        age += dt;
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
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let bird = 0; bird < 4; bird++) {
          const x = view.left + (0.12 + t * 0.7 + bird * 0.035) * (view.right - view.left);
          const y = kit.horizon - 360 + ((bird * 37) % 50) - Math.sin(t * Math.PI) * 30;
          const flap = Math.sin(kit.now() * 9 + bird) * 5;
          ctx.beginPath();
          ctx.moveTo(x - 9, y - 4 + flap);
          ctx.lineTo(x, y);
          ctx.lineTo(x + 9, y - 4 + flap);
          ctx.stroke();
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

/** 탕에 들어간 사람의 아랫몸을 가리는 물. at과 rx, ry는 탕의 가운데와 반지름이고 line은 물에 잠기는 높이다 */
export const bathWater =
  (at: ISpotAt, rx: number, ry: number, line: number, color: string): TPropMaker =>
  kit => ({
    drawables: () => [
      {
        ground: line + 8,
        draw(ctx) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(at.x - rx - 4, line, rx * 2 + 8, at.ground + ry - line + 4);
          ctx.clip();
          ctx.beginPath();
          ctx.ellipse(at.x, at.ground, rx, ry, 0, 0, TURN);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          for (let index = 0; index < 4; index++) {
            const x = at.x - rx * 0.6 + index * rx * 0.4 + Math.sin(kit.now() * 0.8 + index * 2) * 14;
            const y = line + 10 + (index % 2) * 14;
            ctx.beginPath();
            ctx.moveTo(x - 20, y);
            ctx.quadraticCurveTo(x, y - 5, x + 20, y);
            ctx.stroke();
          }
        },
      },
    ],
  });
