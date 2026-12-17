import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getPatchNotes } from "./api";

// 패치노트는 어드민이 고칠 때만 바뀌어서 오래 둔다.
export const usePatchNotes = () => useQuery({ queryKey: queryKeys.patchNotes, queryFn: getPatchNotes, staleTime: 5 * 60_000 });
