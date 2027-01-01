import { hasMatch } from "@/shared/lib/searchText";
import type { IAnniversary, ISchedule } from "./api";
import type { IFoodRecord } from "./foodRecords";
import type { IPhoneEvent } from "./phoneEvents";
import { phoneSeriesOf } from "./phonePriority";

/** 검색 결과 한 줄. 반복하는 것과 여러 번 먹은 음식은 오늘에서 가장 가까운 것 하나로 묶는다 */
export type TFound =
  | { kind: "schedule"; schedule: ISchedule }
  | { kind: "anniversary"; anniversary: IAnniversary }
  | { kind: "phone"; event: IPhoneEvent }
  | { kind: "food"; food: IFoodRecord; /** 먹은 날의 수 */ times: number };

interface IFoundSpot {
  /** 그날 일정 창에서 그 줄을 찾는 id */
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  /** 같은 날 안의 순서. 기념일, 종일 일정, 이른 시각 순이고 시각을 안 적은 음식은 맨 뒤다 */
  clock: string;
}

export const spotOf = (found: TFound): IFoundSpot => {
  switch (found.kind) {
    case "anniversary": {
      const { key, title, day } = found.anniversary;
      return { id: key, title, startsOn: day, endsOn: day, clock: "" };
    }
    case "food": {
      const { id, name, day, time } = found.food;
      return { id, title: name, startsOn: day, endsOn: day, clock: time || "24:00" };
    }
    default: {
      const { id, title, startsOn, endsOn, startTime } = found.kind === "phone" ? found.event : found.schedule;
      return { id, title, startsOn, endsOn, clock: startTime ?? "0" };
    }
  }
};

export const isPastFound = (found: TFound, today: string) => spotOf(found).endsOn < today;

/** 오늘에 걸치거나 앞으로 올 것을 가까운 날부터, 그 뒤에 지난 것을 최근 것부터 놓는다. 서버 schedule_search.go의 sortHits와 같은 순서다 */
const compareFound = (today: string) => (a: TFound, b: TFound) => {
  const isPast = isPastFound(a, today);
  if (isPast !== isPastFound(b, today)) return isPast ? 1 : -1;
  const [x, y] = [spotOf(a), spotOf(b)];
  const order = x.startsOn.localeCompare(y.startsOn) || x.clock.localeCompare(y.clock);
  return isPast ? -order : order;
};

/**
 * 서버가 찾은 것 사이에 이 기기에서 찾은 것을 날짜순으로 끼워 넣는다.
 * 서버에서 이어 받을 것이 남아 있으면 받은 데까지만 보여 줘서, 이어 받은 것이 이미 보던 줄 위로 들어가지 않게 한다
 */
export const mergeFound = (fromServer: readonly TFound[], fromDevice: readonly TFound[], today: string, hasMore: boolean): TFound[] => {
  const merged = [...fromServer, ...fromDevice].sort(compareFound(today));
  const last = fromServer.at(-1);
  return hasMore && last ? merged.slice(0, merged.indexOf(last) + 1) : merged;
};

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

interface IFoundDetail {
  label: string;
  text: string;
}

/** 이름 말고 찾은 말이 들어 있는 곳. 장소가 여럿이면 처음 맞는 곳만 준다 */
export const detailsOf = (found: TFound, q: string): IFoundDetail[] => {
  const candidates = (): IFoundDetail[] => {
    if (found.kind === "anniversary") return [];
    if (found.kind === "food") return [{ label: "장소", text: found.food.place }];
    if (found.kind === "phone") {
      const { location, memo = "", url = "" } = found.event;
      return [{ label: "장소", text: location }, { label: "메모", text: oneLine(memo) }, { label: "URL", text: url }];
    }
    const { places, location, memo } = found.schedule;
    const place = places.find(({ label, address }) => hasMatch(label, q) || hasMatch(address, q));
    return [{ label: "장소", text: place ? (hasMatch(place.label, q) ? place.label : `${place.label}, ${place.address}`) : location }, { label: "메모", text: oneLine(memo) }];
  };
  return candidates().filter(({ text }) => hasMatch(text, q));
};

