import { drawFrame, type IFrame, type IFrameText, type TLayoutId } from "@/features/booth/frames";
import { embeddedFontCss } from "@/features/booth/fonts";
import type { IGrade } from "@/features/booth/looks";
import { canvasToBlob, gradedImage, loadImage, type IBoothPhoto } from "@/features/booth/photos";
import { coverRect, type IPlacement } from "@/features/booth/placement";

/** 저장본의 긴 변. 프레임 좌표(긴 변 1800)를 이만큼 키워 그린다 */
export const EXPORT_LONG_SIDE = 2400;

export interface ISheet {
  frame: IFrame;
  layout: TLayoutId;
  tone: number;
  text: IFrameText;
  /** 칸마다 넣을 사진. 칸 수와 길이가 같다 */
  cells: IBoothPhoto[];
  places: IPlacement[];
  grade: IGrade;
}

const svgOf = (w: number, h: number, defs: string, body: string, fontCss: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${fontCss ? `<style>${fontCss}</style>` : ""}${defs}</defs>${body}</svg>`;

// loadImage는 주소마다 붙잡아 두는데, 이 주소는 한 번 쓰고 버려서 따로 읽는다. 다 그린 뒤에 urls를 놓아준다.
const svgImage = async (svg: string, urls: string[]) => {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  urls.push(url);
  const image = new Image();
  image.src = url;
  await image.decode().catch(() => {
    throw new Error("프레임을 그리지 못했어요.");
  });
  return image;
};

const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/**
 * 프레임 뒤판, 칸마다 보정한 사진, 앞판을 차례로 한 캔버스에 그려 JPEG로 만든다.
 * 사진은 저장본 크기에 맞춰 다시 보정해서 미리보기보다 선명하다
 */
export const renderSheet = async (sheet: ISheet): Promise<Blob> => {
  const drawn = drawFrame(sheet.frame, sheet.layout, { tone: sheet.tone, text: sheet.text, uid: "x" });
  const scale = EXPORT_LONG_SIDE / Math.max(drawn.w, drawn.h);
  const fontCss = await embeddedFontCss(drawn.back + drawn.front);
  const urls: string[] = [];
  const canvas = document.createElement("canvas");
  try {
    const [back, front] = await Promise.all([svgImage(svgOf(drawn.w, drawn.h, drawn.defs, drawn.back, fontCss), urls), svgImage(svgOf(drawn.w, drawn.h, drawn.defs, drawn.front, fontCss), urls)]);
    // Safari는 SVG 안 글꼴을 다 읽기 전에 그리면 기본 글꼴로 찍혀서 한 번 쉬었다 그린다.
    await nextFrame();
    canvas.width = Math.round(drawn.w * scale);
    canvas.height = Math.round(drawn.h * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(back, 0, 0, canvas.width, canvas.height);
    const grade = drawn.photo === "gray" && sheet.grade.gray < 1 ? { ...sheet.grade, gray: 1 } : sheet.grade;
    for (const [i, slot] of drawn.slots.entries()) {
      const photo = sheet.cells[i];
      if (!photo) continue;
      const place = sheet.places[i];
      const natural = await loadImage(photo.src);
      const rect = coverRect(slot, { w: natural.naturalWidth, h: natural.naturalHeight }, place ?? { zoom: 1, x: 0, y: 0, flip: false });
      const graded = await gradedImage(photo, grade, Math.ceil(Math.max(rect.w, rect.h) * scale));
      ctx.save();
      ctx.scale(scale, scale);
      if (slot.rot) {
        ctx.translate(slot.x + slot.w / 2, slot.y + slot.h / 2);
        ctx.rotate((slot.rot * Math.PI) / 180);
        ctx.translate(-(slot.x + slot.w / 2), -(slot.y + slot.h / 2));
      }
      ctx.clip(new Path2D(slot.clip));
      if (place?.flip) {
        ctx.translate(rect.x * 2 + rect.w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(graded.image, rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }
    ctx.drawImage(front, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas, "image/jpeg", 0.92);
  } finally {
    urls.forEach(url => URL.revokeObjectURL(url));
    // iOS Safari는 크기를 0으로 만들어야 canvas 메모리를 바로 돌려준다.
    canvas.width = 0;
    canvas.height = 0;
  }
};
