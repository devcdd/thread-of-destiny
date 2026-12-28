import type { Gpu, ITarget, TUniforms } from "@/features/chat/effects/gl/gpu";
import { Post } from "@/features/chat/effects/gl/post";
import { makeHeart } from "./heartMesh";
import { BACK, BLUR, BOKEH, BOKEH_VERTEX, COPY, HEART, HEART_VERTEX, SPARK, SPARK_VERTEX, THREAD, THREAD_VERTEX } from "./heartsShaders";
import { beatAt, HeartWorld, makeBody, MATERIAL, MEET, PINK, PULL, RED, ROSE, type IHeart, type IThread } from "./heartWorld";
import { lerp, random, smooth, times, type IScene, type IView } from "./scene";

const HEART_FLOATS = 24;
/** 실의 점 사이를 몇 칸으로 더 나눠 곡선으로 그릴지 */
const FINE = 3;
const THREAD_FLOATS = 7;
/** 하트 크기에 견준 실의 굵기 */
const THREAD_WIDTH = 0.0215;
const FAR_AWAY = [0, 0, -9000, 1];

/** 하트마다 가까운 하트 둘을 함께 담는다. 서로 가리고 비치는 것을 계산할 때 쓴다 */
const writeHearts = (data: Float32Array, hearts: readonly IHeart[], neighbors: readonly IHeart[]) =>
  hearts.forEach((heart, index) => {
    const near = neighbors
      .filter(other => other !== heart)
      .map(other => ({ other, gap: Math.hypot(other.at[0] - heart.at[0], other.at[1] - heart.at[1], other.at[2] - heart.at[2]) - other.radius }))
      .sort((a, b) => a.gap - b.gap)
      .slice(0, 2)
      .map(({ other }) => [...other.at, other.radius]);
    data.set([...heart.at, heart.radius, ...heart.turn, heart.squash, ...heart.axis, 0, ...heart.color, heart.material, ...(near[0] ?? FAR_AWAY), ...(near[1] ?? FAR_AWAY)], index * HEART_FLOATS);
  });

/** 네 점 가운데 b와 c 사이를 지나는 부드러운 곡선 */
const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

/** 실 하나를 띠로 만들어 rows에 덧붙이고 길이를 돌려준다 */
const writeThread = (rows: number[], { points }: IThread, start: number, width: number) => {
  const nodes = points.length / 3;
  const at = (index: number, axis: number) => points[Math.min(nodes - 1, Math.max(0, index)) * 3 + axis]!;
  const line = times((nodes - 1) * FINE + 1, step => {
    const index = Math.min(Math.floor(step / FINE), nodes - 2);
    const t = step / FINE - index;
    return [0, 1, 2].map(axis => curve(at(index - 1, axis), at(index, axis), at(index + 1, axis), at(index + 2, axis), t)) as [number, number, number];
  });
  let along = 0;
  line.forEach(([x, y, z], index) => {
    const [before, after] = [line[Math.max(0, index - 1)]!, line[Math.min(line.length - 1, index + 1)]!];
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dx, dy) || 1;
    if (index > 0) along += Math.hypot(x - before[0], y - before[1], z - before[2]);
    const [px, py] = [-dy / length, dx / length];
    const pair = [-1, 1].map(side => [x + px * side * width, y + py * side * width, z, px, py, side, start + along]);
    // 앞 실의 끝과 이 실의 시작을 넓이가 0인 삼각형으로 건너뛴다.
    if (index === 0 && rows.length > 0) rows.push(...rows.slice(-THREAD_FLOATS), ...pair[0]!);
    rows.push(...pair[0]!, ...pair[1]!);
  });
  return along;
};

