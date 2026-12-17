import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listFoods } from "./api";

export const useFoods = () => useQuery({ queryKey: queryKeys.foods, queryFn: listFoods });
