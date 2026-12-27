import { useEffect, useState } from "react";
import type { IPhoto } from "@/features/diary/api";
import { filterEngine } from "@/features/booth/glFilter";
import { gradeKeyOf, isPlainGrade, type IGrade } from "@/features/booth/looks";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { fitSize, shrinkPhoto } from "@/shared/lib/resizePhoto";

/** 네컷에 담은 사진 한 장. 서버 사진은 id를, 가져온 사진은 local:로 시작하는 값을 key로 쓴다 */
export interface IBoothPhoto {
  key: string;
  src: string;
  thumb: string;
  w: number;
  h: number;
  /** 가져온 사진의 줄인 파일. 만들던 것을 기기에 남길 때 쓴다 */
  blob?: Blob;
}

/** 가져온 사진의 긴 변. 저장본 칸이 9컷이어도 2.6배까지 키우면 이만큼 쓴다 */
const LOCAL_SIDE = 2048;

export const fromServerPhoto = (photo: IPhoto): IBoothPhoto => ({ key: photo.id, src: photo.url, thumb: photo.thumbUrl, w: photo.width, h: photo.height });

const images = new Map<string, Promise<HTMLImageElement>>();

/** 같은 사진을 여러 번 내려받지 않게 주소마다 한 번만 읽는다. 서버 사진은 같은 출처라 canvas에 그려도 막히지 않는다 */
export const loadImage = (src: string) => {
  let loading = images.get(src);
  if (!loading) {
    loading = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("사진을 읽지 못했어요."));
      image.src = src;
    });
    loading.catch(() => images.delete(src));
    images.set(src, loading);
  }
  return loading;
};

let localCount = 0;
// 이어 만들기로 되살린 사진과 새로 가져온 사진의 key가 겹치지 않게 연 시각을 붙인다.
const localPrefix = `local:${Date.now().toString(36)}-`;

export const readLocalPhoto = async (file: File): Promise<IBoothPhoto> => {
  const ready = await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file, LOCAL_SIDE, 0.92);
  const src = URL.createObjectURL(ready);
  try {
    const image = await loadImage(src);
    localCount += 1;
    return { key: `${localPrefix}${localCount}`, src, thumb: src, w: image.naturalWidth, h: image.naturalHeight, blob: ready };
  } catch (reason) {
    URL.revokeObjectURL(src);
    throw reason;
  }
};

export const canvasToBlob = (canvas: HTMLCanvasElement, type = "image/jpeg", quality = 0.9) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("사진을 만들지 못했어요."))), type, quality));

/** WebGL을 못 쓰는 기기에서 흑백 프레임만큼은 맞춰 주려고 캔버스 픽셀을 직접 흑백으로 바꾼다 */
const grayFallback = (image: CanvasImageSource, w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const y = data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114;
    data[i] = data[i + 1] = data[i + 2] = y;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
};

/** 사진을 긴 변 side로 줄여 보정을 칠한 그림. 바로 drawImage로 그려 가야 한다. 보정이 없으면 사진을 그대로 돌려준다 */
export const gradedImage = async (photo: IBoothPhoto, grade: IGrade, side: number): Promise<{ image: CanvasImageSource; w: number; h: number }> => {
  const image = await loadImage(photo.src);
  const natural = { w: image.naturalWidth, h: image.naturalHeight };
  if (isPlainGrade(grade)) return { image, ...natural };
  const engine = filterEngine();
  const [w, h] = fitSize(natural.w, natural.h, Math.min(side, engine?.maxSide ?? side));
  if (!engine) return grade.gray ? { image: grayFallback(image, w, h), w, h } : { image, ...natural };
  return { image: engine.render(image, natural, w, h, grade), w, h };
};