/** 붉은 실로 이어진 하트들이 떠오르고, 실이 두 하트를 끌어당겨 만나게 한다 */
export const createHearts = async (gpu: Gpu): Promise<IScene> => {
  const { gl } = gpu;
  const post = new Post(gpu, { isVivid: true });
  const backProgram = gpu.program(BACK);
  const bokehProgram = gpu.program(BOKEH, BOKEH_VERTEX);
  const heartProgram = gpu.program(HEART, HEART_VERTEX);
  const threadProgram = gpu.program(THREAD, THREAD_VERTEX);
  const sparkProgram = gpu.program(SPARK, SPARK_VERTEX);
  const blurProgram = gpu.program(BLUR);
  const copyProgram = gpu.program(COPY);
  await gpu.ready();

  const makeLayer = (rings: number, turns: number, most: number) => {
    const data = new Float32Array(most * HEART_FLOATS);
    const layout = [
      [0, 3],
      [1, 3],
    ] as const;
    const instancedLayout = [2, 3, 4, 5, 6, 7].map(location => [location, 4] as const);
    return { data, mesh: gpu.mesh({ ...makeHeart(rings, turns), layout, instanced: data, instancedLayout, isDynamic: true }) };
  };
  // 크게 보이는 하트만 잘게 나눈다.
  const heroes = makeLayer(56, 104, 2);
  const smalls = makeLayer(26, 48, 36);
  const crumbs = makeLayer(12, 24, 40);
  const closes = makeLayer(28, 48, 4);

  const pointLayout = [
    [0, 4],
    [1, 3],
  ] as const;
  const bokeh = gpu.mesh({
    mode: gl.POINTS,
    vertices: new Float32Array(times(46, () => [Math.random(), Math.random(), random(12, 84), random(0.02, 0.1), random(0.5, 1.6), random(0.5, 1.6), Math.random()]).flat()),
    layout: pointLayout,
  });
  const sparks = gpu.mesh({
    mode: gl.POINTS,
    vertices: new Float32Array([
      ...times(44, () => [Math.random(), Math.random(), random(12, 30), random(0.5, 1.5), random(0.5, 1.5), random(1.2, 2.8), Math.random()]).flat(),
      ...times(40, () => [random(0.2, 0.62), 0, random(10, 28), random(0.8, 2), -1, random(1, 3), Math.random()]).flat(),
    ]),
    layout: pointLayout,
  });

  let view: IView | undefined;
  let world: HeartWorld;
  let far: { body: IHeart; from: number }[] = [];
  let near: { body: IHeart; from: number; sway: number }[] = [];
  let threads: ReturnType<Gpu["mesh"]>;
  let scene: ITarget;
  let backs: readonly [ITarget, ITarget];
  let fronts: readonly [ITarget, ITarget];
  let made: ITarget[] = [];

  const writeThreads = () => {
    const rows: number[] = [];
    // 빛은 첫 번째 실에만 흐른다. 나머지 실은 거리를 멀찍이 띄워 둔다.
    const lengths = world.threads.map((thread, index) => writeThread(rows, thread, index * 4000, world.hero * THREAD_WIDTH));
    return { rows: new Float32Array(rows), length: lengths[0]! };
  };

  const scatter = ({ width, visible }: IView) => {
    const unit = Math.min(width, visible * 0.62);
    world = new HeartWorld(width, visible);
    far = times(16, index => {
      const x = (((index * 0.618) % 1) - 0.5) * width * 1.2;
      return { body: makeBody([x, 0, -300], unit * random(0.03, 0.062), [index % 3 ? ROSE : PINK, MATERIAL.candy]), from: random(-0.65, 0.6) };
    });
    // 바로 앞을 지나가는 흐린 하트. 두 하트가 만나는 동안에는 지나가지 않게 때를 맞춘다.
    near = [
      { body: makeBody([-width * 0.42, 0, 260], unit * 0.22, [ROSE, MATERIAL.candy]), from: -0.36, sway: 0.4 },
      { body: makeBody([width * 0.45, 0, 260], unit * 0.19, [PINK, MATERIAL.candy]), from: -1.95, sway: 1.9 },
      { body: makeBody([-width * 0.38, 0, 300], unit * 0.16, [RED, MATERIAL.candy]), from: -2.35, sway: 3.1 },
    ];
  };

  /** 흐리기를 여러 번 겹쳐 초점이 나간 모습을 만든다. 결과는 앞의 버퍼에 남는다 */
  const blur = ([image, spare]: readonly [ITarget, ITarget], rounds: readonly number[]) => {
    for (const reach of rounds) {
      gpu.draw(blurProgram, spare, { u_image: image, u_way: [reach / image.width, 0] });
      gpu.draw(blurProgram, image, { u_image: spare, u_way: [0, reach / image.height] });
    }
  };

  const drawHearts = (target: ITarget, { mesh, data }: ReturnType<typeof makeLayer>, hearts: readonly IHeart[], uniforms: TUniforms, neighbors: readonly IHeart[] = []) => {
    if (hearts.length === 0) return;
    writeHearts(data, hearts, neighbors);
    mesh.update(data);
    mesh.instances = hearts.length;
    gpu.draw(heartProgram, target, uniforms, { mesh, hasDepth: true });
  };

  return {
    duration: 7.6,
    stillAt: 4.1,
    resize: next => {
      const before = view;
      view = next;
      const { width, height, ratio } = next;
      if (before?.width === width && before.height === height && before.ratio === ratio) return;
      made.forEach(target => gpu.drop(target));
      scene = gpu.target(width * ratio, height * ratio, { samples: 4, hasDepth: true });
      backs = [gpu.target(width / 2, height / 2, { hasDepth: true }), gpu.target(width / 2, height / 2)];
      fronts = [gpu.target(width / 3, height / 3, { hasDepth: true }), gpu.target(width / 3, height / 3)];
      made = [scene, ...backs, ...fronts];
      post.resize(scene.width, scene.height);
      // 키보드가 오르내려 높이만 바뀌었으면 떠 있던 하트를 그대로 둔다.
      if (before?.width === width) return;
      scatter(next);
      threads = gpu.mesh({
        mode: gl.TRIANGLE_STRIP,
        vertices: writeThreads().rows,
        layout: [
          [0, 3],
          [1, 4],
        ],
        isDynamic: true,
      });
    },
    render: (time, shade) => {
      if (!view) return;
      const { width, height, visible, ratio } = view;
      world.advance(time);
      const [left, right] = world.hearts as [IHeart, IHeart];
      const rise = 1.4 * smooth(5.5, 7.6, time);
      const space = { u_view: [width, height], u_middle: [width / 2, visible / 2] };
      const mood = {
        ...space,
        u_meet: [width / 2 + (left.at[0] + right.at[0]) / 2, visible / 2 - (left.at[1] + right.at[1]) / 2],
        u_time: time,
        u_pulse: time - MEET,
        u_beat: beatAt(time),
        u_rise: rise,
      };

      for (const { body, from } of far) {
        body.at[1] = visible * (from + 0.42 * smooth(0, 2.6, time) + time * 0.035 * body.lift + rise * 0.6);
        body.turn[0] = Math.sin(time * 0.7 + body.seed) * 0.7;
        body.turn[2] = Math.sin(time * 0.5 + body.seed * 2) * 0.35;
      }
      for (const { body, from, sway } of near) {
        body.at[1] = visible * (from + 0.36 * time + rise * 0.5);
        body.turn[0] = Math.sin(time * 0.5 + sway) * 0.5;
        body.turn[2] = Math.sin(time * 0.4 + sway) * 0.4;
      }

      const [back] = backs;
      gpu.clear(back, true);
      gpu.draw(backProgram, back, mood);
      drawHearts(
        back,
        crumbs,
        far.map(({ body }) => body),
        { ...space, u_back: backs[1], u_haze: 0.12 },
      );
      gpu.resolve(back);
      blur(backs, [1, 1.6]);
      gpu.draw(bokehProgram, back, { ...mood, u_ratio: back.width / width }, { blend: "add", mesh: bokeh });

      const [front] = fronts;
      gpu.clear(front, true);
      drawHearts(
        front,
        closes,
        near.map(({ body }) => body),
        { ...space, u_back: back, u_haze: 0.25 },
      );
      gpu.resolve(front);
      blur(fronts, [1, 1.6]);

      const air = { ...space, u_back: back, u_haze: 0 };
      const thread = writeThreads();
      threads.update(thread.rows);
      gpu.clear(scene, true);
      drawHearts(scene, heroes, world.hearts.slice(0, 2), air, world.hearts);
      drawHearts(scene, smalls, world.hearts.slice(2), air, world.hearts);
      drawHearts(scene, crumbs, world.bits, air);
      const flow = [lerp(-30, thread.length / 2, smooth(1.55, PULL + 0.15, time)), smooth(1.5, 1.8, time) * (1 - smooth(PULL + 0.1, PULL + 0.6, time)), thread.length];
      gpu.draw(threadProgram, scene, { ...space, u_flow: flow }, { mesh: threads, hasDepth: true });
      gpu.resolve(scene);
      const flat = { ...scene, multisample: undefined };
      gpu.draw(copyProgram, flat, { u_image: back }, { blend: "under" });
      gpu.draw(sparkProgram, flat, { ...mood, u_ratio: ratio }, { blend: "add", mesh: sparks });
      gpu.draw(copyProgram, flat, { u_image: front }, { blend: "over" });
      post.render(flat, { exposure: 1, bloom: 0.055, threshold: 1.1, contrast: 1.06, saturation: 1.06, vignette: 0.35, shade, sweep: [0, 1, 0.7] });
    },
  };
};
