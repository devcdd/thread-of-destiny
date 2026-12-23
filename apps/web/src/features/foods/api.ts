import type { IPlace } from "@/shared/api/types";
import type { IPhoto } from "@/features/diary/api";
import { request } from "@/shared/api/client";
import type { IBucketLink } from "@/features/bucket/api";

/** 같이 먹은 날 하나. by와 at은 이 날을 적은 사람과 때고, 누가 적었는지 남기기 전의 날은 둘 다 null이다 */
export interface IEatenDay {
  /** YYYY-MM-DD */
  day: string;
  by: string | null;
  at: string | null;
}

/** 먹도감의 음식 하나. 두 사람이 같이 추가하고 고친다 */
export interface IFoodItem {
  id: string;
  authorId: string;
  name: string;
  /** 안 적었으면 빈 문자열이다 */
  memo: string;
  createdAt: string;
  /** 마지막으로 고친 때. 체크와 사진도 올린다. 예전 서버는 보내지 않는다 */
  updatedAt?: string;
  /** 가장 최근에 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null */
  eatenOn: string | null;
  /** 같이 먹은 날 모두. 최근 것부터 오고 맨 앞이 eatenOn이다. 예전 서버는 보내지 않는다 */
  eatenDays?: IEatenDay[];
  photo: IPhoto | null;
  categories: TFoodCategory[];
  /** 먹었거나 먹으러 갈 곳. 안 골랐으면 null */
  place: IPlace | null;
  /** 지도에서 뽑은 음식. 장소는 남아 있고 지도에만 안 보인다. 예전 서버는 보내지 않는다 */
  mapHidden?: boolean;
  /** 이 음식과 이은 버킷리스트. 예전 서버는 보내지 않는다 */
  bucket?: IBucketLink | null;
}

/** 늘 있는 카테고리의 id(korean 등)이거나, 두 사람이 직접 추가한 IFoodCategory의 id다 */
export type TFoodCategory = string;

/** 두 사람이 직접 추가한 카테고리. 슈퍼 프리미엄만 추가하고 고치고 지우며, 음식에 다는 것은 두 사람 모두 한다 */
export interface IFoodCategory {
  id: TFoodCategory;
  name: string;
}

export interface IFoodList {
  /** 추가한 순서대로 온다. 이 순서가 도감 번호다 */
  items: IFoodItem[];
  /** 추가한 순서대로 온다. 예전 서버는 보내지 않는다 */
  categories?: IFoodCategory[];
}

export interface IFoodInput {
  name: string;
  memo: string;
  eatenOn: string | null;
  categories: TFoodCategory[];
  place: IPlace | null;
}

export const listFoods = () => request<IFoodList>("/api/foods");

export const createFood = (input: IFoodInput) => request<IFoodItem>("/api/foods", { method: "POST", body: JSON.stringify(input) });

/** baseUpdatedAt은 수정 창을 연 때의 updatedAt이다. 그사이 누가 고쳤으면 덮어쓰지 않고 409가 온다 */
export const updateFood = (id: string, input: IFoodInput, baseUpdatedAt?: string) =>
  request<IFoodItem>(`/api/foods/${id}`, { method: "PUT", body: JSON.stringify({ ...input, baseUpdatedAt }) });

export const deleteFood = (id: string) => request<void>(`/api/foods/${id}`, { method: "DELETE" });

/**
 * 카드의 체크로 먹었는지만 바꾼다. 먹었다고 하면 서버가 오늘을 먹은 날로 넣고 상대에게 알린다.
 * 체크를 푼 것을 되돌릴 때는 restoreOn에 풀기 전 먹은 날을 넘긴다. 서버가 그 날을 다시 적고 상대에게 알리지 않는다.
 * 체크를 풀 때는 shownDays에 화면에 보이던 먹은 날을 넘긴다. 그사이 상대가 다른 날로 고쳤으면 지우지 않고 409가 온다
 */
export const setFoodEaten = (id: string, eaten: boolean, { restoreOn, shownDays }: { restoreOn?: string; shownDays?: string[] } = {}) =>
  request<IFoodItem>(`/api/foods/${id}/eaten`, { method: "PUT", body: JSON.stringify({ eaten, eatenOn: restoreOn, days: shownDays }) });

/** 지도에서 뽑은 음식을 다시 띄운다 */
export const showFoodOnMap = (id: string) => request<void>(`/api/foods/${id}/shown`, { method: "PUT" });

/** 사진은 한 장이라 이미 있으면 바뀐다. 원본을 그대로 보내면 서버가 줄여서 저장한다 */
export const uploadFoodPhoto = (id: string, file: File) =>
  request<IFoodItem>(`/api/foods/${id}/photo`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deleteFoodPhoto = (id: string) => request<IFoodItem>(`/api/foods/${id}/photo`, { method: "DELETE" });

export const createFoodCategory = (name: string) => request<IFoodCategory>("/api/food-categories", { method: "POST", body: JSON.stringify({ name }) });

export const renameFoodCategory = (id: string, name: string) =>
  request<IFoodCategory>(`/api/food-categories/${id}`, { method: "PUT", body: JSON.stringify({ name }) });

/** 이 카테고리를 단 음식은 남고 카테고리만 빠진다 */
export const deleteFoodCategory = (id: string) => request<void>(`/api/food-categories/${id}`, { method: "DELETE" });
