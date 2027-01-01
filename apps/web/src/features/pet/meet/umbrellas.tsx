import { gripAt, type TActor } from "@/features/pet/actor";
import { M } from "@/features/pet/body.js";
import { isDarker, isGreen } from "@/features/pet/gpu/tint";
import type { IInk, IPoint } from "@/features/pet/ink";
import { aboveWaist, palmOf, toStage } from "@/features/pet/rig";
import { seeded } from "./random";
import type { TStillKiln } from "./stillKiln";
import { UmbrellaInside, UmbrellaTop } from "./venueArtBits";
import { runsOf, type IDrawable, type ISceneView } from "./venuePieces";

/** 비 오는 날 바깥에서 쓰는 우산. 둘이 가까이 서면 왼쪽에 선 사람의 우산을 같이 쓴다. 자리로 정해야 두 사람의 화면에서 같은 우산이 펴진다 */

export interface ISheltered {
  actor: TActor;
  /** 우산을 들 수 있는 손이 있는 쪽. 두 손에 다 들고 있으면 0이고, 우산을 어깨에 걸친다 */
  hands: readonly (-1 | 1)[];
  /** 옷 색. 우산을 옷과 맞춘다 */
  color?: string;
  /** 머리나 모자 꼭대기(캐릭터 좌표) */
  crown: number;
  /** 놀 것을 쓰느라 두 손이 다 바쁜 동안 우산을 두는 데. away는 놀 것의 반대쪽이다 */
  rest?: { at: "shoulder" | "aside"; away: -1 | 1 };
}

interface IUmbrella {
  open: number;
  shared: number;
  side: -1 | 1;
  /** 손에서 어깨로 옮겨 걸친 정도 */
  rested: number;
  /** 바닥에 펴 둔 자리. 접은 뒤에 옮긴다 */
  laid?: { x: number; ground: number; scale: number; side: -1 | 1 };
}

/** 어깨에 걸친 우산이 뒤로 기우는 각과, 바닥에 눕혀 살 끝과 손잡이가 땅에 닿는 각(rad) */
const SHOULDERED = 0.44;
const LAID = 0.76;
/** 펴 둔 우산이 캐릭터에서 떨어지는 거리와 물러난 깊이, 살 끝을 이은 선의 높이(캐릭터 좌표) */
const LAID_AT = { out: 74, back: 16, up: 49 } as const;

/** 우산 하나로 덮을 수 있는 둘 사이(캐릭터 좌표). 경계에서 폈다 접었다 하지 않게 붙는 거리와 떨어지는 거리를 다르게 둔다 */
const SHARE_IN = 95;
const SHARE_OUT = 120;
/** 우산 그림을 혼자 쓸 때와 같이 쓸 때 줄이는 배율. 그림은 반지름이 96이라 그대로 쓰면 몸의 세 배가 넘는다 */
const OWN_SIZE = 0.72;
const SHARED_SIZE = 0.92;
const PLAIN = "#f6cf5f";
/** 우산을 든 손까지 쓰는 동작. 하는 동안 우산을 접는다 */
const HANDS_ON = new Set(["embrace", "kiss", "blush", "five", "stroke", "reach", "caress", "petted"]);

