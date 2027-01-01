import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getGarden, getMeetFinds, getMeetKeepsakeCounts, getMeetKeepsakes, getMeetPhotos, getMeetTalks, getPet, getPetBadges, getPetTasks, getSharedRoom } from "./api";
import type { TKeepsakeKind } from "./meet/keepsakes";
import { sanitizeRoom } from "./room/roomPlan";
import { taskRefreshMs } from "./tasks";

/** 게이지는 시간이 지나면 줄어서, 연인 키우기 화면은 refetchInterval로 가끔 다시 받는다 */
export const usePet = (options: { refetchInterval?: number; refetchOnMount?: "always"; enabled?: boolean } = {}) => useQuery({ queryKey: queryKeys.pet, queryFn: getPet, ...options });

/** 둘이 함께 꾸미는 우리 방 */
export const useSharedRoomQuery = () => useQuery({ queryKey: queryKeys.sharedRoom, queryFn: async () => sanitizeRoom(await getSharedRoom()) });

/** 둘이 모은 줍도감 */
export const useMeetFinds = () => useQuery({ queryKey: queryKeys.meetFinds, queryFn: async () => (await getMeetFinds()).finds });

/** 오늘의 할 일. 화면을 켜 둔 채 한국 시간으로 자정이 지나면 새로 나온 것을 받는다 */
export const usePetTasks = () => useQuery({ queryKey: queryKeys.petTasks, queryFn: getPetTasks, refetchInterval: ({ state }) => taskRefreshMs(state.data?.day) });

/** 둘이 키우는 텃밭. 날이 바뀌면 다시 물을 줄 수 있어서 자정이 지나면 새로 받는다 */
export const useGardenQuery = () => useQuery({ queryKey: queryKeys.meetGarden, queryFn: getGarden, refetchInterval: ({ state }) => taskRefreshMs(state.data?.day) });

/** 만나기에 둘이 남긴 글의 수. 안 읽은 편지 표시와 나무와 철망의 그림이 본다 */
export const useMeetKeepsakeCounts = () => useQuery({ queryKey: queryKeys.meetKeepsakeCounts, queryFn: getMeetKeepsakeCounts });

/** 만나기에 남긴 글. 첫 쪽이 가장 최근이고 다음 쪽일수록 오래됐다 */
export const useMeetKeepsakes = (kind: TKeepsakeKind) =>
  useInfiniteQuery({
    queryKey: queryKeys.meetKeepsakesOf(kind),
    queryFn: ({ pageParam }) => getMeetKeepsakes(kind, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: last => (last.hasMore ? last.items.at(-1)?.seq : undefined),
  });

/** 만나기의 사진첩. 첫 쪽이 가장 최근이고 다음 쪽일수록 오래됐다 */
export const useMeetPhotos = () =>
  useInfiniteQuery({
    queryKey: queryKeys.meetPhotos,
    queryFn: ({ pageParam }) => getMeetPhotos(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: last => (last.hasMore ? last.items.at(-1)?.seq : undefined),
  });

/** 배지와 기록 창의 숫자. 돌보기 기록을 다 훑어서 기록 창을 열 때만 받고, 기록 버튼의 수는 pet의 badgesReady를 쓴다 */
export const usePetBadges = () => useQuery({ queryKey: queryKeys.petBadges, queryFn: getPetBadges });

/** 만나기의 대화. 첫 쪽이 가장 최근이고 다음 쪽일수록 오래됐다 */
export const useMeetTalks = () =>
  useInfiniteQuery({
    queryKey: queryKeys.meetTalks,
    queryFn: ({ pageParam }) => getMeetTalks(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: last => (last.hasMore ? last.talks[0]?.seq : undefined),
  });
