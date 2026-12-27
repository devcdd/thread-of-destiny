import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listBoothSheets } from "./api";

export const useBoothSheets = () => useQuery({ queryKey: queryKeys.boothSheets, queryFn: listBoothSheets });
