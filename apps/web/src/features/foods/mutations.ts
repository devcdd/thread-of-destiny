import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFood, deleteFood, deleteFoodPhoto, showFoodOnMap, updateFood, uploadFoodPhoto, type IFoodInput } from "./api";
import { queryKeys } from "@/shared/api/queryClient";

const useRefreshFoods = () => {
  const client = useQueryClient();
  return () => void client.invalidateQueries({ queryKey: queryKeys.foods });
};

/** id가 있으면 고치고 없으면 새로 추가한다 */
export const useSaveFoodMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: IFoodInput }) => (id ? updateFood(id, input) : createFood(input)),
    onSettled: refresh,
  });
};

export const useDeleteFoodMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({ mutationFn: deleteFood, onSettled: refresh });
};

export const useUploadFoodPhotoMutation = () => {
  const refresh = useRefreshFoods();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadFoodPhoto(id, file),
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
