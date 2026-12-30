import type { Gpu } from "./gl";

/** 기기가 못 따라가면 한 단계씩 낮추는 해상도 */
export const QUALITIES = [1, 0.8, 0.66, 0.5];
/** GPU가 이 시간(ms) 안에 한 프레임을 못 끝내면 늦은 것으로 보고, 늦은 프레임이 TOO_LATE만큼 쌓이면 해상도를 낮춘다 */
const FRAME_MS = 14;
const TOO_LATE = 12;

/** 앞 프레임을 GPU가 다 그렸는지 본다. 밀리는 일이 이어지면 onLate를 부른다 */
export const createPace = (gpu: Gpu, onLate: () => void) => {
  const { gl } = gpu;
  let fence: WebGLSync | null = null;
  let markedAt = 0;
  let late = 0;
  return {
    /** 프레임을 그리기 전에 부른다 */
    check() {
      if (!fence) return;
      const isDone = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
      // 초당 120번 그리는 화면에서는 다음 프레임이 일찍 온다. 아직 늦은 것이 아니니 더 기다려 본다.
      if (!isDone && performance.now() - markedAt < FRAME_MS) return;
      gl.deleteSync(fence);
      fence = null;
      late = isDone ? Math.max(0, late - 0.5) : late + 1;
      if (late < TOO_LATE) return;
      late = 0;
      onLate();
    },
    /** 프레임을 다 그린 뒤에 부른다 */
    mark() {
      if (fence) return;
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      markedAt = performance.now();
      gl.flush();
    },
  };
};
