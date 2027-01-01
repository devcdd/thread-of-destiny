import { HEAD_CENTER } from "@/features/pet/body.js";
import type { ITarget, TUniforms } from "@/features/pet/gpu/gl";
import { createGpuPainter } from "@/features/pet/gpu/gpuPainter";
import { lampUniforms, outdoorLight, roomLight, type ILamp } from "@/features/pet/gpu/light";
import { CAST_FRAGMENT, CAST_SLANT, COVERED } from "@/features/pet/gpu/lightShaders";
import { PATCH_VERTEX } from "@/features/pet/gpu/roomShaders";
import { COMMON } from "@/features/pet/gpu/shaders";
import { inkOfSvg } from "@/features/pet/ink";
import type { IStageExtra } from "@/features/pet/painter";
import { rearOf, toStage, type TClaspLayer } from "@/features/pet/rig";
import type { TRoom } from "@/features/pet/stageRoom";
import type { IGpuShot, IMeetFrame, IMeetGpu, IShownActor } from "./meetPainter";
import type { IScene } from "./venueScene";
import type { IGlow } from "./venuePieces";
import { lampCasts } from "./lampCasts";
import { VEIL, VEIL_COLOR, type ISceneLight } from "./nightPainter";
import { createReliefLight, RELIEF_PROGRAMS, type ICover, type IOrbLight } from "./reliefLight";

/**
 * 만나기를 WebGL2로 그린다. 바깥 장소에서는 canvas 2D가 그린 장소 위에 빛(reliefLight)을 겹치고 캐릭터를 그 사이에 끼우고,
 * 집 안에서는 벽과 가구까지 연인 키우기의 방(gpuPainter)과 같은 그림과 빛으로 그린다
 */

/**
 * 따로 그려 둔 캐릭터 한 장을 화면 색으로 바꿔 얹는다. 밝은 데는 POST_FRAGMENT와 같은 굽은 선으로 누른다.
 * 밤의 어둠은 nightPainter의 veilNight와 같은 색과 세기로 덮어서 캐릭터만 밝거나 어둡게 뜨지 않는다
 */
const PRINT_FRAGMENT = `
in vec2 v_uv;
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_from;
/** 어둠이 가장 옅은 자리, 그 자리와 먼 자리의 어둠 */
uniform vec4 u_dusk;
/** 물이 몸에 닿는 높이와 물결의 시각. 물 밖에 있으면 높이가 화면보다 아래다 */
uniform vec2 u_water;
${COVERED}
${COMMON}
void main() {
  float depth = v_at.y - u_water.x - sin(v_at.x * 0.2 + u_water.y * 2.2) * 0.9;
  float under = smoothstep(-0.7, 0.7, depth);
  // 물에 잠긴 데는 물살에 흔들리고 깊을수록 흐려진다.
  vec2 bend = vec2(sin(v_at.y * 0.34 + u_water.y * 2.6) * 0.006 * under, 0.0);
  vec4 from = texture(u_from, v_uv + bend);
  from *= 1.0 - under * (1.0 - 0.42 * (1.0 - smoothstep(0.0, 26.0, depth)));
  from *= 1.0 - covered();
  if (from.a < 0.003) discard;
  vec3 c = from.rgb / from.a;
  const float KNEE = 0.8;
  c = min(c, KNEE) + (1.0 - KNEE) * (1.0 - exp(-max(c - KNEE, 0.0) / (1.0 - KNEE)));
  float far = clamp((length(v_at - u_dusk.xy) - 40.0) / 380.0, 0.0, 1.0);
  c = mix(toGamma(c), vec3(${VEIL_COLOR.map(v => v.toFixed(1)).join(", ")}) / 255.0, mix(u_dusk.z, u_dusk.w, far));
  o_color = vec4(c * from.a, from.a);
}`;

/** 나무와 집의 그림자(stillKiln)와 같은 색 */
const CAST_TINT = [38, 44, 84].map(v => v / 255);

/** 집 안의 어둠은 고르게 옅어서 먼 자리도 덜 어둡다 */
const HOME_VEIL = [0.26, 1] as const;

/** 캐릭터 한 장이 덮는 반지름(인형 좌표). 팔을 벌리고 뛰어도 들어간다 */
const REACH = 215;

/** 번지는 불빛을 캐릭터를 비추는 조명으로 바꾼다. 화면에 섞는 색이라 제곱해서 빛의 세기로 읽는다 */
const lampOf = ({ x, y, r, tint, strength }: IGlow): ILamp => {
  const [red = 1, green = 1, blue = 1] = tint.split(",").map(v => (Number(v) / 255) ** 2);
  return { x, y, r: r * 0.6, color: [red, green, blue], strength };
};

