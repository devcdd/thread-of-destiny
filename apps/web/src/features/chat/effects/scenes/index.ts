import type { TChatEffect } from "@/features/chat/effects/chatEffects";
import { Gpu } from "@/features/chat/effects/gl/gpu";
import { createFireworks } from "./fireworks";
import { createHearts } from "./hearts";
import type { IScene } from "./scene";
import { createSky } from "./sky";

const MAKERS: Record<TChatEffect, (gpu: Gpu) => Promise<IScene>> = {
  fireworks: createFireworks,
  moon: gpu => createSky(gpu, "moon"),
  sun: gpu => createSky(gpu, "sun"),
  hearts: createHearts,
};

export interface IStage {
  gpu: Gpu;
  scene: IScene;
}

/** 캔버스에 효과를 그릴 준비를 한다. 그릴 수 없는 기기면 던진다 */
export const createStage = async (canvas: HTMLCanvasElement, effect: TChatEffect): Promise<IStage> => {
  const gpu = new Gpu(canvas);
  try {
    return { gpu, scene: await MAKERS[effect](gpu) };
  } catch (error) {
    gpu.dispose();
    throw error;
  }
};
