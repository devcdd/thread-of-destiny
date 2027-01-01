import type { InfiniteData } from "@tanstack/react-query";
import { koreanDayOf } from "@/shared/lib/dates";
import type { IViewerImage } from "@/shared/ui/ImageViewer";
import type { TVenueId } from "./venueIds";

/** 사진첩의 사진 한 장. 주소는 이틀 안에 만료되어서 기기에 남겨 두지 않는다 */
export interface IMeetPhoto {
  id: string;
  seq: number;
  /** 내가 찍은 사진인지 */
  mine: boolean;
  /** 찍은 장소. 집은 보는 사람 기준이다 */
  venue: TVenueId;
  width: number;
  height: number;
  createdAt: string;
  url: string;
  thumbUrl: string;
}

export interface IMeetPhotoPage {
  items: IMeetPhoto[];
  hasMore: boolean;
  /** 둘이 남긴 사진의 수 */
  total: number;
}

export type TMeetPhotoPages = InfiniteData<IMeetPhotoPage, number | undefined>;

const mapPages = (data: TMeetPhotoPages, by: number, change: (items: IMeetPhoto[], index: number) => IMeetPhoto[]): TMeetPhotoPages => ({
  ...data,
  pages: data.pages.map((page, index) => ({ ...page, total: page.total + by, items: change(page.items, index) })),
});

const hasPhoto = (data: TMeetPhotoPages, id: string) => data.pages.some(({ items }) => items.some(item => item.id === id));

/** 방금 남긴 사진을 맨 앞에 넣는다. 이미 있으면 그대로 둔다 */
export const withPhoto = (data: TMeetPhotoPages, photo: IMeetPhoto) => (hasPhoto(data, photo.id) ? data : mapPages(data, 1, (items, index) => (index === 0 ? [photo, ...items] : items)));

export const withoutPhoto = (data: TMeetPhotoPages, id: string) => (hasPhoto(data, id) ? mapPages(data, -1, items => items.filter(item => item.id !== id)) : data);

/** 찍은 날(한국 날짜)끼리 묶는다. 사진은 최근 것부터 온다 */
export const photosByDay = (photos: readonly IMeetPhoto[]) => {
  const days: { day: string; photos: IMeetPhoto[] }[] = [];
  for (const photo of photos) {
    const day = koreanDayOf(photo.createdAt);
    const last = days.at(-1);
    if (last?.day === day) last.photos.push(photo);
    else days.push({ day, photos: [photo] });
  }
  return days;
};

export const toViewerImage = ({ id, url, createdAt }: IMeetPhoto): IViewerImage => ({ id, url, fileName: `운명의실-만나기-${koreanDayOf(createdAt)}-${id.slice(0, 4)}.jpg` });
