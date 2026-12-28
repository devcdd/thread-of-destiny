import type { TChatEffect } from "./chatEffects";

/** 효과 하나의 그림. 지난 시간(초)만으로 그려서 프레임이 빠져도 움직임이 느려지거나 어긋나지 않는다 */
export interface IScene {
  /** 초 */
  duration: number;
  /** 움직임 줄이기를 켠 기기에 한 장만 보여 줄 때의 시각(초) */
  stillAt: number;
  draw: (ctx: CanvasRenderingContext2D, time: number) => void;
}

type TRgb = readonly [number, number, number];

const TAU = Math.PI * 2;
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, ratio: number) => from + (to - from) * ratio;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]!;
const times = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, index) => make(index));
const easeOut = (ratio: number) => 1 - (1 - clamp(ratio)) ** 3;
const easeInOut = (ratio: number) => {
  const x = clamp(ratio);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};
const smooth = (from: number, to: number, value: number) => {
  const x = clamp((value - from) / (to - from));
  return x * x * (3 - 2 * x);
};
/** 처음과 끝에서 서서히 나타나고 사라지는 정도 */
const envelope = (time: number, duration: number, fadeIn: number, fadeOut: number) => smooth(0, fadeIn, time) * (1 - smooth(duration - fadeOut, duration, time));
const rgba = ([r, g, b]: TRgb, alpha: number) => `rgba(${r},${g},${b},${alpha})`;

const canvasOf = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx);
  return canvas;
};

/** 가운데가 밝고 가장자리로 번지는 빛. 입자마다 그러데이션을 새로 만들면 느려서 그림으로 떠 둔다 */
const glowSprite = (color: TRgb, core = 0.12) =>
  canvasOf(128, 128, ctx => {
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(core, rgba(color, 0.95));
    glow.addColorStop(0.35, rgba(color, 0.28));
    glow.addColorStop(0.7, rgba(color, 0.06));
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
  });

/** 색이 하얗게 타지 않는 부드러운 빛무리 */
const haloSprite = (color: TRgb) =>
  canvasOf(256, 256, ctx => {
    const halo = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    halo.addColorStop(0, rgba(color, 0.85));
    halo.addColorStop(0.25, rgba(color, 0.38));
    halo.addColorStop(0.55, rgba(color, 0.11));
    halo.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 256, 256);
  });