/** 미리보기용 보정본 주소. 슬라이더를 움직이는 동안 쌓이지 않게 최근 것만 남기고 오래된 주소는 놓아준다 */
const PREVIEW_LIMIT = 64;
const previews = new Map<string, Promise<string>>();
// 가져온 사진의 원본도 blob: 주소라서, 여기서 만든 주소만 골라 놓아준다.
const madeUrls = new Set<string>();
// WebGL 캔버스 하나를 돌려 써서, 하나를 다 그려 Blob으로 옮긴 뒤에 다음 것을 그린다.
let previewQueue: Promise<unknown> = Promise.resolve();

export const previewOf = (photo: IBoothPhoto, grade: IGrade, side: number): Promise<string> => {
  if (isPlainGrade(grade)) return Promise.resolve(photo.src);
  const key = `${photo.key}|${side}|${gradeKeyOf(grade)}`;
  const cached = previews.get(key);
  if (cached) {
    previews.delete(key);
    previews.set(key, cached);
    return cached;
  }
  const made = previewQueue.then(async () => {
    const graded = await gradedImage(photo, grade, side);
    if (graded.image instanceof HTMLImageElement) return photo.src;
    const url = URL.createObjectURL(await canvasToBlob(graded.image as HTMLCanvasElement, "image/jpeg", 0.88));
    madeUrls.add(url);
    return url;
  });
  previewQueue = made.catch(() => undefined);
  made.catch(() => previews.delete(key));
  previews.set(key, made);
  while (previews.size > PREVIEW_LIMIT) {
    const [oldKey, old] = previews.entries().next().value!;
    previews.delete(oldKey);
    void old.then(
      url => {
        if (madeUrls.delete(url)) URL.revokeObjectURL(url);
      },
      () => undefined,
    );
  }
  return made;
};

/** 네컷 화면을 떠날 때 부른다. 읽어 둔 사진과 보정 미리보기를 놓아줘서 다음에 열 때까지 메모리에 남지 않게 한다 */
export const releaseBoothImages = () => {
  images.clear();
  previews.clear();
  madeUrls.forEach(url => URL.revokeObjectURL(url));
  madeUrls.clear();
};

/** 사진마다 보정본 주소. 새 보정본이 나올 때까지는 앞서 보이던 것을 그대로 둬서 깜빡이지 않는다 */
export const useGradedPhotos = (photos: IBoothPhoto[], grade: IGrade, side: number) => {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const gradeKey = gradeKeyOf(grade);
  const photoKeys = photos.map(photo => photo.key).join(",");
  useEffect(() => {
    let isCurrent = true;
    for (const photo of photos) {
      previewOf(photo, grade, side).then(
        url => isCurrent && setUrls(old => (old[photo.key] === url ? old : { ...old, [photo.key]: url })),
        () => undefined,
      );
    }
    return () => {
      isCurrent = false;
    };
    // photos와 grade는 매번 새 배열과 객체라서 내용으로 만든 열쇠만 본다.
  }, [photoKeys, gradeKey, side]);
  return (photo: IBoothPhoto) => urls[photo.key] ?? photo.src;
};

const toHex = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");

/**
 * 단색 프레임에 붙일 사진의 대표 색. 작게 줄여 평균을 내고 흰색을 조금 섞어 바탕으로 쓰기 좋게 띄운다.
 * 바탕이 밝으면 글자를 검게, 어두우면 희게 둔다
 */
export const photoToneOf = async (photo: IBoothPhoto, name: string) => {
  const image = await loadImage(photo.thumb);
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, 8, 8);
  const data = ctx.getImageData(0, 0, 8, 8).data;
  let [r, g, b] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    r += data[i]!;
    g += data[i + 1]!;
    b += data[i + 2]!;
  }
  const n = data.length / 4;
  [r, g, b] = [r / n, g / n, b / n].map(v => v + (255 - v) * 0.22) as [number, number, number];
  const isLight = (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
  return { name, bg: `#${toHex(r)}${toHex(g)}${toHex(b)}`, ink: isLight ? "#2d2b28" : "#ffffff" };
};
