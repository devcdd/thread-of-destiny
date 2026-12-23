import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listFoods } from "./api";
import { foodCategoryOptions } from "./foods";

export const useFoods = () => useQuery({ queryKey: queryKeys.foods, queryFn: listFoods });

export const useFoodCategoryOptions = () => {
  const custom = useFoods().data?.categories;
  return useMemo(() => foodCategoryOptions(custom), [custom]);
};
