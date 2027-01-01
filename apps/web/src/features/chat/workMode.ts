import { useSyncExternalStore } from "react";
import { addDays, monthGrid, monthOf, weekdayOf, type TWeekStart } from "@/shared/lib/dates";
import { claimPrivate, privateKeyOf } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";
import type { IChatMessage } from "./api";
import type { IOutgoing } from "./chatState";
import { spellEmoji } from "./workEmoji";
import { newId } from "@/shared/lib/newId";

/** 업무모드 달력의 오늘 자리에 보이는 가짜 일정. 우리 캘린더의 일정과는 상관없고 이 기기에만 남는다 */
export interface IWorkEvent {
  id: string;
  /** HH:MM. 비어 있으면 종일이다 */
  time: string;
  title: string;
}

export type TCaptionSize = "small" | "medium" | "large";

/** scale은 일정 이름의 글자 크기에 견준 캡션의 크기(em)다 */
export const CAPTION_SIZES: { id: TCaptionSize; label: string; scale: number }[] = [
  { id: "small", label: "작게", scale: 0.78 },
  { id: "medium", label: "중간", scale: 0.95 },
  { id: "large", label: "크게", scale: 1.2 },
];

export interface IWorkMode {
  isOn: boolean;
  events: IWorkEvent[];
  /** 끄면 연월을 누를 때만 새 메시지를 받는다 */
  isSyncOn: boolean;
  captionSize: TCaptionSize;
  /** 켜면 일정 이름만 보이고, 고른 일정에만 캡션이 나온다 */
  isCaptionPicked: boolean;
}

export const WORK_EVENTS_MAX = 10;
export const WORK_TITLE_MAX = 30;

const DEFAULT_EVENTS: IWorkEvent[] = [
  { id: "default-1", time: "10:00", title: "주간 업무 공유" },
  { id: "default-2", time: "11:30", title: "견적서 검토" },
  { id: "default-3", time: "14:00", title: "디자인 리뷰" },
  { id: "default-4", time: "16:00", title: "거래처 통화" },
  { id: "default-5", time: "17:30", title: "일일 보고 작성" },
];

/** 일정을 고치는 창에서 눌러 넣는 예시. 넣은 뒤에 이름과 시각을 바꿀 수 있다 */
export const WORK_EVENT_EXAMPLES: Omit<IWorkEvent, "id">[] = [
  ...DEFAULT_EVENTS.map(({ time, title }) => ({ time, title })),
  { time: "09:30", title: "팀 회의" },
  { time: "11:00", title: "고객사 미팅" },
  { time: "13:30", title: "외근" },
  { time: "15:00", title: "1:1 면담" },
  { time: "15:30", title: "사내 교육" },
  { time: "", title: "월말 마감" },
];

const WORK_MODE_KEY = "tod.workMode";

const isWorkEvent = (value: unknown): value is IWorkEvent => {
  const event = value as Partial<IWorkEvent> | null;
  return typeof event?.id === "string" && typeof event.time === "string" && typeof event.title === "string";
};

/** 저장된 값의 꼴이 다르거나 일정이 하나도 없으면 처음 일정으로 돌아간다 */
export const workModeOf = (stored: unknown): IWorkMode => {
  const { isOn, events, isSyncOn, captionSize, isCaptionPicked } = (stored ?? {}) as Partial<Record<keyof IWorkMode, unknown>>;
  const known = Array.isArray(events) ? events.filter(isWorkEvent) : [];
  return {
    isOn: isOn === true,
    events: known.length > 0 ? known : DEFAULT_EVENTS,
    // 동기화 설정이 생기기 전에 저장한 값에는 없어서, 끈 적이 없으면 켜진 것으로 본다.
    isSyncOn: isSyncOn !== false,
    captionSize: CAPTION_SIZES.find(({ id }) => id === captionSize)?.id ?? "medium",
    isCaptionPicked: isCaptionPicked === true,
  };
};

const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

let owner: string | undefined;
let current = workModeOf(undefined);
const listeners = new Set<() => void>();

export const updateWorkMode = (next: Partial<IWorkMode>) => {
  current = { ...current, ...next };
  if (owner) storage.setJson(privateKeyOf(WORK_MODE_KEY, owner), current);
  listeners.forEach(listener => listener());
};

/** 일정은 적은 사람만 봐야 해서, 앞사람의 것일 수 있으면 켜고 끈 상태와 캡션 설정만 남긴다 */
const withoutEvents = (raw: string) => {
  const { events: _, ...settings } = workModeOf(parse(raw));
  return JSON.stringify(settings);
};

