import type { IPhoto } from "@/features/diary/api";
import type { TFoodCategory } from "@/features/foods/api";
import type { IPlace } from "@/shared/api/types";
import { request } from "@/shared/api/client";

/** eat은 먹기, go는 가기, do는 하기. 이름은 server/internal/bucket/bucket.go와 같다 */
export type TBucketCategory = "eat" | "go" | "do";

/** 먹도감 음식이나 깃발과 이은 버킷리스트 */
export interface IBucketLink {
  id: string;
  title: string;
  /** 다 했다고 체크했는지. 지도가 체크한 버킷리스트와 이은 자리를 갔던 곳으로 그린다. 예전 서버는 보내지 않는다 */
  done?: boolean;
  /** 이룬 사진의 썸네일. 사진이 없거나 예전 서버면 오지 않는다 */
  thumbUrl?: string;
}

/** 버킷리스트의 가기에 붙인 위치. 지도의 깃발 하나와 이어져 있어서 label은 그 깃발의 이름이다. 같은 자리를 고른 버킷리스트들은 한 깃발에 같이 이어진다 */
export interface IBucketPlace extends IPlace {
  flagId: string;
  /** 지도에서 뽑은 깃발이면 true다. 예전 서버는 보내지 않는다 */
  hidden?: boolean;
}

/** 버킷리스트와 이은 먹도감 음식 */
export interface IBucketFood {
  id: string;
  name: string;
  /** 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null. 예전 서버는 보내지 않는다 */
  eatenOn?: string | null;
}

export interface IBucketItem {
  id: string;
  authorId: string;
  title: string;
  /** 하나도 안 골랐으면 빈 배열이다 */
  categories: TBucketCategory[];
  createdAt: string;
  /** 이룬 때. 지난 날을 골라 체크했으면 그날 낮 12시다. 아직이면 null */
  doneAt: string | null;
  /** 체크한 사람. 아직이거나 그 사람이 탈퇴했으면 null */
  doneBy: string | null;
  /** 안 적었으면 빈 문자열이다. 예전 서버는 보내지 않는다 */
  memo?: string;
  /** 예전 서버는 보내지 않는다 */
  photo?: IPhoto | null;
  /** 마지막으로 고친 때. 체크도 올린다. 예전 서버는 보내지 않는다 */
  updatedAt?: string;
  /** 이은 먹도감 음식. 먹은 날은 먹도감이 따로 들고 있어서 체크와 같이 움직이지 않는다. 예전 서버는 보내지 않는다 */
  food?: IBucketFood | null;
  /** 가기에 붙인 위치. 예전 서버는 보내지 않는다 */
  place?: IBucketPlace | null;
}

/** 아직 안 한 것이 최근에 넣은 것부터, 다 한 것이 최근에 한 것부터 그 뒤에 온다 */
export const listBucket = () => request<{ items: IBucketItem[] }>("/api/bucket");

/**
 * foodName을 같이 보내면 먹도감에도 아직 안 먹은 음식으로 담고 그 음식과 잇는다. foodCategories는 새로 담는 음식에 달 카테고리다.
 * 그때 foodAdded가 오고, 먹도감에 이미 있는 음식이면 false다. 그 음식이 다른 버킷리스트와 이어져 있으면 food가 비어 온다.
 * place를 같이 보내면 그 자리의 깃발과 잇고, 깃발이 없으면 꽂아서 잇는다. 깃발이 꽉 차서 못 꽂으면 409가 온다.
 * foodName과 place를 같이 보내면 그 자리가 음식의 먹으러 갈 곳으로도 들어간다. 이미 장소가 있는 음식은 그대로다
 */
/** foodAdded는 foodName을 보냈을 때만 온다. 먹도감에 새로 담았으면 true, 있던 음식이면 false다 */
export type TBucketSaved = IBucketItem & { foodAdded?: boolean };

export const createBucket = (input: { title: string; categories: TBucketCategory[]; foodName?: string; foodCategories?: TFoodCategory[]; place?: IPlace }) =>
  request<TBucketSaved>("/api/bucket", { method: "POST", body: JSON.stringify(input) });

/**
 * place를 안 보내면 붙여 둔 위치를 그대로 두고, null이면 뗀다. 떼거나 바꿔도 먼저 꽂은 깃발은 지도에 남는다.
 * foodName은 먹도감 음식과 아직 잇지 않은 버킷리스트에만 듣는다. 그때 이 버킷리스트의 위치가 음식의 먹으러 갈 곳으로도 들어간다.
 * memo와 doneOn(이룬 날, YYYY-MM-DD)을 안 보내면 그대로 둔다. doneOn은 이룬 버킷리스트에만 듣고 체크한 사람은 바꾸지 않는다.
 * baseUpdatedAt은 수정 창을 연 때의 updatedAt이다. 그사이 누가 고쳤으면 덮어쓰지 않고 409가 온다
 */
export const updateBucket = (
  id: string,
  input: {
    title: string;
    categories: TBucketCategory[];
    foodName?: string;
    foodCategories?: TFoodCategory[];
    place?: IPlace | null;
    memo?: string;
    doneOn?: string;
    baseUpdatedAt?: string;
  },
) =>
  request<TBucketSaved>(`/api/bucket/${id}`, { method: "PUT", body: JSON.stringify(input) });

/**
 * 체크할 때는 doneOn에 이룬 날(YYYY-MM-DD)을 넘긴다. 이미 이룬 것이면 처음 적은 때와 사람을 그대로 둔다. memo를 넘기면 체크하거나 풀면서 메모도 그 글로 바꾼다.
 * 체크를 푼 것을 되돌릴 때는 restore에 풀기 전 값을 넘긴다. 서버가 그 값을 그대로 다시 적고 상대에게 알리지 않는다.
 * 체크를 풀 때는 shownDoneAt에 화면에 보이던 이룬 때를 넘긴다. 그사이 상대가 다른 때로 고쳤으면 지우지 않고 409가 온다
 */
export const setBucketDone = (
  id: string,
  done: boolean,
  { doneOn, memo, restore, shownDoneAt }: { doneOn?: string; memo?: string; restore?: { doneAt: string; doneBy: string | null }; shownDoneAt?: string } = {},
) => request<IBucketItem>(`/api/bucket/${id}/done`, { method: "PUT", body: JSON.stringify({ done, doneOn, memo, doneAt: shownDoneAt, ...restore }) });

/** 사진은 한 장이라 이미 있으면 바뀐다. 원본을 그대로 보내면 서버가 줄여서 저장한다 */
export const uploadBucketPhoto = (id: string, file: File) =>
  request<IBucketItem>(`/api/bucket/${id}/photo`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deleteBucketPhoto = (id: string) => request<IBucketItem>(`/api/bucket/${id}/photo`, { method: "DELETE" });

export const deleteBucket = (id: string) => request<void>(`/api/bucket/${id}`, { method: "DELETE" });
