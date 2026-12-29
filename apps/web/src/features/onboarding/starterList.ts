import type { IMe } from "@/shared/api/types";
import { addDays } from "@/shared/lib/dates";
import { storage } from "@/shared/lib/storage";

const STARTER_DAYS = 7;
const CLOSED_KEY = "tod.starterListClosed";

export interface IStarterItem {
  label: string;
  hint: string;
  path: string;
}

/** 이어진 날부터 일주일 동안인지 */
export const isStarterWeek = (me: Pick<IMe, "couple" | "today">) => {
  const linkedOn = me.couple?.linkedOn;
  return Boolean(linkedOn && me.today < addDays(linkedOn, STARTER_DAYS));
};

/** 이어진 첫 주에 아직 하지 않은 일. hasCharacter는 상대 캐릭터의 성별을 골랐는지다 */
export const starterItemsOf = (me: Pick<IMe, "user" | "partner" | "couple" | "today" | "location">, hasCharacter: boolean): IStarterItem[] => {
  if (!me.partner || !isStarterWeek(me)) return [];
  const items = [
    { label: "내 위치 등록하기", hint: "둘 다 등록하면 서로 얼마나 떨어져 있는지 보여요", path: "/settings/location?focus=location", isDone: Boolean(me.location) },
    { label: "생일 넣기", hint: "해마다 캘린더에 나오고, 그날은 실타래를 두 배로 받아요", path: "/settings/couple?focus=birthday", isDone: Boolean(me.user.birthday) },
    { label: `${me.partner.nickname} 캐릭터 고르기`, hint: "연인 키우기에서 밥을 주고 옷을 입히며 돌봐요", path: "/gifts/pet", isDone: hasCharacter },
  ];
  return items.filter(item => !item.isDone).map(({ label, hint, path }) => ({ label, hint, path }));
};

// 새 상대와 이어지면 다시 보이게 이어진 날까지 함께 적는다.
const listIdOf = (me: Pick<IMe, "user" | "couple">) => `${me.user.id}:${me.couple?.linkedOn}`;

export const isStarterListClosed = (me: Pick<IMe, "user" | "couple">) => storage.get(CLOSED_KEY) === listIdOf(me);

export const closeStarterList = (me: Pick<IMe, "user" | "couple">) => storage.set(CLOSED_KEY, listIdOf(me));
