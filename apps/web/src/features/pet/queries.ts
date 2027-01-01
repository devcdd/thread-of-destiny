import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getMeetFinds, getMeetTalks, getPet, getSharedRoom } from "./api";
import { sanitizeRoom } from "./room/roomPlan";

/** 게이지는 시간이 지나면 줄어서, 연인 키우기 화면은 refetchInterval로 가끔 다시 받는다 */
export const usePet = (options: { refetchInterval?: number; enabled?: boolean } = {}) => useQuery({ queryKey: queryKeys.pet, queryFn: getPet, ...options });

/** 둘이 함께 꾸미는 우리 방 */
export const useSharedRoomQuery = () => useQuery({ queryKey: queryKeys.sharedRoom, queryFn: async () => sanitizeRoom(await getSharedRoom()) });

/** 둘이 모은 줍도감 */
export const useMeetFinds = () => useQuery({ queryKey: queryKeys.meetFinds, queryFn: async () => (await getMeetFinds()).finds });

/** 만나기의 대화. 첫 쪽이 가장 최근이고 다음 쪽일수록 오래됐다 */
export const useMeetTalks = () =>
  useInfiniteQuery({
    queryKey: queryKeys.meetTalks,
    queryFn: ({ pageParam }) => getMeetTalks(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: last => (last.hasMore ? last.talks[0]?.seq : undefined),
  });
