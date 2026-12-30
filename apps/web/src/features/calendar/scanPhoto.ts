import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";

// 근무표처럼 칸이 빽빽한 사진은 작게 보내면 AI가 옆 칸의 값을 읽어 와서, 작은 사진은 키워서 보낸다.
const SCAN_SIDE_MIN = 1600;
// 이보다 크게 보내도 AI가 줄여서 읽어 올리는 시간만 길어진다.
const SCAN_SIDE_MAX = 2048;
// 아주 작은 사진을 더 키우면 글자가 뭉개지기만 한다.
const SCAN_GROW_MAX = 3;
const QUALITY = 0.9;

/** AI에 보낼 사진의 크기. 긴 변이 SCAN_SIDE_MIN과 SCAN_SIDE_MAX 사이에 오게 비율을 지켜 키우거나 줄인다 */
export const scanSize = (width: number, height: number): [number, number] => {
  const long = Math.max(width, height);
  const side = Math.min(SCAN_SIDE_MAX, Math.max(long, Math.min(SCAN_SIDE_MIN, long * SCAN_GROW_MAX)));
  return [Math.max(1, Math.round((width * side) / long)), Math.max(1, Math.round((height * side) / long))];
};

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("사진을 읽지 못했어요. 다른 사진으로 해 주세요."));
    image.src = url;
  });

/** 고른 사진을 AI가 읽기 좋은 크기의 JPEG로 바꿔 base64로 적는다. 읽지 못하는 사진이면 Error를 던진다 */
export async function toScanImage(picked: File): Promise<string> {
  const file = isHeicFile(picked) ? await heicToJpeg(picked) : picked;
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    const image = await loadImage(url);
    [canvas.width, canvas.height] = scanSize(image.naturalWidth, image.naturalHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("사진을 읽지 못했어요. 다른 사진으로 해 주세요.");
    // JPEG에는 투명이 없어서 투명한 PNG가 검게 나오지 않게 흰 바탕을 깐다.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", QUALITY).replace(/^data:image\/jpeg;base64,/, "");
  } finally {
    // iOS Safari는 크기를 0으로 만들어야 canvas 메모리를 바로 돌려준다.
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}
