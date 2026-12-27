import { request } from "@/shared/api/client";

/**
 * 앱이 사진 보관함에 저장하려면 주소로 내려받아야 해서, 만든 네컷을 잠깐 올려 두고 그 주소를 받는다.
 * 서버는 기록을 남기지 않고 파일만 두며, 사진 정리 작업이 한 시간 지난 것을 지운다
 */
export const uploadBoothImage = (file: Blob) =>
  request<{ url: string }>("/api/booth/photos", {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "image/jpeg" },
  });
