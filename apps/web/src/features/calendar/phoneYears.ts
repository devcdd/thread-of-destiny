import { addDays } from "@/shared/lib/dates";

// 가장 오래된 일정이 언제인지 휴대폰에 물을 방법이 없고 중간에 빈 해도 있어서, 멈출 데를 정해 두고 거기까지 모두 읽는다.
// 휴대폰과 온라인 캘린더를 널리 쓰기 시작한 때가 20년 전쯤이다.
const PAST_YEARS = 20;
// 반복하는 일정은 끝없이 나오지만 가까운 회차가 첫 구간에 있다. 먼 앞날에는 여권 만료처럼 한 번뿐인 일정을 찾으려고 10년까지 본다.
const FUTURE_YEARS = 10;

/** from과 to를 모두 포함한다. year는 오늘에서 몇 해째인지다 */
export interface IPhoneSpan {
  year: number;
  from: string;
  to: string;
}

const yearsFrom = (today: string, years: number) => addDays(today, years * 365);

/**
 * 폰 일정을 나눠 읽을 구간. 오늘 앞뒤 1년이 첫 구간이고, 그 뒤로 지난 한 해와 앞으로 올 한 해를 번갈아 놓는다.
 * iOS는 한 번에 4년까지만 읽어 주고 나머지를 말없이 버려서 구간이 그보다 짧아야 한다
 */
export const phoneSpansOf = (today: string): IPhoneSpan[] => {
  const spans = [{ year: 1, from: yearsFrom(today, -1), to: yearsFrom(today, 1) }];
  for (let year = 2; year <= Math.max(PAST_YEARS, FUTURE_YEARS); year += 1) {
    if (year <= PAST_YEARS) spans.push({ year, from: yearsFrom(today, -year), to: addDays(yearsFrom(today, 1 - year), -1) });
    if (year <= FUTURE_YEARS) spans.push({ year, from: addDays(yearsFrom(today, year - 1), 1), to: yearsFrom(today, year) });
  }
  return spans;
};

export interface IPhoneReach {
  past: number;
  future: number;
}

const reachWithin = (year: number): IPhoneReach => ({ past: Math.min(year, PAST_YEARS), future: Math.min(year, FUTURE_YEARS) });

/** 가까운 해부터 빠짐없이 읽어 본 데까지. settled는 구간마다 읽었거나 읽지 못하고 넘어갔는지다 */
export const phoneReachOf = (spans: readonly IPhoneSpan[], settled: readonly boolean[]) => {
  const next = spans.find((_, order) => !settled[order]);
  return reachWithin(next ? next.year - 1 : Math.max(PAST_YEARS, FUTURE_YEARS));
};

const reachText = ({ past, future }: IPhoneReach) => `${past}년 전부터 ${future}년 뒤까지`;

/** 검색 결과 아래에서 폰 일정을 어디까지 찾는지 알리는 글 */
export const phoneReachNote = ({ isIdle, isWidening, hasGap, reach }: { isIdle: boolean; isWidening: boolean; hasGap: boolean; reach: IPhoneReach }) => {
  if (isIdle) return `내 폰 캘린더의 일정은 ${reachText(reachWithin(Infinity))} 찾아요`;
  if (isWidening) return `내 폰 캘린더를 ${reachText(reach)} 찾았고, 더 찾는 중이에요`;
  return hasGap ? `내 폰 캘린더를 ${reachText(reach)} 찾았는데, 읽지 못한 기간이 있어요` : `내 폰 캘린더를 ${reachText(reach)} 찾았어요`;
};

/**
 * 읽기를 한 번에 하나씩, order가 작은 것부터 부르는 줄. 순서를 정해 둬서 지운 일정이 든 가까운 해를 다시 읽을 때 먼 해를 기다리지 않는다.
 * 기다리는 동안 signal이 끊긴 것은 읽지 않는다. 읽는 중인 것은 멈출 수 없어서 끝난 뒤에 다음 것을 부른다. untilReady는 읽어도 되는 때까지 기다린다
 */
export const createReadLine = (untilReady: () => Promise<void>) => {
  const waiting: { order: number; run: () => Promise<void> }[] = [];
  let isRunning = false;
  const runAll = async () => {
    if (isRunning) return;
    isRunning = true;
    while (waiting.length > 0) {
      await untilReady();
      const first = waiting.reduce((a, b) => (b.order < a.order ? b : a));
      waiting.splice(waiting.indexOf(first), 1);
      await first.run();
    }
    isRunning = false;
  };
  return <T>(order: number, signal: AbortSignal, read: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      const run = async () => {
        try {
          signal.throwIfAborted();
          resolve(await read());
        } catch (reason) {
          reject(reason);
        }
      };
      waiting.push({ order, run });
      void runAll();
    });
};
