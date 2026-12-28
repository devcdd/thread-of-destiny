import moonColorUrl from "@/assets/effects/moon-color.webp";
import moonSlopeUrl from "@/assets/effects/moon-slope.webp";
import { CLOUD_NOISE } from "@/features/chat/effects/gl/glsl";
import type { Gpu, ITarget } from "@/features/chat/effects/gl/gpu";
import { Post } from "@/features/chat/effects/gl/post";
import { easeOut, lerp, random, smooth, times, type IScene, type IView } from "./scene";
import { moonLook, sunLook } from "./skyLook";
import {
  BIRD,
  BIRD_VERTEX,
  CLOUD_MERGE,
  CLOUDS,
  COMPOSE,
  GLARE,
  METEOR,
  METEOR_VERTEX,
  MOTE,
  MOTE_VERTEX,
  SHAFT,
  SHAFT_MASK,
  SKY,
  STAR,
  STAR_VERTEX,
  TOPS,
} from "./skyShaders";

const METEOR_WIDTH = 11;
/** 시작 시각과 걸리는 시간(초), 지나는 길(화면 비율) */
const METEORS = [
  { at: 3.1, seconds: 0.85, from: [0.96, 0.05], to: [0.22, 0.235] },
  { at: 5.0, seconds: 0.7, from: [0.42, 0.015], to: [-0.12, 0.15] },
] as const;

/** 자리(화면 비율)와 날개 길이(px) */
const BIRDS = [
  [0.1, 0.335, 13.5],
  [0.045, 0.357, 12],
  [0.155, 0.351, 11],
  [-0.015, 0.383, 11],
  [0.215, 0.373, 10],
  [0.26, 0.392, 9],
  [0.02, 0.425, 8],
] as const;

/** 구름은 가로 두 칸, 세로 네 칸 가운데 한 칸씩만 그린다. 멀리 떨어진 칸을 먼저 가야 빈 줄이 눈에 띄지 않는다 */
const CELL = [2, 4] as const;
const ORDER = [
  [0, 0],
  [1, 2],
  [1, 0],
  [0, 2],
  [1, 1],
  [0, 3],
  [0, 1],
  [1, 3],
] as const;

/** 한 칸 안에서 자리를 조금씩 옮겨 구름 윤곽의 계단을 고른다 */
const INNER = [
  [0.12, -0.38],
  [-0.38, 0.12],
  [0.38, 0.38],
  [-0.12, -0.12],
] as const;

const loadImage = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return createImageBitmap(await response.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
};

const makeStars = (gpu: Gpu) =>
  gpu.mesh({
    mode: gpu.gl.POINTS,
    vertices: new Float32Array(
      times(900, () => {
        const bright = Math.random() ** 7;
        return [random(-0.02, 1.04), random(-0.02, 0.95), 0.12 + bright * 3.2, 0.62 + bright * 0.75, Math.random() ** 1.6, random(0.12, 0.55), random(1.4, 5.2)];
      }).flat(),
    ),
    layout: [
      [0, 4],
      [1, 3],
    ],
  });