/** 셰이더(lampsOn)에서 조명이 닿는 거리를 조명 반지름으로 나눈 값 */
const LAMP_REACH = 3.2;

/**
 * at에 선 캐릭터를 비추는 빛. 밤에도 낮의 빛으로 비추고 켜진 조명만 더한다. 어둠은 얹을 때 장소와 같이 덮는다.
 * 넓은 장소에는 불빛이 셰이더가 세는 것보다 많아서 캐릭터에 닿는 것만 넘긴다
 */
const lightOf = ({ scene, darkness }: IMeetFrame) => {
  const { room } = scene;
  const base = room ? roomLight({ room, darkness: 0 }).uniforms : outdoorLight(scene.weather, scene.when);
  const lamps = scene.glows(darkness).map(lampOf);
  return (at: { x: number; y: number }): TUniforms => ({
    ...base,
    ...lampUniforms(lamps.filter(lamp => Math.hypot(lamp.x - at.x, lamp.y - at.y) < lamp.r * LAMP_REACH + REACH)),
  });
};

/** 낮에 땅을 훑고 지나가는 구름 그늘의 진하기. 하늘이 다 덮인 날에는 그늘이 따로 없다 */
const cloudsOf = ({ isNight, when, weather }: IScene) => (isNight || when === "golden" ? 0 : weather === "clear" ? 0.55 : weather === "partly" ? 1 : 0);

/** canvas 2D가 아무것도 곱하지 않은 맑은 낮 */
const DAYLIGHT: ISceneLight = { sky: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], pools: [] };

/** 해와 달이 바깥 장소를 비추는 정도. 구름에 가리면 비추지 않는다 */
const orbOf = ({ scene, view }: IMeetFrame): IOrbLight => {
  const at = scene.orbAt?.(view) ?? { x: view.right, y: view.top };
  const isOpen = scene.weather === "clear" || scene.weather === "partly";
  const [color, front, rim]: [IOrbLight["color"], number, number] = scene.isNight ? [[0.74, 0.8, 0.92], 0.34, 0.42] : scene.when === "golden" ? [[1, 0.62, 0.3], 0.3, 0.75] : [[1, 0.93, 0.74], 0.12, 0.3];
  return { x: at.x, y: at.y, color, front: isOpen ? front : front * 0.3, rim: isOpen ? rim : 0 };
};

const depthOf = ({ actor }: IShownActor) => actor.ground + actor.front;

/** 바닥에 번지는 빛은 옅은 타원을 겹쳐 흉내 낸다. 가구처럼 구운 그림이라 그러데이션을 쓸 수 없다 */
const RING = inkOfSvg(
  [
    [58, 17, 0.12],
    [51, 15, 0.16],
    [44, 13, 0.2],
    [28, 8, 0.24],
  ]
    .map(([rx, ry, alpha]) => `<ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" fill="#ffe6a0" fill-opacity="${alpha}" stroke="none"/>`)
    .join("") + '<ellipse cx="0" cy="0" rx="40" ry="12" fill="none" stroke="#fff4cc" stroke-width="3.4"/>',
  { wobble: 0 },
);
/** 셋으로 나뉜 고리. 눕히기 전의 동그라미라 놓을 때 세로로 누르고 돌린다 */
const TARGET_RING = inkOfSvg(
  [0, 1, 2]
    .map(i => {
      const [from, to] = [(i * Math.PI * 2) / 3, (i * Math.PI * 2) / 3 + 1.45].map(a => `${(Math.cos(a) * 50).toFixed(2)} ${(Math.sin(a) * 50).toFixed(2)}`);
      return `<path d="M${from} A50 50 0 0 1 ${to}" fill="none" stroke="#ffcf4d" stroke-width="7" stroke-linecap="round"/>`;
    })
    .join(""),
  { wobble: 0 },
);

/** 길목과 쓸 것이 있는 자리를 바닥에 표시하는 고리. meetPainter가 canvas 2D로 그리는 것과 같은 자리다 */
const signsOf = ({ scene, target, view, time, isStill, cut }: IMeetFrame): IStageExtra[] => {
  if (cut) return [];
  const pulse = isStill ? 0.5 : (Math.sin(time * 3.2) + 1) / 2;
  const signs = scene.venue.portals
    .filter(portal => portal !== target && portal.x > view.left - 80 && portal.x < view.right + 80)
    .map((portal): IStageExtra => ({
      key: "ring",
      inks: () => RING,
      place: pen => {
        pen.translate(portal.x, portal.ground + 4);
        pen.scale(1 + pulse * 0.125, 1 + pulse * 0.125);
      },
      alpha: 0.4 + pulse * 0.3,
      glow: 1,
    }));
  if (target)
    signs.push({
      key: "targetRing",
      inks: () => TARGET_RING,
      place: pen => {
        pen.translate(target.x, target.ground + 3);
        pen.scale(1, 0.3);
        if (!isStill) pen.rotate(time * 1.3);
      },
      alpha: 0.8 + pulse * 0.2,
      glow: 1.2,
    });
  return signs;
};

