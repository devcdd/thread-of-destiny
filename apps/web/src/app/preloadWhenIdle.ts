/** 첫 화면의 요청과 그림이 끝나기를 기다리는 시간 */
const START_MS = 2500;
/** 사파리에는 requestIdleCallback이 없어서 사이를 이만큼 띄운다 */
const GAP_MS = 300;

interface IConnection {
  saveData?: boolean;
  effectiveType?: string;
}

/** 데이터를 아끼는 중이거나 느린 연결인지. 사파리는 알려 주지 않아서 아니라고 본다 */
export const sparesData = () => {
  const { connection } = navigator as { connection?: IConnection };
  return connection?.saveData === true || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g";
};

const onIdle = (run: () => void) => {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(run, { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }
  const timer = setTimeout(run, GAP_MS);
  return () => clearTimeout(timer);
};

const onVisible = (run: () => void) => {
  const check = () => {
    if (document.visibilityState !== "visible") return;
    document.removeEventListener("visibilitychange", check);
    run();
  };
  document.addEventListener("visibilitychange", check);
  return () => document.removeEventListener("visibilitychange", check);
};

/** loads를 한가할 때 하나씩 차례로 받는다. 화면이 가려져 있으면 다시 보일 때까지 쉬고, 하나라도 받지 못하면 남은 것은 쓸 때 받게 둔다. 돌려준 함수를 부르면 그만둔다 */
export const preloadWhenIdle = (loads: readonly (() => Promise<unknown>)[]) => {
  if (sparesData()) return () => undefined;
  let isStopped = false;
  let cancel: () => void;
  const next = (index: number) => {
    const load = loads[index];
    if (!load || isStopped) return;
    const run = () => {
      if (document.visibilityState !== "visible") cancel = onVisible(() => next(index));
      else load().then(() => next(index + 1), () => undefined);
    };
    cancel = onIdle(run);
  };
  const timer = setTimeout(() => next(0), START_MS);
  cancel = () => clearTimeout(timer);
  return () => {
    isStopped = true;
    cancel();
  };
};
