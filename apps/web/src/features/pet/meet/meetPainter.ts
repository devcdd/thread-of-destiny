import type { TActor } from "@/features/pet/actor";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { drawFigure, figureOf, toStage } from "@/features/pet/rig";
import type { TMarks } from "@/features/pet/stageMarks";
import type { IDrawable, IScene, ISceneView } from "./venueScene";
import { venueLabelOf, type ISpotAt } from "./venues";

/** 만나기 한 장면을 canvas 2D로 그린다. 장소와 캐릭터를 깊이 순서로 겹치고, 이름과 말풍선은 어두운 밤에도 읽히게 맨 위에 쓴다 */

export interface IShownActor {
  actor: TActor;
  spec: ICharacterSpec;
  name: string;
  /** 머리 위에 띄울 말 */
  line?: string;
  isMine: boolean;
}

export interface IMeetFrame {
  /** 그림 한 칸의 CSS 픽셀 수 */
  zoom: number;
  ratio: number;
  view: ISceneView;
  scene: IScene;
  actors: IShownActor[];
  marks: TMarks;
  time: number;
  darkness: number;
  /** 장소를 옮길 때 화면을 동그랗게 닫았다 여는 정도. 0.5에서 다 닫힌다 */
  iris?: { t: number; x: number; y: number };
  /** 버튼을 누르면 쓸 것이 있는 자리 */
  target?: ISpotAt;
  partnerName: string;
  isStill: boolean;
}

const INK = "#2d2b28";
/** 모자를 안 쓴 머리의 맨 위 */
const BARE_CROWN = 6;

const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

