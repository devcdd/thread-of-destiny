import type { IHome } from "@/features/pet/home";
import { tintPicture } from "@/features/pet/gpu/tint";
import { sculpt } from "./sculpt";
import { House } from "./venueArt";
import { houseLookOf } from "./venueLayout";
import { MAP_HOUSE, MAP_NIGHT } from "./venueMap";
import { contactShadow, glow, runsOf } from "./venuePieces";

const PIXELS = 3;

/** 지도에 세우는 집 한 채. 방을 꾸민 색을 따라가서 지도 그림에 넣지 않고 화면에서 그린다 */
export const drawMapHouse = (canvas: HTMLCanvasElement, look: Pick<IHome, "wall" | "curtain">, isNight: boolean) => {
  const { width, height, foot, scale } = MAP_HOUSE;
  [canvas.width, canvas.height] = [width * PIXELS, height * PIXELS];
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(PIXELS, 0, 0, PIXELS, (width / 2) * PIXELS, foot * PIXELS);
  contactShadow(ctx, -5, 1, 40, 11, 0.42);
  ctx.scale(scale, scale);
  const { box, image } = sculpt(runsOf(<House {...houseLookOf(look, isNight)} />).inks, PIXELS * scale * 2);
  if (isNight) tintPicture(image, MAP_NIGHT);
  ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);
  image.width = image.height = 0;
  if (!isNight) return;
  ctx.globalCompositeOperation = "source-atop";
  for (const [x, y, r] of [[-106, -118, 96], [106, -118, 96], [0, -262, 62], [0, -100, 60]] as const) glow(ctx, x, y, r, "255, 206, 116", 0.85);
};