/** 구름바다 위로 달이나 해가 떠오른다 */
export const createSky = async (gpu: Gpu, kind: "moon" | "sun"): Promise<IScene> => {
  const isMoon = kind === "moon";
  const flag = isMoon ? "#define MOON\n" : "";
  const post = new Post(gpu);
  const noiseProgram = gpu.program(CLOUD_NOISE);
  const topsProgram = gpu.program(TOPS);
  const cloudProgram = gpu.program(CLOUDS);
  const mergeProgram = gpu.program(CLOUD_MERGE);
  const skyProgram = gpu.program(flag + SKY);
  const composeProgram = gpu.program(flag + COMPOSE);
  const starProgram = gpu.program(STAR, STAR_VERTEX);
  const meteorProgram = isMoon && gpu.program(METEOR, METEOR_VERTEX);
  const day = !isMoon && {
    mask: gpu.program(SHAFT_MASK),
    shaft: gpu.program(SHAFT),
    glare: gpu.program(GLARE),
    bird: gpu.program(BIRD, BIRD_VERTEX),
    mote: gpu.program(MOTE, MOTE_VERTEX),
  };
  const [images] = await Promise.all([Promise.all((isMoon ? [moonColorUrl, moonSlopeUrl] : []).map(loadImage)), gpu.ready()]);
  const [moonColor, moonSlope] = images.map(image => gpu.imageTexture(image));
  const noise = gpu.volume(noiseProgram, 64);
  const tops = gpu.target(384, 288);
  gpu.draw(topsProgram, tops, { u_noise: noise });
  const stars = makeStars(gpu);
  const ribbon = gpu.mesh({ mode: gpu.gl.TRIANGLE_STRIP, count: 4 });
  // 자리(x, y), 날개 길이, 빠르기, 날갯짓의 시작과 빠르기
  const birds = gpu.mesh({
    mode: gpu.gl.TRIANGLE_STRIP,
    count: 14,
    instanced: new Float32Array(BIRDS.flatMap(([x, y, size]) => [x, y, size, 24 + size * 0.3, Math.random(), random(7, 9.5)])),
    instancedLayout: [
      [0, 4],
      [1, 2],
    ],
  });
  const motes = gpu.mesh({
    mode: gpu.gl.POINTS,
    vertices: new Float32Array(times(90, () => [Math.random(), Math.random(), random(3, 7), random(0.3, 1), random(0.012, 0.04), random(0.8, 2.6), Math.random()]).flat()),
    layout: [
      [0, 4],
      [1, 3],
    ],
  });
  let view: IView;
  let scene: ITarget;
  let sky: ITarget;
  let fresh: ITarget;
  let clouds: [ITarget, ITarget];
  let shafts: [ITarget, ITarget];
  let made: ITarget[] = [];
  let frame = 0;
  let last = { focal: 0, horizon: 0 };

  return {
    duration: 8,
    stillAt: 4.6,
    resize: next => {
      const isSameSize = made.length > 0 && next.width === view.width && next.height === view.height && next.ratio === view.ratio;
      view = next;
      if (isSameSize) return;
      made.forEach(target => gpu.drop(target));
      const [width, height] = [view.width * view.ratio, view.height * view.ratio];
      scene = gpu.target(width, height);
      sky = gpu.target(width / 2, height / 2);
      fresh = gpu.target(Math.ceil(width / 2 / CELL[0]), Math.ceil(height / 2 / CELL[1]));
      clouds = [gpu.target(fresh.width * CELL[0], fresh.height * CELL[1]), gpu.target(fresh.width * CELL[0], fresh.height * CELL[1])];
      shafts = [gpu.target(width / 4, height / 4), gpu.target(width / 4, height / 4)];
      made = [scene, sky, fresh, ...clouds, ...shafts];
      frame = 0;
      post.resize(scene.width, scene.height);
    },
    render: (time, shade) => {
      const { width, height, visible } = view;
      const focal = Math.min(visible, width * 2.2) * 1.02;
      const horizon = visible * 0.76;
      const radius = isMoon ? Math.min(width * 0.29, visible * 0.19) : Math.min(width * 0.06, visible * 0.036);
      const rise = isMoon ? easeOut(time / 4.2, 3) + time * 0.006 : smooth(-0.6, 5.4, time) * 0.94 + time * 0.0075;
      const orb = isMoon
        ? ([width * lerp(0.44, 0.53, rise), lerp(horizon + radius * 1.15, visible * 0.32, rise)] as const)
        : ([width * lerp(0.47, 0.5, rise), lerp(horizon + radius * 4, visible * 0.475, rise)] as const);
      const direction = [orb[0] - width / 2, horizon - orb[1], focal] as const;
      const norm = Math.hypot(...direction);
      const lightDir = direction.map(value => value / norm);
      const look = isMoon ? moonLook(time, lightDir[1]!) : sunLook(lightDir[1]!);
      const place = { u_view: [width, height], u_orb: orb, u_orbRadius: radius, u_time: time };
      const camera = { ...place, u_center: [width / 2, horizon], u_focal: focal, u_lightDir: lightDir };

      const [now, before] = frame % 2 ? clouds : [clouds[1], clouds[0]];
      const offset = ORDER[frame % ORDER.length]!;
      const turn = Math.floor(frame / ORDER.length);
      const inner = INNER[turn % INNER.length]!;
      // 카메라는 제자리에서 고개만 돌리고 당기므로, 앞 그림의 어느 자리였는지 곧바로 구할 수 있다.
      const zoom = frame === 0 ? 1 : last.focal / focal;
      const from = [zoom, zoom, (1 - zoom) / 2, 1 - last.horizon / height - zoom * (1 - horizon / height)];
      gpu.draw(cloudProgram, fresh, {
        ...camera,
        u_noise: noise,
        u_tops: tops,
        u_size: [fresh.width, fresh.height],
        u_offset: [(offset[0] + 0.5 + inner[0]) / CELL[0] - 0.5, (offset[1] + 0.5 + inner[1]) / CELL[1] - 0.5],
        u_frame: frame % 64,
        u_pixel: 2 / focal,
      });
      gpu.draw(mergeProgram, now, {
        u_fresh: fresh,
        u_before: before,
        u_cell: CELL,
        u_offset: offset,
        u_from: zoom === 1 && last.horizon === horizon ? [1, 1, 0, 0] : from,
        u_keep: frame === 0 ? -1 : 1 - 1 / Math.min(turn + 1, 3),
      });
      last = { focal, horizon };
      gpu.draw(skyProgram, sky, { ...camera, u_noise: noise, u_zenith: look.zenith, u_middle: look.middle, u_low: look.low, u_glow: look.glow, u_milky: look.milky, u_veil: look.veil });
      if (day) {
        gpu.draw(day.mask, shafts[0], { ...place, u_clouds: now, u_reach: Math.min(width, visible) * 0.62 });
        gpu.draw(day.shaft, shafts[1], { ...place, u_image: shafts[0], u_length: 0.9 });
        gpu.draw(day.glare, shafts[0], { ...place, u_image: shafts[1], u_clouds: now, u_length: 0.09, u_shaftLight: look.shaft, u_flare: look.flare });
      }
      gpu.draw(composeProgram, scene, {
        ...camera,
        u_sky: sky,
        u_clouds: now,
        u_size: [now.width, now.height],
        u_front: look.front,
        u_light: look.light,
        u_ambientHigh: look.ambientHigh,
        u_ambientLow: look.ambientLow,
        u_orbLight: look.orb,
        ...(moonColor && moonSlope
          ? { u_moonColor: moonColor, u_moonSlope: moonSlope, u_turn: [Math.cos(look.tilt), Math.sin(look.tilt)], u_orbSun: [Math.sin(look.angle) * 0.86, Math.sin(look.angle) * 0.5, Math.cos(look.angle)] }
          : { u_glare: shafts[0] }),
      });
      if (look.stars > 0) gpu.draw(starProgram, scene, { ...place, u_clouds: now, u_sky: sky, u_pixels: [scene.width, scene.height], u_ratio: view.ratio, u_amount: look.stars }, { blend: "add", mesh: stars });
      for (const { at, seconds, from, to } of METEORS) {
        const age = (time - at) / seconds;
        if (!meteorProgram || age <= 0 || age >= 1) continue;
        const [x0, y0, x1, y1] = [from[0] * width, from[1] * visible, to[0] * width, to[1] * visible];
        const head = easeOut(age, 1.6);
        const tail = Math.max(0, head - 0.5 * Math.sin(Math.min(1, age * 1.25) * Math.PI) - 0.06);
        gpu.draw(
          meteorProgram,
          scene,
          {
            u_view: [width, height],
            u_path: [lerp(x0, x1, head), lerp(y0, y1, head), lerp(x0, x1, tail), lerp(y0, y1, tail)],
            u_width: METEOR_WIDTH,
            u_length: (Math.hypot(x1 - x0, y1 - y0) * (head - tail)) / METEOR_WIDTH + 1,
            u_light: 4 * smooth(0, 0.12, age) * (1 - smooth(0.55, 1, age)),
          },
          { blend: "add", mesh: ribbon },
        );
      }
      if (day) {
        gpu.draw(day.bird, scene, { ...place, u_view: [width, height], u_unit: Math.min(width, visible) / 390, u_color: [...look.bird, smooth(1.4, 2.4, time)] }, { blend: "over", mesh: birds });
        gpu.draw(day.mote, scene, { ...place, u_ratio: view.ratio, u_light: look.mote }, { blend: "add", mesh: motes });
      }
      frame += 1;
      post.render(scene, { ...look.grade, shade, sweep: isMoon ? [0, -1, 0.6] : [0, 1, 0.7] });
    },
  };
};
