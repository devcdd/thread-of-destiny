import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listBoothJams, listBoothPresets, listBoothSheets } from "./api";

export const useBoothSheets = () => useQuery({ queryKey: queryKeys.boothSheets, queryFn: listBoothSheets });

export const useBoothJams = (enabled = true) => useQuery({ queryKey: queryKeys.boothJams, queryFn: listBoothJams, enabled });

export const useBoothPresets = (enabled = true) => useQuery({ queryKey: queryKeys.boothPresets, queryFn: listBoothPresets, enabled });
