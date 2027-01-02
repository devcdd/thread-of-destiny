import type { IPlace } from "@/shared/api/types";
import type { IComment, IPhoto } from "@/features/diary/api";
import type { IRecording } from "@/features/diary/voice";
import { request } from "@/shared/api/client";
import type { IBucketLink } from "@/features/bucket/api";

/** 같이 먹은 날 하나. by와 at은 이 날을 적은 사람과 때고, 누가 적었는지 남기기 전의 날은 둘 다 null이다 */
export interface IEatenDay {
  /** YYYY-MM-DD */
  day: string;
  /** 먹은 시각(HH:MM). 안 적었으면 null이고, 예전 서버는 보내지 않는다 */
  time?: string | null;
  by: string | null;
  at: string | null;
}

/** 먹도감의 음식 하나. 두 사람이 같이 추가하고 고친다 */
export interface IFoodItem {
  id: string;
  authorId: string;
  /** 도감 번호. 추가할 때 정해지고, 앞의 음식을 지워도 바뀌지 않는다. 예전 서버는 보내지 않는다 */
  no?: number;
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
  /** 대표 사진. photos의 첫 장이다 */
  photo: IPhoto | null;
  /** 대표 사진이 맨 앞이다. 예전 서버는 보내지 않는다 */
  photos?: IPhoto[];
  /** 두 사람이 저마다 마지막으로 매긴 별점의 평균. 아무도 안 매겼으면 null. 예전 서버는 보내지 않는다 */
  rating?: number | null;
  /** 상대만 별점을 매겨서 rating을 가렸으면 true. 내 댓글을 남기면 풀린다 */
  ratingLocked?: boolean;
  /** 예전 서버는 보내지 않는다 */
  commentCount?: number;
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
  /** 추가한 순서대로 온다 */
  items: IFoodItem[];
  /** 추가한 순서대로 온다. 예전 서버는 보내지 않는다 */
  categories?: IFoodCategory[];
}

export interface IFoodInput {
  name: string;
  memo: string;
  /** eatenDays 가운데 가장 최근 날. 예전 서버는 먹은 날로 이 칸만 읽는다 */
  eatenOn: string | null;
  /** 저장한 뒤에 남을 먹은 날 모두(YYYY-MM-DD). 같은 날은 하루로 치고, 비어 있으면 먹을 음식이 된다 */
  eatenDays: string[];
  /** eatenDays의 날마다 먹은 시각(HH:MM). 시각을 안 적은 날은 없다 */
  eatenTimes: Record<string, string>;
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
 * 창을 열지 않고 먹은 날만 바꾸는 일.
 * add는 하루를 더하고 상대에게 알린다. time은 먹은 시각이고 비어 있으면 안 적은 것이다. 이미 있는 날이면 하루로 친다. remove는 하루를 뺀다.
 * clear는 먹은 날을 모두 지워 먹을 음식으로 바꾼다. days에 화면에 보이던 날을 모두 넘겨서, 그사이 상대가 날을 더하거나 고쳤으면 지우지 않고 409가 온다.
 * restore는 clear로 지운 날을 적은 사람과 때까지 되돌리고 상대에게 알리지 않는다
 */
export type TFoodDaysChange =
  | { kind: "add"; day: string; time?: string }
  | { kind: "remove"; day: string }
  | { kind: "clear"; days: string[] }
  | { kind: "restore"; days: IEatenDay[] };

export const changeFoodDays = (id: string, change: TFoodDaysChange) => {
  const path = `/api/foods/${id}`;
  switch (change.kind) {
    case "add":
      return request<IFoodItem>(`${path}/days`, { method: "POST", body: JSON.stringify({ day: change.day, time: change.time }) });
    case "remove":
      return request<IFoodItem>(`${path}/days/${change.day}`, { method: "DELETE" });
    case "clear":
      return request<IFoodItem>(`${path}/eaten`, { method: "PUT", body: JSON.stringify({ eaten: false, days: change.days }) });
    case "restore":
      return request<IFoodItem>(`${path}/eaten`, { method: "PUT", body: JSON.stringify({ eaten: true, restore: change.days }) });
  }
};

/** 지도에서 뽑은 음식을 다시 띄운다 */
export const showFoodOnMap = (id: string) => request<void>(`/api/foods/${id}/shown`, { method: "PUT" });

/** 맨 뒤에 한 장을 더한다. 답의 마지막 사진이 방금 올린 사진이다 */
export const addFoodPhoto = (id: string, file: File) =>
  request<IFoodItem>(`/api/foods/${id}/photos`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const removeFoodPhoto = (id: string, photoId: string) => request<IFoodItem>(`/api/foods/${id}/photos/${photoId}`, { method: "DELETE" });

/** 맨 앞 사진이 대표 사진이 된다. 그사이 상대가 더한 사진처럼 photoIds에 없는 것은 뒤에 남는다 */
export const orderFoodPhotos = (id: string, photoIds: string[]) =>
  request<IFoodItem>(`/api/foods/${id}/photos/order`, { method: "PUT", body: JSON.stringify({ photoIds }) });

/** 먹은 음식에 단 댓글. 글, 별점, 음성 가운데 하나는 있다 */
export interface IFoodComment extends IComment {
  /** 0.1부터 5까지 0.1점씩. 안 매겼으면 null */
  rating: number | null;
  /** 내 댓글을 남기기 전이라 서버가 내용을 비워 보낸 상대 댓글 */
  locked?: boolean;
}

/** 먼저 단 것부터 온다 */
export const listFoodComments = (foodId: string) => request<{ comments: IFoodComment[] }>(`/api/foods/${foodId}/comments`);

export interface IFoodCommentInput {
  body: string;
  rating: number | null;
}

/** 별점을 매겼으면 body가 비어 있어도 된다 */
export const addFoodComment = (foodId: string, input: IFoodCommentInput) =>
  request<IFoodComment>(`/api/foods/${foodId}/comments`, { method: "POST", body: JSON.stringify(input) });

export const addFoodVoiceComment = (foodId: string, { blob, durationMs, wave }: IRecording, rating: number | null) =>
  request<IFoodComment>(
    `/api/foods/${foodId}/comments/voice?${new URLSearchParams({ ms: String(Math.round(durationMs)), ...(wave && { wave }), ...(rating !== null && { rating: String(rating) }) })}`,
    { method: "POST", body: blob, headers: { "Content-Type": blob.type || "application/octet-stream" } },
  );

/** 내 댓글만 고친다. 음성 댓글은 별점만 바뀐다 */
export const updateFoodComment = (id: string, input: IFoodCommentInput) =>
  request<IFoodComment>(`/api/food-comments/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const deleteFoodComment = (id: string) => request<void>(`/api/food-comments/${id}`, { method: "DELETE" });

export const setFoodCommentLike = (id: string, liked: boolean, keepalive = false) =>
  request<{ liked: boolean }>(`/api/food-comments/${id}/like`, { method: liked ? "PUT" : "DELETE", keepalive });

export const createFoodCategory = (name: string) => request<IFoodCategory>("/api/food-categories", { method: "POST", body: JSON.stringify({ name }) });

export const renameFoodCategory = (id: string, name: string) =>
  request<IFoodCategory>(`/api/food-categories/${id}`, { method: "PUT", body: JSON.stringify({ name }) });

/** 이 카테고리를 단 음식은 남고 카테고리만 빠진다 */
export const deleteFoodCategory = (id: string) => request<void>(`/api/food-categories/${id}`, { method: "DELETE" });
