import { bakeLater } from "@/features/pet/bakeQueue";
import type { TSunFrom } from "@/features/pet/gpu/lightOnce";
import { inkOfSvg } from "@/features/pet/ink";
import { sculpt } from "@/features/pet/meet/sculpt";

/** 선물 그림을 연인 키우기의 물건처럼 볼록하게 굽는다. 같은 그림과 색, 크기는 한 번만 굽는다 */

const VIEW = 120;
const INK = "#2d2b28";
const SUN: TSunFrom = [-0.46, -0.62, 0.635];
/** 화면에 붙은 그림은 저마다 복사본을 갖고 있어서, 여기 둔 것은 오래된 것부터 버려도 된다 */
const KEPT = 48;
const icons = new Map<string, HTMLCanvasElement>();

const mix = (color: string, share: number, base: 0 | 255) =>
  `#${[1, 3, 5].map(at => Math.round(parseInt(color.slice(at, at + 2), 16) * share + base * (1 - share)).toString(16).padStart(2, "0")).join("")}`;

/** 그림 파일의 style에 적힌 class를 색으로 푼다. 굽는 쪽은 CSS를 읽지 못한다 */
const paintsOf = (accent: string): Record<string, string> => ({
  k: `stroke="${INK}"`,
  kf: `fill="${INK}"`,
  a: `fill="${accent}"`,
  ad: `fill="${mix(accent, 0.72, 0)}"`,
  ax: `fill="${mix(accent, 0.54, 0)}"`,
  am: `fill="${mix(accent, 0.78, 255)}"`,
  al: `fill="${mix(accent, 0.52, 255)}"`,
  ap: `fill="${mix(accent, 0.26, 255)}"`,
  as: `stroke="${accent}"`,
  ads: `stroke="${mix(accent, 0.72, 0)}"`,
});

interface IGlow {
  x: number;
  y: number;
  r: number;
  stops: { offset: number; color: string }[];
}

const attrOf = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

/** 촛불과 달 둘레로 번지는 빛은 부풀리면 공이 되어서 떼어 내 뒤에 깐다. 면에 깔린 그러데이션은 굽는 빛이 대신해서 가운데 색 하나로 칠한다 */
const splitGlows = (svg: string) => {
  const glows: IGlow[] = [];
  const paints = new Map<string, { isRadial: boolean; stops: IGlow["stops"] }>();
  for (const [, kind, id, body] of svg.matchAll(/<(radial|linear)Gradient id="([^"]+)"[^>]*>([\s\S]*?)<\/\1Gradient>/g)) {
    const stops = [...body!.matchAll(/<stop[^>]*>/g)].map(([tag]) => ({
      offset: Number(attrOf(tag, "offset")),
      color: attrOf(tag, "stop-color") + Math.round(Number(attrOf(tag, "stop-opacity") || 1) * 255).toString(16).padStart(2, "0"),
    }));
    paints.set(id!, { isRadial: kind === "radial", stops });
  }
  const rest = svg.replace(/<\w+ [^>]*fill="url\(#([^)]+)\)"[^>]*>/g, (tag, id: string) => {
    const paint = paints.get(id);
    if (!paint?.isRadial) return tag.replace(/fill="[^"]*"/, 'fill="#f8d272"');
    glows.push({ x: Number(attrOf(tag, "cx")), y: Number(attrOf(tag, "cy")), r: Number(attrOf(tag, "r")), stops: paint.stops });
    return "";
  });
  return { glows, rest };
};

const readGift = (svg: string, accent: string) => {
  const paints = paintsOf(accent);
  const { glows, rest } = splitGlows(svg);
  const plain = rest
    .replace(/<(style|metadata)>[\s\S]*?<\/\1>/g, "")
    // 자를 모양(clipPath)이 defs 안에 있어서 껍데기만 벗긴다.
    .replace(/<\/?defs>/g, "")
    // 손그림처럼 보이려고 면을 선에서 비껴 칠한 만큼을 되돌린다. 볼록한 그림에서는 테두리가 두 겹으로 보인다.
    .replace(/translate\(1\.4 1\.4\)/g, "translate(0 0)")
    .replace(/class="tod-dd-(\w+)"/g, (_, name: string) => paints[name] ?? "");
  return { glows, inks: inkOfSvg(plain, { width: 0, wobble: 0 }) };
};

const bake = (svg: string, accent: string, pixels: number) => {
  const { glows, inks } = readGift(svg, accent);
  const { box, image } = sculpt(inks, pixels / VIEW, { sunFrom: SUN, roundness: 13, isPlain: true });
  const icon = document.createElement("canvas");
  icon.width = icon.height = pixels;
  const ctx = icon.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(pixels / VIEW, pixels / VIEW);
  for (const { x, y, r, stops } of glows) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const { offset, color } of stops) glow.addColorStop(offset, color);
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);
  image.width = image.height = 0;
  return icon;
};

/** accent는 #rrggbb 색이다. 이미 구운 그림이 있으면 onReady를 바로 부른다. 돌려주는 함수는 아직 굽지 않은 것을 뺀다 */
export const bakeGift = (name: string, svg: string, accent: string, width: number, onReady: (icon: HTMLCanvasElement) => void) => {
  const pixels = Math.round((width || 40) * Math.min(3, window.devicePixelRatio || 1));
  const key = [name, accent, pixels].join();
  const done = icons.get(key);
  if (done) return onReady(done);
  return bakeLater(() => {
    const icon = icons.get(key) ?? bake(svg, accent, pixels);
    icons.set(key, icon);
    if (icons.size > KEPT) icons.delete(icons.keys().next().value!);
    onReady(icon);
    return false;
  });
};
