/** 앱을 오래 내려 두면 기기가 GPU 메모리를 거둬 간다. 다시 볼 때 새로 만들되, 계속 잃는 기기에서는 그만둔다 */
const MAX_LOSSES = 3;
const RETRY_MS = 800;
/** 켜고 나서 이만큼 지난 뒤에 잃은 것은 기기가 못 버틴 것이 아니라서, 앞서 잃은 횟수를 잊고 다시 센다 */
const STEADY_MS = 60_000;

/** WebGL2가 없는 기기. 다시 해도 같아서 바로 그만둔다 */
export class NoWebGlError extends Error {}

/**
 * GPU로 그리는 것을 켜 두고, GPU를 잃으면 화면이 보일 때 다시 켠다. start는 켠 것을 끄는 함수를 돌려주고, 켜지 못하면 던진다.
 * 그리는 코드를 받다가 끊기는 일도 있어서 켜지 못하면 한 번 더 해 본다. 더 해 보지 않기로 하면 onGiveUp을 부른다.
 * onLost는 켠 것이 그리다가 GPU를 잃었을 때 부르게 넘긴다. 돌려주는 함수는 다 끄고 다시 켜지 않는다.
 * 셰이더를 만드는 사이에 꺼졌으면 isStale이 true다. 그때 무대에 붙이면 뒤에 켠 것을 떼어 내게 된다
 */
export const keepGpu = (start: (onLost: () => void, isStale: () => boolean) => Promise<() => void>, onGiveUp: () => void) => {
  let isGone = false;
  let losses = 0;
  let hasFailed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;

  const stopNow = () => {
    stop?.();
    stop = undefined;
  };
  const runLater = () => {
    retry = setTimeout(runWhenSeen, RETRY_MS);
  };
  const run = async () => {
    const startedAt = Date.now();
    let made: () => void;
    try {
      made = await start(() => {
        stopNow();
        if (isGone) return;
        losses = Date.now() - startedAt >= STEADY_MS ? 1 : losses + 1;
        if (losses < MAX_LOSSES) runLater();
        else onGiveUp();
      }, () => isGone);
    } catch (reason) {
      if (isGone) return;
      if (!hasFailed && !(reason instanceof NoWebGlError)) {
        hasFailed = true;
        return runLater();
      }
      console.warn("GPU로 그리지 못해 canvas 2D로 그려요", reason);
      return onGiveUp();
    }
    if (isGone) return made();
    stop = made;
    hasFailed = false;
  };
  const runWhenSeen = () => {
    if (document.visibilityState === "visible") return void run();
    document.addEventListener("visibilitychange", runWhenSeen, { once: true });
  };

  void run();
  return () => {
    isGone = true;
    clearTimeout(retry);
    document.removeEventListener("visibilitychange", runWhenSeen);
    stopNow();
  };
};