const stamp = (ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, size: number, alpha: number) => {
  if (alpha <= 0.004 || size <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
};

/** 솜뭉치를 겹쳐 만든 구름. 아래는 평평하고 위는 둥글다 */
const cloudSprite = (color: TRgb, alpha: number) =>
  canvasOf(480, 200, ctx => {
    for (let index = 0; index < 34; index += 1) {
      const across = random(-1, 1);
      const x = 240 + across * 165;
      const y = 132 - Math.random() * 62 * (1 - across * across);
      const radius = random(28, 62) * (1 - Math.abs(across) * 0.45);
      const puff = ctx.createRadialGradient(x, y, 0, x, y, radius);
      puff.addColorStop(0, rgba(color, alpha));
      puff.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = puff;
      ctx.fillRect(0, 0, 480, 200);
    }
  });

const heartPath = (ctx: CanvasRenderingContext2D, size: number) => {
  ctx.beginPath();
  ctx.moveTo(0, size * 0.38);
  ctx.bezierCurveTo(-size * 0.62, -size * 0.02, -size * 0.46, -size * 0.5, -size * 0.2, -size * 0.44);
  ctx.bezierCurveTo(-size * 0.09, -size * 0.42, -size * 0.02, -size * 0.34, 0, -size * 0.24);
  ctx.bezierCurveTo(size * 0.02, -size * 0.34, size * 0.09, -size * 0.42, size * 0.2, -size * 0.44);
  ctx.bezierCurveTo(size * 0.46, -size * 0.5, size * 0.62, -size * 0.02, 0, size * 0.38);
  ctx.closePath();
};

const FIREWORK_COLORS: readonly TRgb[] = [
  [255, 196, 92],
  [255, 107, 129],
  [120, 200, 255],
  [186, 140, 255],
  [126, 240, 178],
  [255, 150, 90],
];

const fireworks = (width: number, height: number): IScene => {
  const duration = 6.2;
  const unit = Math.min(width, height * 0.75);
  const drag = 1.5;
  const gravity = unit * 0.2;
  const sprites = new Map(FIREWORK_COLORS.map(color => [color, glowSprite(color)]));
  const ember = glowSprite([255, 214, 150]);
  const launches = [0.05, 0.55, 1.05, 1.35, 1.95, 2.35, 2.55, 2.75];
  const shells = launches.map((launch, index) => {
    const isFinale = index >= launches.length - 3;
    // 앞의 둘은 좌우로 나누고 가운데에 하트를 터뜨린다. 마지막 셋은 한꺼번에 넓게 터진다.
    const across = isFinale ? [0.24, 0.5, 0.76][index - launches.length + 3]! : [0.3, 0.7, 0.5, 0.22, 0.78][index]!;
    const isHeart = index === 2;
    const color = isHeart ? FIREWORK_COLORS[1]! : FIREWORK_COLORS[index % FIREWORK_COLORS.length]!;
    const accent = pick(FIREWORK_COLORS);
    const speed = unit * (isHeart ? 0.95 : random(0.86, 1.2));
    const particles = times(isHeart ? 96 : 118, at => {
      if (isHeart) {
        const angle = (at / 96) * TAU;
        const x = 16 * Math.sin(angle) ** 3;
        const y = -(13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle));
        return { vx: (x / 17) * speed, vy: (y / 17) * speed, life: random(1.7, 2.1), size: random(0.9, 1.2), color, twinkle: random(0, TAU) };
      }
      // 공처럼 고르게 퍼진 방향을 화면에 눌러 담아서, 납작한 고리가 아니라 둥근 꽃으로 보인다.
      const z = 1 - (2 * (at + 0.5)) / 118;
      const angle = at * 2.39996;
      const ring = Math.sqrt(1 - z * z) * random(0.88, 1.06);
      return {
        vx: Math.cos(angle) * ring * speed,
        vy: Math.sin(angle) * ring * speed,
        life: random(1.3, 2.3),
        size: random(0.7, 1.25),
        color: at % 5 === 0 ? accent : color,
        twinkle: random(0, TAU),
      };
    });
    return { launch, burst: launch + 0.8, fromX: width * lerp(across, 0.5, 0.35), x: width * across + random(-0.03, 0.03) * width, y: height * (isHeart ? 0.3 : random(0.18, 0.4)), color, particles };
  });
  const place = (origin: { x: number; y: number }, particle: { vx: number; vy: number }, age: number) => {
    const travelled = (1 - Math.exp(-drag * age)) / drag;
    return { x: origin.x + particle.vx * travelled, y: origin.y + particle.vy * travelled + (gravity * (age - travelled)) / drag };
  };
  return {
    duration,
    stillAt: 3.75,
    draw: (ctx, time) => {
      const shade = envelope(time, duration, 0.45, 1.1);
      const night = ctx.createLinearGradient(0, 0, 0, height);
      night.addColorStop(0, `rgba(8,9,34,${0.94 * shade})`);
      night.addColorStop(1, `rgba(34,22,66,${0.86 * shade})`);
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const shell of shells) {
        const sprite = sprites.get(shell.color)!;
        if (time > shell.launch && time < shell.burst) {
          const at = (moment: number) => {
            const ratio = easeOut((moment - shell.launch) / (shell.burst - shell.launch));
            return { x: lerp(shell.fromX, shell.x, ratio) + Math.sin(moment * 22) * 1.6, y: lerp(height + 20, shell.y, ratio) };
          };
          const head = at(time);
          for (let step = 0; step < 12; step += 1) {
            const [from, to] = [at(Math.max(shell.launch, time - step * 0.015)), at(Math.max(shell.launch, time - (step + 1) * 0.015))];
            const left = 1 - step / 12;
            ctx.globalAlpha = 0.8 * left ** 1.6;
            ctx.strokeStyle = "rgb(255,206,140)";
            ctx.lineWidth = 0.6 + 2.6 * left;
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.stroke();
          }
          stamp(ctx, ember, head.x, head.y, 26, 0.95);
        }
        const age = time - shell.burst;
        if (age < 0 || age > 2.4) continue;
        stamp(ctx, sprite, shell.x, shell.y, unit * (0.7 + age * 1.6), 0.95 * (1 - smooth(0, 0.32, age)));
        for (const particle of shell.particles) {
          const left = 1 - age / particle.life;
          if (left <= 0) continue;
          const head = place(shell, particle, age);
          const tail = place(shell, particle, Math.max(0, age - 0.11));
          // 꺼지기 전에는 빛이 깜빡인다.
          const flicker = left < 0.45 ? 0.55 + 0.45 * Math.sin(time * 34 + particle.twinkle) : 1;
          const light = smooth(0, 0.55, left) * flicker;
          ctx.globalAlpha = light * 0.7;
          ctx.strokeStyle = rgba(particle.color, 1);
          ctx.lineWidth = particle.size * 1.7 * (0.35 + left * 0.65);
          ctx.beginPath();
          ctx.moveTo(tail.x, tail.y);
          ctx.lineTo(head.x, head.y);
          ctx.stroke();
          stamp(ctx, sprites.get(particle.color)!, head.x, head.y, particle.size * (8 + left * 9), light);
        }
      }
    },
  };
};

