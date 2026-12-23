import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  changeFoodDays,
  createFood,
  createFoodCategory,
  deleteFood,
  deleteFoodCategory,
  deleteFoodPhoto,
  renameFoodCategory,
  showFoodOnMap,
  updateFood,
  uploadFoodPhoto,
  type IFoodInput,
  type IFoodList,
  type TFoodDaysChange,
} from "./api";
import { withDaysChanged } from "./foods";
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

export const useUploadFoodPhotoMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshFoods();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadFoodPhoto(id, file),
    // 사진을 크게 보던 창이 다시 받기를 기다리지 않고 새 사진을 보여 주게 목록에 바로 넣는다.
    onSuccess: saved =>
      client.setQueryData<IFoodList>(queryKeys.foods, data => data && { ...data, items: data.items.map(item => (item.id === saved.id ? saved : item)) }),
    onSettled: refresh,
  });
};

export const useDeleteFoodPhotoMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({ mutationFn: deleteFoodPhoto, onSettled: refresh });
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
