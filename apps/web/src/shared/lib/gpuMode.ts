import { useSyncExternalStore } from "react";
import { storage } from "@/shared/lib/storage";

const GPU_MODE_KEY = "tod.gpuMode";

/** 연인 키우기를 GPU로 그릴지. 이 기기에서만 쓰는 설정이고, 직접 끈 적이 없으면 켜져 있다 */
let isOn = storage.get(GPU_MODE_KEY) !== "false";
const listeners = new Set<() => void>();

export const setGpuMode = (next: boolean) => {
  isOn = next;
  storage.set(GPU_MODE_KEY, String(next));
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const isGpuModeOn = () => isOn;

export const useGpuMode = () => useSyncExternalStore(subscribe, isGpuModeOn);

let isSupported: boolean | undefined;

/** 이 기기가 GPU로 WebGL2를 그릴 수 있는지. 컨텍스트를 만들어 봐야 알 수 있어서 한 번만 본다. CPU로 흉내 내는 기기는 2D보다 느려서 뺀다 */
export const canUseGpu = () => {
  if (isSupported === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    isSupported = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return isSupported;
};
