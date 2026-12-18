// hiphouse의 resizeAvatar를 옮겨 왔다.
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";

// 서버의 avatarSide와 같은 값. 더 크게 보내도 서버가 이 크기로 줄인다.
const AVATAR_SIDE = 1000;

/**
 * 프로필 사진으로 보낼 본문. 줄이는 일은 서버가 하므로 원본을 그대로 보낸다.
 * 아이폰 앱 웹뷰가 고해상도 사진을 통째로 디코딩하다 메모리가 모자라 업로드가 끊겼기 때문이다.
 * 서버가 읽지 못하는 HEIC가 그대로 넘어온 경우(PC에서 .heic를 고른 경우)만 JPEG로 바꿔 브라우저에서 줄인다.
 */
export const avatarUploadBody = async (file: File): Promise<Blob> => (isHeicFile(file) ? resizeAvatar(await heicToJpeg(file)) : file);

// 서버가 한 번 더 인코딩하므로 여기서는 덜 깎는다.
const QUALITY = 0.92;

// 가운데를 정사각형으로 잘라 한 변 AVATAR_SIDE 이하로 줄인다. 작은 사진은 키우지 않는다.
// canvas로 다시 그리면서 EXIF(촬영 위치 등)도 사라진다.
export async function resizeAvatar(file: Blob): Promise<Blob> {
  // createImageBitmap은 EXIF 회전값을 반영해서 그려 세로 사진이 눕지 않는다.
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("사진을 읽지 못했어요. 다른 사진을 골라 주세요");
  });
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const out = Math.min(side, AVATAR_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("사진을 줄이지 못했어요. 다른 사진을 골라 주세요");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      out,
      out,
    );
    // WebP 인코딩을 못 하는 브라우저는 요청을 무시하고 PNG를 돌려주므로 그때는 JPEG로 다시 만든다.
    const webp = await toBlob(canvas, "image/webp");
    if (webp?.type === "image/webp") return webp;
    const jpeg = await toBlob(canvas, "image/jpeg");
    if (!jpeg) throw new Error("사진을 줄이지 못했어요. 다른 사진을 골라 주세요");
    return jpeg;
  } finally {
    bitmap.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, QUALITY));
}