export const createMeetPainter = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext("2d")!;
  const family = getComputedStyle(canvas).fontFamily || "system-ui, sans-serif";

  const pillWidth = (text: string, zoom: number, size = 12.5) => {
    ctx.font = `700 ${size / zoom}px ${family}`;
    return ctx.measureText(text).width + 16 / zoom;
  };

  const pill = (x: number, y: number, text: string, zoom: number, { fill, color, size = 12.5 }: { fill: string; color: string; size?: number }) => {
    const px = 1 / zoom;
    const width = pillWidth(text, zoom, size);
    const height = (size + 9) * px;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - height, width, height, height / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y - height / 2 + 0.5 * px);
    return height;
  };

  const bubble = (x: number, y: number, text: string, zoom: number, view: ISceneView) => {
    const px = 1 / zoom;
    ctx.font = `700 ${15 * px}px ${family}`;
    const width = ctx.measureText(text).width + 26 * px;
    const height = 34 * px;
    const half = width / 2 + 8 * px;
    const at = Math.min(Math.max(x, view.left + half), Math.max(view.left + half, view.right - half));
    ctx.save();
    ctx.translate(at, y);
    ctx.rotate(-0.035);
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height - 9 * px, width, height, 11 * px);
    ctx.moveTo(x - at - 7 * px, -9.5 * px);
    ctx.lineTo(x - at, 0);
    ctx.lineTo(x - at + 7 * px, -9.5 * px);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4 * px;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, -height / 2 - 8.5 * px);
    ctx.restore();
  };

  const drawActor = ({ actor, spec }: IShownActor, isStill: boolean) => {
    const { place, pose } = actor;
    const near = 1 / (1 + Math.max(0, actor.lift) / 110);
    ctx.fillStyle = `rgba(48, 38, 60, ${0.17 * near})`;
    ctx.beginPath();
    ctx.ellipse(place.x, actor.ground + 1, 46 * place.scale * (0.62 + near * 0.38), 7 * place.scale * (0.6 + near * 0.4), 0, 0, Math.PI * 2);
    ctx.fill();
    pose.boil = isStill ? 0 : 0.28;
    drawFigure(ctx, figureOf(spec), pose, place);
  };

  return {
    resize(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
    },
    draw({ zoom, ratio, view, scene, actors, marks, time, darkness, iris, target, partnerName, isStill }: IMeetFrame) {
      const k = ratio * zoom;
      const px = 1 / zoom;
      ctx.setTransform(k, 0, 0, k, -view.left * k, -view.top * k);
      ctx.globalAlpha = 1;
      scene.drawBack(ctx, view);

      const pulse = isStill ? 0.5 : (Math.sin(time * 3.2) + 1) / 2;
      for (const portal of scene.venue.portals) {
        // 손이 닿는 문에는 아래의 노란 고리만 그린다.
        if (portal === target || portal.x < view.left - 80 || portal.x > view.right + 80) continue;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 + pulse * 0.35})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(portal.x, portal.ground + 4, 40 + pulse * 5, 12 + pulse * 1.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (target) {
        ctx.strokeStyle = `rgba(255, 211, 107, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 4.5;
        ctx.setLineDash([10, 9]);
        ctx.lineDashOffset = isStill ? 0 : -time * 22;
        ctx.beginPath();
        ctx.ellipse(target.x, target.ground + 3, 50, 15, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const list: IDrawable[] = scene.drawables(view);
      // 앉은 자리와 깊이가 같은 의자보다 캐릭터를 나중에 그린다.
      for (const shown of actors) list.push({ ground: shown.actor.ground + 0.5, draw: () => drawActor(shown, isStill) });
      list.sort((a, b) => a.ground - b.ground);
      for (const each of list) each.draw(ctx);
      marks.draw(ctx);
      scene.drawFront(ctx, view);

      if (darkness > 0.005) {
        const mine = actors.find(shown => shown.isMine) ?? actors[0];
        const face = mine ? toStage(mine.actor.place, 100, 90) : { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 };
        const dusk = ctx.createRadialGradient(face.x, face.y, 40, face.x, face.y, 420);
        dusk.addColorStop(0, `rgba(30, 26, 74, ${darkness * 0.3})`);
        dusk.addColorStop(1, `rgba(30, 26, 74, ${darkness})`);
        ctx.fillStyle = dusk;
        ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
      }
      scene.drawLights(ctx, darkness);

      for (const portal of scene.venue.portals) {
        const at = portal.label ?? { x: portal.x, y: portal.ground - 172 };
        if (at.x < view.left - 80 || at.x > view.right + 80) continue;
        const bob = isStill ? 0 : Math.sin(time * 2.4 + portal.x) * 3 * px;
        const x = Math.min(Math.max(at.x, view.left + 44 * px), view.right - 44 * px);
        pill(x, at.y + bob, venueLabelOf(portal.to, partnerName), zoom, { fill: "#fff6ec", color: INK, size: 13 });
      }
      const tags = actors.map(shown => {
        const top = toStage(shown.actor.place, 100, Math.min(BARE_CROWN, figureOf(shown.spec).crown));
        return { shown, x: top.x, y: top.y - 7 * px, width: pillWidth(shown.name, zoom) };
      });
      const [first, second] = tags;
      if (first && second && Math.abs(first.y - second.y) < 24 * px) {
        // 둘이 붙어 서면 이름표가 겹쳐서 양옆으로 반씩 민다.
        const overlap = (first.width + second.width) / 2 + 3 * px - Math.abs(first.x - second.x);
        if (overlap > 0) {
          const side = first.x <= second.x ? -1 : 1;
          first.x += (side * overlap) / 2;
          second.x -= (side * overlap) / 2;
        }
      }
      let spoken: { x: number; y: number } | undefined;
      for (const { shown, x, y } of tags) {
        const height = pill(x, y, shown.name, zoom, shown.isMine ? { fill: "#f7b2c4", color: INK } : { fill: "#ffffff", color: INK });
        if (!shown.line) continue;
        // 둘이 가까이서 같이 말하면 나중 말풍선을 위로 올린다.
        const isStacked = spoken && Math.abs(spoken.x - x) < 170 * px && Math.abs(spoken.y - y) < 40 * px;
        const at = isStacked ? spoken!.y - 44 * px : y - height - 5 * px;
        bubble(x, at, shown.line, zoom, view);
        spoken = { x, y: at };
      }

      if (iris) {
        const open = iris.t < 0.5 ? 1 - smooth(iris.t * 2) : smooth(iris.t * 2 - 1);
        const hole = new Path2D();
        hole.rect(view.left - 2, view.top - 2, view.right - view.left + 4, view.bottom - view.top + 4);
        hole.arc(iris.x, iris.y, open * Math.hypot(view.right - view.left, view.bottom - view.top), 0, Math.PI * 2);
        ctx.fillStyle = INK;
        ctx.fill(hole, "evenodd");
      }
    },
  };
};