const moonSprite = (radius: number) =>
  canvasOf(radius * 2 + 8, radius * 2 + 8, ctx => {
    const center = radius + 4;
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, TAU);
    ctx.clip();
    const surface = ctx.createRadialGradient(center - radius * 0.32, center - radius * 0.34, radius * 0.1, center, center, radius * 1.12);
    surface.addColorStop(0, "#fffdf2");
    surface.addColorStop(0.55, "#fbeec4");
    surface.addColorStop(1, "#dcbf82");
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, radius * 2 + 8, radius * 2 + 8);
    // 큰 얼룩은 바다, 작은 것은 구덩이다. 자리를 고정해서 언제 봐도 같은 달이다.
    for (const [x, y, size, alpha] of [
      [-0.3, -0.22, 0.4, 0.26],
      [0.16, -0.38, 0.22, 0.17],
      [0.3, 0.08, 0.3, 0.17],
      [-0.12, 0.34, 0.24, 0.15],
      [-0.52, 0.2, 0.17, 0.15],
    ] as const) {
      const sea = ctx.createRadialGradient(center + x * radius, center + y * radius, 0, center + x * radius, center + y * radius, size * radius);
      sea.addColorStop(0, `rgba(158,128,78,${alpha})`);
      sea.addColorStop(0.7, `rgba(158,128,78,${alpha * 0.75})`);
      sea.addColorStop(1, "rgba(158,128,78,0)");
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, radius * 2 + 8, radius * 2 + 8);
    }
    for (const [x, y, size] of [
      [-0.05, -0.62, 0.07],
      [0.52, -0.3, 0.09],
      [0.05, 0.05, 0.06],
      [0.42, 0.48, 0.1],
      [-0.34, 0.6, 0.08],
      [-0.66, -0.16, 0.06],
    ] as const) {
      const [cx, cy, r] = [center + x * radius, center + y * radius, size * radius];
      ctx.fillStyle = "rgba(150,118,70,0.2)";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,252,236,0.55)";
      ctx.lineWidth = Math.max(1, r * 0.16);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0.1, 1.9);
      ctx.stroke();
    }
    const rim = ctx.createRadialGradient(center - radius * 0.18, center - radius * 0.18, radius * 0.62, center, center, radius * 1.04);
    rim.addColorStop(0, "rgba(70,50,90,0)");
    rim.addColorStop(1, "rgba(112,72,74,0.42)");
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, radius * 2 + 8, radius * 2 + 8);
  });

