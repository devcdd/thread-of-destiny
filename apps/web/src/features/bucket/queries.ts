import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listBucket } from "./api";

export const useBucket = () => useQuery({ queryKey: queryKeys.bucket, queryFn: listBucket });
