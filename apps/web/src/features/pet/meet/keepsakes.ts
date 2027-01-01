import type { InfiniteData } from "@tanstack/react-query";
import type { TOutdoorId } from "./venueIds";

/**
 * 만나기에 남기는 글. 소원 나무에 다는 소원 쪽지, 철망에 거는 자물쇠, 우체통에 넣는 편지다.
 * 장소와 놀 것, 글자 수는 서버(server/internal/pet/meet_keepsake.go)의 keepsakeKinds와 같아야 한다
 */

export type TKeepsakeKind = "wish" | "lock" | "letter";

interface IKeepsakeInfo {
  venue: TOutdoorId;
  /** 누르면 시트가 열리는 놀 것 */
  toy: string;
  maxLength: number;
}

export const KEEPSAKES: Record<TKeepsakeKind, IKeepsakeInfo> = {
  wish: { venue: "blossom", toy: "wish", maxLength: 40 },
  lock: { venue: "lookout", toy: "lock", maxLength: 24 },
  letter: { venue: "village", toy: "mailbox", maxLength: 500 },
};

const KINDS = Object.keys(KEEPSAKES) as TKeepsakeKind[];

export const keepsakeKindOf = (toyId: string) => KINDS.find(kind => KEEPSAKES[kind].toy === toyId);

/** 남긴 글 하나 */
export interface IKeepsake {
  id: string;
  /** 내가 남긴 것인지 */
  mine: boolean;
  seq: number;
  /** 받고 아직 열어 보지 않은 편지면 없다 */
  body?: string;
  createdAt: string;
  /** 편지를 받은 사람이 열어 본 때 */
  readAt?: string;
}

/** 최근 것부터 온다 */
export interface IKeepsakePage {
  items: IKeepsake[];
  hasMore: boolean;
}

export type TKeepsakePages = InfiniteData<IKeepsakePage>;

/** 나무나 철망에 달린 글의 수와 그릴 것의 id. 최근 것부터 자리 수만큼만 온다 */
interface IHung {
  count: number;
  hung: string[];
}

export interface IKeepsakeCounts {
  wish: IHung;
  lock: IHung;
  /** unread는 내가 받고 아직 열어 보지 않은 편지의 수다 */
  letter: { count: number; unread: number };
}

export const isUnreadLetter = ({ body }: IKeepsake) => body === undefined;

const mapPages = (data: TKeepsakePages, change: (items: IKeepsake[], index: number) => IKeepsake[]): TKeepsakePages => ({
  ...data,
  pages: data.pages.map((page, index) => ({ ...page, items: change(page.items, index) })),
});

/** 방금 남긴 글을 맨 앞에 넣는다 */
export const withKeepsake = (data: TKeepsakePages, item: IKeepsake) =>
  mapPages(data, (items, index) => {
    const others = items.filter(({ id }) => id !== item.id);
    return index === 0 ? [item, ...others] : others;
  });

export const withoutKeepsake = (data: TKeepsakePages, id: string) => mapPages(data, items => items.filter(item => item.id !== id));

/** 열어 본 편지를 그 자리에서 바꾼다 */
export const withReadLetter = (data: TKeepsakePages, letter: IKeepsake) => mapPages(data, items => items.map(item => (item.id === letter.id ? letter : item)));

/** 내가 글을 남기거나(by가 1) 지운(-1) 뒤의 수 */
export const countedWith = (counts: IKeepsakeCounts, kind: TKeepsakeKind, id: string, by: 1 | -1): IKeepsakeCounts => {
  if (kind === "letter") return { ...counts, letter: { ...counts.letter, count: counts.letter.count + by } };
  const { count, hung } = counts[kind];
  const others = hung.filter(each => each !== id);
  return { ...counts, [kind]: { count: count + by, hung: by > 0 ? [id, ...others] : others } };
};

export const KEEPSAKE_COLORS = {
  wish: ["#fff6ec", "#f6cf5f", "#f7b2c4", "#a8dcc8", "#b9a4e6"],
  lock: ["#e8695a", "#f6cf5f", "#8fb4e3", "#f7b2c4", "#a8dcc8"],
};

/** 쪽지와 자물쇠의 색. id로 정해서 두 사람의 화면과 시트의 목록에서 같은 색이다 */
export const keepsakeColorOf = (kind: THangKind, id: string) => KEEPSAKE_COLORS[kind][colorIndexOf(kind, id)]!;
const colorIndexOf = (kind: THangKind, id: string) => parseInt(id.slice(-6), 16) % KEEPSAKE_COLORS[kind].length;
export type THangKind = keyof typeof KEEPSAKE_COLORS;

/** 쪽지나 자물쇠를 다는 안무에 넘기는 값. 상대 화면은 남은 글을 아직 못 받았어도 같은 색을 같은 자리에 달아야 해서 둘을 같이 담는다 */
export const hungValueOf = (kind: THangKind, slot: number, id: string) => slot + colorIndexOf(kind, id) * COLOR_STEP;
export const hungAt = (value: number) => ({ slot: value % COLOR_STEP, color: Math.floor(value / COLOR_STEP) });
const COLOR_STEP = 100;

/**
 * 어느 자리에 무엇이 달려 있는지를 ids(최근 것부터)에 맞춘다. 이미 달린 것은 그 자리에 두고, 없어진 것을 뗀 자리에 새것을 단다.
 * 몇 개 없을 때 한쪽에 몰리지 않게 자리를 다섯 칸씩 건너뛰며 고른다
 */
export const hangOn = (slots: readonly (string | undefined)[], ids: readonly string[]) => {
  const next = slots.map(id => (id !== undefined && ids.includes(id) ? id : undefined));
  for (const id of ids.slice(0, slots.length).reverse()) {
    if (next.includes(id)) continue;
    const free = next.map((_, index) => (index * 5 + 5) % next.length).find(slot => next[slot] === undefined);
    if (free !== undefined) next[free] = id;
  }
  return next;
};
