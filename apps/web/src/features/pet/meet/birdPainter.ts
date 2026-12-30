/** 하늘을 나는 새. 몸통 가운데가 (x, y)이고 오른쪽으로 난다. flap은 -1부터 1까지고 클수록 날개를 치켜든다 */

export interface IBirdLook {
  back: string;
  belly: string;
  wing: string;
  tip: string;
  beak: string;
}

export const GULL: IBirdLook = { back: "#ffffff", belly: "#bccde2", wing: "#dbe5f1", tip: "#5f6f8a", beak: "#f2a65a" };
export const BLUEBIRD: IBirdLook = { back: "#8fbdf0", belly: "#fdf1df", wing: "#6d9fe0", tip: "#4470b5", beak: "#f2b04f" };

export const paintBird = (ctx: CanvasRenderingContext2D, x: number, y: number, k: number, flap: number, look: IBirdLook) => {
  ctx.save();
  ctx.translate(x, y + flap * 1.6 * k);
  ctx.scale(k, k);
  ctx.rotate(-0.08);
  /** 어깨에서 팔꿈치까지 올라갔다가 끝으로 갈수록 뒤로 젖혀지는 날개 */
  const wing = (root: number, reach: number, fill: string) => {
    const lift = flap * reach;
    const elbow = [root - 1, -3 - lift * 0.62] as const;
    const tip = [root - 15 - (1 - Math.abs(flap)) * 5, -3 - lift - flap * 2] as const;
    const shade = ctx.createLinearGradient(root, -3, tip[0], tip[1]);
    shade.addColorStop(0, fill);
    shade.addColorStop(0.7, fill);
    shade.addColorStop(0.86, look.tip);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(root + 6, -3.4);
    ctx.quadraticCurveTo(root + 6, elbow[1] + 1, elbow[0], elbow[1] - 1.5);
    ctx.quadraticCurveTo(root - 8, tip[1] - flap * 2.4 - 0.6, tip[0], tip[1]);
    ctx.quadraticCurveTo(root - 9, elbow[1] + 4 + flap, root - 9, elbow[1] * 0.45 + 2);
    ctx.quadraticCurveTo(root - 6, 1.6, root - 3, 1);
    ctx.closePath();
    ctx.fill();
  };
  wing(5, 19, look.belly);
  const body = ctx.createLinearGradient(0, -8, 0, 6);
  body.addColorStop(0.25, look.back);
  body.addColorStop(1, look.belly);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-22, -3.6);
  ctx.quadraticCurveTo(-13, -3.4, -5, -5.4);
  ctx.quadraticCurveTo(3, -7.6, 7.4, -7.6);
  ctx.arc(11, -4.4, 4.7, -2.1, 1.6);
  ctx.quadraticCurveTo(5, 4.6, -5, 3);
  ctx.quadraticCurveTo(-11, 1.8, -13, 0.6);
  ctx.quadraticCurveTo(-18, 1.6, -22.5, 0.8);
  ctx.quadraticCurveTo(-20, -1.4, -22, -3.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = look.beak;
  ctx.beginPath();
  ctx.moveTo(15, -5.8);
  ctx.quadraticCurveTo(19.4, -5, 20.6, -3);
  ctx.quadraticCurveTo(17, -2.4, 15, -2.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2d2b28";
  ctx.beginPath();
  ctx.arc(12.4, -5.2, 1, 0, Math.PI * 2);
  ctx.fill();
  wing(1.5, 24, look.wing);
  ctx.restore();
};

/** 몇 번 치고 나면 날개를 편 채 미끄러진다 */
export const flapOf = (time: number, seed: number) => {
  const beat = (time + seed * 1.7) % 5.2;
  const glide = beat > 2.6 ? Math.min(1, (beat - 2.6) / 0.4, (5.2 - beat) / 0.4) : 0;
  return Math.sin(time * 9 + seed * 1.7) * (1 - glide) + 0.36 * glide;
};
