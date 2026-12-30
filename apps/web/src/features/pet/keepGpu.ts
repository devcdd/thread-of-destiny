/** 앱을 오래 내려 두면 기기가 GPU 메모리를 거둬 간다. 다시 볼 때 새로 만들되, 계속 잃는 기기에서는 그만둔다 */
const MAX_LOSSES = 3;
const RETRY_MS = 800;

/**
 * GPU로 그리는 것을 켜 두고, GPU를 잃으면 화면이 보일 때 다시 켠다. start는 켠 것을 끄는 함수를 돌려주고, 쓸 수 없는 기기면 던진다.
 * onLost는 켠 것이 그리다가 GPU를 잃었을 때 부르게 넘긴다. 돌려주는 함수는 다 끄고 다시 켜지 않는다.
 * 셰이더를 만드는 사이에 꺼졌으면 isStale이 true다. 그때 무대에 붙이면 뒤에 켠 것을 떼어 내게 된다
 */
export const keepGpu = (start: (onLost: () => void, isStale: () => boolean) => Promise<() => void>) => {
  let isGone = false;
  let losses = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;

  const stopNow = () => {
    stop?.();
    stop = undefined;
  };
  const run = async () => {
    let made: () => void;
    try {
      made = await start(() => {
        stopNow();
        losses += 1;
        if (!isGone && losses < MAX_LOSSES) retry = setTimeout(runWhenSeen, RETRY_MS);
      }, () => isGone);
    } catch (reason) {
      console.warn("GPU로 그리지 못해 canvas 2D로 그려요", reason);
      return;
    }
    if (isGone) return made();
    stop = made;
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