const moon = (width: number, height: number, ratio: number): IScene => {
  const duration = 7;
  const radius = Math.min(width * 0.2, height * 0.13, 110);
  const face = moonSprite(radius * ratio);
  const halo = haloSprite([255, 236, 184]);
  const star = glowSprite([190, 212, 255], 0.08);
  const cloud = cloudSprite([176, 186, 232], 0.14);
  const stars = times(Math.round(clamp((width * height) / 3400, 70, 170)), () => ({
    x: Math.random() * width,
    y: Math.random() ** 1.3 * height * 0.86,
    size: random(2, 6.5) * (Math.random() < 0.08 ? 2.3 : 1),
    speed: random(1.2, 3.4),
    phase: random(0, TAU),
    delay: random(0, 1.5),
  }));
  const clouds = times(5, index => ({ x: random(-0.25, 0.95) * width, y: height * (0.27 + index * 0.075), scale: random(0.75, 1.3), speed: random(9, 20) * (index % 2 ? 1 : -1), alpha: random(0.5, 0.95) }));
  const meteors = [
    { at: 2.7, x: 0.88, y: 0.1, length: 0.5 },
    { at: 4.3, x: 0.5, y: 0.06, length: 0.36 },
  ];
  return {
    duration,
    stillAt: 4,
    draw: (ctx, time) => {
      const shade = envelope(time, duration, 0.9, 1.2);
      const rise = easeOut(time / 3.1);
      const x = width * lerp(0.3, 0.5, rise);
      const y = lerp(height + radius * 1.6, height * 0.3, rise);
      const night = ctx.createLinearGradient(0, 0, 0, height);
      night.addColorStop(0, `rgba(9,13,42,${0.93 * shade})`);
      night.addColorStop(0.55, `rgba(28,33,82,${0.88 * shade})`);
      night.addColorStop(1, `rgba(74,62,118,${0.7 * shade})`);
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, width, height);

      ctx.globalCompositeOperation = "lighter";
      for (const point of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(time * point.speed + point.phase);
        // 달빛 가까이의 별은 흐려진다.
        const washed = smooth(radius * 1.1, radius * 2.8, Math.hypot(point.x - x, point.y - y));
        stamp(ctx, star, point.x, point.y, point.size * 2.2, shade * smooth(point.delay, point.delay + 0.9, time) * twinkle * washed);
      }
      for (const meteor of meteors) {
        const age = (time - meteor.at) / 0.75;
        if (age <= 0 || age >= 1) continue;
        const reach = width * meteor.length;
        const headX = width * meteor.x - reach * easeOut(age);
        const headY = height * meteor.y + reach * 0.55 * easeOut(age);
        const tail = reach * 0.42 * Math.sin(age * Math.PI);
        const trail = ctx.createLinearGradient(headX, headY, headX + tail, headY - tail * 0.55);
        trail.addColorStop(0, `rgba(236,243,255,${0.95 * shade * (1 - age)})`);
        trail.addColorStop(1, "rgba(180,205,255,0)");
        ctx.globalAlpha = 1;
        ctx.strokeStyle = trail;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(headX, headY);
        ctx.lineTo(headX + tail, headY - tail * 0.55);
        ctx.stroke();
        stamp(ctx, star, headX, headY, 16, shade * (1 - age));
      }
      const breath = 1 + Math.sin(time * 1.5) * 0.035;
      stamp(ctx, halo, x, y, radius * 8.4 * breath, 0.5 * shade);
      stamp(ctx, halo, x, y, radius * 4.2 * breath, 0.62 * shade);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = shade;
      ctx.drawImage(face, x - radius, y - radius, radius * 2, radius * 2);
      for (const puff of clouds) {
        const cloudWidth = Math.min(width, 620) * 0.8 * puff.scale;
        ctx.globalAlpha = shade * puff.alpha * smooth(0.6, 2.2, time);
        ctx.drawImage(cloud, puff.x + puff.speed * time - cloudWidth * 0.2, puff.y, cloudWidth, cloudWidth * 0.42);
      }
    },
  };
};

