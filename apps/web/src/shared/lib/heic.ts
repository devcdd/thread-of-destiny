export const isHeicFile = (file: File) => /image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);

// iOS는 고를 수 있는 형식에 HEIC가 없으면 사진을 JPEG로 바꿔서 넘긴다. 앱 웹뷰에서 WASM 변환은 메모리가 모자랄 수 있어서
// iOS에는 HEIC를 열어 주지 않는다.
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** PC 브라우저에서 .heic 파일도 고를 수 있게 accept에 붙일 값 */
export const HEIC_ACCEPT = IS_IOS ? "" : ",.heic,.heif,image/heic,image/heif";

/**
 * 서버와 Chrome은 HEIC를 읽지 못해서 브라우저에서 JPEG로 바꾼다.
 * 변환기(libheif WASM)가 3MB라 HEIC를 고른 때에만 불러온다. 읽지 못하면 Error를 던진다
 */
export async function heicToJpeg(file: File): Promise<File> {
  const { heicTo } = await import("heic-to");
  const blob = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 }).catch(() => {
    throw new Error("HEIC 사진을 읽지 못했어요. JPEG로 바꿔서 올려 주세요.");
  });
  return new File([blob], file.name.replace(/\.hei[cf]$/i, "") + ".jpg", { type: "image/jpeg" });
}
