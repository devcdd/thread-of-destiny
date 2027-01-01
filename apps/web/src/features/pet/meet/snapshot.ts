import type { IFinder } from "./meetStage";

/** 사진의 긴 변. 이보다 크면 서버(meet_photo.go의 meetPhotoGrade)가 다시 줄이면서 화질을 한 번 더 깎는다 */
export const SNAP_SIDE = 1280;
const SNAP_QUALITY = 0.92;
/** 사진의 가로를 세로로 나눈 비율. 캐릭터와 머리 위 풍경이 같이 담기고 사진첩에서 세 장씩 나란히 놓기 좋다 */
export const SNAP_RATIO = 3 / 4;

/** 찍는 동안 비워 둔 칸 안에 사진 비율대로 가장 크게 놓은 네모. 칸의 자리는 canvas 왼쪽 위에서 잰다 */
export const finderIn = ({ left, top, width, height }: Omit<IFinder, "isNear">): Omit<IFinder, "isNear"> => {
  const wide = Math.max(0, Math.round(Math.min(width, height * SNAP_RATIO)));
  const tall = Math.round(wide / SNAP_RATIO);
  return { left: Math.round(left + (width - wide) / 2), top: Math.round(top + (height - tall) / 2), width: wide, height: tall };
};

/** 담은 장면을 JPEG로 바꾼다. 다 쓴 canvas는 크기를 0으로 줄여야 iOS가 메모리를 바로 돌려준다 */
export const encodeSnap = async (canvas: HTMLCanvasElement) => {
  try {
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("사진을 만들지 못했어요. 다시 찍어 주세요"))), "image/jpeg", SNAP_QUALITY));
  } finally {
    canvas.width = canvas.height = 0;
  }
};
