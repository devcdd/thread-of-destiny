import { CLOUD_NOISE } from "@/features/chat/effects/gl/glsl";
import type { Gpu, ITarget, ITexture, TUniforms } from "@/features/chat/effects/gl/gpu";
import { Post } from "@/features/chat/effects/gl/post";
import { COMET_GLITTER_VERTEX, COMET_VERTEX, COMPOSE, FLASH, FLASH_VERTEX, GLITTER, GLITTER_VERTEX, RIBBON, SMOKE, STAR_VERTEX } from "./fireworksShaders";
import { clamp, random, TAU, times, type IScene, type IView, type TRgb } from "./scene";
import { KINDS, SHOW, WATERLINE, type IKind, type TKind } from "./shells";
import { drawSkyline } from "./skyline";

/** 물에 비친 모습을 위아래로 줄이는 정도. 물결이 빛을 길게 늘여서, 높이 터진 폭죽도 좁은 물 위에 들어온다 */
const STRETCH = 3.4;
const CLIMB_SECONDS = 0.8;
const EMBER: TRgb = [1, 0.5, 0.14];
const LAYOUT = [
  [0, 4],
  [1, 4],
  [2, 3],
] as const;

/** 돌려 놓는 행렬. 열부터 채운다 */
const turnOf = (yaw: number, pitch: number, roll: number) => {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return [cr * cy - sr * sp * sy, sr * cy + cr * sp * sy, -cp * sy, -sr * cp, cr * cp, sp, cr * sy + sr * sp * cy, sr * sy - cr * sp * cy, cp * cy];
};
const TURNS: Record<IKind["turn"], () => number[]> = {
  any: () => turnOf(random(0, TAU), random(-1, 1), random(0, TAU)),
  upright: () => turnOf(random(0, TAU), 0, 0),
  tilted: () => turnOf(0, random(0.5, 0.75) * (Math.random() < 0.5 ? -1 : 1), random(-0.6, 0.6)),
  facing: () => turnOf(random(-0.16, 0.16), random(-0.08, 0.08), random(-0.05, 0.05)),
};

/** 하트가 두근거리는 박동 하나 */
const beatAt = (age: number) => Math.exp(-((age / 0.075) ** 2));

const makeShell = (gpu: Gpu, kind: IKind) => {
  const stars = kind.stars();
  const { glitter } = kind;
  return {
    ribbons: gpu.mesh({ mode: gpu.gl.TRIANGLE_STRIP, count: (kind.segments + 2) * 2, instanced: new Float32Array(stars.flat()), instancedLayout: LAYOUT }),
    glitters:
      glitter &&
      gpu.mesh({
        mode: gpu.gl.POINTS,
        vertices: new Float32Array(
          times(glitter.count, () => {
            const [x, y, z, speed] = stars[Math.floor(Math.random() * stars.length)]!;
            return [x!, y!, z!, speed!, Math.random(), random(glitter.from, glitter.to), random(...glitter.seconds), random(0.7, 1.35), random(-0.07, 0.07), random(-0.07, 0.07), 0];
          }).flat(),
        ),
        layout: LAYOUT,
      }),
  };
};

