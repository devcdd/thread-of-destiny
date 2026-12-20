/** 끄적끄적 사진의 긴 변. 서버의 photoFullSide와 맞춰서 서버가 한 번 더 줄이지 않게 한다 */
export const PHOTO_SIDE = 1600;
// 서버가 품질 82로 다시 인코딩하므로 여기서는 한 단계 높게 둬서 두 번 깎이는 손실을 줄인다.
const QUALITY = 0.9;

/** 슈퍼 프리미엄이 올리는 끄적끄적 사진. 긴 변은 서버의 imaging.SuperFullSide와 맞추고, 서버가 품질 90으로 다시 인코딩해서 여기서는 더 높게 둔다 */
export const SUPER_PHOTO = { side: 2560, quality: 0.95 } as const;

/** 긴 변이 side를 넘지 않게 비율을 지켜 줄인 크기. 작은 사진은 키우지 않는다. 서버의 fitSize와 같다 */
export const fitSize = (width: number, height: number, side: number): [number, number] => {
  if (width <= side && height <= side) return [width, height];
  if (width >= height) return [side, Math.max(1, Math.floor((height * side) / width))];
  return [Math.max(1, Math.floor((width * side) / height)), side];
};

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("사진을 읽지 못했습니다"));
    image.src = url;
  });

/** 먹도감 사진의 긴 변. 서버의 foodPhotoSide와 맞춘다 */
export const FOOD_PHOTO_SIDE = 800;

/** 놀도감 포스터의 긴 변. 서버의 imaging.PosterSide와 맞춘다 */
export const POSTER_SIDE = 800;

/**
 * 긴 변을 side로 줄인 JPEG를 만들어 업로드 시간을 줄인다. 이미 작으면 다시 인코딩하지 않고 그대로 둔다.
 * 줄이다 실패하면 원본을 돌려줘서 서버가 줄이게 한다. 휴대폰 메모리를 아끼려고 한 장씩 부르고, 쓴 canvas는 바로 비운다
 */
export async function shrinkPhoto(file: File, side = PHOTO_SIDE, quality = QUALITY): Promise<File> {
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    // img는 EXIF 회전값을 반영한 크기로 그려서 세로 사진이 눕지 않는다.
    const image = await loadImage(url);
    const [width, height] = fitSize(image.naturalWidth, image.naturalHeight, side);
    if (width === image.naturalWidth && height === image.naturalHeight) return file;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // JPEG에는 투명이 없어서 투명한 PNG가 검게 나오지 않게 흰 바탕을 깐다.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    // iOS Safari는 크기를 0으로 만들어야 canvas 메모리를 바로 돌려준다.
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}