/** 로그인한 사람이 바뀌었을 때 화면을 그리기 전에 부른다(app/deviceOwner.ts) */
export const setWorkModeOwner = (userId: string | undefined) => {
  owner = userId;
  if (userId) claimPrivate(WORK_MODE_KEY, userId, withoutEvents);
  current = workModeOf(userId && storage.getJson(privateKeyOf(WORK_MODE_KEY, userId)));
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useWorkMode = () => useSyncExternalStore(subscribe, () => current);

export const newWorkEvent = (example: Omit<IWorkEvent, "id"> = { time: "", title: "" }): IWorkEvent => ({ id: newId(), ...example });

/** 종일 일정을 앞에 두고 이른 시각부터 놓는다 */
export const sortWorkEvents = (events: readonly IWorkEvent[]) => [...events].sort((a, b) => a.time.localeCompare(b.time));

/** 이름을 적지 않은 일정은 빼고 저장한다 */
export const cleanWorkEvents = (events: readonly IWorkEvent[]) =>
  sortWorkEvents(events.map(event => ({ ...event, title: event.title.trim() })).filter(({ title }) => title !== ""));

/** 일정 아래에 메모처럼 붙는 메시지 */
export interface IWorkMemo {
  id: string;
  text: string;
  isMine: boolean;
  createdAt: string;
  /** 아직 서버에 남지 않은 메시지 */
  outgoing?: IOutgoing;
}

// 업무모드에서는 지난 대화를 더 받지 않고, 받아 둔 것도 최근 것만 보여 준다.
const RECENT_MAX = 50;

// 사진, 음성 메시지, 카드는 화면에 그대로 띄우지 않고 무엇이 왔다는 것만 알린다.
const ATTACHMENT_TEXT = "첨부 1개";

const memoTextOf = (body: string | undefined) => (body ? spellEmoji(body) : ATTACHMENT_TEXT);

/** 지운 메시지와 내린 공지사항은 보여 줄 글이 없어서 뺀다 */
export const workMemosOf = (messages: readonly IChatMessage[], outgoing: readonly IOutgoing[], myId: string): IWorkMemo[] =>
  [
    ...messages
      .filter(({ deletedAt, kind, body }) => !deletedAt && !(kind === "notice" && !body))
      .map(({ id, body, authorId, createdAt }) => ({ id, text: memoTextOf(body), isMine: authorId === myId, createdAt })),
    // 보냈는데 답만 못 받은 것은 변경을 받을 때 먼저 들어와서 두 번 보이지 않게 뺀다.
    ...outgoing
      .filter(({ id }) => !messages.some(message => message.id === id))
      .map(item => ({ id: item.id, text: memoTextOf(item.body), isMine: true, createdAt: item.createdAt, outgoing: item })),
  ].slice(-RECENT_MAX);

export interface IWorkRow {
  event: IWorkEvent;
  memo?: IWorkMemo;
}

/**
 * 마지막 메시지가 마지막 일정에 붙게 뒤에서부터 채운다. latest는 오늘 일정 한 벌이고, 메시지가 모자라면 앞의 일정에는 메모가 없다.
 * 일정보다 메시지가 많으면 지난 것은 같은 일정을 한 벌씩 되풀이해 older에 담는다
 */
export const workRowsOf = (events: readonly IWorkEvent[], memos: readonly IWorkMemo[]): { older: IWorkRow[][]; latest: IWorkRow[] } => {
  const sorted = sortWorkEvents(events);
  const rowsBefore = (end: number): IWorkRow[] => sorted.map((event, index) => ({ event, memo: memos[end - sorted.length + index] }));
  const older: IWorkRow[][] = [];
  for (let end = memos.length - sorted.length; end > 0; end -= sorted.length) older.unshift(rowsBefore(end).filter(({ memo }) => memo));
  return { older, latest: rowsBefore(memos.length) };
};

/** 오늘이 든 달의 달력 칸. monthGrid와 달리 앞뒤 빈칸을 이웃한 달의 날짜로 채운다 */
export const workWeeksOf = (today: string, weekStart: TWeekStart) => {
  const firstDay = `${monthOf(today)}-01`;
  const start = addDays(firstDay, -((weekdayOf(firstDay) - weekStart + 7) % 7));
  return monthGrid(monthOf(today), weekStart).map((week, row) => week.map((_, column) => addDays(start, row * 7 + column)));
};