/** 한강 위로 폭죽이 터진다 */
export const createFireworks = async (gpu: Gpu): Promise<IScene> => {
  const post = new Post(gpu);
  const noiseProgram = gpu.program(CLOUD_NOISE);
  const starProgram = gpu.program(RIBBON, STAR_VERTEX);
  const cometProgram = gpu.program(RIBBON, COMET_VERTEX);
  const glitterProgram = gpu.program(GLITTER, GLITTER_VERTEX);
  const cometGlitterProgram = gpu.program(GLITTER, COMET_GLITTER_VERTEX);
  const flashProgram = gpu.program(FLASH, FLASH_VERTEX);
  const smokeProgram = gpu.program(SMOKE);
  const composeProgram = gpu.program(COMPOSE);
  await gpu.ready();
  const noise = gpu.volume(noiseProgram, 64);
  const shells = new Map((Object.keys(KINDS) as TKind[]).map(kind => [kind, makeShell(gpu, KINDS[kind])]));
  const flash = gpu.mesh({ mode: gpu.gl.TRIANGLE_STRIP, count: 4 });
  const cometSegments = 26;
  const comet = gpu.mesh({ mode: gpu.gl.TRIANGLE_STRIP, count: (cometSegments + 2) * 2, instanced: new Float32Array([0, 0, 0, 0, 0.37, 1, 0, 1, 0, 0, 0]), instancedLayout: LAYOUT });
  const cometGlitter = gpu.mesh({
    mode: gpu.gl.POINTS,
    vertices: new Float32Array(times(90, () => [0, 0, 0, 0, Math.random(), random(0, 0.92), random(0.2, 0.55), random(0.6, 1.2), random(-0.035, 0.035), random(-0.05, 0.02), 0]).flat()),
    layout: LAYOUT,
  });
  const show = SHOW.map(shell => ({ ...shell, x: shell.x + random(-0.02, 0.02), y: shell.kind === "mine" ? shell.y : shell.y + random(-0.015, 0.015), start: 0.5 + (shell.x - 0.5) * 0.45 + random(-0.05, 0.05), turn: TURNS[KINDS[shell.kind].turn]() }));

  let view: IView;
  let light: ITarget;
  let smokes: [ITarget, ITarget];
  let city: ITexture;
  let cityHeight = 0;
  let made: ITarget[] = [];
  let last = 0;

  const drawShells = (time: number, { width, visible, ratio }: IView) => {
    const unit = Math.min(width * 0.42, visible * 0.25);
    const water = visible * WATERLINE;
    const add = (mesh: Parameters<Gpu["draw"]>[3]) => ({ blend: "add", ...mesh }) as const;
    for (const { at, x, y, size, kind: name, from, to, ember = from, isSilent, isWide, start, turn } of show) {
      if (isWide && width < visible * 1.1) continue;
      const age = time - at;
      const kind = KINDS[name];
      const center = [x * width, y * visible, unit * size];
      const common: TUniforms = { u_view: [width, view.height], u_ratio: ratio };
      if (!isSilent && age > -CLIMB_SECONDS && age < 0.8) {
        const climb = { ...common, u_center: [0, 0, unit], u_path: [start * width, water, center[0]!, center[1]!], u_age: age + CLIMB_SECONDS, u_life: CLIMB_SECONDS, u_ember: [...EMBER, 0.85] };
        gpu.draw(cometProgram, light, { ...climb, u_segments: cometSegments, u_tail: 0.42, u_cool: 5.5, u_width: 1.05, u_power: 2.6, u_flash: 2, u_from: EMBER, u_to: EMBER, u_grain: 0.8, u_cap: 2 }, add({ mesh: comet }));
        gpu.draw(cometGlitterProgram, light, { ...climb, u_glitter: 3 }, add({ mesh: cometGlitter }));
      }
      if (age < 0 || age > kind.life * 1.12 + 5 / kind.cool) continue;
      const { ribbons, glitters } = shells.get(name)!;
      const flight = { ...common, u_center: center, u_turn: turn, u_age: age, u_life: kind.life, u_drag: kind.drag, u_fall: kind.fall, u_split: kind.split ?? 0, u_ember: [...ember, kind.ember] };
      if (age < 0.55) gpu.draw(flashProgram, light, { ...common, u_center: [center[0]!, center[1]!, center[2]! * 1.7], u_light: from.map(value => (0.3 + value * 0.7) * kind.flash * 0.4 * Math.exp(-age * 16)) }, add({ mesh: flash }));
      gpu.draw(starProgram, light, { ...flight, u_segments: kind.segments, u_tail: kind.tail, u_cool: kind.cool, u_width: kind.width, u_power: kind.power * (name === "heart" ? 1 + 1.1 * beatAt(age - 0.72) + 0.8 * beatAt(age - 0.98) : 1), u_flash: kind.flash, u_from: from, u_to: to, u_grain: kind.grain, u_cap: kind.cap }, add({ mesh: ribbons }));
      if (glitters) gpu.draw(glitterProgram, light, { ...flight, u_glitter: kind.glitter!.light }, add({ mesh: glitters }));
    }
  };

  return {
    duration: 8.9,
    stillAt: 4.75,
    resize: next => {
      const isSameSize = made.length > 0 && next.width === view.width && next.height === view.height && next.ratio === view.ratio;
      view = next;
      if (isSameSize) return;
      made.forEach(target => gpu.drop(target));
      const { width, height, ratio } = view;
      light = gpu.target(width * ratio, height * ratio, { levels: 7 });
      smokes = [gpu.target(width / 3, height / 3), gpu.target(width / 3, height / 3)];
      smokes.forEach(target => gpu.clear(target));
      made = [light, ...smokes];
      post.resize(light.width, light.height);
      if (city) gpu.gl.deleteTexture(city.texture);
      cityHeight = clamp(height * 0.155, 84, 138);
      city = gpu.imageTexture(drawSkyline(width, cityHeight, Math.max(ratio, 1.5)), true);
      // 첫 발이 터지는 순간 GPU가 셰이더를 마저 다듬느라 멈칫한다. 온갖 것이 함께 떠 있는 때를 보이기 전에 한 번 그려 둔다.
      drawShells(2, view);
    },
    render: (time, shade) => {
      const { width, height, visible } = view;
      gpu.clear(light);
      drawShells(time, view);
      gpu.mipmap(light);
      post.spread(light, 0);
      const step = clamp(time - last, 0, 0.05);
      last = time;
      gpu.draw(smokeProgram, smokes[1], { u_smoke: smokes[0], u_light: post.blurs[2]!, u_noise: noise, u_view: [width, height], u_time: time, u_step: step });
      smokes.reverse();
      const bloom = post.gather();
      gpu.draw(composeProgram, undefined, {
        ...post.finish({ exposure: 1.1, contrast: 1.18, saturation: 1.36, shade, sweep: [0, -1, 0.6] }),
        u_light: light,
        u_bloom: bloom,
        u_wide: post.blurs[Math.min(3, post.blurs.length - 1)]!,
        u_smoke: smokes[0],
        u_city: city,
        u_noise: noise,
        u_view: [width, height],
        u_water: visible * WATERLINE,
        u_cityHeight: cityHeight,
        u_time: time,
        u_stretch: STRETCH,
        u_ratio: view.ratio,
      });
    },
  };
};