const colorOf = (color: string | undefined) => (color && !isGreen(color) && isDarker(color, "#e6e1d8") && !isDarker(color, "#4a4a55") ? color : PLAIN);
const ease = (from: number, to: number, seconds: number, dt: number) => (from < to ? Math.min(to, from + dt / seconds) : Math.max(to, from - dt / seconds));
const pop = (t: number) => (t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const createUmbrellas = (isStill: boolean) => {
  const held = new Map<TActor, IUmbrella>();
  const inks = new Map<string, { top: IInk[]; inside: IInk[] }>();
  let isSharing = false;
  let people: ISheltered[] = [];

  const inksOf = (color: string) => {
    const made = inks.get(color) ?? { top: runsOf(<UmbrellaTop color={color} />).inks, inside: runsOf(<UmbrellaInside color={color} />).inks };
    inks.set(color, made);
    return made;
  };
  const crownAt = ({ actor, crown }: ISheltered) => toStage(actor.place, 100, Math.min(14, crown + 8));

  /** 우산살 끝을 이은 선의 가운데와 크기, 기울기 */
  const poseOf = (who: ISheltered, time: number) => {
    const umbrella = held.get(who.actor)!;
    const { place, pose } = who.actor;
    const { laid } = umbrella;
    if (laid) {
      return { at: { x: laid.x, y: laid.ground - LAID_AT.up * laid.scale }, open: pop(umbrella.open), size: laid.scale * OWN_SIZE, angle: laid.side * LAID, alpha: Math.min(1, umbrella.open * 5) };
    }
    const rested = umbrella.rested * umbrella.rested * (3 - 2 * umbrella.rested);
    const high = Math.min(14, who.crown + 8);
    // 걸친 우산은 숙이고 기우는 머리를 따라간다.
    const own = toStage(place, mix(100 + (gripAt(umbrella.side, pose.turn).x - 100) * (16 / 44), 100 + umbrella.side * 27 + pose.bend * aboveWaist(high), rested), high + (4 + pose.bow * aboveWaist(high)) * rested);
    const other = people.find(each => each !== who);
    const shared = other ? umbrella.shared * umbrella.shared * (3 - 2 * umbrella.shared) : 0;
    const next = other && shared > 0 ? crownAt(other) : own;
    const at: IPoint = { x: mix(own.x, (own.x + next.x) / 2, shared), y: mix(own.y, Math.min(own.y, next.y), shared) };
    const open = pop(umbrella.open);
    const size = place.scale * mix(OWN_SIZE, SHARED_SIZE, shared);
    const sway = isStill ? 0 : Math.sin(time * 1.7 + place.x * 0.01) * 0.025;
    return { at, open, size, angle: place.angle + umbrella.side * mix(0.09 * (1 - shared), SHOULDERED, rested) + sway, alpha: Math.min(1, umbrella.open * 5) };
  };

  return {
    /** 방금 한 우산을 같이 쓰기 시작했으면 true를 돌려준다 */
    update(dt: number, isRaining: boolean, next: ISheltered[]) {
      const wasSharing = isSharing;
      people = next;
      const [a, b] = people;
      const isFree = ({ actor }: ISheltered) => isRaining && actor.mode === "free" && !HANDS_ON.has(actor.act ?? "");
      const canShare = (who: ISheltered) => isFree(who) && !who.rest;
      const apart = a && b ? Math.hypot(a.actor.place.x - b.actor.place.x, (a.actor.ground - b.actor.ground) * 1.6) / a.actor.place.scale : Infinity;
      isSharing = !!a && !!b && canShare(a) && canShare(b) && apart < (isSharing ? SHARE_OUT : SHARE_IN);
      const holder = isSharing ? (a!.actor.place.x <= b!.actor.place.x ? a : b) : undefined;
      for (const who of people) {
        const umbrella = held.get(who.actor) ?? { open: isRaining && dt === 0 ? 1 : 0, shared: 0, side: 1 as const, rested: 0 };
        held.set(who.actor, umbrella);
        const isGuest = isSharing && who !== holder;
        // 같이 쓸 때는 상대가 있는 쪽 손으로 옮겨 든다.
        const wanted = isSharing ? (holder!.actor.place.x <= (holder === a ? b! : a!).actor.place.x ? 1 : -1) : umbrella.side;
        if (who.rest) umbrella.side = who.rest.away;
        else umbrella.side = who.hands.includes(wanted) ? wanted : (who.hands[0] ?? wanted);
        // 손에 든 우산과 바닥에 둔 우산 사이는 한 번 접었다가 옮긴 자리에서 편다.
        const isLaying = who.rest?.at === "aside";
        const isMoving = isLaying !== !!umbrella.laid;
        if (isMoving && umbrella.open < 0.02) {
          const { place, ground } = who.actor;
          umbrella.laid = isLaying ? { x: place.x + umbrella.side * LAID_AT.out * place.scale, ground: ground - LAID_AT.back, scale: place.scale, side: umbrella.side } : undefined;
          umbrella.rested = 0;
        }
        const isUp = isFree(who) && !isGuest && !isMoving;
        umbrella.rested = isStill ? Number(!!who.rest) : ease(umbrella.rested, Number(!!who.rest && !isLaying), 0.3, dt);
        umbrella.open = isStill ? Number(isUp) : ease(umbrella.open, Number(isUp), isUp ? 0.34 : 0.22, dt);
        umbrella.shared = isStill ? Number(isSharing && isUp) : ease(umbrella.shared, Number(isSharing && isUp), 0.45, dt);
        who.actor.setShelter(isUp && !who.rest && who.hands.length ? umbrella.side : 0);
      }
      return isSharing && !wasSharing;
    },
    /** 이름표를 우산 위로 올릴 높이. 우산을 쓰지 않으면 undefined다 */
    topOf(actor: TActor, time: number) {
      const tops = people.flatMap(who => {
        const umbrella = held.get(who.actor);
        if (!umbrella || umbrella.laid || umbrella.open < 0.02 || (who.actor !== actor && umbrella.shared < 0.5)) return [];
        const { at, size, open } = poseOf(who, time);
        return [at.y - 92 * size * Math.min(1, open)];
      });
      return tops.length ? Math.min(...tops) : undefined;
    },
    /** 우산 밑에는 비를 그리지 않게 자리를 도려낸다. 부른 쪽에서 save와 restore로 감싼다 */
    keepDry(ctx: CanvasRenderingContext2D, view: ISceneView, time: number) {
      for (const who of people) {
        const umbrella = held.get(who.actor);
        if (!umbrella || umbrella.laid || umbrella.open < 0.6) continue;
        const { at, size, angle } = poseOf(who, time);
        const area = new Path2D();
        area.rect(view.left - 40, view.top - 40, view.right - view.left + 80, view.bottom - view.top + 80);
        const [reach, height] = [96 * size, 76 * size];
        area.moveTo(at.x - reach, at.y - reach * Math.sin(angle));
        area.bezierCurveTo(at.x - reach, at.y - height * 0.7, at.x - reach * 0.5, at.y - height, at.x, at.y - height);
        area.bezierCurveTo(at.x + reach * 0.5, at.y - height, at.x + reach, at.y - height * 0.7, at.x + reach, at.y + reach * Math.sin(angle));
        area.lineTo(at.x + reach * 0.86, who.actor.ground);
        area.lineTo(at.x - reach * 0.86, who.actor.ground);
        area.closePath();
        ctx.clip(area, "evenodd");
      }
    },
    drawables(kiln: TStillKiln, time: number): IDrawable[] {
      return people.flatMap(who => {
        const umbrella = held.get(who.actor);
        if (!umbrella || umbrella.open < 0.02) return [];
        const { at, open, size, angle, alpha } = poseOf(who, time);
        const art = inksOf(colorOf(who.color));
        const grounds = umbrella.laid ? [umbrella.laid.ground] : umbrella.shared > 0 ? people.map(each => each.actor.ground) : [who.actor.ground];
        // 기대앉아 앞뒤로 겹친 둘 사이에 세운다. 둘 다 뒤에 두면 든 손만 남고 대가 상대의 몸에 가린다.
        const isBetween = !umbrella.laid && umbrella.shared > 0 && people.some(({ actor }) => actor.isSeated && actor.front > 0);
        const poleGround = isBetween ? Math.max(...people.map(({ actor }) => actor.ground + actor.front)) + 0.4 : Math.min(...grounds) + 0.4;
        const place = (ctx: CanvasRenderingContext2D) => {
          ctx.translate(at.x, at.y);
          ctx.rotate(angle);
          ctx.scale(size * (0.18 + 0.82 * open), size * (1.16 - 0.16 * open));
        };
        return [
          {
            ground: Math.min(...grounds) + 0.4,
            draw(ctx) {
              ctx.save();
              ctx.globalAlpha *= alpha;
              place(ctx);
              kiln.draw(ctx, art.inside);
              ctx.restore();
            },
          },
          {
            ground: poleGround,
            draw(ctx) {
              // 몸을 돌리는 동안 손이 우산을 따라잡지 못해도 손잡이는 손에 붙어 있다.
              const grip = palmOf(who.actor.pose, umbrella.side > 0);
              const inHand = toStage(who.actor.place, grip.x, grip.y);
              const { pose } = who.actor;
              const onShoulder = toStage(who.actor.place, 100 + umbrella.side * M.sw + pose.bend * aboveWaist(M.ys), M.ys + pose.bow * aboveWaist(M.ys));
              const rested = who.hands.length ? umbrella.rested : 1;
              // 바닥에 둔 우산의 손잡이 끝은 땅에 닿는다.
              const hand = umbrella.laid ? { x: at.x - Math.sin(angle) * 48 * size, y: at.y + Math.cos(angle) * 48 * size } : { x: mix(inHand.x, onShoulder.x, rested), y: mix(inHand.y, onShoulder.y, rested) };
              const top = { x: at.x + Math.sin(angle) * 70 * size, y: at.y - Math.cos(angle) * 70 * size };
              const along = { x: hand.x - top.x, y: hand.y - top.y };
              const length = Math.hypot(along.x, along.y) || 1;
              const foot = { x: hand.x + (along.x / length) * 20 * size, y: hand.y + (along.y / length) * 20 * size };
              ctx.save();
              ctx.globalAlpha *= alpha;
              ctx.lineCap = "round";
              for (const [width, color] of [[7, "#7a5a49"], [4, "#f1e4d2"]] as const) {
                ctx.strokeStyle = color;
                ctx.lineWidth = width * size;
                ctx.beginPath();
                ctx.moveTo(top.x, top.y);
                ctx.lineTo(foot.x, foot.y);
                ctx.stroke();
              }
              for (const [width, color] of [[9, "#7a4a34"], [5.4, "#c98a5e"]] as const) {
                ctx.strokeStyle = color;
                ctx.lineWidth = width * size;
                ctx.beginPath();
                ctx.moveTo(hand.x, hand.y);
                ctx.lineTo(foot.x, foot.y);
                ctx.arc(foot.x + umbrella.side * 7 * size, foot.y, 7 * size, umbrella.side > 0 ? Math.PI : 0, umbrella.side > 0 ? 0 : Math.PI, umbrella.side > 0);
                ctx.stroke();
              }
              ctx.restore();
            },
          },
          {
            ground: Math.max(...grounds) + 0.6 + (umbrella.laid ? 0 : who.actor.front),
            draw(ctx) {
              ctx.save();
              ctx.globalAlpha *= alpha;
              place(ctx);
              kiln.draw(ctx, art.top);
              if (!isStill && open > 0.9) {
                // 천에 떨어진 빗방울이 왕관처럼 튄다.
                ctx.strokeStyle = "#ffffff";
                ctx.lineCap = "round";
                for (let index = 0; index < 6; index++) {
                  const beat = time * 2.1 + index * 0.37;
                  const age = beat % 1;
                  const x = (seeded(Math.floor(beat) * 13 + index * 7)() * 2 - 1) * 88;
                  const y = -78 * Math.sqrt(Math.max(0, 1 - (x / 100) ** 2)) + 2;
                  ctx.globalAlpha = alpha * (1 - age) * 0.85;
                  ctx.lineWidth = 2.2;
                  ctx.beginPath();
                  for (const turn of [-0.8, 0, 0.8]) {
                    const [dx, dy] = [Math.sin(turn + x * 0.008), -Math.cos(turn + x * 0.008)];
                    ctx.moveTo(x + dx * (3 + age * 9), y + dy * (3 + age * 9));
                    ctx.lineTo(x + dx * (6 + age * 13), y + dy * (6 + age * 13));
                  }
                  ctx.stroke();
                }
              }
              ctx.restore();
            },
          },
        ];
      });
    },
  };
};

export type TUmbrellas = ReturnType<typeof createUmbrellas>;
