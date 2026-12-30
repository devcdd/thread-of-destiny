import { createFigurePainter } from "@/features/pet/gpu/figure";
import { Gpu, type ITarget, type TUniforms } from "@/features/pet/gpu/gl";
import { lampsIn, lampUniforms, outdoorLight, roomLight, type ILamp } from "@/features/pet/gpu/light";
import { createPace, QUALITIES } from "@/features/pet/gpu/pace";
import { PATCH_VERTEX } from "@/features/pet/gpu/roomShaders";
import { COMMON, SHADE_FRAGMENT, SPRITE_FRAGMENT, SPRITE_VERTEX } from "@/features/pet/gpu/shaders";
import { createKiln } from "@/features/pet/gpu/sprite";
import { toStage } from "@/features/pet/rig";
import type { IMeetFrame, IMeetGpu, IShownActor } from "./meetPainter";
import type { IGlow } from "./venuePieces";

/**
 * 만나기의 캐릭터를 WebGL2로 그린다. 장소는 canvas 2D가 그리고, 이 canvas는 캐릭터만 그려 그 사이에 끼인다.
 * 그림과 빛은 연인 키우기를 GPU로 그릴 때(gpuPainter)와 같은 것을 쓴다
 */

/**
 * 따로 그려 둔 캐릭터 한 장을 화면 색으로 바꿔 얹는다. 밝은 데는 POST_FRAGMENT와 같은 굽은 선으로 누른다.
 * 밤의 어둠은 meetPainter가 장소에 덮는 것과 같은 색과 세기로 덮어서 캐릭터만 밝거나 어둡게 뜨지 않는다
 */
const PRINT_FRAGMENT = `
in vec2 v_uv;
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_from;
/** 어둠이 가장 옅은 자리와 어둠의 세기 */
uniform vec3 u_dusk;
${COMMON}
void main() {
  vec4 from = texture(u_from, v_uv);
  if (from.a < 0.003) discard;
  vec3 c = from.rgb / from.a;
  const float KNEE = 0.8;
  c = min(c, KNEE) + (1.0 - KNEE) * (1.0 - exp(-max(c - KNEE, 0.0) / (1.0 - KNEE)));
  float far = clamp((length(v_at - u_dusk.xy) - 40.0) / 380.0, 0.0, 1.0);
  c = mix(toGamma(c), vec3(30.0, 26.0, 74.0) / 255.0, u_dusk.z * mix(0.3, 1.0, far));
  o_color = vec4(c * from.a, from.a);
}`;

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
  const base = room ? roomLight({ room, darkness: 0 }).uniforms : outdoorLight(scene.weather);
  const lamps = [...(room ? lampsIn({ room, time: room.state.time, darkness }) : []), ...scene.glows(darkness).map(lampOf)];
  return (at: { x: number; y: number }): TUniforms => ({
    ...base,
    ...lampUniforms(lamps.filter(lamp => Math.hypot(lamp.x - at.x, lamp.y - at.y) < lamp.r * LAMP_REACH + REACH)),
  });
};

const depthOf = ({ actor }: IShownActor) => actor.ground + actor.front;

