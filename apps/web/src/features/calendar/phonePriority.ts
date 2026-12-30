import { useState } from "react";
import { storage } from "@/shared/lib/storage";
import type { IPhoneEvent } from "./phoneEvents";

/** 기기에 남겨 두는 수. 휴대폰 캘린더에서 지운 일정은 알 수 없어서, 넘으면 오래전에 올린 것부터 버린다 */
export const PHONE_PRIORITY_MAX = 200;

const keyOf = (userId: string) => `tod.phonePriority.${userId}`;

/** 폰 일정의 id에서 회차를 뗀 것. 이것으로 적어 둬서 반복하는 일정은 모든 회차가 함께 올라가고, 일정의 때를 옮겨도 남는다 */
export const phoneSeriesOf = (eventId: string) => {
  const at = eventId.lastIndexOf(":");
  return at > 0 ? eventId.slice(0, at) : eventId;
};

export const readPhonePriorities = (userId: string): string[] => {
  const stored = storage.getJson<unknown>(keyOf(userId));
  return Array.isArray(stored) ? stored.filter((series): series is string => typeof series === "string" && series !== "").slice(0, PHONE_PRIORITY_MAX) : [];
};

/** 올린 것은 맨 앞에 넣고, 내린 것은 뺀다 */
export const withPhonePriority = (raised: readonly string[], series: readonly string[], isOn: boolean): string[] => {
  const rest = raised.filter(each => !series.includes(each));
  return isOn ? [...new Set(series), ...rest].slice(0, PHONE_PRIORITY_MAX) : rest;
};

/** 우선순위로 올린 폰 일정에 isPriority를 붙인다 */
export const markPhonePriority = (events: readonly IPhoneEvent[], raised: readonly string[]): IPhoneEvent[] => {
  const series = new Set(raised);
  return events.map(event => (series.has(phoneSeriesOf(event.id)) ? { ...event, isPriority: true } : event));
};

/**
 * 우선순위로 올린 폰 일정. 폰 일정은 서버에 없어서 일정의 id만 이 기기에 두고 본인에게만 보인다.
 * 같은 기기를 쓰는 다른 사람에게 보이지 않게 사람마다 나눈다
 */
export const usePhonePriorities = (userId: string) => {
  const [raised, setRaised] = useState(() => readPhonePriorities(userId));
  return {
    raised,
    /** eventIds는 폰 일정의 id다 */
    set: (eventIds: readonly string[], isOn: boolean) => {
      storage.setJson(keyOf(userId), withPhonePriority(readPhonePriorities(userId), eventIds.map(phoneSeriesOf), isOn));
      // 저장을 막은 브라우저에서 올린 것처럼 보이지 않게, 실제로 남은 것을 다시 읽는다.
      setRaised(readPhonePriorities(userId));
    },
  };
};