/** 셰이더를 다 만들 때까지 기다린다. 쓸 수 없는 기기면 던진다. onLost는 그리다가 GPU를 잃었을 때 부른다 */
export const createMeetGpu = async (canvas: HTMLCanvasElement, top: HTMLCanvasElement, onLost: () => void): Promise<IMeetGpu & { destroy: () => void }> => {
  // 만나기의 캐릭터는 방에서보다 작게 보여서 연인 키우기보다 낮은 배율로 굽는다.
  const painter = await createGpuPainter(canvas, onLost, { ratio: Math.min(3.2, Math.max(2, (window.devicePixelRatio || 1) * 1.1)), programs: { print: [PRINT_FRAGMENT, PATCH_VERTEX], cast: [CAST_FRAGMENT, PATCH_VERTEX], ...RELIEF_PROGRAMS } });
  const { gpu, programs, figures, begin, end, quality, rest } = painter.kit;
  const relief = createReliefLight(gpu, programs);
  /** 캐릭터 한 명을 그려 두는 장. 부위끼리 드리우는 그늘이 뒤에 선 캐릭터에 묻지 않게 한다 */
  let layer: ITarget | undefined;
  let isBlank = true;
  let wasInside = false;
  /** 방을 빠진 그림 없이 그려 본 장면. 그 뒤로는 새 그림을 굽느라 잠깐 빠져도 canvas 2D로 되돌리지 않는다 */
  let warm: IScene | undefined;
  const none: IGpuShot = { actors: new Set(), hasRoom: false, hasCast: false };

  const wipe = () => {
    if (isBlank) return;
    gpu.clear(undefined);
    isBlank = true;
  };

  /** 처음 안쪽으로 걸을 때 멈칫하지 않게, 앞모습을 다 그린 뒤 남는 시간에 뒷모습을 구워 둔다 */
  const warmBacks = (actors: readonly IShownActor[]) => {
    for (const { actor, spec } of actors) if (!actor.isBack && !actor.act) figures.warm(rearOf(spec));
  };

  /** 방과 가구, 캐릭터를 한꺼번에 그린다. 그림을 다 굽기 전에는 false를 돌려주고, 그동안은 canvas 2D가 그린다 */
  const drawInside = (frame: IMeetFrame, room: TRoom, { home, extras, windows, placed }: NonNullable<IScene["inside"]>) => {
    const { view, scene, actors } = frame;
    const mine = actors.find(shown => shown.isMine);
    if (!mine) return false;
    const mate = actors.find(shown => !shown.isMine);
    const isDone = painter.draw({
      view: { width: view.right - view.left, height: view.bottom - view.top, ratio: frame.ratio * frame.zoom, originX: -view.left, originY: -view.top },
      scene: "room",
      home,
      room,
      marks: frame.marks,
      actor: mine.actor,
      spec: mine.spec,
      mate: (mate ?? mine).actor,
      mateSpec: mate?.spec,
      isShared: true,
      extras,
      signs: signsOf(frame),
      windows,
      placed: placed?.(),
      lamps: scene.glows(frame.darkness).map(lampOf),
      time: frame.time,
      strolled: 0,
      bed: 0,
      darkness: frame.darkness,
      snore: 0,
      isGliding: false,
      isStill: frame.isStill,
    });
    if (isDone) {
      warm = scene;
      warmBacks(actors);
    }
    return warm === scene && !gpu.gl.isContextLost();
  };

  const drawActors = (frame: IMeetFrame, ready: IShownActor[], k: number, screen: number[], hasCast: boolean, covers: ReadonlyMap<IShownActor, ICover>) => {
    const { view, scene } = frame;
    const lightAt = lightOf(frame);
    const lamps = scene.isNight ? scene.glows(frame.darkness).filter(({ ground, r }) => ground !== undefined && r > 40) : [];
    const mine = frame.actors.find(shown => shown.isMine) ?? frame.actors[0]!;
    const face = toStage(mine.actor.place, HEAD_CENTER[0], HEAD_CENTER[1]);
    const dusk = [face.x, face.y, ...(scene.venue.isHome ? HOME_VEIL : VEIL).map(strength => frame.darkness * strength)];
    // 장소에서 가장 크게 보일 때에 맞추고 조금 넉넉히 잡는다. 카메라가 다가가고 물러나는 프레임마다 장을 다시 만들지 않게 한다.
    const need = Math.ceil(REACH * 2 * scene.venue.scale[1] * k);
    if (!layer || layer.width < need || layer.width > need * 2) {
      gpu.dropTarget(layer);
      const size = Math.ceil(need * 1.2);
      layer = gpu.target(size, size, false);
    }
    const side = layer.width;
    for (const [i, shown] of ready.sort((a, b) => depthOf(a) - depthOf(b)).entries()) {
      const { place, pose } = shown.actor;
      const middle = toStage(place, 100, 110);
      // 볼을 잡아 늘이면 손이 닿는 데까지 얼굴이 따라 나온다.
      const span = Math.max(side / k, REACH * 2 * place.scale * Math.max(1, place.stretchX, place.stretchY) * (pose.pulls.length > 0 ? 1.4 : 1));
      // 화소에 맞춰 놓아야 옮겨 얹을 때 흐려지지 않는다.
      const left = view.left + Math.round((middle.x - span / 2 - view.left) * k) / k;
      const upper = view.top + Math.round((middle.y - span / 2 - view.top) * k) / k;
      const cover = relief.cover(frame, covers.get(shown));
      gpu.clear(layer);
      pose.boil = 0;
      const layerView = [2 / span, 2 / span, (-2 * left) / span - 1, (-2 * upper) / span - 1];
      const lit = { ...lightAt(middle), u_view: layerView };
      const drawOn = ({ isMine, spec, actor }: IShownActor, part?: TClaspLayer) => figures.draw(layer!, isMine ? 0 : 1, spec, actor.pose, actor.place, lit, part);
      // 감싸 안은 팔은 상대의 장에 같이 그려야 상대의 몸 앞뒤로 지나간다.
      const [back, front] = [ready[i - 1], ready[i + 1]];
      if (front) drawOn(front, "far");
      drawOn(shown, back && "body");
      if (back) drawOn(back, "near");
      if (shown.waterline === undefined) {
        const { ground } = shown.actor;
        const tall = Math.max(0, ground - upper);
        const casts = lampCasts(lamps, place.x, ground);
        if (hasCast) casts.push({ across: -CAST_SLANT.skew, down: CAST_SLANT.flat, strength: 0.26 * (1 - frame.darkness * 0.5) });
        for (const { across, down, strength } of casts) {
          const [wide, deep] = [Math.abs(tall * across), Math.abs(tall * down) + 3];
          const area = [left - (across < 0 ? wide : 0), ground - (down < 0 ? deep - 3 : 3), span + wide, deep];
          gpu.draw(programs.cast, undefined, { ...cover, u_view: screen, u_area: area, u_from: layer, u_fromView: layerView, u_ground: ground, u_slant: [across, down], u_tint: CAST_TINT, u_strength: strength }, { blend: "over", mesh: gpu.quad });
        }
      }
      gpu.draw(programs.print, undefined, { ...cover, u_view: screen, u_area: [left, upper, span, span], u_from: layer, u_dusk: dusk, u_water: [shown.waterline ?? 1e5, frame.isStill ? 0 : frame.time] }, { blend: "over", mesh: gpu.quad });
    }
  };

  return {
    canvas,
    top,
    resize: painter.resize,
    draw(frame) {
      const { view, zoom, ratio, scene } = frame;
      if (scene.inside && scene.room) {
        if (!wasInside) relief.rest();
        wasInside = true;
        isBlank = false;
        if (drawInside(frame, scene.room, scene.inside)) return { actors: new Set(frame.actors), hasRoom: true, hasCast: false };
        wipe();
        return none;
      }
      if (wasInside) {
        rest();
        wasInside = false;
        warm = undefined;
      }
      if (!begin()) return none;
      const ready = frame.actors.filter(shown => figures.isReady(shown.isMine ? 0 : 1, shown.spec));
      if (ready.length === 0) {
        wipe();
        end();
        return none;
      }
      const { weather } = scene;
      const hasCast = weather === "clear" || weather === "partly";
      return {
        actors: new Set(ready),
        hasRoom: false,
        hasCast,
        finish: (stamps, light, covers) => {
          /** 그림 한 칸이 지금 그리는 해상도에서 차지하는 화소 수 */
          const k = ratio * zoom * quality();
          const screen = [(2 * k) / canvas.width, (-2 * k) / canvas.height, (-2 * k * view.left) / canvas.width - 1, (2 * k * view.top) / canvas.height + 1];
          gpu.clear(undefined);
          relief.draw({ view, zoom, ratio, quality: quality(), light: light ?? DAYLIGHT, orb: orbOf(frame), clouds: { strength: cloudsOf(scene), time: frame.isStill ? 0 : frame.time }, stamps }, screen);
          drawActors(frame, ready, k, screen, hasCast, covers);
          if (ready.length === frame.actors.length) warmBacks(ready);
          isBlank = false;
          end();
        },
      };
    },
    destroy: painter.destroy,
  };
};
