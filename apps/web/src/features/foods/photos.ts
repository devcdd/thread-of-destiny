import type { IPhoto } from "@/features/diary/api";
import type { IFoodItem } from "./api";

/** 음식 하나에 넣을 수 있는 사진 수. 서버 food/photos.go의 foodPhotosMax와 같다 */
export const FOOD_PHOTOS_MAX = 10;

/** 대표 사진부터 준다. 예전 서버는 대표 사진만 보낸다 */
export const photosOf = (food: Pick<IFoodItem, "photo" | "photos">): IPhoto[] => food.photos ?? (food.photo ? [food.photo] : []);

/** 사진 칸에 놓인 한 장. 아직 올리지 않은 사진이면 file이 있고 photo가 없다 */
export interface IFoodPhotoTile {
  key: string;
  url: string;
  thumbUrl: string;
  photo?: IPhoto;
  file?: File;
}

export const tileOf = (photo: IPhoto): IFoodPhotoTile => ({ key: photo.id, url: photo.url, thumbUrl: photo.thumbUrl, photo });

/** placed에 있는 사진끼리의 차례가 서버의 차례(saved)와 다른지. 그사이 상대가 더한 사진은 보지 않는다 */
export const isReordered = (placed: string[], saved: string[]) => saved.filter(id => placed.includes(id)).join() !== placed.filter(id => saved.includes(id)).join();
