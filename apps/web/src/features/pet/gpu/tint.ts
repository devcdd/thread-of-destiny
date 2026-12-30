/** 바깥선과 그늘에 쓸 색을 그림 색에서 뽑는다. 밝기와 색조를 따로 움직이려고 OKLCH로 계산한다 */

export type TRgb = readonly [number, number, number];

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** #rrggbb를 0에서 1 사이 sRGB로 읽는다 */
export const rgbOf = (hex: string): TRgb => {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map(c => c + c).join("")}` : hex;
  return [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16) / 255) as unknown as TRgb;
};

/** 셰이더에 넣을 선형 색 */
export const linearOf = (hex: string): TRgb => rgbOf(hex).map(toLinear) as unknown as TRgb;

const hexOf = (rgb: readonly number[]) =>
  `#${rgb
    .map(v =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** 칠해 둔 그림에 선형 색을 곱한다. 비어 있는 자리는 그대로 둔다 */
export const tintPicture = (image: HTMLCanvasElement, tint: TRgb) => {
  if (tint.every(v => v >= 1)) return;
  const ctx = image.getContext("2d")!;
  const mask = document.createElement("canvas");
  [mask.width, mask.height] = [image.width, image.height];
  mask.getContext("2d")!.drawImage(image, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = hexOf(tint.map(toGamma));
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
  mask.width = mask.height = 0;
};

/** 밝기, 채도, 색조(도) */
const lchOf = (hex: string) => {
  const [r, g, b] = linearOf(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { light: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, chroma: Math.hypot(x, y), hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
};

const hexOfLch = (light: number, chroma: number, hue: number) => {
  const x = chroma * Math.cos((hue * Math.PI) / 180);
  const y = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (light + 0.3963377774 * x + 0.2158037573 * y) ** 3;
  const m = (light - 0.1055613458 * x - 0.0638541728 * y) ** 3;
  const s = (light - 0.0894841775 * x - 1.291485548 * y) ** 3;
  return hexOf(
    [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(v => toGamma(Math.min(1, Math.max(0, v)))),
  );
};

/** 무채색은 색조가 없어서 이 붉은 갈색을 살짝 섞는다. 회색 선보다 덜 칙칙하다 */
const NEUTRAL_HUE = 18;

const lines = new Map<string, string>();

/** 채운 색을 같은 계열로 진하게 한 바깥선 색. 노랑과 살구색은 어두워지면 탁해져서 붉은 쪽으로 돌린다 */
export const lineOf = (fill: string) => {
  const cached = lines.get(fill);
  if (cached) return cached;
  const { light, chroma, hue } = lchOf(fill);
  const isGray = chroma < 0.02;
  const isWarm = hue > 40 && hue < 115;
  const made = hexOfLch(Math.min(0.4 + (light - 0.3) * 0.38, light * 0.71), isGray ? 0.03 : Math.min(0.118, chroma * 0.9 + 0.022), isGray ? NEUTRAL_HUE : isWarm ? hue - 20 : hue);
  lines.set(fill, made);
  return made;
};

/** 밝기와 채도, 색조를 옮긴 색. 잎의 그늘을 푸르게, 볕을 노랗게 돌리는 것처럼 색조까지 바꿀 때 쓴다 */
export const shiftOf = (hex: string, light: number, chroma = 1, hue = 0) => {
  const from = lchOf(hex);
  return hexOfLch(Math.min(0.99, Math.max(0.05, from.light + light)), from.chroma * chroma, from.hue + hue);
};

/** 초록 계열인지. 잎은 색조를 돌려야 싱그럽고, 분홍 꽃나무는 돌리면 탁해진다 */
export const isGreen = (hex: string) => {
  const { hue, chroma } = lchOf(hex);
  return chroma > 0.03 && hue > 105 && hue < 175;
};

/** a가 b보다 어두운 색인지 */
export const isDarker = (a: string, b: string) => lchOf(a).light < lchOf(b).light;