const sun = (width: number, height: number): IScene => {
  const duration = 6.6;
  const radius = Math.min(width * 0.19, height * 0.12, 104);
  const reach = Math.hypot(width, height);
  const halo = haloSprite([255, 206, 116]);
  const mote = glowSprite([255, 214, 130]);
  const cloud = cloudSprite([255, 246, 232], 0.2);
  // 위로만 비치는 빛줄기. 굵기를 섞어 겹쳐서 돌아가도 바퀴살처럼 보이지 않는다.
  const rays = times(22, index => ({ angle: (index / 22) * TAU + random(-0.09, 0.09), spread: random(0.035, 0.105), speed: index % 2 ? 0.05 : -0.035, alpha: random(0.12, 0.3), phase: random(0, TAU) }));
  const motes = times(46, () => ({ x: Math.random() * width, y: random(0.25, 1.1) * height, size: random(5, 17), drift: random(18, 62), sway: random(8, 26), phase: random(0, TAU), delay: random(0.5, 2.2) }));
  const clouds = times(6, index => ({ x: random(-0.3, 0.9) * width, y: height * random(0.4, 0.68), scale: random(0.8, 1.45), speed: random(8, 19) * (index % 2 ? 1 : -1), alpha: random(0.55, 1) }));
  return {
    duration,
    stillAt: 3.6,
    draw: (ctx, time) => {
      const shade = envelope(time, duration, 0.8, 1.2);
      const rise = easeInOut(time / 3.4);
      const x = width * 0.5;
      const y = lerp(height + radius * 1.4, height * 0.36, rise);
      const warm = smooth(0.4, 3, time);
      const mix = (from: TRgb, to: TRgb, alpha: number) => rgba([Math.round(lerp(from[0], to[0], warm)), Math.round(lerp(from[1], to[1], warm)), Math.round(lerp(from[2], to[2], warm))], alpha * shade);
      const dawn = ctx.createLinearGradient(0, 0, 0, height);
      dawn.addColorStop(0, mix([64, 66, 130], [118, 188, 236], 0.88));
      dawn.addColorStop(0.45, mix([190, 104, 142], [255, 214, 158], 0.88));
      dawn.addColorStop(1, mix([255, 142, 98], [255, 236, 190], 0.84));
      ctx.fillStyle = dawn;
      ctx.fillRect(0, 0, width, height);

      const light = shade * smooth(0.9, 2.8, time);
      const beam = ctx.createRadialGradient(x, y, radius * 0.7, x, y, reach * 0.72);
      beam.addColorStop(0, "rgba(255,248,214,1)");
      beam.addColorStop(0.4, "rgba(255,232,168,0.42)");
      beam.addColorStop(1, "rgba(255,226,160,0)");
      ctx.fillStyle = beam;
      for (const ray of rays) {
        const angle = ray.angle + time * ray.speed;
        const spread = ray.spread * (1 + 0.25 * Math.sin(time * 1.3 + ray.phase));
        ctx.globalAlpha = light * ray.alpha * (0.75 + 0.25 * Math.sin(time * 1.7 + ray.phase));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle - spread) * reach, y + Math.sin(angle - spread) * reach);
        ctx.lineTo(x + Math.cos(angle + spread) * reach, y + Math.sin(angle + spread) * reach);
        ctx.closePath();
        ctx.fill();
      }
      const breath = 1 + Math.sin(time * 1.9) * 0.03;
      stamp(ctx, halo, x, y, radius * 9.5 * breath, 0.7 * shade);
      stamp(ctx, halo, x, y, radius * 4.6 * breath, 0.95 * shade);
      const disc = ctx.createRadialGradient(x, y - radius * 0.2, 0, x, y, radius);
      disc.addColorStop(0, "#fffef4");
      disc.addColorStop(0.55, "#fff0b4");
      disc.addColorStop(0.92, "#ffd06a");
      disc.addColorStop(1, "rgba(255,200,92,0)");
      ctx.globalAlpha = shade;
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();
      for (const puff of clouds) {
        const cloudWidth = Math.min(width, 640) * 0.85 * puff.scale;
        ctx.globalAlpha = shade * puff.alpha * smooth(0.4, 2, time);
        ctx.drawImage(cloud, puff.x + puff.speed * time - cloudWidth * 0.15, puff.y, cloudWidth, cloudWidth * 0.42);
      }
      ctx.globalCompositeOperation = "lighter";
      for (const point of motes) {
        const age = time - point.delay;
        if (age < 0) continue;
        const alpha = smooth(0, 0.9, age) * (0.45 + 0.35 * Math.sin(time * 2.4 + point.phase));
        stamp(ctx, mote, point.x + Math.sin(time * 0.9 + point.phase) * point.sway, point.y - age * point.drift, point.size, shade * alpha);
      }
    },
  };
};

