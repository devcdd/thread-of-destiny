/** 한 프레임에 굽는 데 쓰는 시간(ms). 넘기면 스크롤이나 누른 반응이 밀린다 */
const SLICE_MS = 7;

/** 할 일이 남았으면 true를 준다 */
type TJob = () => boolean;

// 밑그림(urgent)을 모두 그린 뒤에 굽기 시작해야 목록이 위에서부터 하나씩 비어 보이지 않는다.
const urgent = new Set<TJob>();
const later = new Set<TJob>();
let frame = 0;

const run = () => {
  frame = 0;
  const until = performance.now() + SLICE_MS;
  for (const jobs of [urgent, later])
    for (const job of jobs) {
      let isLeft = true;
      while (isLeft && performance.now() < until) isLeft = job();
      if (!isLeft) jobs.delete(job);
      if (performance.now() >= until) break;
    }
  if (urgent.size + later.size > 0) frame = requestAnimationFrame(run);
};

/** 아이콘과 캐릭터 썸네일처럼 한 화면에 여럿인 그림을 프레임마다 조금씩 나눠 굽는다. 돌려주는 함수는 아직 하지 않은 일을 뺀다 */
export const bakeLater = (job: TJob, isUrgent = false) => {
  const jobs = isUrgent ? urgent : later;
  jobs.add(job);
  frame ||= requestAnimationFrame(run);
  return () => void jobs.delete(job);
};

/** 화면에 보이기 시작하면 start를 부른다. 상점 목록은 수십 칸이라 한꺼번에 구우면 휴대폰이 버벅인다. 돌려주는 함수는 기다리던 것과 굽던 것을 멈춘다 */
export const whenSeen = (element: Element, start: () => (() => void)[]) => {
  let stops: (() => void)[] = [];
  const watcher = new IntersectionObserver(
    entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      watcher.disconnect();
      stops = start();
    },
    { rootMargin: "120px" },
  );
  watcher.observe(element);
  return () => {
    watcher.disconnect();
    for (const stop of stops) stop();
  };
};

/** 화면에 보이는 폭에 맞춘 canvas의 화소 수. 아직 폭이 없으면 width로 친다 */
export const fitCanvas = (canvas: HTMLCanvasElement, width: number, [, , w = 1, h = 1]: readonly number[]) => {
  canvas.width = Math.round((canvas.clientWidth || width) * Math.min(3, window.devicePixelRatio || 1));
  canvas.height = Math.round((canvas.width * h) / w);
};