/** 셰이더를 다 만들 때까지 기다린다. 쓸 수 없는 기기면 던진다. onLost는 그리다가 GPU를 잃었을 때 부른다 */
export const createMeetGpu = async (canvas: HTMLCanvasElement, top: HTMLCanvasElement, onLost: () => void): Promise<IMeetGpu & { destroy: () => void }> => {
  const gpu = new Gpu(canvas);
  const programs = {
    sprite: gpu.program(SPRITE_FRAGMENT, SPRITE_VERTEX),
    shade: gpu.program(SHADE_FRAGMENT, SPRITE_VERTEX),
    print: gpu.program(PRINT_FRAGMENT, PATCH_VERTEX),
  };
  try {
    await gpu.ready();
  } catch (reason) {
    gpu.dispose();
    throw reason;
  }
  canvas.addEventListener("webglcontextlost", onLost);

  // 만나기의 캐릭터는 방에서보다 작게 보여서 방(gpuPainter)보다 낮은 배율로 굽는다.
  const kiln = createKiln();
  const figures = createFigurePainter(gpu, programs, kiln, Math.min(3.2, Math.max(2, (window.devicePixelRatio || 1) * 1.1)));
  const full = { width: 0, height: 0 };
  let quality = 0;
  /** 캐릭터 한 명을 그려 두는 장. 부위끼리 드리우는 그늘이 뒤에 선 캐릭터에 묻지 않게 한다 */
  let layer: ITarget | undefined;
  let isBlank = true;
  const none: ReadonlySet<IShownActor> = new Set();

  const fit = () => {
    canvas.width = Math.round(full.width * QUALITIES[quality]!);
    canvas.height = Math.round(full.height * QUALITIES[quality]!);
    isBlank = true;
  };
  const pace = createPace(gpu, () => {
    if (quality === QUALITIES.length - 1) return;
    quality += 1;
    fit();
  });

  const wipe = () => {
    if (isBlank) return;
    gpu.clear(undefined);
    isBlank = true;
  };

  return {
    top,
    resize(width, height) {
      if (full.width === width && full.height === height) return;
      Object.assign(full, { width, height });
      fit();
    },
    draw(frame) {
      if (full.width === 0 || gpu.gl.isContextLost()) return none;
      pace.check();
      kiln.refill();
      const ready = frame.actors.filter(shown => figures.isReady(shown.isMine ? 0 : 1, shown.spec));
      if (ready.length === 0) {
        wipe();
        figures.sweep();
        return none;
      }
      const { view, zoom, ratio, scene } = frame;
      /** 그림 한 칸이 지금 그리는 해상도에서 차지하는 화소 수 */
      const k = ratio * zoom * QUALITIES[quality]!;
      const screen = [(2 * k) / canvas.width, (-2 * k) / canvas.height, (-2 * k * view.left) / canvas.width - 1, (2 * k * view.top) / canvas.height + 1];
      const lightAt = lightOf(frame);
      const mine = frame.actors.find(shown => shown.isMine) ?? frame.actors[0]!;
      const face = toStage(mine.actor.place, 100, 90);
      const dusk = [face.x, face.y, frame.darkness];
      // 장소에서 가장 크게 보일 때에 맞춰 두면 걸어 다니는 동안 장을 다시 만들지 않는다.
      const side = Math.ceil(REACH * 2 * scene.venue.scale[1] * k);
      if (layer?.width !== side) {
        gpu.dropTarget(layer);
        layer = gpu.target(side, side, false);
      }
      gpu.clear(undefined);
      for (const shown of ready.sort((a, b) => depthOf(a) - depthOf(b))) {
        const { place, pose } = shown.actor;
        const middle = toStage(place, 100, 110);
        // 볼을 잡아 늘이면 손이 닿는 데까지 얼굴이 따라 나온다.
        const span = Math.max(side / k, REACH * 2 * place.scale * Math.max(1, place.stretchX, place.stretchY) * (pose.pulls.length > 0 ? 1.4 : 1));
        // 화소에 맞춰 놓아야 옮겨 얹을 때 흐려지지 않는다.
        const left = view.left + Math.round((middle.x - span / 2 - view.left) * k) / k;
        const upper = view.top + Math.round((middle.y - span / 2 - view.top) * k) / k;
        gpu.clear(layer);
        pose.boil = 0;
        figures.draw(layer, shown.isMine ? 0 : 1, shown.spec, pose, place, { ...lightAt(middle), u_view: [2 / span, 2 / span, (-2 * left) / span - 1, (-2 * upper) / span - 1] });
        gpu.draw(programs.print, undefined, { u_view: screen, u_area: [left, upper, span, span], u_from: layer, u_dusk: dusk }, { blend: "over", mesh: gpu.quad });
      }
      isBlank = false;
      pace.mark();
      figures.sweep();
      return new Set(ready);
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLost);
      gpu.dispose();
    },
  };
};