const HEART_COLORS: readonly { light: string; base: string; deep: string }[] = [
  { light: "#ffb3c1", base: "#ff5d7e", deep: "#d92f56" },
  { light: "#ffc9d6", base: "#ff85a3", deep: "#e8537a" },
  { light: "#ffa69a", base: "#f4574f", deep: "#c4322f" },
  { light: "#ffdbe6", base: "#ffabc4", deep: "#ee7a9d" },
];

const heartSprite = ({ light, base, deep }: (typeof HEART_COLORS)[number], blur: number) =>
  canvasOf(220, 220, ctx => {
    ctx.translate(110, 114);
    // 사파리는 ctx.filter를 몰라서 흐린 하트는 화면 밖에 그린 하트의 그림자만 남긴다.
    if (blur > 0) {
      ctx.shadowColor = base;
      ctx.shadowBlur = blur;
      ctx.shadowOffsetX = 1000;
      ctx.translate(-1000, 0);
      heartPath(ctx, 140);
      ctx.fill();
      return;
    }
    ctx.shadowColor = "rgba(190,30,80,0.38)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    const body = ctx.createRadialGradient(-34, -48, 6, 0, -6, 108);
    body.addColorStop(0, light);
    body.addColorStop(0.42, base);
    body.addColorStop(1, deep);
    ctx.fillStyle = body;
    heartPath(ctx, 160);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.save();
    heartPath(ctx, 160);
    ctx.clip();
    const rim = ctx.createRadialGradient(0, -14, 52, 0, -10, 96);
    rim.addColorStop(0, "rgba(255,255,255,0)");
    rim.addColorStop(1, "rgba(255,214,226,0.4)");
    ctx.fillStyle = rim;
    ctx.fillRect(-110, -110, 220, 220);
    ctx.restore();
    ctx.translate(-35, -44);
    ctx.rotate(-0.62);
    const shine = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
    shine.addColorStop(0, "rgba(255,255,255,0.92)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    ctx.scale(1, 0.55);
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, TAU);
    ctx.fill();
  });

