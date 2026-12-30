import { storage } from "@/shared/lib/storage";

// GPU로 그릴지 설정에서 고르던 때 기기에 남긴 값
storage.remove("tod.gpuMode");

/** 주소에 ?painter=2d를 붙여 연 창에서만 GPU를 쓰지 않는다. 화면을 옮기면 주소가 바뀌어서 앱을 열 때 한 번만 읽는다. GPU를 못 쓰는 기기의 화면을 확인할 때 쓴다 */
export const isForced2d = new URLSearchParams(location.search).get("painter") === "2d";
