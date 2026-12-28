import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listSavedDrafts } from "./draft";
import { listBoothJams, listBoothPresets, listBoothSheets } from "./api";

export const useBoothSheets = () => useQuery({ queryKey: queryKeys.boothSheets, queryFn: listBoothSheets });

export const useBoothJams = (enabled = true) => useQuery({ queryKey: queryKeys.boothJams, queryFn: listBoothJams, enabled });

export const useBoothPresets = (enabled = true) => useQuery({ queryKey: queryKeys.boothPresets, queryFn: listBoothPresets, enabled });

// 기기에서 읽어서 인터넷이 끊겨도 보여 준다.
export const useSavedBoothDrafts = (userId: string) => useQuery({ queryKey: queryKeys.boothDrafts(userId), queryFn: () => listSavedDrafts(userId), networkMode: "always" });