const hearts = (width: number, height: number): IScene => {
  const duration = 6.6;
  const unit = clamp(Math.min(width, height) / 390, 0.85, 1.5);
  const sharp = HEART_COLORS.map(color => heartSprite(color, 0));
  const soft = HEART_COLORS.map(color => heartSprite(color, 22));
  const spark = glowSprite([255, 190, 212]);
  const count = Math.round(clamp(width / 7, 54, 96));
  // 멀리 있는 것부터 그려야 가까운 하트가 앞을 가린다.
  const flock = times(count, index => {
    const depth = index / (count - 1);
    // 맨 앞의 몇 개는 카메라에 바짝 붙은 것처럼 크고 흐리다.
    const isNear = depth > 0.94;
    return {
      sprite: (isNear || depth < 0.24 ? soft : sharp)[Math.floor(Math.random() * HEART_COLORS.length)]!,
      x: random(-0.02, 1.02) * width,
      size: (isNear ? random(120, 170) : lerp(20, 82, depth ** 1.4) * random(0.85, 1.2)) * unit,
      alpha: isNear ? 0.5 : lerp(0.55, 1, depth),
      delay: random(0, 3.2),
      travel: random(2.7, 3.6) - depth * 0.6,
      sway: random(12, 38) * unit,
      swaySpeed: random(1.3, 2.4),
      phase: random(0, TAU),
      tilt: random(0.12, 0.34),
      fadeAt: random(0.62, 0.92),
    };
  });
  const sparks = times(54, () => ({ x: Math.random() * width, delay: random(0.1, 3), travel: random(2, 3.4), size: random(5, 15) * unit, phase: random(0, TAU), top: random(0.05, 0.6) }));
  return {
    duration,
    stillAt: 2.6,
    draw: (ctx, time) => {
      const shade = envelope(time, duration, 0.6, 1.2);
      const blush = ctx.createRadialGradient(width / 2, height * 1.05, 0, width / 2, height * 1.05, Math.hypot(width, height));
      blush.addColorStop(0, `rgba(255,122,158,${0.42 * shade})`);
      blush.addColorStop(0.55, `rgba(255,160,186,${0.2 * shade})`);
      blush.addColorStop(1, "rgba(255,190,206,0)");
      ctx.fillStyle = blush;
      ctx.fillRect(0, 0, width, height);
      for (const heart of flock) {
        const ratio = (time - heart.delay) / heart.travel;
        if (ratio <= 0 || ratio >= 1) continue;
        // 물속의 거품처럼 천천히 떠올라 점점 빨라진다.
        const y = lerp(height + heart.size, -heart.size, ratio ** 1.18);
        const swing = Math.sin(time * heart.swaySpeed + heart.phase);
        const fade = 1 - smooth(heart.fadeAt, 1, ratio);
        const scale = heart.size * (0.55 + 0.45 * easeOut(ratio * 4)) * (1 + 0.05 * Math.sin(time * 6 + heart.phase)) * (1 + (1 - fade) * 0.35);
        ctx.save();
        ctx.translate(heart.x + swing * heart.sway * (0.4 + ratio), y);
        ctx.rotate(Math.cos(time * heart.swaySpeed + heart.phase) * heart.tilt);
        // 세로축으로 살짝 도는 것처럼 폭을 줄였다 늘린다.
        ctx.scale(0.86 + 0.14 * Math.cos(time * heart.swaySpeed * 1.4 + heart.phase), 1);
        stamp(ctx, heart.sprite, 0, 0, scale * 1.35, heart.alpha * fade);
        ctx.restore();
      }
      ctx.globalCompositeOperation = "lighter";
      for (const point of sparks) {
        const ratio = (time - point.delay) / point.travel;
        if (ratio <= 0 || ratio >= 1) continue;
        const alpha = Math.sin(ratio * Math.PI) * (0.5 + 0.5 * Math.sin(time * 8 + point.phase));
        stamp(ctx, spark, point.x + Math.sin(time + point.phase) * 14, lerp(height, height * point.top, ratio), point.size, alpha * 0.8);
      }
    },
  };
};

/** 폭과 높이는 CSS px이고 ratio는 화면 배율이다 */
export const sceneOf = (effect: TChatEffect, width: number, height: number, ratio: number): IScene =>
  ({ fireworks, moon, sun, hearts })[effect](width, height, ratio);
