import type { TScheduleOwner } from "@/features/calendar/api";
import type { IUser } from "@/shared/api/types";
import { colorsOf } from "@/shared/lib/colors";

export interface ICalendarOption {
  /** 운명의 실 캘린더면 ourCalendarId가 만든 값이고, 휴대폰 캘린더면 그 캘린더의 id다 */
  id: string;
  title: string;
  /** iCloud나 Google 같은 계정 이름. 운명의 실 캘린더에는 없다 */
  account?: string;
  /** 점에 칠하는 CSS 배경. 두 사람 색을 나눠 칠한 그라디언트도 넣을 수 있다 */
  color: string;
}

/** 드롭다운에서 구분선으로 나누는 한 묶음. label은 스크린 리더가 읽는다 */
export interface ICalendarGroup {
  label: string;
  options: ICalendarOption[];
}

// 휴대폰 캘린더의 id는 기기가 정해서, 겹치지 않게 앞에 표시를 붙인다.
const OUR_PREFIX = "our:";
const OWNERS: readonly TScheduleOwner[] = ["together", "mine", "partner"];

export const ourCalendarId = (owner: TScheduleOwner) => `${OUR_PREFIX}${owner}`;

/** 드롭다운에서 고른 것이 운명의 실 캘린더면 누구의 일정인지. 휴대폰 캘린더면 undefined다 */
export const ownerOfCalendarId = (id: string) => OWNERS.find(owner => ourCalendarId(owner) === id);

/** 운명의 실 캘린더를 누구의 일정인지에 따라 셋으로 나눈 묶음. 상대가 없으면 상대의 캘린더는 뺀다 */
export const ourCalendarGroup = (me: { user: IUser; partner: IUser | null } | null | undefined): ICalendarGroup => {
  const colors = me && colorsOf(me.user, me.partner);
  const mine = colors?.mine ?? "var(--color-muted)";
  return {
    label: "운명의 실",
    options: [
      { id: ourCalendarId("together"), title: "함께하는 캘린더", color: colors && me.partner ? `linear-gradient(90deg, ${colors.mine} 50%, ${colors.partner} 50%)` : mine },
      { id: ourCalendarId("mine"), title: "내 캘린더", color: mine },
      ...(colors && me.partner ? [{ id: ourCalendarId("partner"), title: `${me.partner.nickname}의 캘린더`, color: colors.partner }] : []),
    ],
  };
};