export const isFoundBy = (found: TFound, q: string) => hasMatch(spotOf(found).title, q) || detailsOf(found, q).length > 0;

/** seriesOf가 같은 것끼리 묶고, 묶음마다 오늘에 걸치거나 앞으로 올 첫 것을, 없으면 가장 최근에 지난 것을 남긴다 */
const nearestOfEach = (list: readonly TFound[], seriesOf: (id: string) => string, today: string) => {
  const compare = compareFound(today);
  const nearest = new Map<string, TFound>();
  for (const found of list) {
    const series = seriesOf(spotOf(found).id);
    const kept = nearest.get(series);
    if (!kept || compare(found, kept) < 0) nearest.set(series, found);
  }
  return [...nearest.values()].sort(compare);
};

// 스무 해가 넘는 일정을 찾는 말이 바뀔 때마다 다시 훑어서, 견줄 글을 일정마다 한 번만 만든다. 일정을 버리면 같이 사라진다.
const phoneTexts = new WeakMap<IPhoneEvent, string>();

const phoneTextOf = (event: IPhoneEvent) => {
  const made = phoneTexts.get(event) ?? [event.title, event.location, oneLine(event.memo ?? ""), event.url ?? ""].join("\n").toLowerCase();
  phoneTexts.set(event, made);
  return made;
};

/** 휴대폰 캘린더에서 읽어 둔 일정에서 찾는다. 찾는 일이 이 기기 안에서 끝나고 일정은 서버로 가지 않는다 */
export const matchPhoneEvents = (events: readonly IPhoneEvent[], q: string) => {
  const wanted = q.toLowerCase();
  return events.filter(event => phoneTextOf(event).includes(wanted));
};

/** 찾은 폰 일정에서 반복하는 것을 한 줄로 묶는다 */
export const groupPhoneEvents = (events: readonly IPhoneEvent[], today: string) => nearestOfEach(events.map(event => ({ kind: "phone" as const, event })), phoneSeriesOf, today);

/** 해마다 따로 묶은 것을 합쳐 다시 한 줄로 묶는다. 해를 넘겨 반복하는 일정과 해를 넘기는 일정이 양쪽에 있어도 한 줄이다 */
export const joinPhoneGroups = (groups: readonly (readonly TFound[])[], today: string) => nearestOfEach(groups.flat(), phoneSeriesOf, today);

/** 결과 목록에서 줄 하나를 가리키는 이름 */
export const foundKey = (found: TFound) => `${found.kind}:${spotOf(found).id}`;

/**
 * 나눠 읽은 해 가운데 결과에 더해도 보이는 줄이 밀리지 않는 것을 taken에 더한다. 밀리는 것은 빼 둬서 사용자가 누를 때 더하게 한다.
 * ready는 읽어 둔 해의 번호, foundWith는 그 해들로 만든 결과, seen은 마지막으로 보이는 줄까지의 수다
 */
export const takeStill = (taken: readonly number[], ready: readonly number[], foundWith: (orders: readonly number[]) => readonly TFound[], seen: number): readonly number[] => {
  const shown = foundWith(taken).slice(0, seen).map(foundKey);
  const isStill = (list: readonly TFound[]) => shown.every((key, index) => list[index] && foundKey(list[index]) === key);
  return ready.reduce((now, order) => (!now.includes(order) && isStill(foundWith([...now, order])) ? [...now, order] : now), taken);
};

/** 달력에 보이는 먹은 음식에서 이름과 장소로 찾는다 */
export const findFoods = (foods: readonly IFoodRecord[], q: string, today: string) => {
  const matched = foods.filter(food => isFoundBy({ kind: "food", food, times: 1 }, q));
  const found = matched.map(food => ({ kind: "food" as const, food, times: matched.filter(({ id }) => id === food.id).length }));
  return nearestOfEach(found, id => id, today);
};
