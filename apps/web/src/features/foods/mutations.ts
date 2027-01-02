import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  addFoodComment,
  addFoodPhoto,
  addFoodVoiceComment,
  changeFoodDays,
  createFood,
  createFoodCategory,
  deleteFood,
  deleteFoodCategory,
  deleteFoodComment,
  orderFoodPhotos,
  removeFoodPhoto,
  renameFoodCategory,
  setFoodCommentLike,
  showFoodOnMap,
  updateFood,
  updateFoodComment,
  type IFoodComment,
  type IFoodCommentInput,
  type IFoodInput,
  type IFoodItem,
  type IFoodList,
  type TFoodDaysChange,
} from "./api";
import type { IPhoto } from "@/features/diary/api";
import type { IRecording } from "@/features/diary/voice";
import { withDaysChanged } from "./foods";
import { isReordered, photosOf, type IFoodPhotoTile } from "./photos";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryClient";

// 버킷리스트 줄이 이은 음식의 이름과 먹었는지를 보여 줘서 버킷리스트도 같이 다시 받는다. 지도는 먹도감 목록을 그대로 읽는다.
const useRefreshFoods = () => {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.foods });
    void client.invalidateQueries({ queryKey: queryKeys.bucket });
  };
};

/** id가 있으면 고치고 없으면 새로 추가한다 */
export const useSaveFoodMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({
    mutationFn: ({ id, input, baseUpdatedAt }: { id?: string; input: IFoodInput; baseUpdatedAt?: string }) =>
      id ? updateFood(id, input, baseUpdatedAt) : createFood(input),
    onSettled: refresh,
  });
};

/** 창을 열지 않고 먹은 날만 바꾼다. 누르자마자 카드가 바뀌게 목록을 먼저 고쳐 두고, 실패하면 되돌린다 */
export const useChangeFoodDaysMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshFoods();
  return useMutation({
    mutationFn: ({ id, change }: { id: string; change: TFoodDaysChange }) => changeFoodDays(id, change),
    onMutate: async ({ id, change }) => {
      await client.cancelQueries({ queryKey: queryKeys.foods });
      const before = client.getQueryData<IFoodList>(queryKeys.foods);
      client.setQueryData<IFoodList>(queryKeys.foods, data =>
        data && { ...data, items: data.items.map(item => (item.id === id ? withDaysChanged(item, change) : item)) },
      );
      return { before };
    },
    onError: (_error, _variables, context) => client.setQueryData(queryKeys.foods, context?.before),
    onSettled: refresh,
  });
};

export const useDeleteFoodMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({ mutationFn: deleteFood, onSettled: refresh });
};

/**
 * 사진 칸에 놓인 그대로 서버를 맞춘다. 뺀 사진을 지우고, 새 사진을 한 장씩 올리고, 차례가 다르면 다시 놓는다.
 * 올린 사진마다 onUploaded를 불러서, 중간에 실패한 뒤 다시 저장해도 같은 사진을 두 번 올리지 않는다. 바꿀 것이 없었으면 undefined를 돌려준다
 */
export const useSaveFoodPhotosMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshFoods();
  return useMutation({
    mutationFn: async ({ food, tiles, removedIds, onUploaded }: { food: IFoodItem; tiles: IFoodPhotoTile[]; removedIds: string[]; onUploaded: (key: string, photo: IPhoto) => void }) => {
      let saved: IFoodItem | undefined;
      for (const photoId of removedIds) {
        try {
          saved = await removeFoodPhoto(food.id, photoId);
        } catch (reason) {
          // 상대가 먼저 뺀 사진이면 뺀 것과 같다.
          if (!(reason instanceof ApiError && reason.status === 404)) throw reason;
        }
      }
      const placed: string[] = [];
      for (const tile of tiles) {
        if (tile.photo) {
          placed.push(tile.photo.id);
          continue;
        }
        if (!tile.file) continue;
        saved = await addFoodPhoto(food.id, tile.file);
        const photo = photosOf(saved).at(-1)!;
        onUploaded(tile.key, photo);
        placed.push(photo.id);
      }
      return isReordered(placed, photosOf(saved ?? food).map(each => each.id)) ? orderFoodPhotos(food.id, placed) : saved;
    },
    // 게시글이 다시 받기를 기다리지 않고 새 사진을 보여 주게 목록에 바로 넣는다.
    onSuccess: saved =>
      saved && client.setQueryData<IFoodList>(queryKeys.foods, data => data && { ...data, items: data.items.map(item => (item.id === saved.id ? saved : item)) }),
    onSettled: refresh,
  });
};

// 카드의 댓글 수와 평균 별점이 같이 바뀐다. 목록 키가 댓글 키의 앞부분이라 한 번에 다시 받는다.
const useRefreshComments = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: queryKeys.foods });
};

/** 남긴 댓글이 목록에 보일 때까지 기다린다 */
export const useAddFoodCommentMutation = (foodId: string) => {
  const refresh = useRefreshComments();
  return useMutation({ mutationFn: (input: IFoodCommentInput) => addFoodComment(foodId, input), onSuccess: refresh });
};

export const useAddFoodVoiceCommentMutation = (foodId: string) => {
  const refresh = useRefreshComments();
  return useMutation({
    mutationFn: ({ recording, rating }: { recording: IRecording; rating: number | null }) => addFoodVoiceComment(foodId, recording, rating),
    onSuccess: refresh,
  });
};

export const useUpdateFoodCommentMutation = () => {
  const refresh = useRefreshComments();
  return useMutation({ mutationFn: ({ id, input }: { id: string; input: IFoodCommentInput }) => updateFoodComment(id, input), onSuccess: refresh });
};

export const useDeleteFoodCommentMutation = () => {
  const refresh = useRefreshComments();
  return useMutation({ mutationFn: deleteFoodComment, onSuccess: refresh });
};

export const useSetFoodCommentLikeMutation = (foodId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, liked, keepalive }: { id: string; liked: boolean; keepalive: boolean }) => setFoodCommentLike(id, liked, keepalive),
    onSuccess: ({ liked }, { id }) =>
      client.setQueryData<{ comments: IFoodComment[] }>(
        queryKeys.foodComments(foodId),
        data => data && { comments: data.comments.map(comment => (comment.id === id ? { ...comment, liked } : comment)) },
      ),
  });
};

export const useShowFoodOnMapMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({ mutationFn: showFoodOnMap, onSettled: refresh });
};

// 목록을 다시 받을 때까지 기다려서, 창이 닫히면 추가하거나 고치거나 지운 것이 이미 보이게 한다.
const useAwaitFoods = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: queryKeys.foods });
};

/** id가 있으면 이름을 고치고 없으면 새로 추가한다 */
export const useSaveFoodCategoryMutation = () => {
  const refresh = useAwaitFoods();
  return useMutation({
    mutationFn: ({ id, name }: { id?: string; name: string }) => (id ? renameFoodCategory(id, name) : createFoodCategory(name)),
    onSettled: refresh,
  });
};

export const useDeleteFoodCategoryMutation = () => {
  const refresh = useAwaitFoods();
  return useMutation({ mutationFn: deleteFoodCategory, onSettled: refresh });
};
