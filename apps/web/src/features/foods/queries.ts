import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listFoodComments, listFoods } from "./api";
import { foodCategoryOptions } from "./foods";

export const useFoods = () => useQuery({ queryKey: queryKeys.foods, queryFn: listFoods });

export const useFoodComments = (foodId: string) => useQuery({ queryKey: queryKeys.foodComments(foodId), queryFn: () => listFoodComments(foodId) });

export const useFoodCategoryOptions = () => {
  const custom = useFoods().data?.categories;
  return useMemo(() => foodCategoryOptions(custom), [custom]);
};
