import type { IBoothPhoto } from "@/features/booth/photos";
import { formatMonthLabel, monthOf } from "@/shared/lib/dates";

export type TShelfSource = "all" | "diary" | "food" | "bucket" | "mine";

export interface IShelfPhoto {
  photo: IBoothPhoto;
  /** 끄적끄적 사진이면 그 글의 날짜 */
  day?: string;
}

export interface IShelfSection {
  key: string;
  /** 묶음이 하나뿐인 앨범은 제목 없이 그린다 */
  title?: string;
  photos: IShelfPhoto[];
}

interface IShelf {
  local: IBoothPhoto[];
  diary: IShelfPhoto[];
  food: IBoothPhoto[];
  bucket: IBoothPhoto[];
  /** 끄적끄적 사진을 더 받을 수 있는지. 전체에서는 끄적끄적을 끝까지 받은 뒤에 먹도감과 버킷리스트를 붙인다 */
  hasMoreDiary: boolean;
}

const plain = (photos: IBoothPhoto[]) => photos.map(photo => ({ photo }));

const byMonth = (diary: IShelfPhoto[]): IShelfSection[] => {
  const sections: IShelfSection[] = [];
  for (const each of diary) {
    const month = each.day ? monthOf(each.day) : "";
    const last = sections.at(-1);
    if (last?.key === month) last.photos.push(each);
    else sections.push({ key: month, title: month ? formatMonthLabel(month) : undefined, photos: [each] });
  }
  return sections;
};

/** 앨범에 보일 사진을 묶음으로 나눈다. 끄적끄적은 달마다 묶고, 앞 묶음에 나온 사진은 다시 넣지 않으며 빈 묶음은 뺀다 */
export const shelfSections = (source: TShelfSource, shelf: IShelf): IShelfSection[] => {
  const sections: IShelfSection[] = {
    all: [
      { key: "mine", title: "가져온 사진", photos: plain(shelf.local) },
      ...byMonth(shelf.diary),
      ...(shelf.hasMoreDiary
        ? []
        : [
            { key: "food", title: "먹도감", photos: plain(shelf.food) },
            { key: "bucket", title: "버킷리스트", photos: plain(shelf.bucket) },
          ]),
    ],
    diary: byMonth(shelf.diary),
    food: [{ key: "food", photos: plain(shelf.food) }],
    bucket: [{ key: "bucket", photos: plain(shelf.bucket) }],
    mine: [{ key: "mine", photos: plain(shelf.local) }],
  }[source];
  const seen = new Set<string>();
  return sections
    .map(section => ({ ...section, photos: section.photos.filter(each => !seen.has(each.photo.key) && seen.add(each.photo.key)) }))
    .filter(section => section.photos.length > 0);
};
