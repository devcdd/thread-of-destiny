import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createBucket, deleteBucket, deleteBucketPhoto, setBucketDone, updateBucket, uploadBucketPhoto, type IBucketItem } from "./api";
import { queryKeys } from "@/shared/api/queryClient";

// 버킷리스트는 먹도감 음식과 지도 깃발을 같이 만들거나 이어서, 성공해도 실패해도 셋을 다 다시 받는다.
const refreshBucket = (client: QueryClient) => {
  void client.invalidateQueries({ queryKey: queryKeys.bucket });
  void client.invalidateQueries({ queryKey: queryKeys.foods });
  void client.invalidateQueries({ queryKey: queryKeys.map });
};

type TSaveBucket =
  | { id?: undefined; input: Parameters<typeof createBucket>[0] }
  | { id: string; input: Parameters<typeof updateBucket>[1] };

/** id가 있으면 고치고 없으면 새로 담는다 */
export const useSaveBucketMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (variables: TSaveBucket) =>
      variables.id === undefined ? createBucket(variables.input) : updateBucket(variables.id, variables.input),
    onSettled: () => refreshBucket(client),
  });
};

export const useDeleteBucketMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteBucket,
    onSettled: () => refreshBucket(client),
  });
};

/** 고친 것을 다시 받기를 기다리지 않고 목록에 바로 넣는다 */
const putBucket = (client: QueryClient, updated: IBucketItem) => {
  client.setQueryData<{ items: IBucketItem[] }>(queryKeys.bucket, old => old && { items: old.items.map(each => (each.id === updated.id ? updated : each)) });
  void client.invalidateQueries({ queryKey: queryKeys.bucket });
};

export const useUploadBucketPhotoMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadBucketPhoto(id, file),
    onSuccess: updated => putBucket(client, updated),
  });
};

export const useDeleteBucketPhotoMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: deleteBucketPhoto, onSuccess: updated => putBucket(client, updated) });
};

export const useSetBucketDoneMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, done, ...options }: { id: string; done: boolean } & Parameters<typeof setBucketDone>[2]) => setBucketDone(id, done, options),
    onSuccess: updated => {
      putBucket(client, updated);
      // 지도가 체크한 버킷리스트와 이은 깃발과 음식의 자리를 갔던 곳으로 그린다.
      void client.invalidateQueries({ queryKey: queryKeys.foods });
      void client.invalidateQueries({ queryKey: queryKeys.map });
    },
  });
};
